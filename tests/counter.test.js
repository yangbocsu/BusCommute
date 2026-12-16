const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../counter.js'),'utf8');
const db=new Map(),visitors=new Set(),uses=new Set(),requests=[];
const tick=()=>new Promise(r=>setImmediate(r));
function boot({offline=false,fail=false,denied=false}={}){
  const elements={visitors:{},uses:{},statNote:{}},handlers={};
  const listen=(name,fn)=>handlers[name]=fn;
  const context={
    location:{origin:'https://yangbocsu.github.io',pathname:'/BusCommute/'},
    document:{getElementById:i=>elements[i],addEventListener:listen},window:{addEventListener:listen},
    localStorage:{getItem:k=>{if(denied)throw Error();return db.get(k)??null},setItem:(k,v)=>{if(denied)throw Error();db.set(k,v)}},
    navigator:{onLine:!offline},crypto,AbortController,setTimeout,clearTimeout,setInterval(){},
    fetch:async (url,opt)=>{
      requests.push(opt);assert.equal(opt.credentials,'omit');assert.equal(opt.referrerPolicy,'no-referrer');
      if(opt.body){
        assert.match(opt.body,/^(query|visit):[0-9a-f]{32}$/);
        (opt.body.startsWith('visit:')?visitors:uses).add(opt.body);
      }
      if(fail)throw Error();
      return {ok:true,json:async()=>({visitors:visitors.size,uses:uses.size})};
    }};
  vm.runInNewContext(src,context);
  return {elements,handlers,click:(yes=true)=>handlers.click({target:{closest:sel=>yes&&sel==='#cards a.direct'}})};
}
(async()=>{
  let d=boot();await tick();assert.equal(d.elements.visitors.textContent,'1');
  d.click(false);assert.equal(uses.size,0);
  d.click();d.click();await tick();assert.equal(d.elements.uses.textContent,'2');
  assert.equal(requests.at(-1).keepalive,true);
  d=boot();await tick();assert.equal(visitors.size,1);assert.equal(uses.size,2);
  d=boot({fail:true});d.click();await tick();assert.ok(d.elements.statNote.textContent.includes('上次'));
  d=boot();await tick();assert.equal(uses.size,3);assert.equal(d.elements.uses.textContent,'3');
  let n=requests.length;d=boot({offline:true});d.click();await tick();assert.equal(requests.length,n);
  assert.equal(d.elements.visitors.textContent,'1');
  db.clear();d=boot({denied:true});await tick();assert.equal(visitors.size,1);
  d=boot();await tick();assert.equal(d.elements.visitors.textContent,'2');
  console.log('PASS browser identity, click, refresh, failed request replay, offline, storage denial and privacy');
})().catch(e=>{console.error(e);process.exitCode=1});
