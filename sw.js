const CACHE='bus-commute-shell-V0207';
const SHELL=['./','./index.html','./route-core.js?v=V0207','./query.css?v=V0207','./query.js?v=V0207','./city.js?v=V0207','./arrivals.js?v=V0207','./app.js?v=V0207','./counter.js?v=V0207','./routes.json','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bus-commute-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin||!request.url.startsWith(self.registration.scope))return;
  // Cache only the app shell, never third-party real-time transit data.
  const shellUrl=SHELL.map(p=>new URL(p,self.registration.scope).href);
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match(new URL('./index.html',self.registration.scope).href)));
  }else if(shellUrl.includes(request.url)){
    event.respondWith(fetch(request).then(r=>r.ok?r:caches.match(request).then(c=>c||r)).catch(()=>caches.match(request)));
  }
});
