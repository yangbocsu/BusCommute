// Both sources are cumulative. Send each new event to only one of them.
(() => {
  'use strict';
  if (window.switchingVersion) return;
  if (location.origin!=='https://yangbocsu.github.io'||!location.pathname.startsWith('/BusCommute/')) return;
  const legacy='https://buscommute-count-yb.relaxedtapioca64.chatgpt.site/api/count';
  const base='https://abacus.jasoncameron.dev/', ns='buscommute-yangbocsu-5a4b5d62';
  const names=['visitors','uses'], key='BusCommute.counter.v1.', $=id=>document.getElementById(id);
  const read=k=>{try{return localStorage.getItem(key+k)}catch{return null}};
  const save=(k,v)=>{try{localStorage.setItem(key+k,v)}catch{}};
  const json=(k,fallback)=>{try{return JSON.parse(read(k))??fallback}catch{return fallback}};
  const record=value=>value && typeof value==='object' && !Array.isArray(value) ? value : {};
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  function random(){
    try{return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')}
    catch{return null}
  }
  // Verified D1 snapshot at the upgrade. Never assume an unreachable source is empty.
  const prior={"visitors":1,"uses":2};
  const old=record(json('totals',{})), counts=record(json('parts',{})), sources=['original','public'];
  const migrated=!read('parts')&&names.every(n=>valid(old[n]));
  for (const source of sources) {
    counts[source]=record(counts[source]);
    for(const name of names){
      const c=counts[source][name];
      if(source==='original')counts[source][name]=Math.max(prior[name],valid(c)?c:0,migrated?old[name]:0);
      else if(!valid(c))delete counts[source][name];
    }
  }
  let id=read('id');
  if(!/^[a-f0-9]{32}$/.test(id)){const value=random();if(value)save('id',value);id=value&&read('id')===value?value:null}
  if(migrated&&id)save('registered','yes');
  // Read the shared queue again before claiming an event. Another tab
  // may already have uploaded it while this document was in the back cache.
  let memoryQueue=[], memoryOnly=false;
  function queued(){
    if(memoryOnly)return memoryQueue;
    const list=json('queue',[]);
    return Array.isArray(list)?list.filter(q=>/^query:[a-f0-9]{32}$/.test(q)):[];
  }
  function storeQueue(list){
    try{
      if(!memoryOnly){localStorage.setItem(key+'queue',JSON.stringify(list));return}
    }catch{memoryOnly=true}
    memoryQueue=list;
  }
  function enqueue(q){
    const list=queued();
    if(!list.includes(q)){list.push(q);storeQueue(list)}
  }
  const pending=read('pending');
  if(/^query:[a-f0-9]{32}$/.test(pending)){
    enqueue(pending);save('pending','');
  }
  const ready=new Set(), working=new Set();
  let refreshing=false,last=0;
  function paint(){
    for(const n of names){
      const total=counts.public[n]+counts.original[n];
      const value=valid(total)?total:old[n];
      const node=$(n);
      if(node)node.textContent=valid(value)?value.toLocaleString('zh-CN'):'—';
    }
  }
  function merge(source,part){
    for(const n of names)if(valid(part[n]))counts[source][n]=Math.max(counts[source][n]||0,part[n]);
    save('parts',JSON.stringify(counts));paint();
  }
  async function request(url,options={}){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try{
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal,...options});
      const d=await r.json().catch(()=>null);
      if(url.startsWith(base+'get/')&&r.status===404&&d?.error==='Key not found')return {value:0};
      if(!r.ok)throw Error('服务错误 '+r.status);
      if(!d)throw Error('响应异常');
      return d;
    }finally{clearTimeout(timer)}
  }
  async function access(channel,body){
    try{
      if(channel==='original'){
        const d=await request(legacy,body?{method:'POST',body,keepalive:true}:{});
        if(!names.every(n=>valid(d[n])))throw Error('响应异常');
        merge('original',d);
      }else{
        // Only a fixed counter name and a cache timestamp leave the browser.
        const url=base+(body?'hit/':'get/')+ns+'/'+channel+'?t='+Date.now();
        const d=await request(url,{keepalive:!!body});
        if(!valid(d.value))throw Error('响应异常');
        merge('public',{[channel]:d.value});
      }
      ready.add(channel);
      return true;
    }catch{
      ready.delete(channel);
      return false;
    }
  }
  function remove(q){storeQueue(queued().filter(x=>x!==q))}
  async function send(q){
    const visit=q.startsWith('visit:'), name=visit?'visitors':'uses';
    if((!visit&&!queued().includes(q))||working.has(q)||navigator.onLine===false||visit&&read('registered')==='yes')return;
    const channel=ready.has(name)?name:ready.has('original')?'original':null;
    if(!channel)return;
    working.add(q);
    // Public increments are not idempotent. Claim before navigation to avoid replay on return.
    if(channel!=='original'){if(visit)save('registered','yes');else remove(q)}
    const ok=await access(channel,q);
    if(ok){if(visit)save('registered','yes');else if(channel==='original')remove(q)}
    else{
      if(visit)save('registered','');
      else enqueue(q);
    }
    working.delete(q);paint();
  }
  async function refresh(){
    if(document.hidden||refreshing)return;
    if(navigator.onLine===false){paint();return}
    refreshing=true;last=Date.now();paint();
    try {
      const legacyRead=access('original');
      // A slow visitor lookup must not delay counting the current use.
      await Promise.all(names.map(async name=>{
        if(!await access(name))await legacyRead;
        if(name==='visitors'){
          if(id)await send('visit:'+id);
        }else{
          for(const q of queued())await send(q);
        }
      }));
      await legacyRead;
    } catch { /* Statistics are optional. Keep the last usable totals. */ }
    finally {refreshing=false;paint()}
  }
  function countUse(){
    const value=random();if(!value)return;
    const q='query:'+value;
    enqueue(q);
    void send(q).catch(()=>{});
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('#reloadArrivals');
    if((button&&!button.disabled)||e.target.closest?.('#cards a.direct'))countUse();
  },{capture:true,passive:true});
  window.addEventListener('online',refresh);
  window.addEventListener('offline',paint);
  document.addEventListener('visibilitychange',()=>{if(Date.now()-last>60000)refresh()});
  // No retry loop or periodic network work when a counter is down.
  // Once per new document or browser reload. Returning through browser
  // history, switching foreground tabs and provider polling are not opens.
  const nav=window.performance?.getEntriesByType?.('navigation')?.[0];
  const restored=nav?.type==='back_forward'||window.performance?.navigation?.type===2;
  if(!restored)countUse();
  paint();refresh();
})();
