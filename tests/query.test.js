const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const core = require('../route-core');
const ids = {};
const timers = new Map();
let serial = 0;
class Element {
  constructor() { this.events = {}; this.value = ''; this.classList = {toggle:(k,v)=>{this[k]=v}}; }
  addEventListener(key, fn) { this.events[key] = fn; }
  fire(key) { this.events[key]({preventDefault(){}}); }
  showModal() { this.open = true; }
  close() { this.open = false; this.fire('close'); }
  setAttribute(k, v) { this[k] = v; }
  removeAttribute(k) { delete this[k]; }
  querySelectorAll() { return []; }
  prepend(el) { this.child = el; }
  remove() { this.removed = true; }
  setCustomValidity(v) { this.validity = v; }
  focus() {}
  blur() {}
}
const window = new Element();
window.navigation = new Element();
window.location = {href:'https://example.com/'};
window.history = {
  state:null, pushState(state){this.state=state},
  back(){this.state=null;window.fire('popstate')}
};
const navigator = {onLine:true};
const document = {
  getElementById: k => ids[k] ||= new Element(),
  createElement: tag => { assert.equal(tag, 'iframe'); return new Element(); }
};
const tick = ms => {
  for (const [id, timer] of [...timers]) if (timer.ms === ms) {
    timers.delete(id);
    timer.fn();
  }
};
vm.runInNewContext(fs.readFileSync(require.resolve('../query.js'), 'utf8'), {
  window, navigator, document, URL,
  setTimeout(fn, ms) { timers.set(++serial, {fn,ms}); return serial; },
  clearTimeout(id) { timers.delete(id); }
});
const route = core.match(require('../routes.json'),'云澜府（居）','锦浪科技')[0];
const {open,cityUrl,prepare} = window.BusQuery;
const {queryPanel,queryBody,queryClose,queryMessage,queryRetry} = ids;
assert.equal(cityUrl('130'), 'https://h5.mygolbs.com/index.html?areacode=xiangshan001&text=130');
assert.equal(decodeURIComponent(new URL(cityUrl('金通路')).searchParams.get('text')), '金通路');
assert(!queryBody.child);
navigator.connection={saveData:true};
prepare();assert(!ids.cityLoader);
navigator.connection.saveData=false;
prepare();
const city=ids.cityLoader.child;
assert.equal(city.src,cityUrl());
assert(!queryBody.child);
open(route,true);assert(queryPanel.full);
assert.equal(city,ids.cityLoader.child);
assert.equal(queryClose.textContent,'返回');
city.onload();
queryClose.fire('click');
tick(1500);
assert(!queryBody.child);
open(route,true);
const first=queryBody.child;
assert.equal(first.src,route.url);
first.onload();assert(queryMessage.hidden);
window.history.back();
assert(first.removed && queryPanel.open);
assert.match(queryMessage.textContent,/重新连接/);
tick(3000);
assert.notEqual(first,queryBody.child);
assert.equal(queryBody.child.src,route.url);
queryBody.child.onload();
window.history.back();tick(3000);
assert.match(queryMessage.textContent,/重试/);
assert(queryBody.child.removed && city.removed);
queryRetry.fire('click');
ids.cityLoader.child.onload();tick(1500);
queryBody.child.onload();
window.navigation.events.navigate({navigationType:'traverse',userInitiated:true});
window.history.back();
assert(!queryPanel.open && queryBody.child.removed);
tick(8000);
assert.equal(timers.size,0);
open(route);
const second=queryBody.child;
assert.equal(second.src,route.url);
second.onload();assert(queryMessage.hidden);
navigator.onLine=false;
window.fire('offline');
assert(second.removed && !queryMessage.hidden);
navigator.onLine=true;
queryRetry.fire('click');
assert.equal(ids.cityLoader.child.src,cityUrl());
tick(18000);
assert(ids.cityLoader.child.removed);
assert.match(queryMessage.textContent,/重试/);
queryRetry.fire('click');
ids.cityLoader.child.onload();tick(1500);tick(8000);tick(18000);
assert(queryBody.child.removed);
assert.match(queryMessage.textContent,/重试/);
queryPanel.close();
ids.openSearch.fire('click');
ids.lineText.value=' ｇ２２２路 ';
ids.queryForm.fire('submit');
assert.equal(queryBody.child.src,cityUrl('G222'));
queryBody.child.onload();
tick(2000);
assert.equal(queryBody.child.src,cityUrl('G222'));
queryPanel.close();
assert.equal(timers.size,0);
console.log('PASS warm start, one click, bounded recovery, user back, offline, timeouts, search and encoding');

// The short wait is only for a recently displayed board, never the first load.
let stamp=null, preparedCount=0;
window.localStorage={getItem:()=>stamp,setItem:(_,v)=>stamp=v,removeItem:()=>stamp=null};
const board=()=>window.BusQuery.preparePreviews(()=>preparedCount++);
const reset=()=>{window.BusQuery.preparePreviews(null);window.fire('offline')};
reset();board();ids.cityLoader.child.onload();tick(500);assert.equal(preparedCount,0);
tick(1500);assert.equal(preparedCount,1);reset();
window.BusQuery.rememberPreview(true);
board();ids.cityLoader.child.onload();tick(500);assert.equal(preparedCount,2);reset();
stamp=String(Date.now()-25*3600000);
board();ids.cityLoader.child.onload();tick(500);assert.equal(preparedCount,2);
tick(1500);assert.equal(preparedCount,3);reset();
window.BusQuery.rememberPreview(true);
window.BusQuery.preparePreviews(()=>preparedCount++,true);
assert.equal(stamp,null);ids.cityLoader.child.onload();tick(500);assert.equal(preparedCount,3);
tick(1500);assert.equal(preparedCount,4);reset();
console.log('PASS first, warm, expired and forced full city initialization');
