'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const M=require('../js/model.js');
const ROOT=path.join(__dirname,'..'),TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const iso='2026-06-02T10:00:00.000Z';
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

async function open(t,{ls={},clock=false,init}={}){
  const ctx=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,acceptDownloads:true});
  t.after(()=>ctx.close());
  await ctx.route('**/*',r=>r.request().url().startsWith('http://localhost')?r.continue():r.abort());
  const p=await ctx.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));p.setDefaultTimeout(8000);
  // Seed localStorage on the same origin before the app runs for the first time.
  await p.goto(base.replace('index.html','css/app.css'));
  await p.evaluate(l=>{for(const k in l)localStorage.setItem(k,l[k]);},ls);
  if(init)await p.addInitScript(init);
  if(clock){await p.clock.install({time:new Date('2026-12-25T10:00:00')});await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;});}
  await load(p);return p;
}
async function load(p){await p.goto(base);await p.waitForSelector('#root .card');}
const tab=(p,n)=>p.click(`[data-p=${n}]`);
const counts=p=>p.evaluate(()=>SMStore.exportBackup().then(b=>b.counts));
const dump=p=>p.evaluate(()=>({...localStorage}));
const importFile=(p,s)=>p.setInputFiles('#bkfile',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(s)});
const fileWith=n=>JSON.stringify(M.makeBackup({settings:{goals:{focus:true}},habitLogs:[],legacyProfiles:[],
  sessions:Array.from({length:n},(_,i)=>M.CLEANERS.sessions({id:'f'+i,type:'guided',endedAt:iso,updatedAt:iso,activeSeconds:60}))}));

test('first start is empty, needs no account and has no errors',async t=>{
  const p=await open(t);
  for(const n of['home','breathe','meditate','sounds','sleep','progress','profile'])await tab(p,n);
  assert.deepEqual(p.errors,[]);assert.equal(await p.$('input[type=password]'),null);
  assert.deepEqual(await counts(p),{sessions:0,habitLogs:0,legacyProfiles:0});
});

test('one old profile moves by itself, once, and old keys are untouched',async t=>{
  const ls={sm_u:`{"abdo":{"pw":"topsecret","at":"${iso}"}}`,sm_lu:'abdo',sm_d_abdo:legacyUser(3),meditate_users:'{"abdo":{"password":"topsecret"}}',userdata_abdo:legacyUser(2)};
  const p=await open(t,{ls});
  await p.waitForSelector('#notice:not([hidden])');
  assert.match(await p.textContent('#notice'),/عدد الجلسات: 5\./);
  assert.match(await p.textContent('#root'),/50 دقيقة معلنة في 5 جلسة/);
  await load(p);await load(p);
  assert.deepEqual(await counts(p),{sessions:5,habitLogs:0,legacyProfiles:2});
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
  for(const n of['home','breathe','meditate','sounds','sleep','progress','profile','help','session']){
    if(n==='session'){await tab(p,'breathe');await p.click('#xstart');}else if(n==='help')await p.click('#helpbtn');else await tab(p,n);
    const out=await p.evaluate(()=>[...document.querySelectorAll('.nav *,#root *,.foot *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.left<-1||b.right>321);}).map(e=>e.className||e.tagName));
    assert.deepEqual(out.filter(c=>c!=='orip'),[],n);
    if(n==='breathe'||n==='session')assert.equal(await p.evaluate(()=>[...document.querySelectorAll('#root button')].filter(e=>e.getBoundingClientRect().height<44).length),0,n);
  }
});

test('habits belong to one day; goals survive a restart',async t=>{
  const p=await open(t,{clock:true});
  await tab(p,'progress');await p.check('#hm');await p.click('#savehab');await p.waitForFunction(()=>SMStore.data.habitLogs.length===1);
  await tab(p,'profile');await p.check('#gsl');await p.click('#savegoals');
  await load(p);await tab(p,'progress');assert.equal(await p.isChecked('#hm'),true);
  await p.clock.setFixedTime(new Date('2026-12-26T10:00:00'));
  await tab(p,'home');await tab(p,'progress');assert.equal(await p.isChecked('#hm'),false);
  await tab(p,'profile');assert.equal(await p.isChecked('#gsl'),true);
});

test('export downloads a file that restores into an empty app',async t=>{
  const a=await open(t,{ls:{sm_d_abdo:legacyUser(3)}});
  await tab(a,'profile');
  const [dl]=await Promise.all([a.waitForEvent('download'),a.click('#bkexp')]);
  assert.match(dl.suggestedFilename(),/^serenmind-backup-\d{4}-\d\d-\d\d\.json$/);
  const str=fs.readFileSync(await dl.path(),'utf8'),b=await open(t);
  await tab(b,'profile');await importFile(b,str);await b.click('#bkmerge');await b.waitForSelector('#notice:not([hidden])');
  assert.deepEqual(await counts(b),{sessions:3,habitLogs:0,legacyProfiles:1});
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
