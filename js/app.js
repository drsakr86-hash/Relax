/* ─────────────────────────────────────
   DATA HELPERS (storage lives in store.js)
───────────────────────────────────── */
var D=SMStore.data;
function esc(v){return String(v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fmtMinutes(sec){return sec<600?String(Math.round(sec/6)/10):String(Math.floor(sec/60));}
function fmtDuration(sec){return sec<60?sec+' ث':fmtMinutes(sec)+' د';}
function fmtDate(v){return new Date(v).toLocaleDateString('ar');}
function notice(msg,isError){
  var n=document.getElementById('notice');
  n.textContent='';
  var t=document.createElement('span');t.textContent=msg;n.appendChild(t);
  var x=document.createElement('button');x.className='btn btn-s';x.textContent='حسناً';x.onclick=function(){n.hidden=true;};n.appendChild(x);
  n.classList.toggle('err',!!isError);n.hidden=false;
}
function saveFailed(e){
  notice(e&&e.name==='QuotaExceededError'
    ?'لم يتم الحفظ لأن مساحة التخزين ممتلئة. صدّر نسخة احتياطية من صفحة ملفي ثم وفّر مساحة على الهاتف.'
    :'لم يتم الحفظ. أغلق التطبيق وافتحه ثم حاول مرة أخرى.',true);
}
function storageProblem(kind){
  if(kind==='reload')notice('فُتحت نسخة أحدث من التطبيق. أعد فتح هذه الصفحة للمتابعة.',true);
  else if(kind==='settings')notice('تعذرت قراءة الإعدادات فعادت إلى الوضع الأساسي. جلساتك لم تتأثر.',true);
  else if(kind==='bad_records')notice('توجد سجلات تالفة لا يمكن عرضها. بقية بياناتك سليمة.',true);
}

/* ─────────────────────────────────────
   ROUTER
───────────────────────────────────── */
var PAGE = 'home';
function go(p){
  // Leaving a session pauses it, so nothing runs behind another page.
  if(p!=='session')engine.pause();
  if(p==='session'&&!engine.info()&&!ENDED)p='home';
  if(p!=='session')ENDED=null;
  PAGE=p;
  document.querySelectorAll('.nbtn').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-p')===p);});
  var root=document.getElementById('root');
  if(!root)return;
  var html='';
  if(p==='home')    html=pgHome();
  else if(p==='breathe')  html=pgBreathe();
  else if(p==='meditate') html=pgMeditate();
  else if(p==='sounds')   html=pgSounds();
  else if(p==='sleep')    html=pgSleep();
  else if(p==='progress') html=pgProgress();
  else if(p==='profile')  html=pgProfile();
  else if(p==='session')  html=pgSession();
  else if(p==='help')     html=pgHelp();
  else if(p==='mind')     html=pgMind();
  else html=pgHome();
  root.innerHTML=html;
  root.classList.toggle('mind',p==='mind');
  root.style.animation='none';
  root.offsetHeight; // reflow
  root.style.animation='fadeup .4s ease both';
  bindPage(p);
  showBar();
  window.scrollTo(0,0);
}

/* ─────────────────────────────────────
   PAGES HTML
───────────────────────────────────── */
function legacyLine(st){
  if(!st.legacySessions&&!st.legacyMinutes)return '';
  return '<p style="margin-top:.4rem;font-size:.78rem;color:var(--dim)">سجل قديم: '+st.legacyMinutes+' دقيقة معلنة في '+st.legacySessions+' جلسة، ومدتها الفعلية غير معروفة</p>';
}
function pgHome(){
  var st=SMModel.stats(D);
  var pct=Math.min(100,((st.activeSeconds/60)%600)/6);
  return '<div class="grid2">'
    +'<div class="card"><span class="lbl">إحصائياتك</span>'
    +'<div class="statnum">'+fmtMinutes(st.activeSeconds)+'</div>'
    +'<span style="color:var(--dim);font-size:.82rem">دقيقة فعلية</span>'
    +'<div class="pbar"><div class="pfill" style="width:'+pct+'%"></div></div>'
    +'<p style="margin-top:.5rem;font-size:.85rem">🔥 <b>'+st.streak+'</b> يوم متواصل &nbsp;|&nbsp; 🧘 <b>'+st.sessions+'</b> جلسة</p>'
    +legacyLine(st)
    +'</div>'
    +'<div class="card"><span class="lbl">اليوم</span>'
    +'<p style="color:var(--dim);font-size:.85rem;margin-bottom:.8rem">تدربت <b style="color:var(--primary)">'+fmtMinutes(st.todaySeconds)+'</b> دقيقة اليوم</p>'
    +'<button class="btn btn-o" onclick="go(\'breathe\')">ابدأ تمرين تنفس</button> <button class="btn btn-s" onclick="openMind(\'mood\')">سجّل مزاجك</button>'
    +'</div></div>'
    +'<div class="card"><span class="lbl">اقتراح بحسب مزاجك</span>'
    +'<div class="mrow" id="hmood">'
    +['😰 قلق','😔 حزين','😐 محايد','🙂 بخير','😌 هادئ'].map(function(m){
      return '<button class="mbtn" onclick="suggestMood(this,\''+m+'\')" >'+m+'</button>';
    }).join('')
    +'</div><div id="msugg" style="margin-top:.7rem;font-size:.85rem;color:var(--dim)"></div>'
    +'</div>';
}
function suggestMood(el,m){
  document.querySelectorAll('#hmood .mbtn').forEach(function(b){b.classList.remove('on');});
  el.classList.add('on');
  var mp={
    '😰 قلق':['قد يساعدك التأريض بالحواس، أو تنفس هادئ بلا حبس للنفس.','mind','افتح التهدئة'],
    '😔 حزين':['خذ وقتك. يمكنك سماع صوت هادئ، أو التواصل مع شخص تثق به.','sounds','افتح الأصوات'],
    '😐 محايد':['جلسة قصيرة لملاحظة النفس قد تناسبك.','meditate','افتح التأمل'],
    '🙂 بخير':['يمكنك تجربة تأمل الامتنان.','meditate','افتح التأمل'],
    '😌 هادئ':['وقت مناسب لتأمل المندالا، أو لتركه كما هو.','meditate','افتح التأمل']
  }[m];
  document.getElementById('msugg').innerHTML='<p style="margin-bottom:.6rem">💡 '+mp[0]+' هذا اقتراح عام فقط.</p><button class="btn btn-o" onclick="go(\''+mp[1]+'\')">'+mp[2]+'</button>'
    +(m==='😰 قلق'||m==='😔 حزين'?' <button class="btn btn-s" onclick="go(\'help\')">أحتاج مساعدة</button>':'');
}

function pgSounds(){
  var tracks=[['rain','🌧️','مطر'],['ocean','🌊','بحر'],['forest','🌿','غابة'],['fire','🔥','نار'],['wind','🍃','ريح'],['night','🌙','ليل'],['white','〰️','أبيض'],['brown','🟤','بني'],['lofi','🎸','لوفي']];
  var rows=tracks.map(function(t){
    return '<div class="srow" id="sr_'+t[0]+'">'
      +'<span class="sicon">'+t[1]+'</span>'
      +'<span class="sname">'+t[2]+'</span>'
      +'<input type="range" min="0" max="1" step="0.01" value="0" data-tid="'+t[0]+'" class="svol">'
      +'<div class="bars" id="sb_'+t[0]+'" style="display:none"><span></span><span></span><span></span><span></span></div>'
      +'</div>';
  }).join('');
  return '<div class="card">'
    +'<span class="lbl">خلّاط الأصوات</span>'
    +'<div style="display:flex;align-items:center;gap:.6rem;padding:.5rem .7rem;background:var(--surface2);border-radius:.7rem;margin-bottom:.8rem">'
    +'<span>🔊</span><input type="range" min="0" max="1" step="0.01" value="0.7" id="mastervol" style="flex:1">'
    +'<span style="font-size:.75rem;color:var(--dim)">رئيسي</span>'
    +'</div>'
    +'<p style="font-size:.78rem;color:var(--dim);text-align:center;margin-bottom:.6rem">اسحب المؤشر لتشغيل وضبط كل صوت</p>'
    +rows
    +'<button class="btn btn-s" id="stopall" style="width:100%;margin-top:.7rem">⏹ إيقاف الكل</button>'
    +'</div>';
}

function pgSleep(){
  var stories=[['ocean','🌊','أمواج هادئة','استمع لنبض البحر… موجة تأتي وتذهب… جسمك يثقل…'],['forest','🌲','غابة ساحرة','أنت في غابة هادئة… صوت الريح بين الأشجار…'],['rain','🌧️','مطر على النافذة','قطرات المطر… إيقاع هادئ… دافئ في سريرك… نوماً هادئاً…'],['night','🌙','ليلة صيفية','نجوم تملأ السماء… صرصار يغرّد… نسيم لطيف…']];
  var cards=stories.map(function(s,i){
    return '<div class="sc'+(i===0?' on':'')+'" data-sid="'+s[0]+'" onclick="selStory(this,\''+s[0]+'\',\''+s[3]+'\')">'
      +'<span class="sico">'+s[1]+'</span><b>'+s[2]+'</b></div>';
  }).join('');
  return '<div class="card">'
    +'<span class="lbl">قصص النوم</span>'
    +'<div class="grid2" style="margin-bottom:1rem">'+cards+'</div>'
    +'<p id="stxt" style="font-family:\'Amiri\',serif;font-size:.95rem;text-align:center;color:var(--text);opacity:.8;line-height:2;min-height:52px">'+stories[0][3]+'</p>'
    +'<div style="display:flex;gap:.6rem;justify-content:center;margin-top:.9rem">'
    +'<button class="btn btn-g" id="splay">▶ تشغيل</button>'
    +'<button class="btn btn-s" id="sstop">⏹ إيقاف الكل</button>'
    +'</div></div>'
    +'<div class="card">'
    +'<span class="lbl">مؤقت إيقاف تلقائي</span>'
    +'<div class="tpres">'
    +'<button class="tp" data-m="15" onclick="setSleepTimer(15)">15 د</button>'
    +'<button class="tp" data-m="30" onclick="setSleepTimer(30)">30 د</button>'
    +'<button class="tp" data-m="45" onclick="setSleepTimer(45)">45 د</button>'
    +'<button class="tp" data-m="60" onclick="setSleepTimer(60)">60 د</button>'
    +'</div>'
    +'<p id="stimlbl" style="text-align:center;font-size:.78rem;color:var(--dim);margin-top:.4rem"></p>'
    +'<button class="btn btn-s" id="stcancel" style="display:block;margin:.6rem auto 0" hidden>إلغاء المؤقت</button>'
    +'</div>';
}

function pgProgress(){
  var st=SMModel.stats(D),hb=SMStore.habitsToday();
  var rows=D.sessions.slice(-10).reverse().map(function(m){
    var b=m.moodBefore,a=m.moodAfter,both=b!==null&&a!==null,ch=both?a-b:0;
    var ar=ch>0?'↑':ch<0?'↓':'→',cl=ch>0?'var(--primary)':ch<0?'#f87171':'var(--dim)';
    var mood=both?b+' '+ar+' '+a:b!==null?'قبل: '+b:a!==null?'بعد: '+a:'—';
    return '<div style="display:flex;justify-content:space-between;gap:.5rem;padding:.38rem 0;border-bottom:1px solid var(--border);font-size:.82rem">'
      +'<span style="color:var(--dim)">'+fmtDate(m.endedAt)+'</span><span>'+(m.legacy?'تأمل قديم':esc(m.title))+'</span><span>'+mood+'</span><span style="color:'+cl+'">'
      +(m.legacy?m.declaredMinutes+' د (معلنة)':fmtDuration(m.activeSeconds)+(m.completed?'':' (لم تكتمل)'))+'</span></div>';
  }).join('')||'<p style="color:var(--dim);text-align:center;font-size:.82rem">لا توجد جلسات بعد</p>';
  return '<div class="grid2">'
    +'<div class="card tc"><span class="lbl">إجمالي</span><div class="statnum">'+fmtMinutes(st.activeSeconds)+'</div><span style="color:var(--dim);font-size:.78rem">دقيقة فعلية</span>'+legacyLine(st)+'</div>'
    +'<div class="card tc"><span class="lbl">التواصل</span><div style="font-size:2rem">🔥</div><div class="statnum">'+st.streak+'</div><span style="color:var(--dim);font-size:.78rem">يوم متواصل</span></div>'
    +'</div>'
    +'<div class="card"><span class="lbl">آخر الجلسات</span>'+rows+'</div>'
    +'<div class="card"><span class="lbl">عادات اليوم</span>'
    +'<div class="habrow"><span>☀️ روتين صباحي</span><input type="checkbox" id="hm" '+(hb.morning?'checked':'')+'></div>'
    +'<div class="habrow"><span>🌙 روتين مسائي</span><input type="checkbox" id="he" '+(hb.evening?'checked':'')+'></div>'
    +'<button class="btn btn-s" id="savehab" style="width:100%;margin-top:.7rem">حفظ العادات</button>'
    +'</div>';
}

function pgProfile(){
  var st=SMModel.stats(D),g=D.settings.goals;
  return '<div class="card tc">'
    +'<p style="font-size:2.5rem">👤</p>'
    +'<div style="display:flex;justify-content:space-around">'
    +'<div><div class="statnum" style="font-size:1.4rem">'+st.sessions+'</div><div style="font-size:.72rem;color:var(--dim)">جلسة</div></div>'
    +'<div><div class="statnum" style="font-size:1.4rem">'+fmtMinutes(st.activeSeconds)+'</div><div style="font-size:.72rem;color:var(--dim)">دقيقة فعلية</div></div>'
    +'<div><div class="statnum" style="font-size:1.4rem">'+st.streak+'</div><div style="font-size:.72rem;color:var(--dim)">يوم🔥</div></div>'
    +'</div>'+legacyLine(st)+'</div>'
    +'<div class="card"><span class="lbl">أهدافي</span>'
    +'<label><input type="checkbox" id="gs" '+(g.stress?'checked':'')+'>تقليل التوتر والقلق</label>'
    +'<label><input type="checkbox" id="gsl" '+(g.sleep?'checked':'')+'>تحسين جودة النوم</label>'
    +'<label><input type="checkbox" id="gf" '+(g.focus?'checked':'')+'>زيادة التركيز</label>'
    +'<button class="btn btn-s" id="savegoals" style="width:100%;margin-top:.7rem">حفظ الأهداف</button>'
    +'</div>'
    +backupCard();
}

/* ─────────────────────────────────────
   BIND PAGE EVENTS
───────────────────────────────────── */
function savedLabel(btn,label){btn.textContent='✓ تم';setTimeout(function(){btn.textContent=label;},1500);}
function bindPage(p){
  if(p==='breathe'||p==='meditate') bindSetup(p);
  if(p==='session') bindSession();
  if(p==='mind') bindMind();
  if(p==='sounds') bindSounds();
  if(p==='sleep') bindSleep();
  if(p==='progress'){
    var sh=document.getElementById('savehab');
    if(sh)sh.onclick=function(){
      SMStore.saveHabits({morning:document.getElementById('hm').checked,evening:document.getElementById('he').checked})
        .then(function(){savedLabel(sh,'حفظ العادات');},saveFailed);
    };
  }
  if(p==='profile'){
    var sg=document.getElementById('savegoals');
    if(sg)sg.onclick=function(){
      SMStore.saveSettings({goals:{stress:document.getElementById('gs').checked,sleep:document.getElementById('gsl').checked,focus:document.getElementById('gf').checked}})
        .then(function(){savedLabel(sg,'حفظ الأهداف');},saveFailed);
    };
    bindBackup();
  }
}

/* ─────────────────────────────────────
   STARS
───────────────────────────────────── */
(function(){
  var c=document.getElementById('starCanvas'),ctx=c.getContext('2d'),stars=[];
  function resize(){c.width=window.innerWidth;c.height=window.innerHeight;stars=[];for(var i=0;i<180;i++)stars.push({x:Math.random()*c.width,y:Math.random()*c.height,r:Math.random()*1.1+.2,a:Math.random()*Math.PI*2,sp:.003+Math.random()*.006});}
  window.addEventListener('resize',resize);resize();
  (function draw(){ctx.clearRect(0,0,c.width,c.height);stars.forEach(function(s){s.a+=s.sp;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle='rgba(190,220,215,'+(0.15+.45*Math.abs(Math.sin(s.a)))+')';ctx.fill();});requestAnimationFrame(draw);})();
})();

/* ─────────────────────────────────────
   NAV BINDING (once, permanent)
───────────────────────────────────── */
document.getElementById('mainNav').addEventListener('click',function(e){
  var btn=e.target.closest('.nbtn');
  if(btn){var p=btn.getAttribute('data-p');if(p==='mind')openMind();else if(p)go(p);}
});
document.getElementById('sbargo').onclick=function(){go('session');};
document.getElementById('sbarend').onclick=function(){engine.stop();};
document.getElementById('helpbtn').onclick=function(){go('help');};

/* ─────────────────────────────────────
   INIT
───────────────────────────────────── */
SMStore.init(storageProblem).then(recoverSession).then(startMigration).catch(function(){
  notice('تعذر فتح مخزن البيانات. يمكنك استخدام التمارين، لكن لن يُحفظ أي تقدم الآن.',true);
  go('home');
});
