/* ─────────────────────────────────────
   SOUNDS ENGINE
───────────────────────────────────── */
var AC=null,MG=null,TN={};
function getAC(){if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();MG=AC.createGain();MG.gain.value=MASTER;MG.connect(AC.destination);}if(AC.state==='suspended')AC.resume();return AC;}
// Loops are made once on the phone and kept until the app closes.
var LOOPS={};
function mkBuf(type){
  if(LOOPS[type])return LOOPS[type];
  var x=SMNoise.make(type),buf=getAC().createBuffer(2,x.channels[0].length,x.rate);
  x.channels.forEach(function(c,i){buf.copyToChannel(c,i);});
  return LOOPS[type]=buf;
}
var MASTER=0.7,idleTmr=null;
// Moves a gain from the value heard now. Earlier ramps are dropped, or they would pull it back.
function rampGain(param,to,secs){
  var t=AC.currentTime,v=param.value;
  param.cancelScheduledValues(t);param.setValueAtTime(v,t);param.linearRampToValueAtTime(to,t+secs);
}
function playT(id,type,vol){
  stopT(id);
  var ac=getAC(),src=ac.createBufferSource(),g=ac.createGain();
  vol=parseFloat(vol);
  src.buffer=mkBuf(type);src.loop=true;
  g.gain.value=0;
  src.connect(g);g.connect(MG);src.start();
  rampGain(g.gain,vol,.6);
  TN[id]={src:src,gain:g,vol:vol};
  if(sleepEndsAt)scheduleSleepFade();
}
function stopT(id){
  var t=TN[id];if(!t)return;
  delete TN[id];
  rampGain(t.gain.gain,0,.35);
  setTimeout(function(){try{t.src.stop();}catch(e){}t.gain.disconnect();},400);
  restAudio();
}
function setTV(id,vol){var t=TN[id];if(t){t.vol=parseFloat(vol);rampGain(t.gain.gain,t.vol,.08);}}
function stopAllSounds(){Object.keys(TN).forEach(stopT);}
// Lets the phone switch audio off when nothing is playing.
function restAudio(){
  clearTimeout(idleTmr);
  idleTmr=setTimeout(function(){if(AC&&!Object.keys(TN).length&&AC.state==='running')AC.suspend();},2500);
}
function setMaster(v){
  MASTER=parseFloat(v);
  if(!MG)return;
  rampGain(MG.gain,MASTER,.08);
  if(sleepEndsAt)scheduleSleepFade();
}
// A short soft tone that marks a new step in a session.
function chime(freq){
  var ac=getAC(),o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+.02;
  o.frequency.value=freq;g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(.16,t+.04);g.gain.exponentialRampToValueAtTime(.0001,t+1.4);
  o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+1.5);
  restAudio();
}

