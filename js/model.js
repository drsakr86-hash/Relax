/* SerenMind data model: pure functions, no DOM and no storage.
   Loaded as a classic script in the browser (window.SMModel) and by Node tests. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory();
  else root.SMModel=factory();
})(typeof self!=='undefined'?self:this,function(){
  'use strict';

  var SCHEMA_VERSION=3;           // version of the record shapes and of the backup file
  var SESSION_TYPES=['guided','breathing','mandala','bodyscan','visual','grounding','pmr'];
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
      done:Array.isArray(r.done)?r.done.filter(function(x,i,l){return typeof x==='string'&&!!x&&x.length<=300&&l.indexOf(x)===i;}).slice(0,200):[],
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
  /* Wellness records. Nothing here is a score or a diagnosis: they keep what the user wrote. */
  var FEELINGS=['anxious','sad','angry','stressed','tired','lonely','bored','calm','grateful','happy'];
  var TRIGGERS=['work','study','family','relations','health','sleep','money','news','other'];
  // Each kind of written entry, with its text fields. 'thought' also keeps a strength before and after.
  var ENTRY_FIELDS={
    daily:['best','stress','learned','improve','grateful'],
    feel:['now','cause','need','response'],
    worry:['worry','control','step','later'],
    thought:['situation','thought','emotions','support','against','balanced']
  };
  var ACTIVITY_KINDS=['enjoy','social','achieve','move','rest'];
  var MAX_TEXT=4000;
  function validId(r){return isObj(r)&&typeof r.id==='string'&&!!r.id&&r.id.length<=300;}
  function intOrNull(v,min,max){return Number.isInteger(v)&&v>=min&&v<=max?v:null;}
  function known(list,all){return Array.isArray(list)?all.filter(function(x){return list.indexOf(x)>=0;}):[];}
  function cleanMood(r){
    if(!validId(r)||!isoOrNull(r.at)||!intOrNull(r.mood,1,5))return null;
    return {id:r.id,at:isoOrNull(r.at),mood:r.mood,strength:intOrNull(r.strength,1,3),feelings:known(r.feelings,FEELINGS),
      triggers:known(r.triggers,TRIGGERS),note:text(r.note,MAX_TEXT),updatedAt:isoOrNull(r.updatedAt)||isoOrNull(r.at)};
  }
  function cleanEntry(r){
    if(!validId(r)||!isoOrNull(r.at)||!Object.prototype.hasOwnProperty.call(ENTRY_FIELDS,r.kind)||!isObj(r.fields))return null;
    var out={id:r.id,kind:r.kind,at:isoOrNull(r.at),fields:{},updatedAt:isoOrNull(r.updatedAt)||isoOrNull(r.at)},any=false;
    ENTRY_FIELDS[r.kind].forEach(function(k){out.fields[k]=text(r.fields[k],MAX_TEXT);if(out.fields[k].trim())any=true;});
    if(r.kind==='thought'){out.before=intOrNull(r.before,0,100);out.after=intOrNull(r.after,0,100);}
    return any?out:null;
  }
  function cleanActivity(r){
    if(!validId(r)||!isDayKey(r.day)||ACTIVITY_KINDS.indexOf(r.kind)<0||!text(r.title,200).trim())return null;
    return {id:r.id,kind:r.kind,title:text(r.title,200).trim(),day:r.day,done:r.done===true,
      felt:r.done===true?moodOrNull(r.felt):null,updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
  }
  // perWeek: how many days a week the user aims for. An archived habit keeps its history.
  function cleanHabit(r){
    if(!validId(r)||!text(r.name,100).trim())return null;
    return {id:r.id,name:text(r.name,100).trim(),perWeek:intOrNull(r.perWeek,1,7)||7,archived:r.archived===true,
      createdAt:isoOrNull(r.createdAt)||new Date(0).toISOString(),updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
  }
  var SOUNDS=['rain','ocean','forest','fire','wind','night','white','pink','brown','lofi'];
  function cleanMix(r){
    if(!validId(r)||!text(r.name,60).trim()||!isObj(r.sounds))return null;
    var out={id:r.id,name:text(r.name,60).trim(),sounds:{},updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
    SOUNDS.forEach(function(s){if(finite(r.sounds[s],0.01,1))out.sounds[s]=r.sounds[s];});
    return Object.keys(out.sounds).length?out:null;
  }
  var SLEEP_HABITS=['dim','noscreen','nocaffeine','sametime','move'];
  function minuteOfDay(v){
    var m=typeof v==='string'&&/^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
    return m?+m[1]*60+ +m[2]:null;
  }
  // Minutes between going to bed and getting up, less the time awake that the user reported.
  function sleepMinutes(r){return (minuteOfDay(r.wake)-minuteOfDay(r.bed)+1440)%1440-(r.awake||0);}
  // id is the morning's date, so there is one record per night. All values are typed in, nothing is measured.
  function cleanSleep(r){
    if(!isObj(r)||!isDayKey(r.id)||minuteOfDay(r.bed)===null||minuteOfDay(r.wake)===null)return null;
    var out={id:r.id,bed:r.bed,wake:r.wake,awake:intOrNull(r.awake,0,720)||0,rested:intOrNull(r.rested,1,5),
      habits:known(r.habits,SLEEP_HABITS),note:text(r.note,MAX_TEXT),updatedAt:isoOrNull(r.updatedAt)||new Date(0).toISOString()};
    return sleepMinutes(out)>0?out:null;
  }
  function defaultSettings(){
    return {schemaVersion:SCHEMA_VERSION,goals:{stress:false,sleep:false,focus:false},
      cues:{chime:true,vibrate:true,voice:false},cautionsRead:{box:false,'478':false,pmr:false},
      targets:{dailyMinutes:0,weeklyDays:0},routines:{morning:[],evening:[]},favorites:[]};
  }
  function cleanSettings(r){
    var out=defaultSettings();
    if(isObj(r))['goals','cues','cautionsRead'].forEach(function(g){
      if(isObj(r[g]))Object.keys(out[g]).forEach(function(k){if(typeof r[g][k]==='boolean')out[g][k]=r[g][k];});
    });
    var t=isObj(r)&&isObj(r.targets)?r.targets:{},v=isObj(r)&&isObj(r.routines)?r.routines:{};
    out.targets={dailyMinutes:intOrNull(t.dailyMinutes,0,240)||0,weeklyDays:intOrNull(t.weeklyDays,0,7)||0};
    function strings(l,max,len){
      return Array.isArray(l)?l.map(function(x){return text(x,len).trim();}).filter(function(x,i,a){return x&&a.indexOf(x)===i;}).slice(0,max):[];
    }
    out.routines={morning:strings(v.morning,15,120),evening:strings(v.evening,15,120)};
    out.favorites=strings(isObj(r)?r.favorites:null,30,40);
    return out;
  }
  // Every IndexedDB store that holds user data. A new store is added here and in store.js upgrades.
  var CLEANERS={sessions:cleanSession,habitLogs:cleanHabitLog,legacyProfiles:cleanLegacyProfile,
    moods:cleanMood,entries:cleanEntry,activities:cleanActivity,
    habits:cleanHabit,mixes:cleanMix,sleep:cleanSleep};
  // Stores that older backup files do not have yet, and the version that added them.
  var ADDED_IN={moods:2,entries:2,activities:2,habits:3,mixes:3,sleep:3};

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
      if(f.schemaVersion<(ADDED_IN[s]||1)){clean[s]=[];continue;}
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
      (incoming[s]||[]).forEach(function(r){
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

  /* ── Summaries for the home page and the suggestions ── */
  function addDays(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);}
  // Everything recorded from `days` days ago up to and including `end`.
  function period(data,days,end){
    var from=dayKey(addDays(end,1-days)),to=dayKey(end);
    function inside(k){return k>=from&&k<=to;}
    var o={seconds:0,breathing:0,sessions:0,activities:0,habitTicks:0,moodDays:0,mood:null,sleepNights:0,sleepMinutes:null},active=new Set(),moods=new Map();
    data.sessions.forEach(function(s){
      if(!inside(dayKey(s.endedAt)))return;
      if(s.completed)active.add(dayKey(s.endedAt));
      if(s.legacy)return;
      o.seconds+=s.activeSeconds;if(s.type==='breathing')o.breathing+=s.activeSeconds;if(s.completed)o.sessions++;
    });
    data.moods.forEach(function(m){var k=dayKey(m.at);if(inside(k)){if(!moods.has(k))moods.set(k,[]);moods.get(k).push(m.mood);}});
    data.activities.forEach(function(a){if(a.done&&inside(a.day))o.activities++;});
    data.habitLogs.forEach(function(h){if(inside(h.id))o.habitTicks+=h.done.length+(h.morning?1:0)+(h.evening?1:0);});
    var sum=0;
    data.sleep.forEach(function(s){if(inside(s.id)){o.sleepNights++;sum+=sleepMinutes(s);}});
    if(o.sleepNights)o.sleepMinutes=Math.round(sum/o.sleepNights);
    o.activeDays=active.size;o.moodDays=moods.size;
    if(moods.size){var t=0;moods.forEach(function(l){t+=l.reduce(function(a,b){return a+b;},0)/l.length;});o.mood=Math.round(t/moods.size*10)/10;}
    return o;
  }

  // One item per day, oldest first. A day without a record has mood null, never a guess.
  function moodDays(moods,days,now){
    var by=new Map(),out=[],d=new Date(now||new Date());
    moods.forEach(function(m){var k=dayKey(m.at);if(!by.has(k))by.set(k,[]);by.get(k).push(m.mood);});
    d=new Date(d.getFullYear(),d.getMonth(),d.getDate()-days+1);
    for(var i=0;i<days;i++){
      var k=dayKey(d),l=by.get(k);
      out.push({day:k,count:l?l.length:0,mood:l?l.reduce(function(a,b){return a+b;},0)/l.length:null});
      d.setDate(d.getDate()+1);
    }
    return out;
  }

  /* ── Offering help ──
     Finds plain mentions of self-harm in what the user just wrote, only to show the help text sooner.
     It is not a risk assessment: it misses wordings, matches harmless ones, and its answer is never stored. */
  var SELF_HARM=[
    /انتحار|انتحر/,
    /(قتل|اقتل|اذيه|اذي|اوذي|ايذاء|اجرح|جرح|اموت|هموت|هاموت) نفسي/,
    /(اريد|اتمني|ابغي|نفسي|عايز|عايزه|عاوز|عاوزه|ودي) (ان )?(اموت|الموت)/,
    /(انهي|انهاء|اخلص من) (حياتي|عمري)/,
    /(لا اريد|مش عايز|مش عايزه|مش عاوز|مش عاوزه) (ان )?(اعيش|العيش)/,
    /suicid|kill myself|hurt myself|self.?harm/
  ];
  function mentionsSelfHarm(str){
    var t=String(str).toLowerCase().replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ؤ/g,'و')
      .replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ');
    return SELF_HARM.some(function(r){return r.test(t);});
  }

  return {FEELINGS:FEELINGS,TRIGGERS:TRIGGERS,ENTRY_FIELDS:ENTRY_FIELDS,ACTIVITY_KINDS:ACTIVITY_KINDS,MAX_TEXT:MAX_TEXT,
    SOUNDS:SOUNDS,SLEEP_HABITS:SLEEP_HABITS,sleepMinutes:sleepMinutes,period:period,addDays:addDays,moodDays:moodDays,mentionsSelfHarm:mentionsSelfHarm,SCHEMA_VERSION:SCHEMA_VERSION,CLEANERS:CLEANERS,LEGACY:LEGACY,dayKey:dayKey,crc32:crc32,
    cleanSettings:cleanSettings,defaultSettings:defaultSettings,readLegacy:readLegacy,countsOf:countsOf,
    makeBackup:makeBackup,parseBackup:parseBackup,planMerge:planMerge,stats:stats};
});
