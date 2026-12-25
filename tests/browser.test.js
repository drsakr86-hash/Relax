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

test('a guided session is saved once with its real time',async t=>{
  const p=await open(t,{clock:true});
  await tab(p,'meditate');await p.selectOption('#gsel','1');await p.click('#gstart');
  await p.click('#gmcap .mbtn >> nth=1');await p.clock.runFor(41000);
  await p.waitForFunction(()=>SMStore.data.sessions.length===1);
  await p.locator('#gmcap .mbtn').nth(4).click();
  await p.waitForFunction(()=>SMStore.data.sessions[0].moodAfter===5);
  const s=await p.evaluate(()=>SMStore.data.sessions[0]);
  assert.equal(s.activeSeconds,40);assert.equal(s.moodBefore,2);
  // second run, stopped early: nothing is saved and no "after" question is offered
  await p.click('#gstart');assert.match(await p.textContent('#gmcap p'),/الآن/);
  await p.clock.runFor(2000);await p.click('#gstop');assert.equal(await p.isVisible('#gmcap'),false);
  await p.clock.runFor(60000);assert.equal((await counts(p)).sessions,1);
});

test('a session without mood answers, finished on another page, is still saved',async t=>{
  const p=await open(t,{clock:true});
  await tab(p,'meditate');await p.click('#gstart');await p.clock.runFor(1000);await tab(p,'home');await p.clock.runFor(41000);
  await p.waitForFunction(()=>SMStore.data.sessions.length===1);
  const s=await p.evaluate(()=>SMStore.data.sessions[0]);
  assert.deepEqual([s.moodBefore,s.moodAfter],[null,null]);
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
  await p.waitForSelector('#notice.err');await tab(p,'breathe');await p.click('#bstart');
  assert.equal(await p.textContent('#bstart'),'إيقاف');
});

test('10,000 sessions load and render',async t=>{
  const p=await open(t);await tab(p,'profile');await importFile(p,fileWith(10000));await p.click('#bkmerge');
  await p.waitForFunction(()=>SMStore.data.sessions.length===10000,null,{timeout:20000});
  const t0=Date.now();await load(p);await p.waitForFunction(()=>SMStore.data.sessions.length===10000);
  t.diagnostic('reload with 10,000 sessions: '+(Date.now()-t0)+' ms');
});