/* ── Sounds page ── */
var TRACKS=[['rain','🌧️','مطر'],['ocean','🌊','بحر'],['forest','🌿','غابة'],['fire','🔥','نار'],['wind','🍃','ريح'],['night','🌙','ليل'],['white','〰️','أبيض'],['pink','🌸','وردي'],['brown','🟤','بني'],['lofi','🎸','لوفي']];
function pgSounds(){
  return '<div class="card"><span class="lbl">خلّاط الأصوات</span>'
    +'<label class="srow"><span class="sicon" aria-hidden="true">🔊</span><span class="sname">الكل</span><input type="range" min="0" max="1" step="0.01" id="mastervol" aria-label="مستوى كل الأصوات"></label>'
    +'<p class="hint">اسحب المؤشر لتشغيل كل صوت. ابدأ بمستوى منخفض، خصوصاً مع السماعات.</p>'
    +TRACKS.map(function(t){
      return '<label class="srow" id="sr_'+t[0]+'"><span class="sicon" aria-hidden="true">'+t[1]+'</span><span class="sname">'+t[2]+'</span>'
        +'<input type="range" min="0" max="1" step="0.01" value="0" data-tid="'+t[0]+'" class="svol" aria-label="مستوى صوت '+t[2]+'">'
        +'<span class="bars" id="sb_'+t[0]+'" aria-hidden="true" hidden><span></span><span></span><span></span><span></span></span></label>';
    }).join('')
    +'<button class="btn btn-s wide" id="stopall">⏹ إيقاف الكل</button></div>'
    +'<div class="card"><span class="lbl">مزجاتي</span><div id="mixes">'+mixesHtml()+'</div>'
    +'<label class="ta"><span>احفظ ما تسمعه الآن باسم</span><input type="text" id="mixname" maxlength="60" placeholder="مثلاً: مطر المساء"></label>'
    +'<button class="btn btn-g wide" id="mixsave">حفظ المزجة</button></div>'
    +evidenceHtml('noise');
}
function mixesHtml(){
  if(!D.mixes.length)return '<p class="hint">شغّل صوتاً أو أكثر، ثم احفظ المزجة لتعود إليها بضغطة.</p>';
  return D.mixes.map(function(m){
    var names=TRACKS.filter(function(t){return m.sounds[t[0]];}).map(function(t){return t[2];}).join(' + ');
    return '<div class="rec" data-id="'+esc(m.id)+'"><b class="txt">'+esc(m.name)+'</b><small>'+names+'</small><div class="recbtns"><button class="btn btn-o" data-mix>▶ تشغيل</button><button class="btn btn-s" data-mixdel>حذف</button></div></div>';
  }).join('');
}
function playMix(m){
  Object.keys(TN).forEach(function(id){if(!m.sounds[id])stopT(id);});
  Object.keys(m.sounds).forEach(function(id){if(TN[id])setTV(id,m.sounds[id]);else playT(id,id,m.sounds[id]);});
}
function bindSounds(){
  document.querySelectorAll('.svol').forEach(function(sl){
    sl.oninput=function(){
      var id=sl.getAttribute('data-tid'),v=parseFloat(sl.value);
      if(v<=0)stopT(id);else if(TN[id])setTV(id,v);else playT(id,id,v);
      markRow(id);
    };
  });
  var mv=document.getElementById('mastervol');mv.value=MASTER;mv.oninput=function(){setMaster(mv.value);};
  document.getElementById('stopall').onclick=function(){stopAllSounds();showSounds();};
  document.getElementById('mixsave').onclick=function(){
    var box=document.getElementById('mixname'),sounds={};
    TRACKS.forEach(function(t){if(TN[t[0]])sounds[t[0]]=TN[t[0]].vol;});
    if(!Object.keys(sounds).length){notice('شغّل صوتاً واحداً على الأقل، ثم احفظ المزجة.');return;}
    if(!box.value.trim()){notice('اكتب اسماً للمزجة.');box.focus();return;}
    SMStore.save('mixes',{name:box.value,sounds:sounds}).then(function(){box.value='';showMixes();notice('حفظنا المزجة.');},saveFailed);
  };
  showMixes();showSounds();
}
function showMixes(){
  var box=document.getElementById('mixes');if(!box)return;
  box.innerHTML=mixesHtml();
  function mixOf(b){var id=b.closest('.rec').getAttribute('data-id');return D.mixes.find(function(m){return m.id===id;});}
  box.querySelectorAll('[data-mix]').forEach(function(b){b.onclick=function(){playMix(mixOf(b));showSounds();};});
  box.querySelectorAll('[data-mixdel]').forEach(function(b){b.onclick=function(){
    var m=mixOf(b);
    SMStore.remove('mixes',m.id).then(function(){
      showMixes();
      notice('حذفنا المزجة.',false,{label:'تراجع',run:function(){SMStore.save('mixes',m).then(showMixes,saveFailed);}});
    },saveFailed);
  };});
}
function markRow(id){
  document.getElementById('sr_'+id).classList.toggle('on',!!TN[id]);
  document.getElementById('sb_'+id).hidden=!TN[id];
}
// Makes the sliders match what is really playing, for example after coming back to this page.
function showSounds(){
  document.querySelectorAll('.svol').forEach(function(sl){
    var id=sl.getAttribute('data-tid');
    sl.value=TN[id]?TN[id].vol:0;markRow(id);
  });
}

