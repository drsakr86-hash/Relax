/* Installing, working offline, and new versions. */
var INSTALL=null,NEWER=null,reloading=false;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();INSTALL=e;if(PAGE==='more')go('more',true);});
window.addEventListener('appinstalled',function(){INSTALL=null;if(PAGE==='more')go('more',true);});
function installHtml(){
  return INSTALL?'<button class="tool" id="install"><span class="sicon">📲</span><span><b>ثبّت التطبيق</b><small>أيقونة على الشاشة الرئيسية، وبياناتك تبقى كما هي</small></span></button>':'';
}
function bindInstall(){
  var b=document.getElementById('install');
  if(b)b.onclick=function(){var e=INSTALL;INSTALL=null;e.prompt();e.userChoice.then(function(){if(PAGE==='more')go('more',true);});};
}
function offerUpdate(worker){
  NEWER=worker;
  notice('توجد نسخة أحدث من التطبيق. بياناتك لا تتأثر بالتحديث.',false,{label:'تحديث',run:function(){
    if(engine.info()){notice('أنهِ جلستك أولاً، ثم حدّث من هنا.',false,{label:'تحديث',run:function(){offerUpdate(NEWER);}});return;}
    reloading=true;NEWER.postMessage('update');
  }});
}
function startOffline(){
  var sw=navigator.serviceWorker;if(!sw)return;
  sw.addEventListener('controllerchange',function(){if(reloading)location.reload();});
  // updateViaCache: the browser always asks the server whether sw.js changed.
  sw.register('sw.js',{updateViaCache:'none'}).then(function(reg){
    if(reg.waiting&&sw.controller)offerUpdate(reg.waiting);
    reg.addEventListener('updatefound',function(){
      var w=reg.installing;
      w.addEventListener('statechange',function(){if(w.state==='installed'&&sw.controller)offerUpdate(w);});
    });
    // An installed app can stay open for days, so ask again when the user returns to it.
    document.addEventListener('visibilitychange',function(){if(!document.hidden&&navigator.onLine)reg.update().catch(function(){});});
  }).catch(function(){}); // without it the app still works while online
}
