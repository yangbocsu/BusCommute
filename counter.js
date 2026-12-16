// Separate from route rendering. Never wait for analytics before navigation.
(() => {
  'use strict';
  if (location.origin !== 'https://yangbocsu.github.io' || !location.pathname.startsWith('/BusCommute/')) return;
  const endpoint = 'https://buscommute-count-yb.relaxedtapioca64.chatgpt.site/api/count';
  const key = 'BusCommute.counter.v1.', el = id => document.getElementById(id);
  const read = k => {try {return localStorage.getItem(key+k)} catch {return null}};
  const save = (k,v) => {try {localStorage.setItem(key+k,v)} catch {}};
  const valid = id => /^[0-9a-f]{32}$/.test(id);
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
  let visitor = read('id'), registered = false, current, last = 0;
  if (!valid(visitor)) {
    save('id',random());
    visitor = read('id');
  }
  function show(data, cached=false) {
    if (!data || ![data.visitors,data.uses].every(x=>Number.isSafeInteger(x)&&x>=0)) throw Error();
    if (current && (data.visitors<current.visitors || data.uses<current.uses)) return;
    current = data;
    for(const name of ['visitors','uses']) el(name).textContent=data[name].toLocaleString('zh-CN');
    el('statNote').textContent=cached?'上次同步的数据':'';
    if (!cached) save('totals',JSON.stringify(data));
  }
  try {show(JSON.parse(read('totals')),true)} catch {}
  function unavailable() {
    el('statNote').textContent=current?'当前显示上次同步的数据':'统计暂不可用';
  }
  async function sync(body) {
    if (navigator.onLine===false) {unavailable();return}
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),6500);
    try {
      const res=await fetch(endpoint,{
        method:body?'POST':'GET',body,credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',keepalive:!!body,signal:controller.signal
      });
      if (!res.ok) throw Error();
      show(await res.json());
      if(body?.startsWith('visit:')) registered=true;
      if(body?.startsWith('query:') && read('pending')===body) save('pending','');
    } catch { unavailable() } finally { clearTimeout(timer) }
  }
  function refresh() {
    if (document.hidden) return;
    last=Date.now();
    const pending=read('pending');
    if (/^query:[0-9a-f]{32}$/.test(pending)) sync(pending);
    sync(!registered && valid(visitor) ? 'visit:'+visitor : undefined);
  }
  document.addEventListener('click',event=>{
    if (!event.target.closest?.('#cards a.direct') || navigator.onLine===false) return;
    const body='query:'+random();
    save('pending',body);
    sync(body);
  },{capture:true,passive:true});
  window.addEventListener('online',refresh);
  window.addEventListener('offline',unavailable);
  window.addEventListener('pageshow',e=>{if (e.persisted) refresh()});
  document.addEventListener('visibilitychange',()=>{if(Date.now()-last>2000) refresh()});
  setInterval(()=>{if (Date.now()-last>=60000) refresh()},60000);
  refresh();
})();
