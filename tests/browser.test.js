'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const M=require('../js/model.js');
const ROOT=path.join(__dirname,'..'),TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const iso='2026-06-02T10:00:00.000Z';
const NONE={sessions:0,habitLogs:0,legacyProfiles:0,moods:0,entries:0,activities:0,habits:0,mixes:0,sleep:0};
let server,browser,base;

test.before(async()=>{
  server=http.createServer((q,r)=>{
    const f=path.join(ROOT,path.normalize(new URL(q.url,'http://x').pathname));
    if(!f.startsWith(ROOT+path.sep)||!TYPES[path.extname(f)]||!fs.existsSync(f)){r.writeHead(404).end();return;}
    r.writeHead(200,{'content-type':TYPES[path.extname(f)]}).end(fs.readFileSync(f));
  });
  await new Promise(r=>server.listen(0,r));
  base='http://localhost:'+server.address().port+'/index.html';
  browser=await chromium.launch();
});
test.after(async()=>{await browser.close();server.close();});

const legacyUser=(n,extra={})=>JSON.stringify({totalMinutes:n*10,sessionsCount:n,streak:1,lastDate:'Tue Jun 02 2026',
  moodHistory:Array.from({length:n},()=>({date:iso,before:3,after:4,minutes:10})),
  goals:{stress:true,sleep:false,focus:false},habits:{morning:true,evening:false},...extra});

async function open(t,{ls={},clock=false,init,offline=false}={}){
  const ctx=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:offline?'allow':'block'});
  t.after(()=>ctx.close());
  await ctx.route('**/*',r=>r.request().url().startsWith('http://localhost')?r.continue():r.abort());
  const p=await ctx.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));p.on('console',m=>{if(/Content Security Policy/.test(m.text()))p.errors.push(m.text());});p.setDefaultTimeout(8000);
  // Seed localStorage on the same origin before the app runs for the first time.
  await p.goto(base.replace('index.html','css/app.css'));
  await p.evaluate(l=>{for(const k in l)localStorage.setItem(k,l[k]);},ls);
  if(init)await p.addInitScript(init);
  if(clock){await p.clock.install({time:new Date('2026-12-25T10:00:00')});await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;});}
  await load(p);return p;
}
async function load(p){await p.goto(base);await p.waitForSelector('#root .card');}
// These pages are reached through "المزيد".
const tab=async(p,n)=>{const more=['sounds','sleep','progress','profile'].includes(n);await p.click(`[data-p=${more?'more':n}]`);if(more)await p.click(`#root [data-to=${n}]`);};
const counts=p=>p.evaluate(()=>SMStore.exportBackup().then(b=>b.counts));
const dump=p=>p.evaluate(()=>({...localStorage}));
const importFile=(p,s)=>p.setInputFiles('#bkfile',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(s)});
const fileWith=n=>JSON.stringify(M.makeBackup({settings:{goals:{focus:true}},habitLogs:[],legacyProfiles:[],
  sessions:Array.from({length:n},(_,i)=>M.CLEANERS.sessions({id:'f'+i,type:'guided',endedAt:iso,updatedAt:iso,activeSeconds:60}))}));

test('first start is empty, needs no account and has no errors',async t=>{
  const p=await open(t);
  for(const n of['home','breathe','meditate','mind','sounds','sleep','progress','profile'])await tab(p,n);
  assert.deepEqual(p.errors,[]);assert.equal(await p.$('input[type=password]'),null);
  assert.deepEqual(await counts(p),{...NONE});
});

test('one old profile moves by itself, once, and old keys are untouched',async t=>{
  const ls={sm_u:`{"abdo":{"pw":"topsecret","at":"${iso}"}}`,sm_lu:'abdo',sm_d_abdo:legacyUser(3),meditate_users:'{"abdo":{"password":"topsecret"}}',userdata_abdo:legacyUser(2)};
  const p=await open(t,{ls});
  await p.waitForSelector('#notice:not([hidden])');
  assert.match(await p.textContent('#notice'),/عدد الجلسات: 5\./);
  assert.match(await p.textContent('#root'),/50 دقيقة معلنة في 5 جلسة/);
  await load(p);await load(p);
  assert.deepEqual(await counts(p),{...NONE,sessions:5,legacyProfiles:2});
  const after=await dump(p);for(const k in ls)assert.equal(after[k],ls[k],k);
  assert.ok(!(await p.evaluate(()=>SMStore.exportBackup().then(JSON.stringify))).includes('topsecret'));
  await tab(p,'profile');assert.equal(await p.isChecked('#gs'),true);
});

test('sessions added later by the old page are picked up without duplicates',async t=>{
  const p=await open(t,{ls:{sm_d_abdo:legacyUser(2)}});
  await p.evaluate(v=>localStorage.setItem('sm_d_abdo',v),legacyUser(3));
  await load(p);assert.equal((await counts(p)).sessions,3);
});

test('several names: the user chooses, and a skipped one can be moved later',async t=>{
  const p=await open(t,{ls:{sm_d_abdo:legacyUser(3),'sm_d_<img src=x onerror=window.PWN=1>':legacyUser(1)}});
  const boxes=await p.$$('.lgc');assert.equal(boxes.length,2);
  await p.locator('label',{hasText:'<img'}).locator('input').uncheck();
  await p.click('#lgok');await p.waitForSelector('#notice:not([hidden])');
  assert.equal((await counts(p)).sessions,3);
  await load(p);assert.equal(await p.$('#lgok'),null);
  await tab(p,'profile');await p.click('#lgok');await p.waitForSelector('#notice:not([hidden])');
  assert.equal((await counts(p)).sessions,4);
  assert.equal(await p.evaluate(()=>window.PWN),undefined);
});

