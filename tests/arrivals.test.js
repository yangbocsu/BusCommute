const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const C = require('../route-core'), db = require('../routes.json');
const ids = {}, timers = new Map();
let serial = 0, pending, observer;
class Element {
  constructor() { this.events = {}; this.hidden = false; this.children = []; }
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
  back(user){this.state={previous:42};window.navigation.fire('navigate',{navigationType:'traverse',userInitiated:user});window.fire('popstate')}
};
window.navigation=new Element();
window.BusQuery = {preparePreviews(fn){pending=fn}};
const tick = ms=>{
  for (const [id,t] of [...timers]) if(t.ms===ms && timers.delete(id))t.cb();
};
vm.runInNewContext(fs.readFileSync(require.resolve('../arrivals.js'),'utf8'),{
  window,document,navigator,
  MutationObserver: class {constructor(cb){observer=cb} observe(){}},
  setTimeout(cb,ms){timers.set(++serial,{cb,ms});return serial},
  clearTimeout(id){timers.delete(id)}
});
const cards = (a,b)=>C.match(db,a,b).map(route=>({route,slot:new Element()}));
const home='云澜府（居）', work='锦浪科技';
const go=cards(home,work), back=cards(work,home);
const show=window.BusArrivals.show;
const frame=card=>card.slot.children[0];
show(go);
const old=pending;
show(back);old(true);
assert(!frame(go[0]));
pending(true);
assert.equal(frame(back[0]).src,C.routeUrl('130路',2,3));
assert.equal(frame(back[0]).allow,"geolocation 'none'");
assert.equal(history.state.previous,42);
assert(!frame(back[1]));
tick(900);
assert.equal(frame(back[1]).src,C.routeUrl('G222路',2,44));
for(const item of back)frame(item).onload();
tick(350);tick(1800);tick(3500);tick(18000);
assert(!timers.size && !ids.reloadArrivals.disabled);
const prev=frame(back[0]);
document.hidden=true;document.fire('visibilitychange');assert(prev.removed&&!pending);
document.hidden=false;document.fire('visibilitychange');pending(true);
assert.notEqual(frame(back[0]),prev);
ids.queryPanel.open=true;observer();assert(frame(back[0]).removed);
ids.queryPanel.open=false;observer();pending(true);
show(go);pending(true);
assert.equal(frame(go[0]).src,C.routeUrl('130路',1,25));
tick(900);assert.equal(frame(go[1]).src,C.routeUrl('G222路',1,2));
assert.equal(history.count,1);
history.back(false);
assert(frame(go[0]).removed);
tick(3000);pending(true);history.back(false);
assert(!timers.size);assert.match(ids.arrivalHint.textContent,/未连接/);
ids.reloadArrivals.fire('click');pending(true);
history.back(true);assert(!pending && !timers.size);
assert.match(ids.arrivalAction.textContent,/恢复/);
ids.reloadArrivals.fire('click');pending(true);
navigator.onLine=false;show(back);assert(!pending && !timers.size);
assert.match(ids.arrivalHint.textContent,/离线/);
navigator.onLine=true;show(go);pending(true);tick(18000);
assert(frame(go[0]).removed);assert.match(ids.arrivalHint.textContent,/未连接/);
show([]);assert(ids.arrivalBar.hidden && !pending && !timers.size);
console.log('PASS arrivals: both directions, stale callbacks, pause/resume, back, retry, timeout, offline and no routes');
