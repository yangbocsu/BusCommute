// Both sources are cumulative. Send each new event to only one of them.
(() => {
  'use strict';
  if (location.origin!=='https://yangbocsu.github.io'||!location.pathname.startsWith('/BusCommute/')) return;
  const legacy='https://buscommute-count-yb.relaxedtapioca64.chatgpt.site/api/count';
  const base='https://abacus.jasoncameron.dev/', ns='buscommute-yangbocsu-5a4b5d62';
  const names=['visitors','uses'], key='BusCommute.counter.v1.', $=id=>document.getElementById(id);
  const read=k=>{try{return localStorage.getItem(key+k)}catch{return null}};
  const save=(k,v)=>{try{localStorage.setItem(key+k,v)}catch{}};
  const json=(k,fallback)=>{try{return JSON.parse(read(k))??fallback}catch{return fallback}};
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  // Verified D1 snapshot at the upgrade. Never assume an unreachable source is empty.
  const prior={"visitors":1,"uses":2};
  const old=json('totals',{}), counts=json('parts',{}), sources=['original','public'];
  const migrated=!read('parts')&&names.every(n=>valid(old[n]));
  for (const source of sources) {
    if (!counts[source]||typeof counts[source]!=='object') counts[source]={};
    for(const name of names){
      const c=counts[source][name];
      if(source==='original')counts[source][name]=Math.max(prior[name],valid(c)?c:0,migrated?old[name]:0);
      else if(!valid(c))delete counts[source][name];
    }
  }
  let id=read('id');
  if(!/^[a-f0-9]{32}$/.test(id)){save('id',random());id=read('id')}
  if(migrated&&id)save('registered','yes');
  let queue=json('queue',[]);
  queue=Array.isArray(queue)?queue.filter(q=>/^query:[a-f0-9]{32}$/.test(q)):[];
  const pending=read('pending');
  if(/^query:[a-f0-9]{32}$/.test(pending)&&!queue.includes(pending)){
    queue.push(pending);save('queue',JSON.stringify(queue));save('pending','');
  }
  const ready=new Set(), errors=new Map(), working=new Set();
  let refreshing=false,last=0,retryTimer,attempt=0;
  function paint(){
    for(const n of names){
      const v=counts.public[n]??(ready.has('original')?0:undefined);
      $(n).textContent=valid(v)?(v+counts.original[n]).toLocaleString('zh-CN'):'—';
    }
    const note=$('statNote'), retry=$('statRetry');
    const full=ready.size===3, have=names.every(n=>valid(counts.public[n]));
    let status='';
    if(navigator.onLine===false)status=have?'离线 · 上次同步的数据':'离线 · 联网后自动同步';
    else if(refreshing&&!ready.size)status=have?'正在更新上次统计…':'正在同步统计…';
    else if(!full){
      const reason=[...errors.values()][0]||'等待同步';
      if(ready.has('visitors')&&ready.has('uses'))status='历史部分为上次同步值';
      else if(ready.has('original'))status='部分统计未更新 · '+reason;
      else status=have?'部分数据未更新 · '+reason:'统计'+reason;
    }
    if(queue.length>0&&!working.size)status+=(status?' · ':'')+queue.length+' 次待同步';
    note.textContent=status;
    retry.hidden=(!status||refreshing||navigator.onLine===false);
  }
  function merge(source,part){
    for(const n of names)if(valid(part[n]))counts[source][n]=Math.max(counts[source][n]||0,part[n]);
    save('parts',JSON.stringify(counts));paint();
  }
  async function request(url,options={}){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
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
      ready.add(channel);errors.delete(channel);
      return true;
    }catch(e){
      ready.delete(channel);
      errors.set(channel,e.name==='AbortError'?'连接超时':/^(服务错误|响应异常)/.test(e.message)?e.message:'连接失败');
      return false;
    }
  }
  function schedule(){
    if(retryTimer||attempt>=3||navigator.onLine===false)return;
    retryTimer=setTimeout(()=>{retryTimer=null;refresh()},[4000,15000,30000][attempt++]);
  }
  function remove(q){queue=queue.filter(x=>x!==q);save('queue',JSON.stringify(queue))}
  async function send(q){
    const visit=q.startsWith('visit:'), name=visit?'visitors':'uses';
    if((!visit&&!queue.includes(q))||working.has(q)||navigator.onLine===false||visit&&read('registered')==='yes')return;
    const channel=ready.has(name)?name:ready.has('original')?'original':null;
    if(!channel)return;
    working.add(q);
    // Public increments are not idempotent. Claim before navigation to avoid replay on return.
    if(channel!=='original'){if(visit)save('registered','yes');else remove(q)}
    const ok=await access(channel,q);
    if(ok){if(visit)save('registered','yes');else remove(q)}
    else{
      if(visit)save('registered','');
      else if(!queue.includes(q)){queue.push(q);save('queue',JSON.stringify(queue))}
      schedule();
    }
    working.delete(q);paint();
  }
  async function flush(){
    if(id)await send('visit:'+id);
    for(const q of [...queue])await send(q);
    paint();
  }
  async function refresh(){
    if(document.hidden||refreshing)return;
    if(navigator.onLine===false){paint();return}
    refreshing=true;last=Date.now();paint();
    const legacyRead=access('original');
    await Promise.all(names.map(n=>access(n)));
    if(ready.has('visitors')&&ready.has('uses'))await flush();
    await legacyRead;
    await flush();
    refreshing=false;
    if(ready.size===3){attempt=0;clearTimeout(retryTimer);retryTimer=null}
    else if(!ready.has('visitors')||!ready.has('uses'))schedule();
    paint();
  }
  document.addEventListener('click',e=>{
    if(!e.target.closest?.('#cards a.direct'))return;
    const q='query:'+random();queue.push(q);save('queue',JSON.stringify(queue));
    void send(q);
  },{capture:true,passive:true});
  $('statRetry').addEventListener('click',()=>{attempt=0;return refresh()});
  window.addEventListener('online',refresh);
  window.addEventListener('offline',paint);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  document.addEventListener('visibilitychange',()=>{if(Date.now()-last>1500)refresh()});
  setInterval(()=>{if(Date.now()-last>=55000)refresh()},60000);
  paint();refresh();
})();