test('damaged old data and settings no longer blank the app',async t=>{
  const p=await open(t,{ls:{sm_u:'{bad',sm_d_abdo:'{"totalMin',sm_lu:'abdo',sm_settings:'{oops'}});
  await tab(p,'profile');
  assert.match(await p.textContent('#bklegacy'),/sm_d_abdo/);
  const d=await dump(p);assert.equal(d.sm_d_abdo,'{"totalMin');assert.equal(d.sm_settings_damaged,'{oops');
  assert.deepEqual(p.errors,[]);
});

const pick=async(p,page,sel,min)=>{await tab(p,page);for(const x of sel)await p.click(x);await p.fill('#cmin',String(min));};
const last=p=>p.evaluate(()=>SMStore.data.sessions.at(-1));
const saved=(p,n)=>p.waitForFunction(n=>SMStore.data.sessions.length===n,n);
const info=p=>p.evaluate(()=>engine.info());

test('a guided session lasts its full length, shows every line and is saved once',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'meditate',['[data-guided=scan]','[data-mood="2"]'],10);await p.click('#xstart');
  const seen=new Set();
  for(let i=0;i<59;i++){seen.add(await p.textContent('#stext'));await p.clock.runFor(10000);}
  assert.equal((await info(p)).remaining,10);assert.equal((await counts(p)).sessions,0);
  await p.clock.runFor(10000);await saved(p,1);
  assert.deepEqual([...seen],await p.evaluate(()=>GUIDED.find(g=>g.id==='scan').lines));
  await p.click('[data-after="5"]');await p.waitForFunction(()=>SMStore.data.sessions[0].moodAfter===5);
  const s=await last(p);assert.deepEqual([s.activeSeconds,s.completed,s.moodBefore],[600,true,2]);
  await p.clock.runFor(60000);assert.equal((await counts(p)).sessions,1);assert.deepEqual(p.errors,[]);
});

test('pause stops the count, resume continues, early stop is not a completed session',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'meditate',[],5);await p.click('#xstart');await p.clock.runFor(90000);
  await p.click('#spause');await p.clock.runFor(120000);assert.equal((await info(p)).remaining,210);
  await p.click('#spause');await p.clock.runFor(30000);await p.click('#sstopx');await saved(p,1);
  const s=await last(p);assert.deepEqual([s.activeSeconds,s.completed],[120,false]);
  await tab(p,'progress');assert.match(await p.textContent('#root'),/لم تكتمل/);
  assert.equal(await p.evaluate(()=>localStorage.getItem('sm_active')),null);
});

test('stopping within a minute saves nothing',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'meditate',[],5);await p.click('#xstart');await p.clock.runFor(20000);await p.click('#sstopx');
  assert.match(await p.textContent('#root'),/أقل من دقيقة/);assert.equal((await counts(p)).sessions,0);
});

test('leaving the page pauses the session, and a second one cannot start',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'breathe',['[data-breath=basic]'],2);await p.click('#xstart');await p.clock.runFor(10000);
  await tab(p,'meditate');await p.clock.runFor(60000);
  assert.equal((await info(p)).status,'paused');assert.equal(await p.isVisible('#sbar'),true);
  await p.click('#xstart');assert.match(await p.textContent('#notice'),/لم تنتهِ/);
  await p.click('#sbargo');await p.click('#spause');await p.clock.runFor(1000);
  assert.equal((await info(p)).status,'running');assert.ok((await info(p)).remaining>=105);
  assert.deepEqual(p.errors,[]);
});

test('pause, resume and end also work on the real clock',async t=>{
  const p=await open(t);
  await pick(p,'breathe',['[data-breath=basic]'],2);await p.click('#xstart');await p.waitForTimeout(1200);
  await p.click('#spause');const ms=(await info(p)).ms;assert.ok(ms>1000&&ms<3000);
  await p.waitForTimeout(600);assert.equal((await info(p)).ms,ms);
  await p.click('#spause');await p.waitForTimeout(500);await tab(p,'home');
  assert.ok((await info(p)).ms>ms);await p.click('#sbarend');
  assert.equal(await info(p),null);assert.equal(await p.isVisible('#sbar'),false);assert.deepEqual(p.errors,[]);
});

test('switching to another app pauses the session',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'breathe',['[data-breath=natural]'],5);await p.click('#xstart');await p.clock.runFor(5000);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal((await info(p)).status,'paused');assert.match(await p.textContent('#sstate'),/غادرت/);
});

test('a session cut off by closing the app is recovered once, as unfinished',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'meditate',['[data-mt=mandala]'],5);await p.click('#xstart');await p.clock.runFor(95000);
  await load(p);await saved(p,1);
  const s=await last(p);assert.deepEqual([s.type,s.completed],['mandala',false]);assert.ok(s.activeSeconds>=90&&s.activeSeconds<=95);
  await load(p);assert.equal((await counts(p)).sessions,1);
});

test('breathing follows its phases, keeps the ball size in a hold and ends on a full round',async t=>{
  const p=await open(t,{clock:true});
  await pick(p,'breathe',['[data-breath=wh]'],1);await p.click('#xstart');await p.click('#cok');
  const got=[];for(const ms of[500,2000,2000,4000]){await p.clock.runFor(ms);got.push(await p.evaluate(()=>[document.getElementById('stext').textContent,document.getElementById('sorb').style.transform]));}
  assert.deepEqual(got,[['استنشق','scale(1.22)'],['أخرج','scale(1)'],['توقف','scale(1)'],['استنشق','scale(1.22)']]);
  await p.clock.runFor(60000);await saved(p,1);const s=await last(p);
  assert.equal(s.activeSeconds%8,0);assert.equal(s.completed,true);
});

