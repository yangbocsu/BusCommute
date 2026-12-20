const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const C=require('../route-core'), db=require('../routes.json'), html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'), js=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
class Element {
  style={setProperty:(k,v)=>{this.style[k]=String(v)}};
  constructor(tag='div'){this.tagName=tag;this.children=[];this.hidden=false;this.value='';this.attributes={};this.events={};this.className='';this.textContent='';this.classList={toggle(){}}}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  setAttribute(k,v){this.attributes[k]=v}
  addEventListener(k,f){this.events[k]=f}
  fire(k){this.events[k]?.({preventDefault(){}})}
}
const traverse=(root,tag)=>{const all=[];function walk(e){if(e.tagName===tag)all.push(e);e.children.forEach(walk)}walk(root);return all};
assert(!html.includes('modeToggle'));assert(!js.includes('iframe'));assert(!js.includes('embed'));
const storageMap=new Map(),storage={removeItem:k=>storageMap.delete(k),getItem:k=>storageMap.get(k)??null,setItem:(k,v)=>storageMap.set(k,v)};
async function boot(){
  const dom={};for(const match of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g))dom[match[2]]=new Element(match[1]);
  dom.queryPanel.showModal=()=>{};
  const events={};
  dom.pageshow=()=>events.pageshow({persisted:true});
  const window={createCityVisit:require('../city'),BusCommuteCore:C,BusQuery:{
    cityUrl:text=>'https://h5.mygolbs.com/index.html?areacode=xiangshan001&text='+text,
    prepare:()=>{dom.prepared=true},open:(route,full)=>{dom.queried=route;dom.full=full}
  },localStorage:storage,addEventListener(k,f){events[k]=f}};
  const context={window,document:{addEventListener(){},getElementById:id=>dom[id],createElement:tag=>new Element(tag)},navigator:{onLine:true},location:{protocol:'https:',reload(){}},fetch:async()=>({ok:true,json:async()=>db}),Intl,Date,console};
  vm.runInNewContext(js,context);await new Promise(r=>setImmediate(r));return dom;
}
(async()=>{
  let d=await boot();assert(d.homePane.hidden&&!d.configPane.hidden);assert.equal(d.origin.value,C.DEFAULT.origin);assert.equal(d.destination.value,C.DEFAULT.destination);assert.equal(d.saveBtn.disabled,false);
  assert.equal(d.origin.value,'客运东站');assert.equal(d.destination.value,'金通路首末站');
  const values=()=>d.origin.children.map(x=>x.value);
  assert(!values().includes('石浦客运中心'));assert(values().includes('崇军站'));
  d.lineG222.fire('click');assert(!values().includes('客运东站'));assert(values().includes('石浦客运中心'));assert(d.saveBtn.disabled);
  d.origin.value='云澜府（居）';d.destination.value='锦浪科技';d.origin.fire('change');
  d.line130.fire('click');assert.equal(d.origin.value,'云澜府（居）');d.lineG222.fire('click');
  d.configForm.fire('submit');assert(d.configPane.hidden&&!d.homePane.hidden);
  d.goBtn.fire('click');let links=traverse(d.cards,'a');assert.equal(links.length,2);assert.equal(d.directMode.checked,true);
  const extraRows=()=>traverse(d.cards,'div').filter(x=>x.className==='arrival-slot').map(x=>x.style['--extra-rows']);
  assert.deepEqual(extraRows(),['0','0']);
  assert(!d.prepared && d.recoverQuery.hidden);
  assert(!html.includes('返回本页再点') && !html.includes('cityGuide'));
  links[0].fire('click');assert(d.full);assert(d.queried.url.endsWith('stationorder=25'));
  links[1].fire('click');assert(d.full);assert(d.queried.url.endsWith('stationorder=2'));
  assert(!storageMap.has('buscommute.cityVisit.xiangshan001'));
  d.officialHome.fire('click');d.pageshow();
  d=await boot();d.goBtn.fire('click');links=traverse(d.cards,'a');
  assert(!d.prepared);
  assert.deepEqual(links.map(a=>a.href),C.match(db,'云澜府（居）','锦浪科技').map(r=>r.url));
  assert(links.every(a=>a.target==='_self'));
  let cancelled=false;
  links[1].events.click({preventDefault(){cancelled=true}});
  assert(!cancelled);assert(!d.queried);d.pageshow();
  assert(!d.recoverQuery.hidden);
  d.recoverQuery.onclick();assert(d.full);assert(d.queried.url.endsWith('stationorder=2'));
  assert(d.recoverQuery.hidden);assert(!storageMap.has('buscommute.cityVisit.xiangshan001'));
  d.officialHome.fire('click');d.pageshow();
  assert.equal(JSON.parse(storageMap.get(C.STORAGE_KEY)).queryMode,'direct');
  d.settingsBtn.fire('click');d.inlineMode.checked=true;d.cancelBtn.fire('click');
  d.settingsBtn.fire('click');assert.equal(d.inlineMode.checked,false);
  d.inlineMode.checked=true;d.configForm.fire('submit');
  assert.equal(JSON.parse(storageMap.get(C.STORAGE_KEY)).queryMode,'inline');
  assert.equal(d.goBtn.attributes['aria-pressed'],'true');
  d=await boot();d.goBtn.fire('click');links=traverse(d.cards,'a');
  assert(links[0].href.endsWith('areacode=xiangshan001&text=130'));
  links[0].fire('click');assert(!d.full);assert(d.queried.url.endsWith('stationorder=25'));
  assert(links.every(a=>a.target==='_self'));assert.equal(traverse(d.cards,'iframe').length,0);
  d.backBtn.fire('click');traverse(d.cards,'a')[1].fire('click');
  assert.deepEqual(extraRows(),['0','0']);
  assert(d.queried.url.endsWith('stationorder=44'));assert.equal(traverse(d.cards,'iframe').length,0);
  d=await boot();assert(!d.homePane.hidden&&d.configPane.hidden);assert.equal(JSON.parse(storageMap.get(C.STORAGE_KEY)).origin,'云澜府（居）');
  d.settingsBtn.fire('click');assert.equal(d.lineG222.attributes['aria-pressed'],'true');d.origin.value='崇军站';d.destination.value='云澜府（居）';d.origin.fire('change');assert.equal(d.goCount.textContent,'2 条');assert.equal(d.backCount.textContent,'0 条');assert.equal(d.saveBtn.disabled,false);d.configForm.fire('submit');
  d.goBtn.fire('click');assert.equal(traverse(d.cards,'a').length,2);d.backBtn.fire('click');assert.equal(traverse(d.cards,'a').length,0);
  d=await boot();d.goBtn.fire('click');assert.equal(traverse(d.cards,'iframe').length,0);assert.equal(d.tripTitle.textContent,'崇军站 → 云澜府（居）');
  d.settingsBtn.fire('click');d.defaultBtn.fire('click');assert.equal(d.origin.value,C.DEFAULT.origin);d.cancelBtn.fire('click');assert.equal(JSON.parse(storageMap.get(C.STORAGE_KEY)).origin,'崇军站');
  storageMap.set(C.STORAGE_KEY,JSON.stringify({schemaVersion:1,origin:'大目湾站',destination:'石浦客运中心'}));
  d=await boot();d.goBtn.fire('click');
  const migrated=traverse(d.cards,'a')[0];
  assert(migrated.href.includes('/line.html?'));
  storageMap.delete('buscommute.cityVisit.xiangshan001');
  d=await boot();d.goBtn.fire('click');
  assert(traverse(d.cards,'a')[0].href.endsWith('areacode=xiangshan001&text=G222'));
  d.settingsBtn.fire('click');assert.equal(d.directMode.checked,true);assert.equal(d.lineG222.attributes['aria-pressed'],'true');
  d.defaultBtn.fire('click');assert.equal(d.line130.attributes['aria-pressed'],'true');d.configForm.fire('submit');
  d.goBtn.fire('click');assert.equal(traverse(d.cards,'a').length,1);assert.equal(d.tripTitle.textContent,'客运东站 → 金通路首末站');
  assert.deepEqual(extraRows(),['1']); // 山水二期（南） at the eighth stop
  storageMap.set(C.STORAGE_KEY,JSON.stringify({schemaVersion:1,origin:'欢乐家园二期（西）',destination:'锦浪科技'}));
  d=await boot();d.goBtn.fire('click');assert.deepEqual(extraRows(),['3']);
  console.log('PASS UI state: setup → save → query → reopen → edit → one-way → restart stable → cancel');
})().catch(e=>{console.error(e);process.exit(1)});
