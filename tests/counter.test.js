const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../counter.js'),'utf8');
const store=new Map(),requests=[],seen=new Set();
const prefix='BusCommute.counter.v1.';
let extra={visitors:0,uses:0}, original={visitors:1,uses:2};
const tick=()=>new Promise(r=>setImmediate(r));
function boot(cfg={}){
  const handlers={},listen=(n,fn)=>handlers[n]=fn;
  const elements={visitors:{},uses:{}};
  const context={
    location:{origin:'https://yangbocsu.github.io',pathname:'/BusCommute/'},
    document:{hidden:!!cfg.hidden,getElementById:i=>elements[i],addEventListener:listen},
    window:{addEventListener:listen,switchingVersion:cfg.redirect,
      performance:{getEntriesByType:()=>[{type:cfg.type||'navigate'}]}},
    localStorage:{getItem:k=>{if(cfg.denied)throw Error();return store.get(k)??null},setItem:(k,v)=>{if(cfg.denied)throw Error();store.set(k,v)}},
    navigator:{onLine:!cfg.offline},crypto,AbortController,setTimeout:()=>1,clearTimeout(){},setInterval(){},
    fetch:async (url,opt)=>{
      requests.push({url,opt});
      assert.equal(opt.credentials,'omit');assert.equal(opt.referrerPolicy,'no-referrer');
      if(url.includes('chatgpt.site')){
        if(cfg.noLegacy)throw Error();
        if(opt.body&&!seen.has(opt.body)){seen.add(opt.body);original[opt.body.startsWith('visit:')?'visitors':'uses']++}
        return {ok:true,json:async()=>({...original})};
      }
      assert.equal(opt.body,undefined);
      const match=url.match(/^https:\/\/abacus\.jasoncameron\.dev\/(get|hit)\/buscommute-[a-z0-9-]+\/(visitors|uses)\?t=\d+$/);
      assert.ok(match);
      if(cfg.noPublic)throw Error();
      const [,op,n]=match;
      if(n==='visitors'&&cfg.blockVisitors)await cfg.blockVisitors;
      if(op==='hit'){assert.ok(opt.keepalive);extra[n]++}
      if(!extra[n])return {status:404,ok:false,json:async()=>({error:'Key not found'})};
      return {ok:true,json:async()=>({value:extra[n]})};
    }};
  vm.runInNewContext(src,context);
  return {elements,handlers,context,click:(match='#cards a.direct',disabled=false)=>
    handlers.click({target:{closest:sel=>sel===match?{disabled}:null}})};
}
(async()=>{
  const cfg={noLegacy:true};
  let d=boot(cfg);await tick();
  assert.equal(d.elements.visitors.textContent,'2');
  assert.equal(d.elements.uses.textContent,'3');
  assert.deepEqual(extra,{visitors:1,uses:1});
  for(const other of ['#goBtn','#settingsBtn','#autoArrivals','.board-once','#cards','#queryClose'])d.click(other);
  d.click('#reloadArrivals',true);
  d.handlers.visibilitychange();await d.handlers.online();await tick();
  assert.equal(extra.uses,1);
  d.click('#reloadArrivals');d.click();d.click();await tick();
  assert.equal(d.elements.uses.textContent,'6');assert.deepEqual(extra,{visitors:1,uses:4});
  d=boot({...cfg,type:'reload'});await tick();
  assert.deepEqual(extra,{visitors:1,uses:5});
  d=boot({...cfg,type:'back_forward'});await tick();assert.equal(extra.uses,5);
  let n=requests.length;boot({redirect:true});await tick();assert.equal(requests.length,n);
  d=boot({offline:true});d.click();d.click('#reloadArrivals');await tick();
  assert.equal(requests.length,n);assert.equal(d.elements.visitors.textContent,'2');
  assert.equal(JSON.parse(store.get(prefix+'queue')).length,3);
  d.context.navigator.onLine=true;await d.handlers.online();await tick();assert.equal(extra.uses,8);
  await d.handlers.online();assert.equal(extra.uses,8);
  store.clear();d=boot({noPublic:true});await tick();assert.equal(original.visitors,2);
  d.click();await tick();assert.equal(original.uses,4);assert.equal(d.elements.uses.textContent,'—');
  d=boot();await tick();assert.equal(d.elements.uses.textContent,'13');assert.equal(d.elements.visitors.textContent,'3');
  d=boot({noLegacy:true,noPublic:true});await tick();
  assert.equal(d.elements.visitors.textContent,'3');assert.equal(d.elements.uses.textContent,'13');
  store.clear();store.set(prefix+'parts','123');const outage={noLegacy:true,noPublic:true};d=boot(outage);await tick();assert.equal(d.elements.visitors.textContent,'—');
  d.click();d.click();await tick();
  outage.noPublic=false;await d.handlers.online();await tick();
  assert.equal(extra.uses,12);assert.equal(extra.visitors,2);
  store.clear();store.set(prefix+'id','a'.repeat(32));store.set(prefix+'totals',JSON.stringify(original));
  d=boot();await tick();assert.equal(extra.visitors,2);
  d=boot({denied:true});await tick();assert.equal(extra.visitors,2);assert.equal(extra.uses,14);
  // Two offline windows may both observe the same pending queue.
  const first=boot({offline:true}),second=boot({offline:true});
  first.context.navigator.onLine=second.context.navigator.onLine=true;
  await Promise.all([first.handlers.online(),second.handlers.online()]);
  assert.equal(extra.uses,16);assert.deepEqual(JSON.parse(store.get(prefix+'queue')),[]);
  first.click('#reloadArrivals');await tick();assert.equal(extra.uses,17);
  let release;
  d=boot({blockVisitors:new Promise(r=>{release=r})});await tick();
  assert.equal(extra.uses,18);release();await tick();
  d=boot({hidden:true});await tick();assert.equal(extra.uses,18);
  d.context.document.hidden=false;d.handlers.visibilitychange();await tick();
  assert.equal(extra.uses,19);
  console.log('PASS one count per open, reload, refresh or query, visitor deduplication, outages, offline windows, history, redirects, slow visitor channel and privacy');
})().catch(e=>{console.error(e);process.exitCode=1});
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
assert.doesNotMatch(html+src,/statLine|statNote|statRetry|重试统计|历史部分为上次同步值/);
