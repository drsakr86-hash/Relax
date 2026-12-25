/* Home, "المزيد", progress and profile. */
function legacyLine(st){
  if(!st.legacySessions&&!st.legacyMinutes)return '';
  return '<p class="hint">سجل قديم: '+st.legacyMinutes+' دقيقة معلنة في '+st.legacySessions+' جلسة، ومدتها الفعلية غير معروفة</p>';
}
function habitList(){
  return [{id:'morning',name:'☀️ روتين صباحي',perWeek:7},{id:'evening',name:'🌙 روتين مسائي',perWeek:7}]
    .concat(D.habits.filter(function(h){return !h.archived;}).sort(function(a,b){return a.createdAt<b.createdAt?-1:1;}));
}
function habitDone(log,id){return !!log&&(id==='morning'||id==='evening'?log[id]:log.done.indexOf(id)>=0);}
function habitChecks(){
  var log=SMStore.habitsToday();
  return habitList().map(function(h){
    return '<label class="habrow"><span class="txt">'+esc(h.name)+'</span><input type="checkbox" data-habit="'+esc(h.id)+'"'+(habitDone(log,h.id)?' checked':'')+'></label>';
  }).join('');
}
function bindHabitChecks(after){
  document.querySelectorAll('[data-habit]').forEach(function(c){
    c.onchange=function(){
      SMStore.tickHabit(c.getAttribute('data-habit'),c.checked).then(after,function(e){c.checked=!c.checked;saveFailed(e);});
    };
  });
}
function goalBar(label,value,target){
  var pct=Math.min(100,value/target*100);
  return '<p class="how">'+label+'</p><div class="pbar" role="progressbar" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(pct)+'"><div class="pfill" style="width:'+pct+'%"></div></div>';
}

