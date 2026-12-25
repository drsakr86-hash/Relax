/* ─────────────────────────────────────
   SOUNDS ENGINE
───────────────────────────────────── */
var AC=null,MG=null,TN={};
function getAC(){if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();MG=AC.createGain();MG.gain.value=MASTER;MG.connect(AC.destination);}if(AC.state==='suspended')AC.resume();return AC;}
function mkBuf(type){
  var ac=getAC(),sr=ac.sampleRate,buf=ac.createBuffer(2,sr*5,sr);
  for(var ch=0;ch<2;ch++){
    var d=buf.getChannelData(ch);
    if(type==='rain'){var b0=0,b1=0,b2=0,b3=0,b4=0,b5=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;d[i]=(b0+b1+b2+b3+b4+b5+w*.5362)*.11;if(Math.random()<.003)d[i]+=(Math.random()*2-1)*.4;}}
    else if(type==='ocean'){var b0=0,b1=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.969*b1+w*.153852;d[i]=(b0+b1)*.3*(0.5+0.5*Math.sin(2*Math.PI*i/(sr*6)));}}
    else if(type==='forest'){var b0=0,b1=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.55*b1+w*.5329522;d[i]=(b0+b1)*.05;if(Math.random()<.0002){var f=1200+Math.random()*800;for(var j=0;j<300&&(i+j)<d.length;j++)d[i+j]+=Math.sin(2*Math.PI*f*(j/sr))*(1-j/300)*.12;}}}
    else if(type==='wind'){var b0=0,b1=0,b2=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.8665*b2+w*.3104856;d[i]=(b0+b1+b2)*.1*(0.4+0.6*Math.sin(2*Math.PI*i/(sr*3)+ch));}}
    else if(type==='fire'){var b0=0,b1=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.8665*b1+w*.3104856;d[i]=(b0+b1)*.13;if(Math.random()<.004){var cl=Math.floor(20+Math.random()*50);for(var j=0;j<cl&&(i+j)<d.length;j++)d[i+j]+=(Math.random()*2-1)*(1-j/cl)*.45;}}}
    else if(type==='night'){for(var i=0;i<d.length;i++){var t2=i/sr,ph=(t2*4)%1;d[i]=ph<.3?Math.sin(2*Math.PI*(4000+200*Math.sin(t2*12))*(i/sr))*(ph/.3)*.1:0;d[i]+=(Math.random()*2-1)*.008;}}
    else if(type==='white'){for(var i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*.5;}
    else if(type==='brown'){var last=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;last=(last+w*.02)/1.02;d[i]=last*3;}}
    else if(type==='lofi'){for(var i=0;i<d.length;i++)d[i]=Math.sin(i*.018)*.25+(Math.random()-.5)*.08;}
  }
  return buf;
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

function bindSounds(){
  document.querySelectorAll('.svol').forEach(function(sl){
    sl.oninput=function(){
      var id=sl.getAttribute('data-tid'),v=parseFloat(sl.value);
      var row=document.getElementById('sr_'+id),bars=document.getElementById('sb_'+id);
      if(v>0){if(!TN[id])playT(id,id,v);else setTV(id,v);if(row)row.classList.add('on');if(bars)bars.style.display='flex';}
      else{stopT(id);if(row)row.classList.remove('on');if(bars)bars.style.display='none';}
    };
  });
  var mv=document.getElementById('mastervol');mv.value=MASTER;mv.oninput=function(){setMaster(mv.value);};
  document.getElementById('stopall').onclick=function(){stopAllSounds();showSounds();};
  showSounds();
}
// Makes the sliders match what is really playing, for example after coming back to this page.
function showSounds(){
  document.querySelectorAll('.svol').forEach(function(sl){
    var id=sl.getAttribute('data-tid'),t=TN[id];
    sl.value=t?t.vol:0;
    document.getElementById('sr_'+id).classList.toggle('on',!!t);
    document.getElementById('sb_'+id).style.display=t?'flex':'none';
  });
}

/* ─────────────────────────────────────
   SLEEP
───────────────────────────────────── */
var slStory='ocean',sleepEndsAt=0,sleepMins=0,sleepIv=null,SLEEP_FADE=30;
function selStory(el,id,txt){
  document.querySelectorAll('[data-sid]').forEach(function(e){e.classList.remove('on');});
  el.classList.add('on');slStory=id;
  var t=document.getElementById('stxt');if(t)t.textContent=txt;
  if(TN.sleep)playT('sleep',id,TN.sleep.vol);
}
function bindSleep(){
  document.getElementById('splay').onclick=function(){
    if(TN.sleep)stopT('sleep');else playT('sleep',slStory,0.45);
    showSleep();
  };
  document.getElementById('sstop').onclick=function(){stopAllSounds();cancelSleepTimer();};
  document.getElementById('stcancel').onclick=cancelSleepTimer;
  showSleep();
}
function clock(sec){var s=Math.max(0,Math.ceil(sec));return Math.floor(s/60)+':'+(s%60<10?'0':'')+s%60;}
function showSleep(){
  var sp=document.getElementById('splay');if(!sp)return;
  sp.textContent=TN.sleep?'⏸ إيقاف':'▶ تشغيل';
  document.querySelectorAll('.tp').forEach(function(b){b.classList.toggle('on',!!sleepEndsAt&&+b.getAttribute('data-m')===sleepMins);});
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
