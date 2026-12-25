'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../js/session.js');

// A clock where time moves only when told to. `late` delays every timer, as a busy phone does.
function rig(late=0){
  let now=1e12,q=null;
  const log=[],e=S.create({now:()=>now,setTimer:(f,ms)=>q={f,at:now+ms+late},clearTimer:()=>{q=null;}});
  const on={step:(s,ms,fresh)=>{if(fresh)log.push(s.key);},tick(){},pause:w=>log.push('pause:'+w),resume(){},end:r=>log.push(r)};
  return {e,log,on,jump:ms=>{now+=ms;},timers:()=>q?1:0,
    run(ms){const end=now+ms;while(q&&q.at<=end){now=Math.max(now,q.at);const f=q.f;q=null;f();}now=Math.max(now,end);}};
}
const end=log=>log.filter(x=>typeof x==='object');

test('late timers do not stretch a session',()=>{
  const r=rig(180);r.e.start(S.lines(['a','b','c'],300),300,r.on);
  r.run(299000);assert.equal(end(r.log).length,0);r.run(1500);
  assert.deepEqual(end(r.log).map(x=>[x.completed,x.activeSeconds]),[[true,300]]);assert.equal(r.timers(),0);
});

test('paused time is not counted and leaves no timer behind',()=>{
  const r=rig();r.e.start(S.lines(['a'],60),60,r.on);r.run(10500);r.e.pause();assert.equal(r.timers(),0);
  r.jump(3600000);r.e.resume();r.run(4000);r.e.stop();
  assert.deepEqual(end(r.log).map(x=>[x.completed,x.activeSeconds]),[[false,14.5]]);assert.equal(r.timers(),0);
});

test('time while the phone slept is not counted',()=>{
  const r=rig();r.e.start(S.lines(['a'],600),600,r.on);r.run(5000);r.jump(7200000);r.run(0);
  assert.ok(r.log.includes('pause:sleep'));assert.equal(r.e.info().ms,5000);
});

test('a clock set backwards does not reduce or break the count',()=>{
  const r=rig();r.e.start(S.lines(['a'],60),60,r.on);r.run(5000);r.jump(-3600000);r.e.pause();
  assert.equal(r.e.info().ms,5000);r.e.resume();r.run(2000);assert.equal(r.e.info().ms,7000);
});

test('only one session exists at a time, also when paused',()=>{
  const r=rig(),l=S.lines(['a'],60);
  assert.equal(r.e.start(l,60,r.on),true);assert.equal(r.e.start(l,60,r.on),false);r.e.pause();assert.equal(r.e.start(l,60,r.on),false);
  r.e.stop();assert.equal(r.e.stop(),false);assert.equal(r.e.pause(),false);assert.equal(r.e.resume(),false);
  assert.equal(end(r.log).length,1);assert.equal(r.e.start(l,60,r.on),true);
});

test('breathing phases change on time, in order, for whole rounds',()=>{
  const box=[{d:4},{d:4},{d:4},{d:4}],secs=S.wholeRounds(box,60);assert.equal(secs,64);
  const r=rig();r.e.start(S.phases(box),secs,r.on);r.run(15999);assert.deepEqual(r.log,[0,1,2,3]);r.run(1);assert.equal(r.log.at(-1),4);
  r.run(60000);assert.deepEqual(r.log.slice(0,16),[...Array(16).keys()]);assert.equal(end(r.log)[0].activeSeconds,64);
  assert.equal(S.wholeRounds([{d:19}],5),19);
});