/* ── Home ── */
function pgHome(){
  var now=new Date(),st=SMModel.stats(D),day=SMModel.period(D,1,now),week=SMModel.period(D,7,now),T=D.settings.targets;
  var log=SMStore.habitsToday(),habits=habitList(),done=habits.filter(function(h){return habitDone(log,h.id);}).length;
  var mood=newestFirst(D.moods)[0];if(mood&&SMModel.dayKey(mood.at)!==SMModel.dayKey(now))mood=null;
  var last=D.sessions.filter(function(s){return !s.legacy;}).slice(-1)[0];
  function tile(value,label){return '<div class="tile"><b>'+value+'</b><small>'+label+'</small></div>';}
  var favs=D.settings.favorites.filter(targetName);
  return '<div class="card"><span class="lbl">اليوم</span><div class="tiles">'
      +tile(fmtMinutes(day.seconds-day.breathing),'دقيقة تأمل')+tile(fmtMinutes(day.breathing),'دقيقة تنفس')
      +tile(mood?MOOD_ICONS[mood.mood]:'—',mood?'مزاج: '+MOOD_NAMES[mood.mood]:'المزاج')+tile(done+' من '+habits.length,'عادات')+'</div>'
      +(T.dailyMinutes?goalBar('هدف اليوم: '+fmtMinutes(day.seconds)+' من '+T.dailyMinutes+' دقيقة',day.seconds/60,T.dailyMinutes):'')
      +(mood?'':'<p class="how tc">كيف تشعر الآن؟</p><div class="mrow faces">'+[1,2,3,4,5].map(function(n){return '<button class="mbtn face" data-face="'+n+'" aria-label="'+MOOD_NAMES[n]+'">'+MOOD_ICONS[n]+'</button>';}).join('')+'</div>')
      +'<div class="sbtns"><button class="btn btn-g" data-to="breathe">ابدأ تمرين تنفس</button><button class="btn btn-s" data-to="mind:activity">أنشطتي</button></div></div>'
    +assistantCard(now)
    +'<div class="card"><span class="lbl">عادات اليوم</span>'+habitChecks()+'<button class="btn btn-s wide" data-to="progress">تعديل العادات والتقدم</button></div>'
    +(favs.length?'<div class="card"><span class="lbl">المفضلة</span><div class="mrow">'+favs.map(function(f){return '<button class="mbtn" data-to="'+esc(f)+'">'+targetName(f)+'</button>';}).join('')+'</div></div>':'')
    +'<div class="card"><span class="lbl">آخر 7 أيام</span>'+weekDots(now)
      +(T.weeklyDays?goalBar('هدف الأسبوع: '+week.activeDays+' من '+T.weeklyDays+' أيام',week.activeDays,T.weeklyDays):'')
      +'<p class="how tc">منذ البداية: الجلسات <b>'+st.sessions+'</b>، والدقائق الفعلية <b>'+fmtMinutes(st.activeSeconds)+'</b>، والأيام المتواصلة <b>'+st.streak+'</b></p>'
      +(last?'<p class="hint tc">آخر جلسة: '+esc(last.title)+'، '+fmtDuration(last.activeSeconds)+'، '+fmtDate(last.endedAt)+'</p>':'<p class="hint tc">ستظهر جلساتك هنا بعد أول تمرين.</p>')
      +legacyLine(st)+'</div>';
}
function weekDots(now){
  var on=new Set(D.sessions.filter(function(s){return s.completed;}).map(function(s){return SMModel.dayKey(s.endedAt);})),h='';
  for(var i=6;i>=0;i--){
    var d=SMModel.addDays(now,-i),k=SMModel.dayKey(d),yes=on.has(k);
    h+='<span class="dot'+(yes?' on':'')+'" role="img" aria-label="'+fmtDay(k)+(yes?': فيه جلسة':': بلا جلسة')+'"><i>'+(yes?'✓':'')+'</i><small>'+d.toLocaleDateString('ar',{weekday:'narrow'})+'</small></span>';
  }
  return '<div class="dots">'+h+'</div>';
}
function assistantCard(now){
  return '<div class="card" id="assist"><span class="lbl">اقتراحات لك</span>'
    +SMInsights.suggest(D,now).map(function(s){
      return '<div class="rec" data-sug="'+s.id+'"><small class="txt">'+esc(s.because)+'</small><p class="txt">'+esc(s.text)+'</p><button class="btn btn-o" data-to="'+s.action.go+'">'+s.action.label+'</button></div>';
    }).join('')
    +'<details class="evid"><summary>اقتراح بحسب شعورك الآن</summary><div class="mrow" id="hmood">'
      +Object.keys(MOOD_TIPS).map(function(m){return '<button class="mbtn" data-tip="'+m+'">'+m+'</button>';}).join('')+'</div><div id="msugg" role="status"></div></details>'
    +'<p class="hint">اقتراحات عامة من قواعد ثابتة على هاتفك، ومبنية على ما سجلته فقط. ليست تقييماً لحالتك، ولا يراقبك أحد.</p></div>';
}
var MOOD_TIPS={
  '😰 قلق':['قد يساعدك التأريض بالحواس، أو تنفس هادئ بلا حبس للنفس.','calm:ground','افتح التأريض'],
  '😔 حزين':['خذ وقتك. يمكنك سماع صوت هادئ، أو التواصل مع شخص تثق به.','sounds','افتح الأصوات'],
  '😐 محايد':['جلسة قصيرة لملاحظة النفس قد تناسبك.','g:breath','افتح وعي التنفس'],
  '🙂 بخير':['يمكنك تجربة تأمل الامتنان.','g:gratitude','افتح تأمل الامتنان'],
  '😌 هادئ':['وقت مناسب لتأمل المندالا، أو لترك هدوئك كما هو.','m:mandala','افتح المندالا']
};
function bindHome(){
  document.querySelectorAll('[data-face]').forEach(function(b){b.onclick=function(){openMind('mood',+b.getAttribute('data-face'));};});
  document.querySelectorAll('[data-tip]').forEach(function(b){
    b.onclick=function(){
      document.querySelectorAll('[data-tip]').forEach(function(x){x.classList.toggle('on',x===b);});
      var t=MOOD_TIPS[b.getAttribute('data-tip')],low=/قلق|حزين/.test(b.getAttribute('data-tip')),box=document.getElementById('msugg');
      box.innerHTML='<p>'+t[0]+' هذا اقتراح عام فقط.</p><button class="btn btn-o" data-to="'+t[1]+'">'+t[2]+'</button>'+(low?' <button class="btn btn-s" data-to="help">أحتاج مساعدة</button>':'');
      box.querySelectorAll('[data-to]').forEach(function(x){x.onclick=function(){openTarget(x.getAttribute('data-to'));};});
    };
  });
  bindHabitChecks(function(){
    var log=SMStore.habitsToday(),l=habitList(),t=document.querySelectorAll('.tile b')[3];
    if(t)t.textContent=l.filter(function(h){return habitDone(log,h.id);}).length+' من '+l.length;
  });
}

