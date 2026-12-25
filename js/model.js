/* SerenMind data model: pure functions, no DOM and no storage.
   Loaded as a classic script in the browser (window.SMModel) and by Node tests. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory();
  else root.SMModel=factory();
})(typeof self!=='undefined'?self:this,function(){
  'use strict';

  var SCHEMA_VERSION=1;           // version of the record shapes and of the backup file
  var SESSION_TYPES=['guided','breathing','mandala','bodyscan','visual'];
  var MAX_SESSION_SECONDS=24*3600;
  var MAX_RECORDS=200000;

  function isObj(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
  function isoOrNull(v){
    if(typeof v!=='string'&&typeof v!=='number')return null;
    var d=new Date(v);
    return isNaN(d.getTime())?null:d.toISOString();
  }
  function text(v,max){return typeof v==='string'?v.slice(0,max):'';}
  function finite(v,min,max){return typeof v==='number'&&isFinite(v)&&v>=min&&v<=max;}
  function moodOrNull(v){
    if(v===null||v===undefined||v==='')return null;
    var n=Number(v);
    return Number.isInteger(n)&&n>=1&&n<=5?n:null;
  }
  // Local calendar day, so "today" follows the phone's clock and not UTC.
  function dayKey(d){
    d=d instanceof Date?d:new Date(d);
    var m=d.getMonth()+1,n=d.getDate();
    return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(n<10?'0':'')+n;
  }
  function isDayKey(v){
    if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
    var p=v.split('-').map(Number),d=new Date(p[0],p[1]-1,p[2]);
    return dayKey(d)===v;
  }

  /* ── Record validators: return a clean copy with known fields only, or null ── */
  function cleanSession(r){
    if(!isObj(r)||typeof r.id!=='string'||!r.id||r.id.length>300)return null;
    var ended=isoOrNull(r.endedAt);
    if(!ended||SESSION_TYPES.indexOf(r.type)<0)return null;
    var out={id:r.id,type:r.type,endedAt:ended,updatedAt:isoOrNull(r.updatedAt)||ended,
      completed:r.completed!==false,moodBefore:moodOrNull(r.moodBefore),moodAfter:moodOrNull(r.moodAfter)};
    if(r.legacy===true){
      // The old app stored the advertised length, never the real one.
      if(!finite(r.declaredMinutes,0,MAX_SESSION_SECONDS/60))return null;
      out.legacy=true;out.declaredMinutes=r.declaredMinutes;out.activeSeconds=null;
      out.profileId=text(r.profileId,300);
    }else{
      if(!finite(r.activeSeconds,0,MAX_SESSION_SECONDS))return null;
      out.legacy=false;out.activeSeconds=Math.round(r.activeSeconds);
      out.startedAt=isoOrNull(r.startedAt);
      out.title=text(r.title,200);
    }
    return out;
  }
  function cleanHabitLog(r){
    if(!isObj(r)||!isDayKey(r.id))return null;
    return {id:r.id,morning:r.morning===true,evening:r.evening===true,
      updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
  }
  function cleanLegacyProfile(r){
    if(!isObj(r)||typeof r.id!=='string'||!r.id||r.id.length>300)return null;
    function count(v){return finite(v,0,1e9)?v:0;}
    return {id:r.id,storageKey:text(r.storageKey,300),username:text(r.username,300),
      createdAt:isoOrNull(r.createdAt),totalMinutes:count(r.totalMinutes),
      sessionsCount:count(r.sessionsCount),streak:count(r.streak),
      lastDate:typeof r.lastDate==='string'?text(r.lastDate,60):null,
      rawText:typeof r.rawText==='string'?r.rawText:'',
      updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
  }
  function defaultSettings(){
    return {schemaVersion:SCHEMA_VERSION,goals:{stress:false,sleep:false,focus:false},
      cues:{chime:true,vibrate:true,voice:false},cautionsRead:{box:false,'478':false}};
  }
  function cleanSettings(r){
    var out=defaultSettings();
    if(isObj(r))['goals','cues','cautionsRead'].forEach(function(g){
      if(isObj(r[g]))Object.keys(out[g]).forEach(function(k){if(typeof r[g][k]==='boolean')out[g][k]=r[g][k];});
    });
    return out;
  }
  // Every IndexedDB store that holds user data. A new store is added here and in store.js upgrades.
  var CLEANERS={sessions:cleanSession,habitLogs:cleanHabitLog,legacyProfiles:cleanLegacyProfile};

  /* ── Legacy localStorage formats ── */
  var LEGACY=[
    {gen:'v2',prefix:'sm_d_',users:'sm_u',createdField:'at'},
    {gen:'v1',prefix:'userdata_',users:'meditate_users',createdField:'createdAt'}
  ];
  // entries: plain object of localStorage keys to raw strings. Never mutates or removes anything.
  // Passwords stay where they are and are never returned.
  function readLegacy(entries){
    var profiles=[],problems=[];
    LEGACY.forEach(function(fmt){
      var users={};
      if(Object.prototype.hasOwnProperty.call(entries,fmt.users)){
        try{var u=JSON.parse(entries[fmt.users]);if(isObj(u))users=u;else problems.push({key:fmt.users,reason:'shape'});}
        catch(e){problems.push({key:fmt.users,reason:'json'});}
      }
      Object.keys(entries).sort().forEach(function(key){
        if(key.indexOf(fmt.prefix)!==0||key.length===fmt.prefix.length)return;
        var raw=entries[key],d;
        try{d=JSON.parse(raw);}catch(e){problems.push({key:key,reason:'json'});return;}
        // Other pages on the same github.io origin share localStorage, so the shape must match.
        if(!isObj(d)||!Array.isArray(d.moodHistory)){problems.push({key:key,reason:'shape'});return;}
        var username=key.slice(fmt.prefix.length),pid='legacy:'+fmt.gen+':'+username;
        var info=Object.prototype.hasOwnProperty.call(users,username)&&isObj(users[username])?users[username]:{};
        var sessions=[],rejected=0,now=new Date().toISOString();
        d.moodHistory.forEach(function(m,i){
          var s=isObj(m)?cleanSession({id:pid+':'+i,type:'guided',legacy:true,endedAt:m.date,updatedAt:m.date,
            declaredMinutes:m.minutes===null||m.minutes===''?NaN:Number(m.minutes),
            moodBefore:m.before,moodAfter:m.after,profileId:pid}):null;
          if(s)sessions.push(s);else rejected++;
        });
        profiles.push({
          profile:cleanLegacyProfile({id:pid,storageKey:key,username:username,createdAt:info[fmt.createdField],
            totalMinutes:Number(d.totalMinutes),sessionsCount:Number(d.sessionsCount),streak:Number(d.streak),
            lastDate:d.lastDate||d.lastSessionDate||null,rawText:raw,updatedAt:now}),
          goals:cleanSettings({goals:d.goals}).goals,
          sessions:sessions,rejected:rejected,signature:crc32(raw)
        });
      });
    });
    return {profiles:profiles,problems:problems};
  }

  /* ── Checksums and backup files ── */
  var CRC=null;
  function crc32(str){
    if(!CRC){CRC=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC[n]=c>>>0;}}
    var bytes=new TextEncoder().encode(str),x=0xFFFFFFFF;
    for(var i=0;i<bytes.length;i++)x=CRC[(x^bytes[i])&255]^(x>>>8);
    return ((x^0xFFFFFFFF)>>>0).toString(16).padStart(8,'0');
  }
  function countsOf(data){
    var out={};Object.keys(CLEANERS).forEach(function(s){out[s]=(data[s]||[]).length;});return out;
  }
  function makeBackup(data,now){
    var body={settings:cleanSettings(data.settings)};
    Object.keys(CLEANERS).forEach(function(s){body[s]=(data[s]||[]).slice();});
    return {app:'SerenMind',format:'serenmind-backup',schemaVersion:SCHEMA_VERSION,
      exportedAt:(now||new Date()).toISOString(),counts:countsOf(body),
      checksum:crc32(JSON.stringify(body)),data:body};
  }
  // Returns {ok:true,backup} or {ok:false,code}. Nothing is written anywhere.
  function parseBackup(str){
    var f;
    try{f=JSON.parse(str);}catch(e){return {ok:false,code:'json'};}
    if(!isObj(f)||f.app!=='SerenMind'||f.format!=='serenmind-backup')return {ok:false,code:'not_backup'};
    if(!Number.isInteger(f.schemaVersion)||f.schemaVersion<1)return {ok:false,code:'version'};
    if(f.schemaVersion>SCHEMA_VERSION)return {ok:false,code:'newer'};
    if(!isObj(f.data)||!isObj(f.data.settings)||!isObj(f.counts)||!isoOrNull(f.exportedAt))return {ok:false,code:'shape'};
    if(f.checksum!==crc32(JSON.stringify(f.data)))return {ok:false,code:'corrupt'};
    var clean={settings:cleanSettings(f.data.settings)},names=Object.keys(CLEANERS);
    for(var i=0;i<names.length;i++){
      var s=names[i],list=f.data[s],seen=new Set();
      if(!Array.isArray(list)||list.length!==f.counts[s]||list.length>MAX_RECORDS)return {ok:false,code:'shape'};
      clean[s]=[];
      for(var j=0;j<list.length;j++){
        var r=CLEANERS[s](list[j]);
        if(!r||seen.has(r.id))return {ok:false,code:'record',store:s,index:j};
        seen.add(r.id);clean[s].push(r);
      }
    }
    return {ok:true,backup:{exportedAt:isoOrNull(f.exportedAt),schemaVersion:f.schemaVersion,data:clean}};
  }
  // What a merge would do, per store: add new ids, take the newer copy of a changed one, skip the rest.
  function planMerge(current,incoming){
    var plan={};
    Object.keys(CLEANERS).forEach(function(s){
      var have=new Map((current[s]||[]).map(function(r){return [r.id,r];}));
      var p={add:[],update:[],same:0,kept:0};
      incoming[s].forEach(function(r){
        var c=have.get(r.id);
        if(!c)p.add.push(r);
        else if(JSON.stringify(CLEANERS[s](c))===JSON.stringify(r))p.same++;
        else if(r.updatedAt>c.updatedAt)p.update.push(r);
        else p.kept++;
      });
      plan[s]=p;
    });
    return plan;
  }

  /* ── Statistics ── */
  function stats(data,now){
    now=now||new Date();
    var today=dayKey(now),out={activeSeconds:0,todaySeconds:0,sessions:0,legacyMinutes:0,legacySessions:0,streak:0};
    var days=new Set();
    data.sessions.forEach(function(s){
      if(s.completed)days.add(dayKey(s.endedAt));
      if(s.legacy)return;
      // Time really spent always counts; only finished sessions count as sessions.
      if(s.completed)out.sessions++;
      out.activeSeconds+=s.activeSeconds;
      if(dayKey(s.endedAt)===today)out.todaySeconds+=s.activeSeconds;
    });
    // The old totals are kept exactly as the old app showed them.
    data.legacyProfiles.forEach(function(p){out.legacyMinutes+=p.totalMinutes;out.legacySessions+=p.sessionsCount;});
    var d=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    if(!days.has(dayKey(d)))d.setDate(d.getDate()-1); // today not done yet does not break the streak
    while(days.has(dayKey(d))){out.streak++;d.setDate(d.getDate()-1);}
    return out;
  }

  return {SCHEMA_VERSION:SCHEMA_VERSION,CLEANERS:CLEANERS,LEGACY:LEGACY,dayKey:dayKey,crc32:crc32,
    cleanSettings:cleanSettings,defaultSettings:defaultSettings,readLegacy:readLegacy,countsOf:countsOf,
    makeBackup:makeBackup,parseBackup:parseBackup,planMerge:planMerge,stats:stats};
});
