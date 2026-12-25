'use strict';
// Installing, offline use and updates, against a copy of the app so that a "new version" can be published.
const test=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const SRC=path.join(__dirname,'..'),TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
let dir,server,browser,base,down=false;
test.before(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'sm-'));
  for(const f of['index.html','manifest.webmanifest','sw.js','css','fonts','icons','js','tools'])fs.cpSync(path.join(SRC,f),path.join(dir,'Relax',f),{recursive:true});
  server=http.createServer((q,r)=>{
    if(down){q.socket.destroy();return;}
    let f=path.join(dir,new URL(q.url,'http://x').pathname);if(f.endsWith(path.sep))f+='index.html';
    if(!fs.existsSync(f)){r.writeHead(404).end();return;}
    r.writeHead(200,{'content-type':TYPES[path.extname(f)],'cache-control':'max-age=600'}).end(fs.readFileSync(f));
  });
  await new Promise(r=>server.listen(0,r));base=`http://localhost:${server.address().port}/Relax/`;browser=await chromium.launch();
});
test.after(async()=>{await browser.close();server.close();fs.rmSync(dir,{recursive:true});});

test('sw.js lists every app file and carries the current version',()=>{execFileSync('node',[path.join(SRC,'tools/stamp.js'),'--check']);});
test('the manifest is valid for installing and its icons have the stated size',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(SRC,'manifest.webmanifest')));
  assert.deepEqual([m.lang,m.dir,m.display,m.start_url,m.scope],['ar','rtl','standalone','./','./']);
  for(const i of m.icons){const b=fs.readFileSync(path.join(SRC,i.src));assert.equal(b.readUInt32BE(16)+'x'+b.readUInt32BE(20),i.sizes);}
});
test('opens and saves without internet, then updates on request and keeps every record',async t=>{
  const ctx=await browser.newContext({viewport:{width:360,height:740}});t.after(()=>ctx.close());
  const p=await ctx.newPage(),outside=[],errors=[];p.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base);await p.waitForFunction(()=>navigator.serviceWorker.controller);
  down=true;
  await p.reload();await p.waitForSelector('#root .card');
  await p.evaluate(()=>SMStore.save('moods',{mood:4,strength:null,feelings:[],triggers:[],note:'دون إنترنت'}));
  await p.reload();await p.waitForSelector('#root .card');assert.equal(await p.evaluate(()=>SMStore.data.moods[0].note),'دون إنترنت');
  assert.deepEqual(await p.evaluate(()=>Promise.all(['400 16px Tajawal','700 16px Tajawal','16px Amiri'].map(f=>document.fonts.load(f,'سلام').then(l=>l.length)))),[1,1,1]);
  await p.evaluate(()=>{for(const id of SMNoise.KINDS)playT(id,id,.1);});
  assert.equal(await p.evaluate(()=>Object.keys(TN).length),10);
  down=false;
  // Another app on the same address must keep its cache.
  await p.evaluate(()=>caches.open('other-app'));
  fs.appendFileSync(path.join(dir,'Relax/js/app.js'),'\nwindow.NEW_VERSION=1;\n');execFileSync('node',[path.join(dir,'Relax/tools/stamp.js')]);
  await p.reload();await p.waitForSelector('#notice .btn-o');assert.equal(await p.evaluate(()=>window.NEW_VERSION),undefined,'the old version runs until the user agrees');
  await p.click('#notice .btn-o');await p.waitForFunction(()=>window.NEW_VERSION===1&&window.SMStore&&SMStore.data.moods.length===1);
  const keys=await p.evaluate(()=>caches.keys());assert.equal(keys.filter(k=>k.startsWith('serenmind-')).length,1);assert.ok(keys.includes('other-app'));
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
});
test('a half-delivered new version is not installed',async t=>{
  const ctx=await browser.newContext();t.after(()=>ctx.close());const p=await ctx.newPage();
  await p.goto(base);await p.waitForFunction(()=>navigator.serviceWorker.controller);
  fs.appendFileSync(path.join(dir,'Relax/js/app.js'),'\nwindow.BROKEN=1;\n');execFileSync('node',[path.join(dir,'Relax/tools/stamp.js')]);fs.rmSync(path.join(dir,'Relax/css/app.css'));
  await p.reload();await p.waitForTimeout(1500);
  assert.equal(await p.evaluate(()=>document.getElementById('notice').hidden),true);
  await p.reload();await p.waitForSelector('#root .card');assert.equal(await p.evaluate(()=>window.BROKEN),undefined);
});
