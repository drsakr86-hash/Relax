/* Moving old data, and the "النسخ الاحتياطي والاستعادة" card on the profile page. */
var STORE_LABELS={sessions:'الجلسات',habitLogs:'أيام العادات',legacyProfiles:'ملفات قديمة',
  moods:'سجلات المزاج',entries:'اليوميات ودفتر الأفكار',activities:'الأنشطة',
  habits:'عاداتي',mixes:'مزجات الأصوات',sleep:'سجل النوم'};
var IMPORT_ERRORS={
  json:'هذا الملف تالف أو ليس ملف JSON.',
  not_backup:'هذا الملف ليس نسخة احتياطية من SerenMind.',
  version:'رقم إصدار النسخة غير صالح.',
  newer:'هذه النسخة من إصدار أحدث من التطبيق. حدّث التطبيق أولاً.',
  shape:'محتوى الملف ناقص.',
  corrupt:'محتوى الملف تغيّر أو تلف بعد التصدير، لذلك لن يُستورد.',
  record:'يحتوي الملف على سجل غير صالح، لذلك لن يُستورد.'
};

/* ── Migration of the old accounts ── */
function migrationText(r){
  return 'تم نقل سجلك القديم والتحقق منه. عدد الجلسات: '+r.sessions+'. بياناتك القديمة ما زالت محفوظة كما هي.'
    +(r.rejected?' تعذر عرض '+r.rejected+' سجل، ونصه الأصلي محفوظ.':'');
}
function startMigration(){
  return SMStore.pendingLegacy().then(function(p){
    if(!p.profiles.length){go('home');return;}
    var names=new Set(p.profiles.map(function(x){return x.profile.username;}));
    var known=new Set(SMStore.data.legacyProfiles.map(function(x){return x.id;}));
    // Ask only when several names exist. One name, or a name already accepted, needs no question.
    if(names.size>1&&!p.profiles.every(function(x){return known.has(x.profile.id);})){pgChooseLegacy(p.profiles);return;}
    return SMStore.importLegacy(p.profiles).then(function(r){go('home');notice(migrationText(r));});
  }).catch(function(){
    go('home');
    notice('لم يكتمل نقل السجل القديم. لم يُحذف شيء، وسنحاول مرة أخرى عند فتح التطبيق.',true);
  });
}
function legacyChoices(profiles){
  return profiles.map(function(p,i){
    return '<label><input type="checkbox" class="lgc" data-i="'+i+'"'+(p.profile.sessionsCount||p.sessions.length?' checked':'')+'> '
      +esc(p.profile.username)+' ('+p.sessions.length+' جلسة، '+p.profile.totalMinutes+' دقيقة معلنة)</label>';
  }).join('');
}
function chosenLegacy(profiles){
  return Array.from(document.querySelectorAll('.lgc')).filter(function(c){return c.checked;})
    .map(function(c){return profiles[+c.getAttribute('data-i')];});
}
function pgChooseLegacy(profiles){
  document.getElementById('root').innerHTML='<div class="card bk"><h2>وجدنا أكثر من سجل قديم</h2>'
    +'<p>اختر ما تريد جمعه في سجلك الجديد. ما لا تختاره يبقى محفوظاً، ويمكنك نقله لاحقاً من صفحة ملفي.</p>'
    +legacyChoices(profiles)+'<button class="btn btn-g" id="lgok">متابعة</button></div>';
  document.getElementById('lgok').onclick=function(){
    var yes=chosenLegacy(profiles),no=profiles.filter(function(p){return yes.indexOf(p)<0;});
    this.disabled=true;
    (yes.length?SMStore.importLegacy(yes):Promise.resolve(null)).then(function(r){
      return SMStore.markLegacy(no).then(function(){go('home');if(r)notice(migrationText(r));});
    }).catch(function(e){go('home');saveFailed(e);});
  };
}