/* ── More ── */
function pgMore(){
  return '<div class="card"><span class="lbl">المزيد</span>'
    +[['sounds','🎵','أصوات','مطر وبحر وغيرها، مع المزج'],['sleep','🌙','نوم','أصوات النوم والمؤقت والسجل'],['progress','📊','تقدمي','العادات والأهداف والجلسات'],['profile','👤','ملفي','الأهداف والنسخ الاحتياطي'],['help','🤝','أحتاج مساعدة','إن كنت تمر بوقت صعب']]
      .map(function(x){return '<button class="tool" data-to="'+x[0]+'"><span class="sicon">'+x[1]+'</span><span><b>'+x[2]+'</b><small>'+x[3]+'</small></span></button>';}).join('')+installHtml()+'</div>'
    +'<p class="hint tc">'+(navigator.serviceWorker&&navigator.serviceWorker.controller?'التطبيق محفوظ على هاتفك ويعمل دون إنترنت.':'سيعمل التطبيق دون إنترنت بعد أن يكتمل حفظه على هاتفك.')+'</p>';
}

/* ── Progress and habits ── */
function pgProgress(){
  var now=new Date(),st=SMModel.stats(D),T=D.settings.targets,lines=SMInsights.weekly(D,now);
  var rows=D.sessions.slice(-10).reverse().map(function(m){
    var b=m.moodBefore,a=m.moodAfter,mood=b!==null&&a!==null?'المزاج '+b+' ثم '+a:b!==null?'المزاج قبلها '+b:a!==null?'المزاج بعدها '+a:'';
    return '<div class="rec"><b>'+(m.legacy?'تأمل قديم':esc(m.title))+'</b><small>'+fmtDate(m.endedAt)+' · '
      +(m.legacy?m.declaredMinutes+' د (معلنة)':fmtDuration(m.activeSeconds)+(m.completed?'':' (لم تكتمل)'))+(mood?' · '+mood:'')+'</small></div>';
  }).join('')||'<p class="hint tc">لا توجد جلسات بعد. ابدأ بتمرين من دقيقتين إن أردت.</p>';
  function pickTarget(key,values,word){
    return '<div class="mrow">'+values.map(function(v){return '<button class="mbtn'+(T[key]===v?' on':'')+'" aria-pressed="'+(T[key]===v)+'" data-target="'+key+':'+v+'">'+(v?v+' '+word:'بلا هدف')+'</button>';}).join('')+'</div>';
  }
  return '<div class="card"><span class="lbl">ملخص الأسبوع</span>'+(lines.length?'<ul class="care">'+lines.map(function(l){return '<li>'+l+'</li>';}).join('')+'</ul>':'<p class="hint">لا توجد سجلات هذا الأسبوع بعد.</p>')
      +'<p class="hint">الأسابيع تختلف، والأقل ليس فشلاً.</p></div>'
    +'<div class="card tc"><div class="tiles three"><div class="tile"><b>'+fmtMinutes(st.activeSeconds)+'</b><small>دقائق فعلية</small></div><div class="tile"><b>'+st.sessions+'</b><small>جلسات مكتملة</small></div><div class="tile"><b>'+st.streak+'</b><small>أيام متواصلة</small></div></div>'+legacyLine(st)+'</div>'
    +'<div class="card"><span class="lbl">أهدافي</span><p class="how">دقائق في اليوم</p>'+pickTarget('dailyMinutes',[0,2,5,10,20],'د')+'<p class="how">أيام فيها جلسة كل أسبوع</p>'+pickTarget('weeklyDays',[0,2,3,5,7],'أيام')+'</div>'
    +'<div class="card"><span class="lbl">عاداتي</span>'+habitList().map(habitRow).join('')
      +'<label class="ta"><span>عادة جديدة</span><input type="text" id="hname" maxlength="100" placeholder="مثلاً: مشي قصير"></label>'
      +'<label class="ta"><span>كم يوماً في الأسبوع؟</span><select id="hweek">'+[7,6,5,4,3,2,1].map(function(n){return '<option value="'+n+'">'+(n===7?'كل يوم':n)+'</option>';}).join('')+'</select></label>'
      +'<button class="btn btn-g wide" id="hadd">إضافة العادة</button></div>'
    +'<div class="card"><span class="lbl">روتيني</span><p class="how">اكتب كل خطوة في سطر. تظهر الخطوات تحت عادة الروتين.</p>'
      +routineArea('morning','☀️ الروتين الصباحي')+routineArea('evening','🌙 الروتين المسائي')+'<button class="btn btn-s wide" id="rsave">حفظ الروتين</button></div>'
    +'<div class="card"><span class="lbl">آخر الجلسات</span>'+rows+'</div>';
}
function routineArea(k,label){
  return '<label class="ta"><span>'+label+'</span><textarea rows="3" maxlength="1500" data-routine="'+k+'">'+esc(D.settings.routines[k].join('\n'))+'</textarea></label>';
}
function habitRow(h){
  var today=SMModel.dayKey(new Date()),n=0,cells='';
  for(var i=6;i>=0;i--){
    var k=SMModel.dayKey(SMModel.addDays(new Date(),-i)),on=habitDone(D.habitLogs.find(function(l){return l.id===k;}),h.id);
    if(on)n++;
    cells+='<i class="'+(on?'on':'')+'"></i>';
  }
  var steps=D.settings.routines[h.id]||[],own=h.id!=='morning'&&h.id!=='evening';
  return '<div class="rec" data-id="'+esc(h.id)+'"><label class="habrow"><span class="txt">'+esc(h.name)+'</span><input type="checkbox" data-habit="'+esc(h.id)+'"'+(habitDone(SMStore.habitsToday(),h.id)?' checked':'')+'></label>'
    +'<div class="week7" aria-hidden="true">'+cells+'</div><small>'+n+' من '+h.perWeek+' في آخر 7 أيام</small>'
    +(steps.length?'<ol class="care">'+steps.map(function(s){return '<li class="txt">'+esc(s)+'</li>';}).join('')+'</ol>':'')
    +(own?'<div class="recbtns"><button class="btn btn-s" data-stop>إيقاف العادة</button></div>':'')+'</div>';
}
function bindProgress(){
  function again(){var y=window.scrollY;go('progress',true);window.scrollTo(0,y);}
  function settings(patch){return SMStore.saveSettings(patch).then(again,saveFailed);}
  bindHabitChecks(again);
  document.querySelectorAll('[data-target]').forEach(function(b){
    b.onclick=function(){var a=b.getAttribute('data-target').split(':'),t=Object.assign({},D.settings.targets);t[a[0]]=+a[1];settings({targets:t});};
  });
  document.getElementById('hadd').onclick=function(){
    var name=document.getElementById('hname').value.trim();
    if(!name){notice('اكتب اسم العادة أولاً.');return;}
    SMStore.save('habits',{name:name,perWeek:+document.getElementById('hweek').value,createdAt:new Date().toISOString()}).then(again,saveFailed);
  };
  document.querySelectorAll('[data-stop]').forEach(function(b){
    b.onclick=function(){
      var h=D.habits.find(function(x){return x.id===b.closest('.rec').getAttribute('data-id');});
      SMStore.save('habits',Object.assign({},h,{archived:true})).then(function(){
        again();
        notice('أوقفنا العادة، وبقي سجلها.',false,{label:'تراجع',run:function(){SMStore.save('habits',Object.assign({},h,{archived:false})).then(function(){if(PAGE==='progress')again();},saveFailed);}});
      },saveFailed);
    };
  });
  document.getElementById('rsave').onclick=function(){
    var r={};document.querySelectorAll('[data-routine]').forEach(function(t){r[t.getAttribute('data-routine')]=t.value.split('\n');});
    settings({routines:r}).then(function(){notice('تم حفظ الروتين.');});
  };
}

/* ── Profile ── */
function pgProfile(){
  var g=D.settings.goals;
  return '<div class="card"><span class="lbl">ما الذي أهتم به</span>'
    +'<label><input type="checkbox" id="gs" '+(g.stress?'checked':'')+'>تقليل التوتر والقلق</label>'
    +'<label><input type="checkbox" id="gsl" '+(g.sleep?'checked':'')+'>تحسين جودة النوم</label>'
    +'<label><input type="checkbox" id="gf" '+(g.focus?'checked':'')+'>زيادة التركيز</label>'
    +'<button class="btn btn-s wide" id="savegoals">حفظ الأهداف</button></div>'
    +backupCard();
}
function bindProfile(){
  var sg=document.getElementById('savegoals');
  sg.onclick=function(){
    SMStore.saveSettings({goals:{stress:document.getElementById('gs').checked,sleep:document.getElementById('gsl').checked,focus:document.getElementById('gf').checked}})
      .then(function(){savedLabel(sg,'حفظ الأهداف');},saveFailed);
  };
  bindBackup();
}