test('precautions come first: every time for the strongest one, once for the others',async t=>{
  const p=await open(t,{clock:true});
  await tab(p,'breathe');await p.click('[data-breath="478"]');await p.click('#xstart');
  assert.match(await p.textContent('#root'),/القيادة/);assert.equal(await info(p),null);
  await p.click('#cok');await p.click('#sstopx');
  await tab(p,'breathe');await p.click('#xstart');assert.equal((await info(p)).status,'running');await p.click('#sstopx');
  for(let i=0;i<2;i++){await tab(p,'breathe');await p.click('[data-breath=wh]');await p.click('#xstart');assert.equal(await info(p),null);await p.click('#cok');await p.click('#sstopx');}
});

test('all four meditation kinds run to the end without errors',async t=>{
  const p=await open(t,{clock:true});let n=0;
  for(const sel of[['[data-mt=mandala]'],['[data-mt=body]'],['[data-mt=visual]','[data-sc=cosmos]'],['[data-mt=guided]']]){
    await pick(p,'meditate',sel,1);await p.click('#xstart');await p.clock.runFor(30000);
    if(sel[0].includes('body'))assert.ok(await p.$('.bhl.lit'));
    await p.clock.runFor(31000);await saved(p,++n);
  }
  assert.deepEqual(p.errors,[]);
});

test('muscle relaxation shows precautions once, then tenses 5 s and releases 17 s for 5 minutes',async t=>{
  const p=await open(t,{clock:true});await tab(p,'mind');await p.click('[data-calm=pmr]');
  assert.equal(await p.$('#cmin'),null);await p.click('#xstart');assert.match(await p.textContent('#root'),/مشكلة في الظهر/);assert.equal(await info(p),null);
  await p.click('#cok');const got=[];
  for(const ms of[11500,1000,5000,17000]){await p.clock.runFor(ms);got.push(await p.textContent('#stext'));}
  assert.match(got[0],/تنفس كالمعتاد/);assert.match(got[1],/اقبض/);assert.match(got[2],/^أرخِ يديك/);assert.match(got[3],/مرفقيك/);
  await p.clock.runFor(270000);await saved(p,1);const s=await last(p);assert.deepEqual([s.type,s.activeSeconds,s.completed],['pmr',300,true]);
  await tab(p,'meditate');await p.click('#xstart');assert.equal((await info(p)).status,'running');assert.deepEqual(p.errors,[]);
});

test('every guided session shows its level, benefit and evidence, and pre-sleep stays silent',async t=>{
  const p=await open(t,{clock:true});await tab(p,'meditate');
  const ids=await p.evaluate(()=>GUIDED.map(g=>g.id));assert.equal(ids.length,8);
  for(const id of ids){await p.click(`[data-guided=${id}]`);const x=await p.textContent('#root');assert.match(x,/المستوى/);assert.match(x,/قد يفيدك/);assert.match(x,/قوة الدليل/);}
  await p.evaluate(()=>{window.rang=0;chime=()=>{rang++;};});
  await pick(p,'meditate',['[data-guided=presleep]'],1);await p.click('#xstart');await p.clock.runFor(61000);await saved(p,1);assert.equal(await p.evaluate(()=>rang),0);
  await pick(p,'meditate',['[data-guided=focus]'],1);await p.click('#xstart');await p.clock.runFor(61000);await saved(p,2);assert.ok(await p.evaluate(()=>rang)>5);
});

const stored=(p,s)=>p.evaluate(s=>SMStore.data[s],s);
test('mood: a quick entry with details is saved, shown in the trend, edited and deleted',async t=>{
  const p=await open(t);await tab(p,'mind');await p.click('[data-quick="2"]');
  await p.click('[data-f=anxious]');await p.click('[data-s="3"]');await p.click('[data-t=work]');await p.fill('[data-k=note]','يوم <b>طويل</b>');
  await p.click('#msave');await p.waitForSelector('.rec');
  const m=(await stored(p,'moods'))[0];assert.deepEqual([m.mood,m.strength,m.feelings,m.triggers,m.note],[2,3,['anxious'],['work'],'يوم <b>طويل</b>']);
  assert.equal(await p.textContent('.rec .txt'),'يوم <b>طويل</b>');
  assert.match(await p.textContent('#mtrend'),/سجلت 1 من 7 يوماً، والمتوسط 2 من 5/);
  await p.click('.bar:last-child');assert.match(await p.textContent('#mbar'),/2 من 5/);
  await p.click('[data-range="30"]');assert.equal((await p.$$('.bar')).length,30);
  await p.click('[data-edit]');await p.click('[data-m="4"]');await p.click('#msave');await p.waitForFunction(()=>SMStore.data.moods[0].mood===4);
  await load(p);assert.equal((await stored(p,'moods')).length,1);assert.equal((await stored(p,'moods'))[0].mood,4);
  await tab(p,'mind');await p.click('[data-open=mood]');await p.click('[data-del]');assert.equal((await stored(p,'moods')).length,1);
  await p.click('[data-del]');await p.waitForFunction(()=>!SMStore.data.moods.length);
  await load(p);assert.equal((await counts(p)).moods,0);assert.deepEqual(p.errors,[]);
});

