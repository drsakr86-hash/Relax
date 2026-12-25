/* Exercise pages, the running-session page, and what happens when a session ends. */
var engine=SMSession.create({now:Date.now,setTimer:function(f,ms){return setTimeout(f,ms);},clearTimer:function(id){clearTimeout(id);}});
var SV=null;        // the session on screen: {id,type,name,view,total,moodBefore}
var ENDED=null;     // the summary shown after it: {name,completed,activeSeconds,saved,id}
var PICK={breath:'basic',tab:'guided',guided:'breath',calm:'ground',scene:'beach',mins:{},mood:null};
var wake=null,visRaf=null,lastKept=0;
var CALM=window.matchMedia('(prefers-reduced-motion: reduce)');

/* ── Choosing ── */
function byId(list,id){return list.find(function(x){return x.id===id;});}
function chips(list,on,attr){
  return '<div class="mtabs" role="group">'+list.map(function(x){
    return '<button class="mtab'+(x.id===on?' on':'')+'" aria-pressed="'+(x.id===on)+'" '+attr+'="'+x.id+'">'+(x.icon?x.icon+' ':'')+x.name+'</button>';
  }).join('')+'</div>';
}
function minutesFor(key,ex){return PICK.mins[key]||ex.mins[0];}
// A star keeps the exercise on the home page. The name is the one openTarget() understands.
function favButton(target){
  var on=D.settings.favorites.indexOf(target)>=0;
  return '<button class="btn btn-s wide" id="xfav" data-fav="'+target+'" aria-pressed="'+on+'">'+(on?'★ في المفضلة':'☆ أضف إلى المفضلة')+'</button>';
}
function setupHtml(key,ex,target){
  var m=minutesFor(key,ex),max=ex.max||60;
  return '<div class="field"><span>المدة بالدقائق</span><div class="tpres">'
    +ex.mins.map(function(n){return '<button class="tp'+(n===m?' on':'')+'" data-min="'+n+'" aria-pressed="'+(n===m)+'">'+n+'</button>';}).join('')
    +(ex.fixed?'':'<input type="number" id="cmin" min="1" max="'+max+'" inputmode="numeric" aria-label="مدة أخرى بالدقائق، من 1 إلى '+max+'" placeholder="أخرى"'+(ex.mins.indexOf(m)<0?' value="'+m+'"':'')+'>')+'</div></div>'
    +'<div class="field"><span>كيف تشعر الآن؟ (اختياري، 1 سيئ و5 جيد)</span><div class="mrow">'
    +[1,2,3,4,5].map(function(n){return '<button class="mbtn'+(PICK.mood===n?' on':'')+'" data-mood="'+n+'" aria-pressed="'+(PICK.mood===n)+'">'+n+'</button>';}).join('')+'</div></div>'
    +'<button class="btn btn-g wide" id="xstart">ابدأ</button>'+favButton(target);
}
function cautionList(list){return '<ul class="care">'+list.map(function(c){return '<li>'+c+'</li>';}).join('')+'</ul>';}
function pgBreathe(){
  var ex=byId(BREATHS,PICK.breath);
  return '<div class="card"><span class="lbl">تمرين التنفس</span>'+chips(BREATHS,ex.id,'data-breath')
    +'<p class="how">'+ex.how+'</p>'+cautionList(ex.cautions)+setupHtml('b:'+ex.id,ex,'b:'+ex.id)+'</div>';
}
var MED_TABS=[{id:'guided',icon:'📖',name:'موجه'},{id:'mandala',icon:'🔮',name:'مندالا'},{id:'body',icon:'🧘',name:'مسح الجسم'},{id:'visual',icon:'🌅',name:'تخيّل'},{id:'calm',icon:'🍃',name:'تهدئة'}];
// The meditation picked on the page, in one shape for all tabs.
function pickedMeditation(){
  if(PICK.tab==='mandala')return {key:'mandala',target:'m:mandala',ex:MANDALA,type:'mandala',view:'mandala',name:MANDALA.name,lines:MANDALA.lines};
  if(PICK.tab==='body')return {key:'body',target:'m:body',ex:BODYSCAN,type:'bodyscan',view:'body',name:BODYSCAN.name,lines:BODYSCAN.lines};
  if(PICK.tab==='visual'){
    var sc=byId(SCENES,PICK.scene);
    return {key:'visual',target:'v:'+sc.id,ex:{mins:[2,5,10]},type:'visual',view:'scene',scene:sc.id,name:'تخيّل: '+sc.name,lines:[sc.first].concat(SCENE_LINES)};
  }
  var g=PICK.tab==='calm'?byId(CALMING,PICK.calm):byId(GUIDED,PICK.guided);
  return {key:'g:'+g.id,target:(PICK.tab==='calm'?'calm:':'g:')+g.id,ex:g,type:g.type||'guided',view:'text',name:g.name,lines:g.lines,phases:g.phases};
}
function pgMeditate(){
  var p=pickedMeditation();
  var goal=PICK.tab==='visual'?'تخيّل مكان هادئ بتفاصيله. إن أزعجك المشهد فاختر غيره.':p.ex.goal;
  return '<div class="card"><span class="lbl">التأمل</span>'+chips(MED_TABS,PICK.tab,'data-mt')
    +(PICK.tab==='guided'?chips(GUIDED,PICK.guided,'data-guided'):PICK.tab==='visual'?chips(SCENES,PICK.scene,'data-sc'):PICK.tab==='calm'?chips(CALMING,PICK.calm,'data-calmex'):'')
    +'<p class="how">'+goal+'</p>'+(p.ex.level?'<p class="how"><b>المستوى:</b> '+p.ex.level+'<br><b>قد يفيدك في:</b> '+p.ex.benefit+'</p>':'')
    +cautionList((p.ex.cautions||[]).concat(MEDITATION_NOTE))+setupHtml(p.key,p.ex,p.target)+'</div>'
    +evidenceHtml(p.ex.evidence||'mindful');
}
function bindSetup(page){
  var key,ex,root=document.getElementById('root');
  if(page==='breathe'){ex=byId(BREATHS,PICK.breath);key='b:'+ex.id;}
  else{var p=pickedMeditation();ex=p.ex;key=p.key;}
  function on(attr,set){
    root.querySelectorAll('['+attr+']').forEach(function(b){
      b.onclick=function(){set(b.getAttribute(attr));redraw(page);
        var again=root.querySelector('['+attr+'="'+b.getAttribute(attr)+'"]');if(again)again.focus();};
    });
  }
  on('data-breath',function(v){PICK.breath=v;});
  on('data-mt',function(v){PICK.tab=v;});
  on('data-guided',function(v){PICK.guided=v;});
  on('data-calmex',function(v){PICK.calm=v;});
  on('data-sc',function(v){PICK.scene=v;});
  on('data-min',function(v){PICK.mins[key]=+v;});
  on('data-mood',function(v){PICK.mood=PICK.mood===+v?null:+v;});
  // No redraw here: the box loses focus as "ابدأ" is pressed, and redrawing would swallow that press.
  var box=document.getElementById('cmin');
  if(box)box.oninput=function(){
    var n=Math.round(+box.value);
    PICK.mins[key]=n?Math.min(ex.max||60,Math.max(1,n)):ex.mins[0];
    root.querySelectorAll('[data-min]').forEach(function(b){
      var same=+b.getAttribute('data-min')===PICK.mins[key];
      b.classList.toggle('on',same);b.setAttribute('aria-pressed',same);
    });
  };
  if(box)box.onchange=function(){if(box.value)box.value=PICK.mins[key];};
  document.getElementById('xfav').onclick=function(){
    var t=this.getAttribute('data-fav'),list=D.settings.favorites,on=list.indexOf(t)>=0;
    SMStore.saveSettings({favorites:on?list.filter(function(x){return x!==t;}):list.concat(t)})
      .then(function(){if(PAGE===page){redraw(page);document.getElementById('xfav').focus({preventScroll:true});}},saveFailed);
  };
  document.getElementById('xstart').onclick=function(){
    if(engine.info()){notice('لديك جلسة لم تنتهِ بعد. تابعها أو أنهها أولاً.');return;}
    if(ex.gate==='always'||ex.gate==='once'&&!D.settings.cautionsRead[ex.id])askCautions(page,ex);
    else startPicked(page);
  };
}
// Redraws the page in place, without the entry animation.
function redraw(page){
  document.getElementById('root').innerHTML=page==='breathe'?pgBreathe():pgMeditate();
  bindSetup(page);
}
function askCautions(page,ex){
  document.getElementById('root').innerHTML='<div class="card"><h2 tabindex="-1" id="ctitle">قبل أن تبدأ: '+ex.name+'</h2>'
    +'<p class="how">'+(ex.how||ex.goal)+'</p>'+cautionList(ex.cautions)
    +'<button class="btn btn-g wide" id="cok">قرأت ذلك وأريد البدء</button>'
    +'<button class="btn btn-s wide" id="calt">'+(page==='breathe'?'أفضّل التنفس الطبيعي':'أفضّل الاسترخاء دون شد')+'</button><button class="btn btn-s wide" id="cno">رجوع</button></div>';
  document.getElementById('ctitle').focus({preventScroll:true});window.scrollTo(0,0);
  document.getElementById('cok').onclick=function(){
    if(ex.gate==='once'){
      var read=Object.assign({},D.settings.cautionsRead);read[ex.id]=true;
      SMStore.saveSettings({cautionsRead:read}).catch(function(){}); // asked again next time
    }
    startPicked(page);
  };
  document.getElementById('calt').onclick=function(){if(page==='breathe')PICK.breath='natural';else PICK.calm='relax';go(page);};
  document.getElementById('cno').onclick=function(){go(page);};
}

