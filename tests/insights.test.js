'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../js/insights.js'),M=require('../js/model.js');
const NOON=new Date(2026,11,25,12),at=(back,h=9)=>new Date(2026,11,25-back,h).toISOString(),day=back=>M.dayKey(new Date(2026,11,25-back,9));
const mood=(back,m,extra={})=>({id:'m'+back+m,at:at(back),mood:m,strength:null,feelings:[],triggers:[],note:'',...extra});
const data=(x={})=>({sessions:[],moods:[],entries:[],activities:[],habits:[],habitLogs:[],sleep:[],...x});
const ids=(d,now=NOON)=>I.suggest(data(d),now).map(s=>s.id);

test('with no data it only offers a mood entry and a question',()=>{
  assert.deepEqual(ids({}),['mood','question']);
});
test('each suggestion follows from its own records',()=>{
  assert.equal(ids({moods:[mood(0,3,{feelings:['anxious'],strength:3})]})[0],'ground');
  assert.equal(ids({moods:[mood(0,2,{feelings:['sad']})]})[0],'gentle');
  assert.equal(ids({moods:[mood(0,4,{feelings:['stressed'],strength:1})]})[0],'breathe');
  assert.ok(!ids({moods:[mood(1,1,{feelings:['anxious'],strength:3})]}).includes('ground'),'yesterday does not count as today');
  assert.ok(ids({moods:[0,1,2].map(b=>mood(b,4,{triggers:['sleep']}))}).includes('sleep'));
  assert.ok(!ids({moods:[0,1].map(b=>mood(b,4,{triggers:['sleep']}))}).includes('sleep'));
  assert.ok(ids({activities:[{id:'a',title:'مشي',done:false,day:day(0)}]}).includes('activity'));
  assert.ok(ids({activities:[8,9,10].map(b=>({id:'a'+b,title:'x',done:true,day:day(b)}))}).includes('smaller'));
  assert.ok(ids({},new Date(2026,11,25,22)).includes('night'));
});
test('ten hard days in two weeks gently suggest a professional, nine do not',()=>{
  const hard=n=>({moods:Array.from({length:n},(_,b)=>mood(b,2))});
  assert.equal(ids(hard(10))[0],'talk');assert.ok(!ids(hard(9)).includes('talk'));
  assert.match(I.suggest(data(hard(10)),NOON)[0].text,/لا يعني هذا تشخيصاً/);
});
test('never more than three, always with a reason, never a breath hold',()=>{
  const d=data({moods:Array.from({length:14},(_,b)=>mood(b,1,{feelings:['anxious'],strength:3,triggers:['sleep']})),activities:[{id:'a',title:'x',done:false,day:day(0)}]});
  for(let h=0;h<24;h++){const l=I.suggest(d,new Date(2026,11,25,h));assert.ok(l.length<=3);l.forEach(s=>assert.ok(s.because&&s.text&&!/box|478|wh/.test(s.action.go)));}
});
test('the weekly summary counts only its own seven days',()=>{
  const s=(b,sec)=>M.CLEANERS.sessions({id:'s'+b,type:'guided',endedAt:at(b),updatedAt:at(b),activeSeconds:sec,completed:true});
  const p=M.period(data({sessions:[s(0,300),s(6,300),s(7,900)]}),7,NOON);
  assert.deepEqual([p.seconds,p.sessions,p.activeDays],[600,2,2]);
  assert.match(I.weekly(data({sessions:[s(0,300),s(6,300),s(7,900)]}),NOON)[0],/10 دقيقة، وعدد الجلسات المكتملة 2، أقل/);
  assert.deepEqual(I.weekly(data(),NOON),[]);
});
test('sleep length crosses midnight and impossible nights are refused',()=>{
  const n=x=>M.CLEANERS.sleep({id:'2026-12-25',bed:'23:30',wake:'07:00',awake:30,...x});
  assert.equal(M.sleepMinutes(n({})),420);assert.equal(n({wake:'23:30'}),null);assert.equal(n({bed:'25:00'}),null);assert.equal(n({awake:600}),null);
  assert.equal(M.sleepMinutes(n({bed:'01:00',wake:'08:00',awake:0})),420);
});
