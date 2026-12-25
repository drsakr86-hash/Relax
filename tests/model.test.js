'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../js/model.js');

const iso='2026-06-02T10:00:00.000Z';
const ses=(id,o)=>M.CLEANERS.sessions({id,type:'guided',endedAt:iso,updatedAt:iso,activeSeconds:300,...o});
const backup=d=>JSON.stringify(M.makeBackup({settings:{},sessions:[],habitLogs:[],legacyProfiles:[],...d}));
const local=(y,m,d,h=12)=>new Date(y,m-1,d,h).toISOString();

test('sessions: real time is required and unknown fields are dropped',()=>{
  const s=ses('a',{activeSeconds:40.4,moodBefore:'4',moodAfter:9,evil:'<img>'});
  assert.equal(s.activeSeconds,40);assert.equal(s.moodBefore,4);assert.equal(s.moodAfter,null);assert.ok(!('evil' in s));
  for(const bad of [{activeSeconds:-1},{activeSeconds:NaN},{activeSeconds:'5'},{activeSeconds:1e9},{endedAt:'x'},{type:'other'}])
    assert.equal(ses('a',bad),null,JSON.stringify(bad));
  assert.equal(M.CLEANERS.sessions(null),null);
});

test('habit days must be real calendar days',()=>{
  assert.ok(M.CLEANERS.habitLogs({id:'2026-02-28',morning:true}));
  assert.equal(M.CLEANERS.habitLogs({id:'2026-02-30'}),null);
});

test('legacy: both generations are read, junk is counted, passwords never leave',()=>{
  const v2=JSON.stringify({totalMinutes:15,sessionsCount:3,streak:2,lastDate:'Tue Jun 02 2026',
    moodHistory:[{date:iso,before:3,after:5,minutes:10},{date:iso,before:3,after:4,minutes:5},{date:'bad',minutes:5}],goals:{sleep:true}});
  const v1=JSON.stringify({totalMinutes:5,sessionsCount:1,moodHistory:[{date:iso,before:'2',after:'تمام',minutes:5}]});
  const src={sm_u:JSON.stringify({abdo:{pw:'topsecret',at:iso}}),sm_d_abdo:v2,meditate_users:'{"abdo":{"password":"topsecret"}}',
    userdata_abdo:v1,userdata_other:'{"x":1}',sm_d_broken:'{"a'};
  const before=JSON.stringify(src),r=M.readLegacy(src);
  assert.equal(JSON.stringify(src),before);
  assert.deepEqual(r.profiles.map(p=>[p.profile.id,p.sessions.length,p.rejected,p.profile.totalMinutes]),
    [['legacy:v2:abdo',2,1,15],['legacy:v1:abdo',1,0,5]]);
  assert.equal(r.profiles[0].profile.createdAt,iso);assert.equal(r.profiles[0].profile.rawText,v2);
  assert.equal(r.profiles[0].goals.sleep,true);
  assert.deepEqual([r.profiles[1].sessions[0].moodBefore,r.profiles[1].sessions[0].moodAfter],[2,null]);
  assert.equal(r.profiles[0].sessions[0].activeSeconds,null);
  assert.ok(!JSON.stringify(r).includes('topsecret'));
  assert.deepEqual(r.problems.map(p=>p.key+':'+p.reason).sort(),['sm_d_broken:json','userdata_other:shape']);
});

test('legacy: names like constructor and damaged user lists do not break parsing',()=>{
  const r=M.readLegacy({sm_u:'{bad',sm_d_constructor:'{"moodHistory":[]}'});
  assert.equal(r.profiles.length,1);assert.equal(r.profiles[0].profile.createdAt,null);
});

test('backup: round trip keeps every record',()=>{
  const d={sessions:[ses('a'),ses('b',{title:'نوم'})],habitLogs:[M.CLEANERS.habitLogs({id:'2026-06-02',morning:true,updatedAt:iso})]};
  const r=M.parseBackup(backup(d));
  assert.ok(r.ok);assert.deepEqual(r.backup.data.sessions,d.sessions);assert.deepEqual(r.backup.data.habitLogs,d.habitLogs);
});

test('backup: damaged, foreign, newer and invalid files are refused',()=>{
  const good=backup({sessions:[ses('a')]}),f=JSON.parse(good);
  const code=s=>M.parseBackup(typeof s==='string'?s:JSON.stringify(s)).code;
  assert.equal(code(good.slice(0,-20)),'json');
  assert.equal(code(good.replace('"activeSeconds":300','"activeSeconds":900')),'corrupt');
  assert.equal(code('[]'),'not_backup');assert.equal(code('null'),'not_backup');
  assert.equal(code({...f,schemaVersion:99}),'newer');
  assert.equal(code({...f,counts:{sessions:2,habitLogs:0,legacyProfiles:0}}),'shape');
  const resign=data=>({...f,data,counts:M.countsOf(data),checksum:M.crc32(JSON.stringify(data))});
  assert.equal(code(resign({...f.data,sessions:[{id:'z'}]})),'record');
  assert.equal(code(resign({...f.data,sessions:[ses('a'),ses('a')]})),'record');
});

test('crc32 matches the standard check value',()=>assert.equal(M.crc32('123456789'),'cbf43926'));

test('merge: adds new, takes newer, keeps newer local copy',()=>{
  const later='2026-07-01T00:00:00.000Z',none={habitLogs:[],legacyProfiles:[]};
  const p=M.planMerge({...none,sessions:[ses('same'),ses('old'),ses('mine',{updatedAt:later})]},
    {...none,sessions:[ses('same'),ses('old',{moodAfter:5,updatedAt:later}),ses('mine',{moodAfter:1}),ses('new')]}).sessions;
  assert.deepEqual([p.add.map(r=>r.id),p.update.map(r=>r.id),p.same,p.kept],[['new'],['old'],1,1]);
});

test('stats: an unfinished session adds its time but no session and no streak day',()=>{
  const now=new Date(2026,5,10,9);
  const s=M.stats({legacyProfiles:[],sessions:[ses('1',{completed:false,activeSeconds:90,endedAt:now.toISOString()})]},now);
  assert.deepEqual([s.activeSeconds,s.sessions,s.streak],[90,0,0]);
});

test('settings: unknown keys and wrong types fall back to defaults',()=>{
  const s=M.cleanSettings({cues:{chime:false,voice:'yes',x:1},cautionsRead:{'478':true},goals:null});
  assert.deepEqual(s.cues,{chime:false,vibrate:true,voice:false});assert.deepEqual(s.cautionsRead,{box:false,'478':true});
});

test('stats: legacy minutes stay separate and streak ends after a missed day',()=>{
  const now=new Date(2026,5,10,9);
  const data={legacyProfiles:[{totalMinutes:100,sessionsCount:9}],sessions:[
    ses('1',{endedAt:local(2026,6,7)}),ses('2',{endedAt:local(2026,6,8)}),ses('3',{endedAt:local(2026,6,9)}),
    M.CLEANERS.sessions({id:'l',type:'guided',legacy:true,endedAt:local(2026,6,6),declaredMinutes:10})]};
  const s=M.stats(data,now);
  assert.deepEqual([s.activeSeconds,s.sessions,s.legacyMinutes,s.legacySessions,s.streak,s.todaySeconds],[900,3,100,9,4,0]);
  assert.equal(M.stats(data,new Date(2026,5,11,9)).streak,0);
});
