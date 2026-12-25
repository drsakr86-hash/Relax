/* SerenMind storage: the only file that touches IndexedDB and the app's localStorage keys.
   Pages read SMStore.data (in memory) and write through the functions below.
   Old keys (sm_u, sm_d_*, sm_lu, meditate_users, userdata_*) are only ever read. */
(function(root){
  'use strict';
  var M=root.SMModel;
  var DB_NAME='serenmind',DB_VERSION=3,SETTINGS_KEY='sm_settings',ACTIVE_KEY='sm_active',DRAFT_KEY='sm_drafts';
  var STORES=Object.keys(M.CLEANERS);
  var db=null,onProblem=function(){};
  var data={settings:M.defaultSettings(),sessions:[],habitLogs:[],legacyProfiles:[],moods:[],entries:[],activities:[],habits:[],mixes:[],sleep:[]};

  function newId(){
    return root.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  }
  function openDb(){
    return new Promise(function(res,rej){
      var rq=indexedDB.open(DB_NAME,DB_VERSION);
      rq.onupgradeneeded=function(){
        var d=rq.result;
        // meta: migration signatures. snapshots: automatic copy taken before a replace.
        // Only missing stores are made, so an upgrade never touches existing records.
        STORES.concat('meta','snapshots').forEach(function(s){
          if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:'id'});
        });
      };
      rq.onsuccess=function(){
        var d=rq.result;
        d.onversionchange=function(){d.close();if(db===d){db=null;onProblem('reload');}};
        res(d);
      };
      rq.onerror=function(){rej(rq.error);};
    });
  }
  // Runs work(tx) and resolves only after the transaction has committed.
  function run(stores,mode,work){
    return new Promise(function(res,rej){
      if(!db){rej(new Error('Database is not available'));return;}
      var tx=db.transaction(stores,mode),out;
      tx.oncomplete=function(){res(out);};
      tx.onabort=function(){rej(tx.error||new Error('Transaction aborted'));};
      try{out=work(tx);}catch(e){tx.abort();rej(e);}
    });
  }
  function readAll(names){
    var got={};
    return run(names,'readonly',function(tx){
      names.forEach(function(s){var r=tx.objectStore(s).getAll();r.onsuccess=function(){got[s]=r.result;};});
      return got;
    });
  }
  function reload(){
    return readAll(STORES).then(function(got){
      var bad=0;
      STORES.forEach(function(s){
        data[s]=got[s].map(function(r){var c=M.CLEANERS[s](r);if(!c)bad++;return c;}).filter(Boolean);
      });
      data.sessions.sort(function(a,b){return a.endedAt<b.endedAt?-1:a.endedAt>b.endedAt?1:0;});
      if(bad)onProblem('bad_records',bad);
    });
  }

  function loadSettings(){
    var raw=null;
    try{raw=localStorage.getItem(SETTINGS_KEY);}catch(e){return;}
    if(raw===null)return;
    try{data.settings=M.cleanSettings(JSON.parse(raw));}
    catch(e){
      // Keep the unreadable text for inspection before a later save overwrites it.
      try{localStorage.setItem(SETTINGS_KEY+'_damaged',raw);}catch(e2){}
      onProblem('settings');
    }
  }
  function writeSettings(s){
    localStorage.setItem(SETTINGS_KEY,JSON.stringify(s)); // throws when storage is full
    data.settings=s;
  }
  // patch: only the groups that change, for example {goals:{...}}.
  function saveSettings(patch){
    try{writeSettings(M.cleanSettings(Object.assign({},data.settings,patch)));return Promise.resolve();}
    catch(e){return Promise.reject(e);}
  }

  function put(store,rec){
    var clean=M.CLEANERS[store](rec);
    if(!clean)return Promise.reject(new Error('Invalid '+store+' record'));
    return run([store],'readwrite',function(tx){tx.objectStore(store).put(clean);}).then(function(){
      var i=data[store].findIndex(function(r){return r.id===clean.id;});
      if(i<0)data[store].push(clean);else data[store][i]=clean;
      return clean;
    });
  }
  // Moods, written entries and activities. A record without an id is new.
  function save(store,rec){
    var now=new Date().toISOString();
    return put(store,Object.assign({at:now},rec,{id:rec.id||newId(),updatedAt:now}));
  }
  function remove(store,id){
    return run([store],'readwrite',function(tx){tx.objectStore(store).delete(id);}).then(function(){
      data[store]=data[store].filter(function(r){return r.id!==id;});
    });
  }
  // Text being written, so it survives if Android closes the app. Removed when it is saved.
  function drafts(){try{var d=JSON.parse(localStorage.getItem(DRAFT_KEY));return d&&typeof d==='object'?d:{};}catch(e){return {};}}
  function keepDraft(key,value){
    try{
      var d=drafts();
      if(value)d[key]=value;else delete d[key];
      if(Object.keys(d).length)localStorage.setItem(DRAFT_KEY,JSON.stringify(d));else localStorage.removeItem(DRAFT_KEY);
    }catch(e){}
  }
  function addSession(s){
    var now=new Date().toISOString();
    return put('sessions',Object.assign({},s,{id:s.id||newId(),legacy:false,endedAt:s.endedAt||now,updatedAt:now}));
  }
  // The running session, kept outside IndexedDB because it must be written before Android closes the page.
  function keepActive(s){try{localStorage.setItem(ACTIVE_KEY,JSON.stringify(s));}catch(e){}}
  function dropActive(){try{localStorage.removeItem(ACTIVE_KEY);}catch(e){}}
  function readActive(){
    try{
      var a=JSON.parse(localStorage.getItem(ACTIVE_KEY));
      return a&&M.CLEANERS.sessions(Object.assign({},a,{completed:false,legacy:false,endedAt:new Date().toISOString()}));
    }catch(e){return null;}
  }
  function setMoodAfter(id,mood){
    var s=data.sessions.find(function(r){return r.id===id;});
    if(!s)return Promise.reject(new Error('Session not found'));
    return put('sessions',Object.assign({},s,{moodAfter:mood,updatedAt:new Date().toISOString()}));
  }
  // key: 'morning', 'evening' or the id of a habit the user added.
  function tickHabit(key,on,day){
    var id=day||M.dayKey(new Date()),old=data.habitLogs.find(function(r){return r.id===id;})||{id:id,done:[]};
    var rec=Object.assign({},old,{updatedAt:new Date().toISOString()});
    if(key==='morning'||key==='evening')rec[key]=on;
    else rec.done=old.done.filter(function(x){return x!==key;}).concat(on?[key]:[]);
    return put('habitLogs',rec);
  }
  function habitsToday(){
    var k=M.dayKey(new Date());
    return data.habitLogs.find(function(r){return r.id===k;})||{morning:false,evening:false,done:[]};
  }

  /* ── Migration ── */
  function legacyEntries(){
    var out={};
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);
      if(M.LEGACY.some(function(f){return k===f.users||k.indexOf(f.prefix)===0;}))out[k]=localStorage.getItem(k);
    }
    return out;
  }
  // Old profiles that are not part of the current data, for example ones the user chose to skip.
  function availableLegacy(){
    var have=new Set(data.legacyProfiles.map(function(p){return p.id;}));
    var all=M.readLegacy(legacyEntries());
    return {problems:all.problems,profiles:all.profiles.filter(function(p){return !have.has(p.profile.id);})};
  }
  // Profiles that were never imported, or that changed since (the old page may still be in use).
  function pendingLegacy(){
    return readAll(['meta']).then(function(got){
      var done=new Map(got.meta.map(function(m){return [m.id,m.signature];}));
      var all=M.readLegacy(legacyEntries());
      return {problems:all.problems,profiles:all.profiles.filter(function(p){return done.get(p.profile.id)!==p.signature;})};
    });
  }
  // Copies the profiles in one transaction, then reads them back and compares every record.
  function importLegacy(profiles){
    var first=!data.legacyProfiles.length;
    return run(['sessions','legacyProfiles'],'readwrite',function(tx){
      profiles.forEach(function(p){
        tx.objectStore('legacyProfiles').put(p.profile);
        p.sessions.forEach(function(s){tx.objectStore('sessions').put(s);});
      });
    }).then(function(){return readAll(['sessions','legacyProfiles']);}).then(function(got){
      var ses=new Map(got.sessions.map(function(s){return [s.id,JSON.stringify(s)];}));
      var pro=new Map(got.legacyProfiles.map(function(s){return [s.id,JSON.stringify(s)];}));
      var report={profiles:profiles.length,sessions:0,minutes:0,rejected:0};
      profiles.forEach(function(p){
        if(pro.get(p.profile.id)!==JSON.stringify(p.profile))throw new Error('Migration check failed');
        p.sessions.forEach(function(s){
          if(ses.get(s.id)!==JSON.stringify(s))throw new Error('Migration check failed');
          report.sessions++;report.minutes+=s.declaredMinutes;
        });
        report.rejected+=p.rejected;
      });
      return report;
    }).then(function(report){
      if(first&&localStorage.getItem(SETTINGS_KEY)===null){
        var g=M.defaultSettings().goals;
        profiles.forEach(function(p){Object.keys(g).forEach(function(k){g[k]=g[k]||p.goals[k];});});
        writeSettings(M.cleanSettings({goals:g}));
      }
      // Marked as done only after the check, so a failed copy is retried at the next start.
      return markLegacy(profiles).then(reload).then(function(){return report;});
    });
  }
  function markLegacy(profiles){
    return run(['meta'],'readwrite',function(tx){
      profiles.forEach(function(p){tx.objectStore('meta').put({id:p.profile.id,signature:p.signature});});
    });
  }

  /* ── Backup and restore ── */
  function exportBackup(){
    return reload().then(function(){return M.makeBackup(data);});
  }
  function mergeBackup(b){
    var plan=M.planMerge(data,b.data);
    return run(STORES,'readwrite',function(tx){
      STORES.forEach(function(s){plan[s].add.concat(plan[s].update).forEach(function(r){tx.objectStore(s).put(r);});});
    }).then(reload).then(function(){return plan;});
  }
  function writeAll(d){
    var old=data.settings;
    writeSettings(M.cleanSettings(d.settings));
    return run(STORES,'readwrite',function(tx){
      STORES.forEach(function(s){var o=tx.objectStore(s);o.clear();d[s].forEach(function(r){o.put(r);});});
    }).then(reload,function(e){
      try{writeSettings(old);}catch(e2){}
      throw e;
    });
  }
  // The copy of the current data must be saved and readable before anything is replaced.
  function takeSnapshot(){
    return exportBackup().then(function(b){
      var str=JSON.stringify(b);
      return run(['snapshots'],'readwrite',function(tx){tx.objectStore('snapshots').put({id:'before-replace',json:str});})
        .then(getSnapshot).then(function(s){
          if(!s||s.exportedAt!==b.exportedAt)throw new Error('Snapshot check failed');
        });
    });
  }
  function getSnapshot(){
    return readAll(['snapshots']).then(function(got){
      if(!got.snapshots.length)return null;
      var p=M.parseBackup(got.snapshots[0].json);
      return p.ok?p.backup:null;
    });
  }
  function replaceWithBackup(b){
    return takeSnapshot().then(function(){return writeAll(b.data);});
  }
  // Swaps the current data and the automatic copy, so an undo can itself be undone.
  function restoreSnapshot(){
    return getSnapshot().then(function(s){
      if(!s)throw new Error('No snapshot');
      return replaceWithBackup(s);
    });
  }

  function init(problemHandler){
    if(problemHandler)onProblem=problemHandler;
    loadSettings();
    return openDb().then(function(d){
      db=d;
      // Asks Chrome not to clear this data when the phone runs low on space.
      if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
      return reload();
    });
  }

  root.SMStore={data:data,init:init,addSession:addSession,setMoodAfter:setMoodAfter,saveSettings:saveSettings,newId:newId,
    keepActive:keepActive,readActive:readActive,dropActive:dropActive,
    save:save,remove:remove,drafts:drafts,keepDraft:keepDraft,
    tickHabit:tickHabit,habitsToday:habitsToday,pendingLegacy:pendingLegacy,availableLegacy:availableLegacy,importLegacy:importLegacy,markLegacy:markLegacy,
    exportBackup:exportBackup,mergeBackup:mergeBackup,replaceWithBackup:replaceWithBackup,
    getSnapshot:getSnapshot,restoreSnapshot:restoreSnapshot};
})(window);
