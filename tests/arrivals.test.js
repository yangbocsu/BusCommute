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
let marker=String(Date.now());
const sessionStorage={getItem(){return marker},setItem(k,v){marker=v},removeItem(){marker=null}};
vm.runInNewContext(fs.readFileSync(require.resolve('../arrivals.js'),'utf8'),{
  window,document,navigator,sessionStorage,
  MutationObserver: class {constructor(cb){observer=cb} observe(){}},
  setTimeout(cb,ms){timers.set(++serial,{cb,ms});return serial},
  clearTimeout(id){timers.delete(id)}
});
const cards = (a,b)=>C.match(db,a,b).map(route=>({route,slot:new Element(),stations:db.routes.find(r=>r.line===route.line&&r.direction===route.direction).stations.slice(0,8)}));
const home='云澜府（居）', work='锦浪科技';
const go=cards(home,work), back=cards(work,home);
const {show}=window.BusArrivals;
const frame=card=>card.slot.children.find(x=>x.tag==='iframe'&&!x.removed);
const reload=()=>ids.reloadArrivals.fire('click');
const toggle=()=>ids.autoArrivals.fire('click');
show(go);assert.match(ids.arrivalHint.textContent,/已暂停/);assert(!pending);
reload();const stale=pending;show(back);stale(true);assert(!frame(go[0]));
pending(true);
const first=frame(back[0]);
assert.equal(first.src,C.routeUrl('130路',2,3));assert(!frame(back[1]));
assert.equal(first.allow,"geolocation 'none'");assert(marker);
assert.equal(ids.autoArrivals['aria-checked'],'false');
first.onload();tick(350);assert(first.ready);tick(8200);
assert(first.removed&&!frame(back[1]));tick(450);
const second=frame(back[1]);assert.equal(second.src,C.routeUrl('G222路',2,44));
second.onload();tick(350);tick(8200);
assert(second.removed&&!marker&&!timers.size&&!pending);
assert.equal(back[1].slot.children[1].children.length,8);
window.fire('pageshow');assert(!pending);
show(go);pending(true);tick(8900);assert(!frame(go[0]));
tick(450);assert(frame(go[1]));tick(8900);assert(!frame(go[1])&&!timers.size);
back[0].button.fire('click');assert(!pending);
toggle();pending(true);const live=frame(go[0]);live.onload();tick(350);tick(8200);tick(8900);tick(18000);tick(60000);
assert(!live.removed&&marker);assert.equal(ids.autoArrivals['aria-checked'],'true');
go[1].button.fire('click');assert(live.removed);pending(true);
assert.equal(frame(go[1]).src,C.routeUrl('G222路',1,2));
document.hidden=true;document.fire('visibilitychange');assert(!frame(go[1])&&!pending&&!timers.size);
document.hidden=false;document.fire('visibilitychange');pending(true);assert(frame(go[1]));
ids.queryPanel.open=true;observer();assert(!frame(go[1]));
ids.queryPanel.open=false;observer();pending(true);assert(frame(go[1]));
toggle();assert(!frame(go[1])&&!pending&&!timers.size&&!marker);
go[0].button.fire('click');pending(true);assert(frame(go[0]));tick(8900);assert(!frame(go[1])&&!timers.size);
assert.equal(history.count,1);assert.equal(history.state.previous,42);
reload();pending(true);history.back();assert(!frame(go[0])&&!timers.size&&!pending);
reload();pending(false);assert.match(ids.arrivalHint.textContent,/重试/);assert(!timers.size);
reload();pending(true);frame(go[0]).onerror();assert(!frame(go[0])&&!marker);
toggle();pending(true);tick(18000);assert.equal(ids.autoArrivals['aria-checked'],'false');
navigator.onLine=false;show(go);assert(ids.reloadArrivals.disabled&&ids.autoArrivals.disabled&&!pending);
assert.equal(go[0].slot.children[1].children.length,8);
navigator.onLine=true;show(go);assert(!pending);reload();pending(true);window.fire('pagehide');assert(!pending&&!frame(go[0]));
window.fire('pageshow');pending(true);assert(frame(go[0]));
show([]);assert(ids.arrivalBar.hidden&&!timers.size&&!marker);
console.log('PASS one shot, serialization, static map, guard, timeout, switch, manual, background and errors');