test('thought journal: a draft survives closing the app, saves both strengths and can be edited',async t=>{
  const p=await open(t);const openIt=async()=>{await tab(p,'mind');await p.click('[data-kind=thought]');};
  await openIt();await p.click('#esave');assert.match(await p.textContent('#notice'),/خانة واحدة/);assert.equal((await counts(p)).entries,0);
  await p.fill('[data-k=situation]','اجتماع');await p.fill('[data-k=thought]','سأخطئ');await p.locator('[data-r=before]').fill('80');
  await load(p);await openIt();assert.equal(await p.inputValue('[data-k=thought]'),'سأخطئ');assert.equal(await p.inputValue('[data-r=before]'),'80');
  await p.locator('[data-r=after]').fill('45');await p.click('#esave');await p.waitForSelector('.rec');
  const e=(await stored(p,'entries'))[0];assert.deepEqual([e.kind,e.before,e.after,e.fields.situation],['thought',80,45,'اجتماع']);
  assert.equal(await p.evaluate(()=>localStorage.getItem('sm_drafts')),null);assert.equal(await p.inputValue('[data-k=thought]'),'');
  await p.click('[data-edit]');await p.fill('[data-k=balanced]','قد أخطئ وأصحح');await p.click('#esave');
  await p.waitForFunction(()=>SMStore.data.entries[0].fields.balanced);assert.equal((await counts(p)).entries,1);
  assert.equal(await p.$('[data-r=before][value="80"]'),null);assert.deepEqual(p.errors,[]);
});

test('daily, feeling and worry pages save separately',async t=>{
  const p=await open(t);
  for(const[k,f]of[['daily','best'],['feel','need'],['worry','step']]){await tab(p,'mind');await p.click(`[data-kind=${k}]`);await p.fill(`[data-k=${f}]`,'نص '+k);await p.click('#esave');await p.waitForSelector('.rec');assert.equal((await p.$$('.rec')).length,1);}
  assert.deepEqual((await stored(p,'entries')).map(e=>e.kind),['daily','feel','worry']);
});

test('writing about self-harm shows help at once, records no flag, and sends nothing',async t=>{
  const p=await open(t);const sent=[];await tab(p,'mind');await p.click('[data-kind=feel]');p.on('request',r=>sent.push(r.url()));
  await p.fill('[data-k=now]','أفكر في إيذاء نفسي');await p.click('#esave');await p.waitForSelector('#support');
  assert.match(await p.textContent('#support'),/اتصل بشخص تثق به/);
  const e=(await stored(p,'entries'))[0];assert.deepEqual(Object.keys(e).sort(),['at','fields','id','kind','updatedAt']);assert.deepEqual(sent,[]);
  await p.click('#support button');assert.match(await p.textContent('#root'),/لا يراقبك أحد/);
});

test('activities: add, finish, rate, move an old one to today, without duplicates',async t=>{
  const p=await open(t);
  await p.evaluate(()=>SMStore.save('activities',{kind:'move',title:'مشي قديم',day:dayFrom(-3)}));
  await tab(p,'mind');await p.click('[data-open=activity]');await p.click('[data-move]');await p.waitForFunction(()=>SMStore.data.activities[0].day===dayFrom(0));
  await p.click('[data-ak=social]');await p.click('[data-idea]');await p.click('#asave');await p.waitForFunction(()=>SMStore.data.activities.length===2);
  await p.locator('.rec',{hasText:'مشي قديم'}).locator('[data-done]').click();await p.waitForSelector('[data-felt]');await p.click('[data-felt="4"]');
  await p.waitForFunction(()=>SMStore.data.activities[0].felt===4);assert.match(await p.textContent('#root'),/أنجزت خلال 7 أيام: 1/);
  await load(p);const a=await stored(p,'activities');assert.equal(a.length,2);assert.equal(a.filter(x=>x.done).length,1);assert.deepEqual(p.errors,[]);
});

test('an app that already has version 1 data gets the new stores and keeps its records',async t=>{
  const p=await open(t);await p.goto(base.replace('index.html','css/app.css'));
  await p.evaluate(()=>new Promise((ok,no)=>{const x=indexedDB.deleteDatabase('serenmind');x.onerror=no;x.onsuccess=()=>{const r=indexedDB.open('serenmind',1);
    r.onupgradeneeded=()=>['sessions','habitLogs','legacyProfiles','meta','snapshots'].forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));
    r.onsuccess=()=>{const x=r.result.transaction('sessions','readwrite');x.objectStore('sessions').put({id:'keep',type:'guided',endedAt:'2026-06-02T10:00:00.000Z',activeSeconds:300});x.oncomplete=()=>{r.result.close();ok();};};};}));
  await load(p);assert.deepEqual(await counts(p),{...NONE,sessions:1});await p.evaluate(()=>SMStore.save('moods',{mood:3}));assert.equal((await counts(p)).moods,1);
});

test('wellness records travel in a backup',async t=>{
  const a=await open(t);
  await a.evaluate(async()=>{await SMStore.save('moods',{mood:2,note:'س'});await SMStore.save('entries',{kind:'daily',fields:{best:'ص'}});await SMStore.save('activities',{kind:'rest',title:'ع',day:dayFrom(0)});});
  const f=await a.evaluate(()=>SMStore.exportBackup().then(JSON.stringify)),b=await open(t);
  await tab(b,'profile');await importFile(b,f);await b.click('#bkmerge');await b.waitForSelector('#notice:not([hidden])');
  assert.deepEqual(await counts(b),{...NONE,moods:1,entries:1,activities:1});assert.equal((await stored(b,'entries'))[0].fields.best,'ص');
});

test('help is one tap away on every page, also during a session',async t=>{
  const p=await open(t,{clock:true});
  for(const n of['home','breathe','sounds','sleep','progress','profile']){await tab(p,n);assert.equal(await p.isVisible('#helpbtn'),true);}
  await pick(p,'meditate',[],5);await p.click('#xstart');await p.click('#helpbtn');
  assert.match(await p.textContent('#root'),/لا يراقبك أحد/);assert.equal((await info(p)).status,'paused');
});

