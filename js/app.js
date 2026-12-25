/* ─────────────────────────────────────
   DATA HELPERS (storage lives in store.js)
───────────────────────────────────── */
var D=SMStore.data;
function esc(v){return String(v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fmtMinutes(sec){return sec<600?String(Math.round(sec/6)/10):String(Math.floor(sec/60));}
function fmtDuration(sec){return sec<60?sec+' ث':fmtMinutes(sec)+' د';}
function fmtDate(v){return new Date(v).toLocaleDateString('ar');}
// action: an optional extra button, {label,run}.
function notice(msg,isError,action){
  var n=document.getElementById('notice');
  n.textContent='';
  var t=document.createElement('span');t.textContent=msg;n.appendChild(t);
  if(action){var a=document.createElement('button');a.className='btn btn-o';a.textContent=action.label;a.onclick=function(){n.hidden=true;action.run();};n.appendChild(a);}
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
var PAGE='home';
// Pages reached from "المزيد" light up that button in the bottom bar.
var UNDER_MORE=['sounds','sleep','progress','profile','help'];
var PAGES={home:pgHome,breathe:pgBreathe,meditate:pgMeditate,mind:pgMind,more:pgMore,sounds:pgSounds,sleep:pgSleep,progress:pgProgress,profile:pgProfile,session:pgSession,help:pgHelp};
// back: true when the phone's back button asked for this page, so no new history step is made.
function go(p,back){
  // Leaving a session pauses it, so nothing runs behind another page.
  if(p!=='session')engine.pause();
  if(p==='session'&&!engine.info()&&!ENDED)p='home';
  if(p!=='session')ENDED=null;
  if(!PAGES[p])p='home';
  PAGE=p;
  if(!back)remember();
  var lit=p==='session'?(SV&&SV.type==='breathing'?'breathe':'meditate'):UNDER_MORE.indexOf(p)>=0?'more':p;
  document.querySelectorAll('.nbtn').forEach(function(b){
    var on=b.getAttribute('data-p')===lit;
    b.classList.toggle('on',on);
    if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  var root=document.getElementById('root');
  root.innerHTML=PAGES[p]();
  root.classList.toggle('mind',p==='mind');
  root.style.animation='none';
  root.offsetHeight; // reflow
  root.style.animation='';
  bindPage(p);
  showBar();
  window.scrollTo(0,0);
}
// The phone's back button moves between pages instead of closing the app.
function remember(){
  var st={p:PAGE,view:MIND.view,kind:MIND.kind},old=history.state;
  if(old&&old.p===st.p&&(st.p!=='mind'||old.view===st.view&&old.kind===st.kind))return;
  if(old&&old.p)history.pushState(st,'');else history.replaceState(st,'');
}
window.addEventListener('popstate',function(e){
  var st=e.state;if(!st||!st.p)return;
  if(st.p==='mind'){MIND={view:st.view||'hub',kind:st.kind,edit:null};FORM=null;}
  go(st.p,true);
});
// Opens an exercise or a tool by its short name, such as 'b:basic', 'g:breath', 'calm:pmr' or 'mind:mood'.
function openTarget(t){
  var a=t.split(':'),k=a[0],id=a[1];
  if(k==='b'&&byId(BREATHS,id)){PICK.breath=id;go('breathe');}
  else if(k==='g'&&byId(GUIDED,id)){PICK.tab='guided';PICK.guided=id;go('meditate');}
  else if(k==='calm'&&byId(CALMING,id)){PICK.tab='calm';PICK.calm=id;go('meditate');}
  else if(k==='v'&&byId(SCENES,id)){PICK.tab='visual';PICK.scene=id;go('meditate');}
  else if(k==='m'&&(id==='mandala'||id==='body')){PICK.tab=id;go('meditate');}
  else if(k==='mind'){if(FORMS[id])openMind('entry',id);else openMind(id);}
  else go(k);
}
function targetName(t){
  var a=t.split(':'),list={b:BREATHS,g:GUIDED,calm:CALMING,v:SCENES}[a[0]],x=list&&byId(list,a[1]);
  return x?(x.icon?x.icon+' ':'')+(a[0]==='v'?'تخيّل: ':'')+x.name:t==='m:mandala'?MANDALA.name:t==='m:body'?BODYSCAN.name:null;
}

/* ─────────────────────────────────────
   PAGES HTML
───────────────────────────────────── */
/* ─────────────────────────────────────
   BIND PAGE EVENTS
───────────────────────────────────── */
function savedLabel(btn,label){btn.textContent='✓ تم';setTimeout(function(){btn.textContent=label;},1500);}
function bindPage(p){
  document.querySelectorAll('#root [data-to]').forEach(function(b){b.onclick=function(){openTarget(b.getAttribute('data-to'));};});
  if(p==='home') bindHome();
  if(p==='breathe'||p==='meditate') bindSetup(p);
  if(p==='session') bindSession();
  if(p==='mind') bindMind();
  if(p==='more') bindInstall();
  if(p==='sounds') bindSounds();
  if(p==='sleep') bindSleep();
  if(p==='progress') bindProgress();
  if(p==='profile') bindProfile();
}

/* ─────────────────────────────────────
   STARS: drawn once and dimmed with CSS, so an idle screen costs almost nothing
───────────────────────────────────── */
(function(){
  var c=document.getElementById('starCanvas'),ctx=c.getContext('2d'),w=0;
  function draw(){
    if(window.innerWidth===w)return; // the address bar changes only the height
    w=c.width=window.innerWidth;c.height=Math.max(window.innerHeight,screen.height);
    for(var i=0;i<180;i++){
      ctx.beginPath();ctx.arc(Math.random()*c.width,Math.random()*c.height,Math.random()*1.1+.2,0,Math.PI*2);
      ctx.fillStyle='rgba(190,220,215,'+(.15+.45*Math.random())+')';ctx.fill();
    }
  }
  window.addEventListener('resize',draw);draw();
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
history.replaceState(null,''); // a reload starts a new trail for the back button
SMStore.init(storageProblem).then(recoverSession).then(startMigration).catch(function(){
  notice('تعذر فتح مخزن البيانات. يمكنك استخدام التمارين، لكن لن يُحفظ أي تقدم الآن.',true);
  go('home');
}).then(startOffline);
