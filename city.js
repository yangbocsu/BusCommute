// Only record a visit. The provider's localStorage is private to its own origin.
(function(root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.createCityVisit = factory;
})(globalThis, function createCityVisit(win) {
  const storageKey = 'buscommute.cityVisit.xiangshan001';
  const visitKey = 'busCommuteVisit';
  let inFlight = null, ready = false;

  function readReady() {
    try { return win.localStorage.getItem(storageKey) === '1'; }
    catch { return ready; }
  }
  function remember(value) {
    ready = value;
    try {
      if (value) win.localStorage.setItem(storageKey, '1');
      else win.localStorage.removeItem(storageKey);
    } catch { /* Keep the current document usable without storage. */ }
  }

  // The history entry identifies which tab went to the provider, even after
  // eviction from the back-forward cache. Never store a URL or a stop name.
  function setPending(record) {
    inFlight = record;
    try {
      const state = {...win.history.state};
      if (record) state[visitKey] = record;
      else delete state[visitKey];
      win.history.replaceState(state, '');
    } catch { /* A cached page still has inFlight. */ }
  }
  function beforeVisit(kind, mode) {
    if (kind === 'city') remember(false);
    setPending({kind, mode, at:Date.now()});
  }
  function resume(restored) {
    let record = inFlight;
    if (!record) {
      try { record = win.history.state?.[visitKey]; } catch {}
    }
    if (!record) return null;
    setPending(null);
    const elapsed = Date.now() - record.at;
    if (!restored || elapsed < 0 || elapsed > 30 * 60 * 1000 ||
        !['city','detail'].includes(record.kind) || !['go','back'].includes(record.mode)) return null;
    if (record.kind === 'city') remember(true);
    return {mode:record.mode, fromCity:record.kind === 'city',
      quickReturn:record.kind === 'detail' && elapsed < 4500};
  }

  ready = readReady();
  return {beforeVisit, resume, isReady:()=>ready, confirm:()=>remember(true)};
});