/* ── Running ── */
function startPicked(page){
  var spec,secs,line;
  if(page==='breathe'){
    var ex=byId(BREATHS,PICK.breath);
    secs=minutesFor('b:'+ex.id,ex)*60;
    if(ex.phases)secs=SMSession.wholeRounds(ex.phases,secs);
    line=ex.phases?SMSession.phases(ex.phases):SMSession.lines(ex.lines,secs);
    spec={type:'breathing',view:ex.phases?'orb':'text',name:ex.name,phases:ex.phases,count:ex.lines&&ex.lines.length};
  }else{
    var p=pickedMeditation();
    secs=minutesFor(p.key,p.ex)*60;
    if(p.phases)secs=SMSession.wholeRounds(p.phases,secs);
    line=p.phases?SMSession.phases(p.phases):SMSession.lines(p.lines,secs);
    spec={type:p.type,view:p.view,name:p.name,scene:p.scene,count:p.phases?0:p.lines.length,quiet:p.ex.quiet};
  }
  SV=Object.assign(spec,{id:SMStore.newId(),moodBefore:PICK.mood});
  ENDED=null;PICK.mood=null;lastKept=0;
  engine.start(line,secs,{step:onStep,tick:onTick,pause:onPause,resume:onResume,end:onEnd});
  holdScreen(true);
  go('session');
}
function pgSession(){
  if(ENDED)return endedHtml();
  var view={
    orb:'<div class="orb-wrap"><div class="orip"></div><div class="orip"></div><div class="orip"></div><div class="orb" id="sorb"><div class="orb-in"></div></div></div>',
    mandala:'<div class="tc" id="smandala">'+mandalaSvg()+'</div>',
    body:'<div class="tc">'+bodySvg()+'</div>',
    scene:'<canvas id="vcan" width="340" height="155"></canvas>',text:''
  }[SV.view];
  return '<div class="card tc session" id="scard"><span class="lbl">'+SV.name+'</span>'+view
    +'<p id="stext" class="'+(SV.view==='orb'?'phase':'line')+'" aria-live="polite"></p><p id="sround"></p>'
    +'<div class="pbar"><div class="pfill" id="sfill" style="width:0"></div></div>'
    +'<p>المتبقي <b id="sleft"></b></p><p id="sstate" role="status"></p>'
    +'<div class="sbtns"><button class="btn btn-g" id="spause"></button><button class="btn btn-s" id="sstopx">إنهاء</button></div>'
    +'<div class="cues">'+(SV.quiet?'<p>هذه الجلسة بلا نغمات ولا اهتزاز.</p>':'<label><input type="checkbox" id="qchime"> نغمة عند كل خطوة</label><label><input type="checkbox" id="qvibrate"> اهتزاز</label>')
    +'<label><input type="checkbox" id="qvoice"> قراءة النص بصوت الهاتف</label><p id="qnote"></p></div></div>';
}
function bindSession(){
  if(ENDED){bindEnded();return;}
  document.getElementById('spause').onclick=function(){
    if(engine.info().status==='running')engine.pause();else engine.resume();
  };
  document.getElementById('sstopx').onclick=function(){engine.stop();};
  ['chime','vibrate','voice'].forEach(function(k){
    var el=document.getElementById('q'+k);
    if(!el)return;
    el.checked=D.settings.cues[k];
    el.onchange=function(){
      var c=Object.assign({},D.settings.cues);c[k]=el.checked;
      SMStore.saveSettings({cues:c}).catch(saveFailed);
      if(k==='voice'){if(!el.checked)hush();voiceNote();}
    };
  });
  voiceNote();
  if(SV.view==='mandala')buildPetals();
  engine.show();showState();
}
function showState(why){
  var i=engine.info(),b=document.getElementById('spause');
  if(i&&b){
    var on=i.status==='running';
    b.textContent=on?'إيقاف مؤقت':'متابعة';
    document.getElementById('scard').classList.toggle('held',!on);
    document.getElementById('sstate').textContent=on?'':why==='hidden'?'توقفت الجلسة مؤقتاً لأنك غادرت التطبيق.':why==='sleep'?'توقفت الجلسة مؤقتاً لأن الهاتف كان في وضع السكون.':'الجلسة متوقفة مؤقتاً.';
  }
  drawScene();showBar();
}
// A paused session stays reachable from every other page.
function showBar(){
  var bar=document.getElementById('sbar'),i=engine.info();
  bar.hidden=!i||PAGE==='session';
  if(!bar.hidden)document.getElementById('sbarname').textContent='جلسة متوقفة: '+SV.name;
}
function onStep(st,ms,fresh){
  var t=document.getElementById('stext'),item=st.item,running=engine.info().status==='running';
  var say=typeof item==='string'?item:item.t||item.n;
  if(t&&t.textContent!==say)t.textContent=say;
  if(SV.view==='orb')moveOrb(st,ms,running);
  if(SV.view==='body')document.querySelectorAll('.bhl').forEach(function(e){e.classList.toggle('lit',item.ids.indexOf(e.id)>=0);});
  var r=document.getElementById('sround');
  if(r)r.textContent=SV.view==='orb'?'الجولة '+(st.round+1):SV.count?'الخطوة '+(st.index+1)+' من '+SV.count:'';
  if(fresh&&running)cue(say,SV.view==='orb'&&item.n==='استنشق'?528:396);
}
function moveOrb(st,ms,running){
  var o=document.getElementById('sorb');if(!o)return;
  var phases=SV.phases;
  var from=st.round===0&&st.index===0?1:phases[(st.index+phases.length-1)%phases.length].size;
  var done=(ms-st.from)/(st.to-st.from);
  // Jump to where the ball belongs now, then move for the rest of the phase.
  o.style.transition='none';o.style.transform='scale('+(from+(st.item.size-from)*done)+')';
  if(!running)return;
  o.offsetHeight; // reflow
  o.style.transition='transform '+(st.to-ms)+'ms ease-in-out';o.style.transform='scale('+st.item.size+')';
}
function onTick(i){
  var l=document.getElementById('sleft');
  if(l){l.textContent=clock(i.remaining);document.getElementById('sfill').style.width=(i.ms/i.total*100)+'%';}
  if(i.ms-lastKept>=10000){lastKept=i.ms;keepActive(i);}
}
function record(active,completed,startedAt){
  return {id:SV.id,type:SV.type,title:SV.name,startedAt:new Date(startedAt).toISOString(),
    activeSeconds:active,completed:completed,moodBefore:SV.moodBefore,moodAfter:null};
}
// A small copy that survives if Android closes the app in the middle of a session.
function keepActive(i){SMStore.keepActive(record(i.ms/1000,false,i.startedAt));}
function onPause(why){
  hush();holdScreen(false);keepActive(engine.info());
  showState(why);engine.show();
}
function onResume(){holdScreen(true);showState();}
function onEnd(r){
  var s=SV,saved=r.completed||r.activeSeconds>=60;
  hush();holdScreen(false);
  ENDED={id:s.id,name:s.name,completed:r.completed,activeSeconds:Math.round(r.activeSeconds),saved:saved};
  if(r.completed)cue('انتهت الجلسة',330);
  var done=saved?SMStore.addSession(record(r.activeSeconds,r.completed,r.startedAt)).then(SMStore.dropActive):Promise.resolve(SMStore.dropActive());
  ENDED.done=done;
  done.catch(function(e){ENDED=null;saveFailed(e);if(PAGE==='session')go('home');});
  if(PAGE==='session')go('session');else{
    ENDED=null;showBar();
    notice(saved?'أنهيت الجلسة وسجّلنا '+fmtDuration(Math.round(r.activeSeconds))+'.':'أنهيت الجلسة. كانت أقل من دقيقة، فلم نسجلها.');
  }
}
function endedHtml(){
  var e=ENDED,t=fmtDuration(e.activeSeconds);
  return '<div class="card tc session"><span class="lbl">'+e.name+'</span><h2 tabindex="-1" id="etitle">'+(e.completed?'اكتملت الجلسة ✨':'أنهيت الجلسة')+'</h2>'
    +'<p>'+(e.completed?'سجّلنا '+t+'.':e.saved?'سجّلنا '+t+' كجلسة غير مكتملة. كل وقت تمنحه لنفسك محسوب.':'كانت أقل من دقيقة، فلم نسجلها.')+'</p>'
    +(e.saved?'<div class="field" id="eask"><span>كيف تشعر بعدها؟ (اختياري، 1 سيئ و5 جيد)</span><div class="mrow">'
      +[1,2,3,4,5].map(function(n){return '<button class="mbtn" data-after="'+n+'">'+n+'</button>';}).join('')+'</div></div>':'')
    +'<button class="btn btn-g wide" id="eok">تم</button></div>';
}
function bindEnded(){
  document.getElementById('etitle').focus({preventScroll:true});
  document.getElementById('eok').onclick=function(){ENDED=null;go('home');};
  document.querySelectorAll('[data-after]').forEach(function(b){
    b.onclick=function(){
      var n=+b.getAttribute('data-after');
      var id=ENDED.id;
      ENDED.done.then(function(){return SMStore.setMoodAfter(id,n);}).then(function(){
        var a=document.getElementById('eask');
        if(a)a.innerHTML='<p>'+(n<=2?'شكراً لأنك سجّلت ذلك. ليس مطلوباً أن تشعر بتحسن بعد كل جلسة. إن كان الضيق شديداً أو مستمراً فالحديث مع شخص تثق به أو مختص قد يساعد.':'تم حفظ إجابتك.')+'</p>';
      }).catch(saveFailed);
    };
  });
}
// A session cut off by Android is kept as incomplete, with the time counted until then.
function recoverSession(){
  var a=SMStore.readActive();
  if(!a)return Promise.resolve();
  var known=D.sessions.some(function(s){return s.id===a.id;});
  if(known||a.activeSeconds<60){SMStore.dropActive();return Promise.resolve();}
  return SMStore.addSession(a).then(function(){
    SMStore.dropActive();
    notice('أُغلق التطبيق أثناء جلسة «'+a.title+'». سجّلنا '+fmtDuration(Math.round(a.activeSeconds))+' كجلسة غير مكتملة.');
  }).catch(saveFailed);
}