test('a fast drag reaches its level and coming back shows what is playing',async t=>{
  const p=await open(t);await tab(p,'sounds');
  await p.evaluate(async()=>{const s=document.querySelector('[data-tid=rain]');for(const v of[.02,.3,.8]){s.value=v;s.oninput();await new Promise(r=>setTimeout(r,60));}});
  await p.waitForTimeout(900);
  assert.ok(Math.abs(await p.evaluate(()=>TN.rain.gain.gain.value)-.8)<.01);
  await tab(p,'home');await tab(p,'sounds');assert.equal(await p.inputValue('[data-tid=rain]'),'0.8');
  await tab(p,'sleep');await p.click('#splay');await tab(p,'sounds');await p.click('#stopall');
  assert.deepEqual(await p.evaluate(()=>Object.keys(TN)),[]);
  await p.waitForFunction(()=>AC.state==='suspended');
});

test('stopping a sound fades it instead of cutting it',async t=>{
  const p=await open(t);
  const g=await p.evaluate(async()=>{playT('x','white',.8);await new Promise(r=>setTimeout(r,1500));const n=TN.x.gain.gain;stopT('x');await new Promise(r=>setTimeout(r,100));return n.value;});
  assert.ok(g>.25&&g<.78,'level after 0.1 s: '+g);
});

test('mixes: save what plays, play it back, delete with undo',async t=>{
  const p=await open(t);await tab(p,'sounds');await p.click('#mixsave');assert.match(await p.textContent('#notice'),/شغّل/);
  await p.evaluate(()=>{for(const[id,v]of[['rain',.6],['pink',.2]]){const s=document.querySelector(`[data-tid=${id}]`);s.value=v;s.oninput();}});
  await p.fill('#mixname','<i>مساء</i>');await p.click('#mixsave');await p.waitForFunction(()=>SMStore.data.mixes.length===1);
  await p.click('#stopall');await p.evaluate(()=>playT('wind','wind',.3));await p.click('[data-mix]');
  assert.deepEqual(await p.evaluate(()=>Object.fromEntries(Object.entries(TN).map(([k,t])=>[k,t.vol]))),{rain:.6,pink:.2});assert.equal(await p.inputValue('[data-tid=pink]'),'0.2');
  await p.click('[data-mixdel]');await p.waitForFunction(()=>!SMStore.data.mixes.length);await p.click('#notice .btn-o');await p.waitForSelector('[data-mix]');
  await load(p);assert.equal((await store(p,'mixes'))[0].name,'<i>مساء</i>');assert.deepEqual(p.errors,[]);
});

test('sleep log: a night is saved, corrected, deleted with undo, and impossible times are refused',async t=>{
  const p=await open(t);await tab(p,'sleep');
  await p.fill('#slbed','07:00');await p.fill('#slwake','07:00');await p.click('#slsave');assert.match(await p.textContent('#notice'),/راجع/);
  await p.fill('#slbed','23:30');await p.fill('#slawake','30');await p.click('[data-rest="4"]');await p.click('[data-sh=dim]');await p.click('#slsave');await p.waitForFunction(()=>SMStore.data.sleep.length===1);
  assert.match(await p.textContent('#sleeplog'),/سجلت 1 من 14 ليلة، والمتوسط حوالي 7 س/);
  await p.click('[data-sledit]');await p.fill('#slwake','08:00');await p.click('#slsave');await p.waitForFunction(()=>SMStore.data.sleep[0].wake==='08:00');
  assert.equal((await store(p,'sleep')).length,1);
  await p.click('[data-sldel]');await p.waitForFunction(()=>!SMStore.data.sleep.length);await p.click('#notice .btn-o');await p.waitForFunction(()=>SMStore.data.sleep.length===1);
  const n=(await store(p,'sleep'))[0];assert.deepEqual([n.bed,n.wake,n.awake,n.rested,n.habits],['23:30','08:00',30,4,['dim']]);assert.deepEqual(p.errors,[]);
});

test('the sleep timer fades and stops every sound, then restores the main level',async t=>{
  const p=await open(t);
  await p.evaluate(()=>{SLEEP_FADE=1;playT('rain','rain',.5);playT('sleep','ocean',.4);});
  await tab(p,'sleep');await p.evaluate(()=>setSleepTimer(3/60));
  await p.waitForTimeout(2600);assert.ok(await p.evaluate(()=>MG.gain.value)<.6);
  await p.waitForFunction(()=>!Object.keys(TN).length);await p.waitForTimeout(900);
  // Chromium updates a gain's reported value only while something plays through it.
  await p.evaluate(()=>playT('rain','rain',.5));await p.waitForTimeout(500);
  assert.ok(Math.abs(await p.evaluate(()=>MG.gain.value)-.7)<.02);
  await p.evaluate(()=>{playT('rain','rain',.5);setSleepTimer(15);});await p.click('#stcancel');
  assert.equal(await p.evaluate(()=>sleepEndsAt),0);assert.equal(await p.isVisible('#stcancel'),false);
});