/* ── Backup card ── */
function backupCard(){
  return '<div class="card bk"><span class="lbl">النسخ الاحتياطي والاستعادة</span>'
    +'<p>بياناتك محفوظة على هذا الهاتف فقط. حذف بيانات المتصفح يمحوها، لذلك صدّر نسخة من وقت لآخر واحفظها خارج المتصفح. الملف غير مشفّر، فاحفظه في مكان خاص بك.</p>'
    +'<button class="btn btn-g" id="bkexp">تصدير نسخة احتياطية</button>'
    +'<button class="btn btn-s" id="bkimp">استيراد نسخة</button>'
    +'<input type="file" id="bkfile" accept=".json,application/json" hidden>'
    +'<button class="btn btn-s" id="bkundo" hidden>التراجع عن آخر استبدال</button>'
    +'<div class="bk-panel" id="bkpanel" role="status"></div>'
    +'<div id="bklegacy"></div></div>';
}
function bkPanel(html){var p=document.getElementById('bkpanel');if(p)p.innerHTML=html;}
function countList(counts){
  return '<ul>'+Object.keys(STORE_LABELS).map(function(s){return '<li>'+STORE_LABELS[s]+': '+counts[s]+'</li>';}).join('')+'</ul>';
}
function bindBackup(){
  var file=document.getElementById('bkfile');
  document.getElementById('bkexp').onclick=function(){
    SMStore.exportBackup().then(function(b){
      var url=URL.createObjectURL(new Blob([JSON.stringify(b)],{type:'application/json'})),a=document.createElement('a');
      a.href=url;a.download='serenmind-backup-'+SMModel.dayKey(new Date())+'.json';a.click();
      setTimeout(function(){URL.revokeObjectURL(url);},60000);
      bkPanel('<p>جهّزنا الملف <bdi>'+a.download+'</bdi> وتجده في مجلد التنزيلات. يحتوي على:</p>'+countList(b.counts));
    }).catch(saveFailed);
  };
  document.getElementById('bkimp').onclick=function(){file.click();};
  file.onchange=function(){
    var f=file.files[0];file.value='';
    if(!f)return;
    f.text().then(function(t){
      var r=SMModel.parseBackup(t);
      if(r.ok)previewImport(r.backup);
      else bkPanel('<p>'+IMPORT_ERRORS[r.code]+' لم يتغير شيء في بياناتك.</p>');
    }).catch(function(){bkPanel('<p>تعذرت قراءة الملف. لم يتغير شيء في بياناتك.</p>');});
  };
  var undo=document.getElementById('bkundo');
  SMStore.getSnapshot().then(function(s){undo.hidden=!s;}).catch(function(){});
  undo.onclick=function(){
    bkPanel('<p>سنعيد البيانات التي كانت قبل آخر استبدال، ونحتفظ بالحالية لتتمكن من العودة إليها.</p>'
      +'<button class="btn btn-g" id="bkok">نعم، تراجع</button><button class="btn btn-s" id="bkno">إلغاء</button>');
    confirmPanel(function(){return SMStore.restoreSnapshot();},'أعدنا بياناتك السابقة.');
  };
  showAvailableLegacy();
}
function confirmPanel(action,doneText){
  document.getElementById('bkno').onclick=function(){bkPanel('');};
  document.getElementById('bkok').onclick=function(){
    this.disabled=true;
    action().then(function(){go('profile');notice(doneText);}).catch(function(e){bkPanel('');saveFailed(e);});
  };
}
function previewImport(b){
  var plan=SMModel.planMerge(SMStore.data,b.data),add=0,update=0,skip=0;
  Object.keys(plan).forEach(function(s){add+=plan[s].add.length;update+=plan[s].update.length;skip+=plan[s].same+plan[s].kept;});
  bkPanel('<p>نسخة بتاريخ '+fmtDate(b.exportedAt)+' تحتوي على:</p>'+countList(SMModel.countsOf(b.data))
    +'<p>الدمج يضيف '+add+' سجل جديد، ويحدّث '+update+'، ويتجاهل '+skip+' موجود لديك. لا يحذف شيئاً ولا يغيّر أهدافك.</p>'
    +'<button class="btn btn-g" id="bkmerge">دمج مع بياناتي</button>'
    +'<button class="btn btn-s" id="bkrep">استبدال بياناتي</button>'
    +'<button class="btn btn-s" id="bkcancel">إلغاء</button>');
  document.getElementById('bkcancel').onclick=function(){bkPanel('');};
  document.getElementById('bkmerge').onclick=function(){
    this.disabled=true;
    SMStore.mergeBackup(b).then(function(){go('profile');notice('تم الدمج. أضفنا '+add+' سجل وحدّثنا '+update+'.');})
      .catch(function(e){bkPanel('');saveFailed(e);});
  };
  document.getElementById('bkrep').onclick=function(){
    bkPanel('<p>ستحل هذه النسخة محل بياناتك الحالية:</p>'+countList(SMModel.countsOf(SMStore.data))
      +'<p>سنحفظ نسخة تلقائية من بياناتك الحالية أولاً، ويمكنك التراجع بعدها.</p>'
      +'<button class="btn btn-g" id="bkok">نعم، استبدل</button><button class="btn btn-s" id="bkno">إلغاء</button>');
    confirmPanel(function(){return SMStore.replaceWithBackup(b);},'تم الاستبدال. يمكنك التراجع من بطاقة النسخ الاحتياطي.');
  };
}
function showAvailableLegacy(){
  var box=document.getElementById('bklegacy'),av=SMStore.availableLegacy();
  var broken=av.problems.filter(function(p){return p.reason==='json';});
  box.innerHTML=(av.profiles.length?'<p style="margin-top:1rem">سجلات قديمة لم تُنقل:</p>'+legacyChoices(av.profiles)
      +'<button class="btn btn-s" id="lgok">نقل المحدد</button>':'')
    +(broken.length?'<p style="margin-top:1rem">تعذرت قراءة سجل قديم: '+broken.map(function(p){return esc(p.key);}).join('، ')+'. لم نحذفه.</p>':'');
  var ok=document.getElementById('lgok');
  if(ok)ok.onclick=function(){
    var yes=chosenLegacy(av.profiles);
    if(!yes.length)return;
    ok.disabled=true;
    SMStore.importLegacy(yes).then(function(r){go('profile');notice(migrationText(r));}).catch(function(e){ok.disabled=false;saveFailed(e);});
  };
}