/* ── Cues, voice, screen ── */
function cue(text,freq){
  var c=D.settings.cues,loud=!(SV&&SV.quiet); // a pre-sleep session never rings or shakes the phone
  if(c.chime&&loud)try{chime(freq);}catch(e){}
  if(c.vibrate&&loud&&navigator.vibrate)navigator.vibrate(60);
  if(c.voice)speak(text);
}
// Only voices stored on the phone, so no text is sent to a server.
function arabicVoice(){
  return window.speechSynthesis?speechSynthesis.getVoices().find(function(v){return /^ar/i.test(v.lang)&&v.localService;}):null;
}
function speak(text){
  var v=arabicVoice();if(!v)return;
  var u=new SpeechSynthesisUtterance(text);u.voice=v;u.lang=v.lang;u.rate=.85;
  speechSynthesis.cancel();speechSynthesis.speak(u);
}
function hush(){if(window.speechSynthesis)speechSynthesis.cancel();}
function voiceNote(){
  var n=document.getElementById('qnote');
  if(n)n.textContent=D.settings.cues.voice&&!arabicVoice()?'لا يوجد صوت عربي محفوظ على هذا الهاتف. يمكنك إضافته من إعدادات تحويل النص إلى كلام.':'';
}
if(window.speechSynthesis&&speechSynthesis.addEventListener)speechSynthesis.addEventListener('voiceschanged',voiceNote);
// Keeps the screen on during a session, since a locked screen pauses it.
function holdScreen(on){
  if(wake){wake.then(function(w){if(w)w.release();}).catch(function(){});wake=null;}
  if(on&&navigator.wakeLock)wake=navigator.wakeLock.request('screen').catch(function(){return null;});
}
// Drawn on every second screen refresh: smooth enough for slow scenes, at half the work.
function drawScene(){
  cancelAnimationFrame(visRaf);
  var c=document.getElementById('vcan'),i=engine.info();
  if(!c||!SV)return;
  var ctx=c.getContext('2d'),draw={beach:dBeach,forest:dForest,mountain:dMtn,cosmos:dCosmos}[SV.scene];
  visT+=.016;ctx.clearRect(0,0,c.width,c.height);draw(ctx,c.width,c.height);
  if(i&&i.status==='running'&&!CALM.matches)visRaf=requestAnimationFrame(function(){visRaf=requestAnimationFrame(drawScene);});
}
document.addEventListener('visibilitychange',function(){if(document.hidden)engine.pause('hidden');});