/* ─────────────────────────────────────
   SLEEP
───────────────────────────────────── */
var slStory='ocean',sleepEndsAt=0,sleepMins=0,sleepIv=null,SLEEP_FADE=30;
var STORIES=[['ocean','🌊','أمواج هادئة','استمع لنبض البحر… موجة تأتي وتذهب… دع جسمك يرتاح…'],['forest','🌲','غابة ساحرة','أنت في غابة هادئة… صوت الريح بين الأشجار…'],['rain','🌧️','مطر على النافذة','قطرات المطر… إيقاع هادئ… دافئ في سريرك… نوماً هادئاً…'],['night','🌙','ليلة صيفية','نجوم تملأ السماء… صرصار يغرّد… نسيم لطيف…']];
function storyText(){return STORIES.find(function(s){return s[0]===slStory;})[3];}
function pgSleep(){
  return '<div class="card"><span class="lbl">أصوات النوم</span><div class="grid2">'+STORIES.map(function(s){
      return '<button class="sc'+(s[0]===slStory?' on':'')+'" aria-pressed="'+(s[0]===slStory)+'" data-sid="'+s[0]+'"><span class="sico" aria-hidden="true">'+s[1]+'</span><b>'+s[2]+'</b></button>';
    }).join('')+'</div><p id="stxt" class="line tc">'+storyText()+'</p>'
    +'<div class="sbtns"><button class="btn btn-g" id="splay">▶ تشغيل</button><button class="btn btn-s" id="sstop">⏹ إيقاف الكل</button></div>'
    +'<button class="btn btn-s wide" data-to="g:presleep">جلسة قبل النوم</button></div>'
    +'<div class="card"><span class="lbl">مؤقت إيقاف تلقائي</span><div class="tpres">'
    +[15,30,45,60].map(function(m){return '<button class="tp" data-m="'+m+'">'+m+' د</button>';}).join('')+'</div>'
    +'<p id="stimlbl" class="hint tc"></p><button class="btn btn-s wide" id="stcancel" hidden>إلغاء المؤقت</button></div>'
    +'<div id="sleeplog">'+sleepLogHtml()+'</div>';
}
function bindSleep(){
  document.querySelectorAll('[data-sid]').forEach(function(b){b.onclick=function(){
    slStory=b.getAttribute('data-sid');
    document.querySelectorAll('[data-sid]').forEach(function(x){x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b);});
    document.getElementById('stxt').textContent=storyText();
    if(TN.sleep)playT('sleep',slStory,TN.sleep.vol);
  };});
  document.querySelectorAll('.tp[data-m]').forEach(function(b){b.onclick=function(){setSleepTimer(+b.getAttribute('data-m'));};});
  document.getElementById('splay').onclick=function(){
    if(TN.sleep)stopT('sleep');else playT('sleep',slStory,0.45);
    showSleep();
  };
  document.getElementById('sstop').onclick=function(){stopAllSounds();cancelSleepTimer();};
  document.getElementById('stcancel').onclick=cancelSleepTimer;
  bindSleepLog();
  showSleep();
}
function clock(sec){var s=Math.max(0,Math.ceil(sec));return Math.floor(s/60)+':'+(s%60<10?'0':'')+s%60;}
function showSleep(){
  var sp=document.getElementById('splay');if(!sp)return;
  sp.textContent=TN.sleep?'⏸ إيقاف':'▶ تشغيل';
  document.querySelectorAll('.tp[data-m]').forEach(function(b){b.classList.toggle('on',!!sleepEndsAt&&+b.getAttribute('data-m')===sleepMins);});
  document.getElementById('stimlbl').textContent=sleepEndsAt?'تتوقف كل الأصوات خلال '+clock((sleepEndsAt-Date.now())/1000):'اختر مدة الإيقاف التلقائي لكل الأصوات';
  document.getElementById('stcancel').hidden=!sleepEndsAt;
}
// The fade runs on the audio clock, so it stays on time when Chrome slows page timers in the background.
function scheduleSleepFade(){
  if(!MG)return;
  var t=AC.currentTime,left=Math.max(.1,(sleepEndsAt-Date.now())/1000),v=MG.gain.value;
  MG.gain.cancelScheduledValues(t);MG.gain.setValueAtTime(v,t);
  if(left>SLEEP_FADE+.2){
    MG.gain.linearRampToValueAtTime(MASTER,t+.1);
    MG.gain.setValueAtTime(MASTER,t+left-SLEEP_FADE);
  }
  MG.gain.linearRampToValueAtTime(0,t+left);
}
function setSleepTimer(mins){
  clearInterval(sleepIv);
  sleepMins=mins;sleepEndsAt=Date.now()+mins*60000;
  scheduleSleepFade();
  sleepIv=setInterval(sleepTick,1000);
  showSleep();
}
function sleepTick(){
  if(!sleepEndsAt)return;
  if(Date.now()<sleepEndsAt){showSleep();return;}
  endSleepTimer();stopAllSounds();
  // Restore the master level only after the tracks are gone.
  if(MG){MG.gain.cancelScheduledValues(AC.currentTime);setTimeout(function(){if(!sleepEndsAt)rampGain(MG.gain,MASTER,.05);},500);}
  showSleep();
  if(document.getElementById('stopall'))showSounds();
}
function endSleepTimer(){clearInterval(sleepIv);sleepIv=null;sleepEndsAt=0;sleepMins=0;}
function cancelSleepTimer(){
  if(sleepEndsAt){endSleepTimer();if(MG)rampGain(MG.gain,MASTER,.3);}
  showSleep();
}
document.addEventListener('visibilitychange',function(){if(!document.hidden)sleepTick();});
