const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const C = require('../route-core'), db = require('../routes.json');
const ids = {}, timers = new Map();
let serial = 0, pending, observer;
class Element {
  constructor() { this.events = {}; this.hidden = false; this.children = []; }
  append(...nodes){this.children.push(...nodes)}
  classList={add:()=>{this.ready=true}};
  setAttribute(k,v) { this[k]=v; }
  replaceChildren(...children) { this.children = children; }
  addEventListener(k,cb) { this.events[k]=cb; }
  fire(k,v) { this.events[k](v); }
  remove() { this.removed=true; }
}
const document = new Element(), window = new Element(), navigator = {onLine:true};
document.getElementById = id=>ids[id] ||= new Element();
document.createElement = tag=>Object.assign(new Element(),{tag});
const history = window.history = {
  count:0, state:{previous:42},
  pushState(v){this.state=v;this.count++},
  back(){this.state={previous:42};window.fire('popstate')}
};
window.navigation=new Element();
window.BusQuery = {preparePreviews(fn){pending=fn}};
const tick = ms=>{
  for (const [id,t] of [...timers]) if(t.ms===ms && timers.delete(id))t.cb();
};
let marker=null;
const sessionStorage={getItem(){return marker},setItem(k,v){marker=v},removeItem(){marker=null}};
function boot(){vm.runInNewContext(fs.readFileSync(require.resolve('../arrivals.js'),'utf8'),{
  window,document,navigator,sessionStorage,
  MutationObserver: class {constructor(cb){observer=cb} observe(){}},
  setTimeout(cb,ms){timers.set(++serial,{cb,ms});return serial},
  clearTimeout(id){timers.delete(id)}
});return window.BusArrivals.show}
const cards = (a,b)=>C.match(db,a,b).map(route=>({route,slot:new Element(),stations:db.routes.find(r=>r.line===route.line&&r.direction===route.direction).stations.slice(0,8)}));
const home='云澜府（居）', work='锦浪科技';
const go=cards(home,work), back=cards(work,home);
const show=boot();
const frame=card=>card.slot.children.find(x=>x.tag==='iframe'&&!x.removed);
const reload=()=>ids.reloadArrivals.fire('click');
const toggle=()=>ids.autoArrivals.fire('click');
const mount=()=>{pending(true);tick(900)};
const both=pair=>assert(pair.every(frame));
const empty=pair=>assert(!pair.some(frame));
show(go);assert.equal(ids.autoArrivals['aria-checked'],'true');
const stale=pending;show(back);stale(true);empty(go);
pending(true);
const first=frame(back[0]);
assert.equal(first.src,C.routeUrl('130路',2,3));assert(!frame(back[1]));
assert.equal(first.allow,"geolocation 'none'");assert(marker);
first.onload();tick(350);assert(first.ready);tick(900);
const second=frame(back[1]);assert.equal(second.src,C.routeUrl('G222路',2,44));
second.onload();tick(350);tick(8200);tick(8900);tick(18000);tick(60000);
assert(first.ready&&second.ready&&!first.removed&&!second.removed&&marker);
assert.match(ids.arrivalHint.textContent,/10 秒/);
window.fire('pageshow');assert(!pending);
show(go);empty(back);mount();both(go);
assert.equal(frame(go[0]).src,C.routeUrl('130路',1,25));
assert.equal(frame(go[1]).src,C.routeUrl('G222路',1,2));
const oldLoad=frame(go[1]).onload;
document.hidden=true;document.fire('visibilitychange');empty(go);assert(!pending&&!timers.size&&!marker);
document.hidden=false;document.fire('visibilitychange');mount();oldLoad();tick(350);
assert(!frame(go[1]).ready);both(go);
ids.queryPanel.open=true;observer();empty(go);
ids.queryPanel.open=false;observer();mount();both(go);
toggle();empty(go);assert(!pending&&!timers.size&&!marker);
assert.equal(ids.autoArrivals['aria-checked'],'false');
assert.equal(go[0].slot.children[1].children.length,8);
window.fire('pagehide');window.fire('pageshow');assert(!pending);
go[0].button.fire('click');pending(true);assert(frame(go[0]));tick(8900);empty(go);assert(!timers.size);
reload();pending(true);frame(go[0]).onload();tick(350);tick(8200);empty(go);
tick(450);assert(frame(go[1]));tick(8900);empty(go);assert(!timers.size&&!marker);
toggle();pending(true);toggle();tick(900);empty(go);
toggle();mount();both(go);
assert.equal(history.count,1);assert.equal(history.state.previous,42);
frame(go[0]).onerror();assert(!frame(go[0])&&frame(go[1]));assert.match(go[0].label.textContent,/失败/);
tick(18000);empty(go);assert(!timers.size&&!marker);
toggle();mount();history.back();empty(go);assert(!timers.size&&!pending);
reload();pending(false);assert.match(ids.arrivalHint.textContent,/重试/);assert(!timers.size);
toggle();mount();both(go);
navigator.onLine=false;show(go);assert(ids.reloadArrivals.disabled&&ids.autoArrivals.disabled&&!pending);
navigator.onLine=true;show(go);mount();both(go);window.fire('pagehide');assert(!pending);empty(go);
window.fire('pageshow');mount();both(go);
show([go[0]]);mount();assert(frame(go[0])&&!frame(go[1]));
show([]);assert(ids.arrivalBar.hidden&&!timers.size&&!marker);
marker=String(Date.now());const recover=boot();
recover(go);assert.match(ids.arrivalHint.textContent,/已暂停/);assert(!pending);
assert.equal(ids.autoArrivals['aria-checked'],'false');
toggle();mount();both(go);recover([]);assert(!marker&&!timers.size);
console.log('PASS default all routes, one-shot, guard, timeout, switch, direction, background and errors');

let fast=true,retries=0;
window.BusQuery.fastStart=()=>fast;
window.BusQuery.preparePreviews=(fn,reconnect)=>{pending=fn;if(reconnect){retries++;fast=false}};
marker=null;
const warm=boot();
warm(go);mount();both(go);
history.back();empty(go);assert.equal(retries,1);mount();both(go);
history.back();empty(go);assert.equal(retries,1);assert(!timers.size&&!marker);
console.log('PASS only one automatic retry after early warm-start reversal');
