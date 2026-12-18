const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const core = require('../route-core');
const ids = {};
const timers = new Map();
let serial = 0;
class Element {
  constructor() { this.events = {}; this.value = ''; }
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
const {open,cityUrl} = window.BusQuery;
const {queryPanel,queryBody,queryClose,queryMessage,queryRetry} = ids;
assert.equal(cityUrl('130'), 'https://h5.mygolbs.com/index.html?areacode=xiangshan001&text=130');
assert.equal(decodeURIComponent(new URL(cityUrl('金通路')).searchParams.get('text')), '金通路');
assert(!queryBody.child);
open(route);
const first = queryBody.child;
assert.equal(first.src,cityUrl('130'));
first.onload();
queryClose.fire('click');
tick(2000);
assert(first.removed);
assert.equal(first.src,cityUrl('130'));
assert.equal(timers.size,0);
open(route);
const second = queryBody.child;
second.onload();
tick(2000);
assert.equal(second.src,route.url);
second.onload();
assert(queryMessage.hidden);
assert.equal(timers.size,0);
navigator.onLine=false;
window.fire('offline');
assert(second.removed && !queryMessage.hidden);
navigator.onLine=true;
queryRetry.fire('click');
assert.equal(queryBody.child.src,cityUrl('130'));
tick(18000);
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
console.log('PASS query initialization, close, offline, retry, deadline, search and encoding');
