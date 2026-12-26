const CACHE='bus-commute-shell-V0209';
const CURRENT=['./route-core.js?v=V0209','./query.css?v=V0209','./query.js?v=V0209','./city.js?v=V0209','./arrivals.js?v=V0209','./app.js?v=V0209','./counter.js?v=V0209','./routes.json?v=V0209'];
const versions=['V0208','V0207'];
const documents=['./index.html',...versions.map(v=>'./versions/'+v+'/index.html')];
const archive=versions.flatMap(v=>{
  const dir='./versions/'+v+'/';
  return ['route-core.js','query.css','query.js','city.js','arrivals.js','app.js','counter.js']
    .map(file=>dir+file+'?v='+v).concat(dir+'routes.json'+(v==='V0207'?'':'?v='+v));
});
const assets=[...CURRENT,...archive,'./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
const absolute=file=>new URL(file,self.registration.scope).href;
const cached=new Set(assets.map(absolute));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Versioned assets are immutable. Reuse normal HTTP cache entries on
  // installation instead of forcing all scripts and styles to download twice.
  await cache.addAll([...documents,...assets].map(path=>new Request(absolute(path),{
    cache:documents.includes(path)?'reload':'default'
  })));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith('bus-commute-shell-')&&k!==CACHE).map(k=>caches.delete(k)));
  if(self.registration.navigationPreload){
    try{await self.registration.navigationPreload.enable()}catch{}
  }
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
      try { response=await event.preloadResponse; } catch {}
      try { response=response||await fetch(request); if(response.ok)return response; } catch {}
      return await (await caches.open(CACHE)).match(absolute(page)) || response || Response.error();
    })());
  }else if(cached.has(request.url)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).catch(()=>null)
      .then(hit=>hit||fetch(request)));
  }
});
