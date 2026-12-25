/* Keeps a copy of the app's own files, so it opens without internet. It never touches the user's records:
   those are in IndexedDB and localStorage, which this file does not open.
   VERSION and FILES are written by tools/stamp.js. Run it after changing any app file. */
var VERSION='824a1f258d11';
var FILES=["./","manifest.webmanifest","css/app.css","fonts/amiri-arabic-400-normal.woff2","fonts/amiri-latin-400-normal.woff2","fonts/fonts.css","fonts/tajawal-arabic-400-normal.woff2","fonts/tajawal-arabic-500-normal.woff2","fonts/tajawal-arabic-700-normal.woff2","fonts/tajawal-latin-400-normal.woff2","fonts/tajawal-latin-500-normal.woff2","fonts/tajawal-latin-700-normal.woff2","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","js/app.js","js/backup.js","js/exercises.js","js/insights.js","js/mind-content.js","js/mind.js","js/model.js","js/noise.js","js/pages.js","js/pwa.js","js/scenes.js","js/session-ui.js","js/session.js","js/sleep-log.js","js/sound.js","js/store.js"];
var PREFIX='serenmind-',CACHE=PREFIX+VERSION;

self.addEventListener('install',function(e){
  // Either every file arrives or this version is not installed. 'reload' skips old copies in the browser's cache.
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(FILES.map(function(f){return new Request(f,{cache:'reload'});}));
  }));
});
// A new version waits until the user agrees, so a page never mixes old and new files.
self.addEventListener('message',function(e){if(e.data==='update')self.skipWaiting();});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k.indexOf(PREFIX)===0&&k!==CACHE;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var url=new URL(e.request.url),home=new URL('./',self.location).href;
  if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
  var page=e.request.mode==='navigate'&&(url.origin+url.pathname===home||url.pathname.slice(-11)==='/index.html');
  e.respondWith(caches.open(CACHE).then(function(c){
    return c.match(page?'./':e.request,{ignoreSearch:true}).then(function(hit){return hit||fetch(e.request);});
  }));
});
