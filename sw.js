const CACHE='bus-commute-shell-V0208';
const CURRENT=['./route-core.js?v=V0208','./query.css?v=V0208','./query.js?v=V0208','./city.js?v=V0208','./arrivals.js?v=V0208','./app.js?v=V0208','./counter.js?v=V0208','./routes.json?v=V0208'];
const PREVIOUS='./versions/V0207/';
const archive=['route-core.js','query.css','query.js','city.js','arrivals.js','app.js','counter.js']
  .map(file=>PREVIOUS+file+'?v=V0207').concat(PREVIOUS+'routes.json');
const documents=['./index.html',PREVIOUS+'index.html'];
const assets=[...CURRENT,...archive,'./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
const absolute=file=>new URL(file,self.registration.scope).href;
const cached=new Set(assets.map(absolute));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll([...documents,...assets].map(path=>new Request(absolute(path),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith('bus-commute-shell-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
  if(request.mode==='navigate'){
    // Check for a new release online. Never serve the root HTML for beta or the archive.
    const target=new URL(request.url);
    target.search=target.hash='';
    const page=documents.find(path=>absolute(path)===target.href||new URL('.',absolute(path)).href===target.href);
    if(!page)return;
    event.respondWith((async()=>{
      let response;
      try { response=await fetch(request); if(response.ok)return response; } catch {}
      return await (await caches.open(CACHE)).match(absolute(page)) || response || Response.error();
    })());
  }else if(cached.has(request.url)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).catch(()=>null)
      .then(hit=>hit||fetch(request)));
  }
});