test('no sideways scrolling, and main exercise controls are at least 44 px',async t=>{
  const p=await open(t);await p.setViewportSize({width:320,height:640});
  for(const n of['home','breathe','meditate','mind','more','sounds','sleep','progress','profile','help','session']){
    if(n==='session'){await tab(p,'breathe');await p.click('#xstart');}else if(n==='help')await p.click('#helpbtn');else await tab(p,n);
    const out=await p.evaluate(()=>[...document.querySelectorAll('.top *,.nav *,#root *,.foot *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.left<-1||b.right>321);}).map(e=>e.className||e.tagName));
    assert.deepEqual(out.filter(c=>c!=='orip'),[],n);
    if(n==='mind')for(const o of['[data-open=mood]','[data-kind=thought]','[data-open=activity]']){
      await tab(p,'mind');await p.click(o);
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#root *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.left<-1||b.right>321);}).map(e=>e.className||e.tagName)),[],o);
      assert.equal(await p.evaluate(()=>[...document.querySelectorAll('#root button:not(.bar)')].filter(e=>e.getBoundingClientRect().height<44).length),0,o);
    }
    assert.equal(await p.evaluate(()=>[...document.querySelectorAll('button:not(.bar),input[type=checkbox]:not(label *)')].filter(e=>e.offsetParent).filter(e=>e.getBoundingClientRect().height<44).length),0,n);
  }
});

test('habits belong to one day; goals survive a restart',async t=>{
  const p=await open(t,{clock:true});
  await tab(p,'progress');await p.check('[data-habit=morning]');await p.waitForFunction(()=>SMStore.data.habitLogs.length===1);
  await tab(p,'profile');await p.check('#gsl');await p.click('#savegoals');
  await load(p);await tab(p,'progress');assert.equal(await p.isChecked('[data-habit=morning]'),true);
  await p.clock.setFixedTime(new Date('2026-12-26T10:00:00'));
  await tab(p,'home');await tab(p,'progress');assert.equal(await p.isChecked('[data-habit=morning]'),false);
  await tab(p,'profile');assert.equal(await p.isChecked('#gsl'),true);
});

test('export downloads a file that restores into an empty app',async t=>{
  const a=await open(t,{ls:{sm_d_abdo:legacyUser(3)}});
  await tab(a,'profile');
  const [dl]=await Promise.all([a.waitForEvent('download'),a.click('#bkexp')]);
  assert.match(dl.suggestedFilename(),/^serenmind-backup-\d{4}-\d\d-\d\d\.json$/);
  const str=fs.readFileSync(await dl.path(),'utf8'),b=await open(t);
  await tab(b,'profile');await importFile(b,str);await b.click('#bkmerge');await b.waitForSelector('#notice:not([hidden])');
  assert.deepEqual(await counts(b),{...NONE,sessions:3,legacyProfiles:1});
  await importFile(b,str);await b.click('#bkmerge');
  await b.waitForFunction(()=>/أضفنا 0 سجل/.test(document.getElementById('notice').textContent));
  assert.equal((await counts(b)).sessions,3);
});

test('a damaged backup changes nothing',async t=>{
  const p=await open(t,{ls:{sm_d_abdo:legacyUser(2)}});
  await tab(p,'profile');await importFile(p,fileWith(4).replace('"activeSeconds":60','"activeSeconds":61'));
  await p.waitForFunction(()=>/تلف/.test(document.getElementById('bkpanel').textContent));
  assert.equal(await p.$('#bkmerge'),null);assert.equal((await counts(p)).sessions,2);
});

test('replace needs confirmation and can be undone after a restart',async t=>{
  const p=await open(t,{ls:{sm_d_abdo:legacyUser(2)}});
  await tab(p,'profile');await importFile(p,fileWith(4));await p.click('#bkrep');
  assert.equal((await counts(p)).sessions,2);
  await p.click('#bkok');await p.waitForFunction(()=>SMStore.data.sessions.length===4);
  assert.equal(await p.evaluate(()=>SMStore.data.settings.goals.focus),true);
  await load(p);assert.equal((await counts(p)).sessions,4);
  await tab(p,'profile');await p.click('#bkundo');await p.click('#bkok');
  await p.waitForFunction(()=>SMStore.data.sessions.length===2);
  assert.equal(await p.evaluate(()=>SMStore.data.settings.goals.stress),true);
});

test('a write that fails half way through a replace leaves the data as it was',async t=>{
  const p=await open(t,{ls:{sm_d_abdo:legacyUser(2)}});
  await p.evaluate(()=>{const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v){if(v.id==='f3')throw new DOMException('full','QuotaExceededError');return o.apply(this,arguments);};});
  await tab(p,'profile');await importFile(p,fileWith(5));await p.click('#bkrep');await p.click('#bkok');
  await p.waitForSelector('#notice.err');assert.match(await p.textContent('#notice'),/ممتلئة/);
  await load(p);assert.equal((await counts(p)).sessions,2);
  assert.equal(await p.evaluate(()=>SMStore.data.settings.goals.focus),false);
});

test('without IndexedDB the exercises work and the user is told',async t=>{
  const p=await open(t,{init:()=>{IDBFactory.prototype.open=()=>{throw new DOMException('no','SecurityError');};}});
  await p.waitForSelector('#notice.err');await tab(p,'breathe');await p.click('#xstart');
  assert.equal(await p.textContent('#spause'),'إيقاف مؤقت');
});

test('10,000 sessions load and render',async t=>{
  const p=await open(t);await tab(p,'profile');await importFile(p,fileWith(10000));await p.click('#bkmerge');
  await p.waitForFunction(()=>SMStore.data.sessions.length===10000,null,{timeout:20000});
  const t0=Date.now();await load(p);await p.waitForFunction(()=>SMStore.data.sessions.length===10000);
  t.diagnostic('reload with 10,000 sessions: '+(Date.now()-t0)+' ms');
});

const store=(p,n)=>p.evaluate(n=>JSON.parse(JSON.stringify(SMStore.data[n])),n);

test('home shows what was recorded today, and goals only when they are set',async t=>{
  const p=await open(t,{clock:true});
  assert.match(await p.textContent('.tiles'),/0دقيقة تأمل0دقيقة تنفس—المزاج0 من 2عادات/);
  assert.equal(await p.locator('.pbar').count(),0);
  await pick(p,'breathe',['[data-breath=basic]'],2);await p.click('#xstart');await p.clock.runFor(130000);await saved(p,1);await p.click('#eok');
  await p.check('[data-habit=evening]');await p.waitForFunction(()=>/1 من 2/.test(document.querySelector('.tiles').textContent));
  assert.match(await p.textContent('.tiles'),/0دقيقة تأمل2دقيقة تنفس/);assert.equal(await p.locator('.dot.on').count(),1);
  await tab(p,'progress');await p.click('[data-target="dailyMinutes:10"]');await p.waitForSelector('[data-target="dailyMinutes:10"].on');
  await load(p);assert.match(await p.textContent('#root'),/هدف اليوم: 2 من 10 دقيقة/);
  await p.click('[data-face="3"]');assert.equal(await p.getAttribute('[data-m="3"]','aria-pressed'),'true');assert.deepEqual(p.errors,[]);
});

test('own habits: add, tick, stop with undo, and the history stays',async t=>{
  const p=await open(t);await tab(p,'progress');
  await p.fill('#hname','مشي <b>قصير</b>');await p.selectOption('#hweek','3');await p.click('#hadd');await p.waitForFunction(()=>SMStore.data.habits.length===1);
  const id=(await store(p,'habits'))[0].id;
  assert.equal(await p.locator('#root .txt b').count(),0);
  await p.check(`[data-habit="${id}"]`);await p.waitForFunction(()=>SMStore.data.habitLogs[0]?.done.length===1);
  assert.match(await p.textContent(`[data-id="${id}"]`),/1 من 3/);
  await p.click('[data-stop]');await p.waitForFunction(()=>SMStore.data.habits[0].archived);
  assert.equal(await p.locator(`[data-habit="${id}"]`).count(),0);assert.deepEqual((await store(p,'habitLogs'))[0].done,[id]);
  await p.click('#notice .btn-o');await p.waitForSelector(`[data-habit="${id}"]:checked`);
  await p.fill('[data-routine=morning]','ماء\n\nتمدد');await p.click('#rsave');await p.waitForFunction(()=>SMStore.data.settings.routines.morning.length===2);
  await load(p);assert.deepEqual((await p.evaluate(()=>SMStore.data.settings.routines)).morning,['ماء','تمدد']);
});

test('a favourite is added, opens from home and is removed',async t=>{
  const p=await open(t);await tab(p,'meditate');await p.click('[data-mt=visual]');await p.click('[data-sc]:nth-child(2)');
  const sc=await p.evaluate(()=>PICK.scene);await p.click('#xfav');await p.waitForSelector('#xfav[aria-pressed=true]');
  await load(p);await p.click(`#root [data-to="v:${sc}"]`);assert.equal(await p.evaluate(()=>PAGE+PICK.tab+PICK.scene),'meditatevisual'+sc);
  await p.click('#xfav');await p.waitForSelector('#xfav[aria-pressed=false]');assert.deepEqual(await p.evaluate(()=>SMStore.data.settings.favorites),[]);
});

test('the back button returns to the page before, inside the wellness page too',async t=>{
  const p=await open(t);await tab(p,'mind');await p.click('[data-kind=daily]');await tab(p,'progress');
  await p.goBack();assert.equal(await p.evaluate(()=>PAGE),'more');
  await p.goBack();assert.equal(await p.locator('#esave').count(),1);
  await p.goBack();assert.equal(await p.locator('[data-quick]').count(),5);
  await p.goBack();assert.equal(await p.evaluate(()=>PAGE),'home');assert.deepEqual(p.errors,[]);
});

test('every suggestion button leads to a real page',async t=>{
  const p=await open(t);
  const bad=await p.evaluate(()=>{
    const targets=new Set(Object.values(MOOD_TIPS).map(x=>x[1]).concat(['help','calm:ground','mind:activity','b:basic','sleep','g:presleep','b:natural','mind:mood','mind:daily']));
    return [...targets].filter(x=>{go('more');openTarget(x);const a=x.split(':');return PAGE!==({b:'breathe',g:'meditate',calm:'meditate',m:'meditate'}[a[0]]||a[0])||a[1]&&a[0]!=='mind'&&a[0]!=='m'&&![PICK.breath,PICK.guided,PICK.calm].includes(a[1]);});
  });
  assert.deepEqual(bad,[]);assert.deepEqual(p.errors,[]);
});

test('a hostile backup shows as plain text and runs nothing',async t=>{
  const p=await open(t),x='"><img src=x onerror=window.PWN=1><script>window.PWN=1</script>',day=await p.evaluate(()=>dayFrom(0)),now=new Date().toISOString();
  const raw={settings:{favorites:[x,'g:'+x],routines:{morning:[x],evening:[x]}},
    sessions:[{id:x,type:'guided',title:x,endedAt:now,updatedAt:now,activeSeconds:90,completed:true}],habitLogs:[{id:day,done:[x]}],legacyProfiles:[],
    moods:[{id:x,at:now,mood:2,note:x,feelings:[x],triggers:[x]}],entries:[{id:x,at:now,kind:'daily',fields:{best:x}}],
    activities:[{id:x,title:x,kind:'enjoy',day,done:false,createdAt:now}],habits:[{id:x,name:x}],mixes:[{id:x,name:x,sounds:{rain:.5}}],sleep:[{id:day,bed:'23:00',wake:'07:00',note:x}]};
  await tab(p,'profile');await importFile(p,JSON.stringify(M.makeBackup(raw)));await p.click('#bkrep');await p.click('#bkok');await p.waitForFunction(()=>SMStore.data.sleep.length===1);
  for(const s of['moods','entries','activities','habits','mixes','sleep','sessions'])assert.equal((await store(p,s)).length,1,s);
  for(const v of['home','progress','sounds','sleep','mind:mood','mind:daily','mind:activity','profile']){
    await p.evaluate(v=>openTarget(v),v);
    assert.equal(await p.locator('#root img,#root script').count(),0,v);
    if(!['profile','home'].includes(v))assert.ok((await p.textContent('#root')).includes('<img'),v+' shows the text');
  }
  assert.equal(await p.evaluate(()=>window.PWN),undefined);assert.deepEqual(p.errors,[]);
});

test('the page may not run added code or send data out',async t=>{
  const p=await open(t);
  const r=await p.evaluate(async()=>{
    const blocked=[];document.addEventListener('securitypolicyviolation',e=>blocked.push(e.effectiveDirective));
    const s=document.createElement('script');s.textContent='window.PWN=1';document.body.append(s);
    const d=document.createElement('div');d.innerHTML='<img src="https://example.com/x.png">';document.body.append(d);
    const sent=await fetch('https://example.com/').then(()=>true,()=>false);
    await new Promise(r=>setTimeout(r,200));return {blocked,sent,pwn:window.PWN};
  });
  assert.equal(r.pwn,undefined);assert.equal(r.sent,false);
  for(const d of['script-src-elem','img-src','connect-src'])assert.ok(r.blocked.includes(d),d+' in '+r.blocked);
});

test('years of data: pages stay quick on a slow processor',async t=>{
  const p=await open(t);
  const day=86400000,at=i=>new Date(Date.now()-i*day/3).toISOString();
  const raw={settings:{},legacyProfiles:[],habits:[],mixes:[],
    sessions:Array.from({length:6000},(_,i)=>({id:'s'+i,type:i%2?'breathing':'guided',title:'جلسة',endedAt:at(i),updatedAt:at(i),activeSeconds:300,completed:true})),
    moods:Array.from({length:6000},(_,i)=>({id:'m'+i,at:at(i),mood:1+i%5,note:'ملاحظة '+i,feelings:['calm'],triggers:['work']})),
    entries:Array.from({length:2000},(_,i)=>({id:'e'+i,at:at(i),kind:'daily',fields:{best:'نص '.repeat(100)}})),activities:[],
    habitLogs:Array.from({length:2000},(_,i)=>({id:M.dayKey(new Date(Date.now()-i*day)),morning:true,done:[]})),
    sleep:Array.from({length:2000},(_,i)=>({id:M.dayKey(new Date(Date.now()-i*day)),bed:'23:00',wake:'07:00'}))};
  await tab(p,'profile');await importFile(p,JSON.stringify(M.makeBackup(raw)));await p.click('#bkmerge');await p.waitForFunction(()=>SMStore.data.moods.length===6000,null,{timeout:30000});
  const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  const ms=await p.evaluate(()=>Object.fromEntries(['home','progress','sleep','mind:mood','mind:daily'].map(v=>{const t=performance.now();openTarget(v);document.body.offsetHeight;return [v,Math.round(performance.now()-t)];})));
  t.diagnostic('ms at 4x slower: '+JSON.stringify(ms));
  for(const v in ms)assert.ok(ms[v]<700,v+' took '+ms[v]+' ms');
});

test('text is readable against its background and every control has a name',async t=>{
  const p=await open(t);const seen={};
  await p.evaluate(()=>Promise.all([SMStore.save('moods',{mood:2,feelings:['sad'],triggers:['work'],note:'x'}),SMStore.save('habits',{name:'مشي'}),SMStore.save('sleep',{id:dayFrom(0),bed:'23:00',wake:'07:00'}),SMStore.save('activities',{title:'x',kind:'enjoy',day:dayFrom(0),done:false})]));
  for(const v of['home','breathe','meditate','mind','mind:mood','mind:thought','mind:activity','more','sounds','sleep','progress','profile','help']){
    const bad=await p.evaluate(v=>{
      openTarget(v);document.getAnimations().forEach(a=>a.finish&&a.effect.getTiming().iterations!==Infinity&&a.finish());
      const rgb=s=>(s.match(/[\d.]+/g)||[0,0,0,0]).map(Number),lum=c=>{const f=c.map(x=>(x/=255)<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2];},out=[];
      const back=e=>{const l=[];for(;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);l.push(c);if(c.length<4||c[3]===1)break;}return l.reverse().reduce((b,c)=>b.map((x,i)=>x*(1-(c[3]??1))+c[i]*(c[3]??1)),[7,9,15]);};
      for(const e of document.querySelectorAll('.top *,.nav *,#root *,.foot *')){
        if(!e.getClientRects().length)continue;
        if([...e.childNodes].some(n=>n.nodeType===3&&/[\p{L}\p{N}]/u.test(n.data))){
          const a=lum(rgb(getComputedStyle(e).color).slice(0,3)),b=lum(back(e)),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),size=parseFloat(getComputedStyle(e).fontSize);
          if(k<4.5)out.push(e.className+' '+e.textContent.slice(0,20)+' '+k.toFixed(1));if(size<11)out.push('small '+size+' '+e.className);
        }
        if(/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&!(e.getAttribute('aria-label')||e.textContent.trim()||e.labels?.length&&e.labels[0].textContent.trim()))out.push('no name '+e.id);
      }
      return out;
    },v);
    if(bad.length)seen[v]=bad;
  }
  assert.deepEqual(seen,{});
});