/* ── Help ── */
function pgHelp(){
  return '<div class="card help"><h2>إن كنت تمر بوقت صعب</h2>'
    +'<p>يؤسفنا أنك تمر بهذا. لست مضطراً لمواجهته وحدك، وطلب المساعدة خطوة مفهومة.</p>'
    +'<h3>إن كنت في خطر الآن، أو تفكر في إيذاء نفسك</h3><ul class="care">'
    +'<li>اتصل بالإسعاف أو الطوارئ في بلدك الآن، أو توجه إلى أقرب مستشفى.</li>'
    +'<li>اتصل بشخص تثق به، وأخبره بوضوح بما تشعر به، واطلب منه البقاء معك.</li>'
    +'<li>لا تبقَ وحدك، وابتعد عن أي شيء قد تؤذي نفسك به.</li></ul>'
    +'<h3>متى تطلب مساعدة مختص؟</h3><ul class="care">'
    +'<li>إذا استمر الحزن أو القلق أو صعوبة النوم أسابيع، أو أثّر على عملك أو علاقاتك أو يومك.</li>'
    +'<li>إذا زاد ضيقك أثناء التمارين أو بعدها.</li></ul>'
    +'<h3>حدود هذا التطبيق</h3><p>SerenMind أداة للاسترخاء والتثقيف الذاتي. لا يشخّص ولا يعالج، وليس بديلاً عن الطبيب أو المعالج. لا يراقبك أحد من خلاله، ولا يستطيع طلب النجدة نيابة عنك.</p></div>';
}
