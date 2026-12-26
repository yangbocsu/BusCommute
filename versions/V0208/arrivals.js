// Only the provider can read its live response. Never save a live estimate.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const bar = $('arrivalBar'), hint = $('arrivalHint'), refresh = $('reloadArrivals');
  const toggle = $('autoArrivals'), dialog = $('queryPanel'), provider = window.BusQuery;
  if (!provider?.preparePreviews) return;
  const mobile = /Android|iPhone|SymbianOS|Windows Phone|iPad|iPod/.test(navigator.userAgent);
  const guard = 'buscommute.board.active';
  const timers = new Set();
  let items = [], generation = 0;
  let paused = false, running = false, away = false;
  let visible = !document.hidden;
  // A normal close clears the marker. A killed WebContent process cannot.
  // Avoid a crash/reload loop, but always let the rider start manually.
  try {
    const age = Date.now() - Number(sessionStorage.getItem(guard));
    paused = age >= 0 && age < 120000;
  } catch {}
  let auto = !paused;
  function mark(active) {
    try {
      if (active) sessionStorage.setItem(guard, String(Date.now()));
      else sessionStorage.removeItem(guard);
    } catch {}
  }
  function later(fn, ms) {
    const token = generation;
    const id = setTimeout(() => {
      timers.delete(id);
      if (token === generation) fn();
    }, ms);
    timers.add(id);
  }
  function eligible() {
    return items.length && !away && !document.hidden && !dialog.open &&
      !$('homePane').hidden && navigator.onLine !== false;
  }
  function controls(text) {
    hint.textContent = text;
    toggle.setAttribute('aria-checked', String(auto));
    refresh.disabled = toggle.disabled = navigator.onLine === false;
    for (const item of items) {
      item.button.disabled = refresh.disabled;
      item.button.hidden = auto;
    }
  }
  function make(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function draw(item) {
    const {slot, route, stations} = item;
    const top = make('div','board-summary');
    const label = item.label = make('div','board-label','静态站点图');
    const button = item.button = make('button','board-once','查一次');
    button.type = 'button';
    button.setAttribute('aria-label',route.line+' 查看到站预报');
    button.addEventListener('click', () => {
      if (auto || !items.includes(item)) return;
      start([item], true);
    });
    top.append(label,button);
    const list = make('ol','board-stops');
    list.setAttribute('aria-label',route.line+' 附近站点');
    for (const station of stations) {
      const from = station.order === route.start.order, to = station.order === route.end.order;
      const kind = from ? '上车' : to ? '下车' : !station.active ? '不停' : '';
      const stop = make('li',from ? 'from' : to ? 'to' : !station.active ? 'skip' : '');
      stop.append(make('small','stop-kind',kind),make('b','stop-order',String(station.order)),
        make('div','stop-name',station.name));
      if (!station.active) stop.setAttribute('aria-label',station.name+' 临时不停靠');
      list.append(stop);
    }
    slot.replaceChildren(top,list);
    slot.setAttribute('aria-busy','false');
  }
  function release(item) {
    const view = item.view;
    if (view) {
      view.onload = view.onerror = null;
      view.remove();
      item.view = null;
    }
    item.slot.setAttribute('aria-busy','false');
    item.label.textContent = '静态站点图';
  }
  function stop() {
    generation++;
    provider.preparePreviews(null);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const item of items) release(item);
    if (running) mark(false);
    running = false;
  }
  function suspend() {
    stop();
    controls(navigator.onLine === false ? '离线' : '已暂停');
  }
  function fail() {
    provider.rememberPreview?.(false);
    stop();
    paused = true;
    auto = false;
    controls('请点刷新重试');
  }
  function render(item, done) {
    if (!eligible()) return suspend();
    const {slot, route} = item;
    const view = item.view = make('iframe', mobile ? 'arrival-view' : 'arrival-view desktop');
    view.title = route.line + ' · ' + route.start.name + ' · 掌上公交到站预报';
    view.setAttribute('sandbox','allow-scripts allow-same-origin');
    view.setAttribute('allow',"geolocation 'none'");
    view.setAttribute('inert','');
    view.tabIndex = -1;
    view.referrerPolicy = 'strict-origin-when-cross-origin';
    slot.setAttribute('aria-busy','true');
    item.label.textContent = '加载预报中…';
    let loaded = false;
    const finish = () => {
      if (item.view !== view) return;
      release(item);
      if (done) return done();
      // A slow or failed card must not tear down the other live routes.
      item.label.textContent = '加载失败，请点刷新';
      if (items.every(i => i.failed)) fail();
    };
    const error = () => {
      if (item.view !== view) return;
      item.failed = true;
      finish();
    };
    view.onload = () => {
      if (item.view !== view || loaded) return;
      loaded = true;
      later(() => {
        if (item.view !== view) return;
        view.classList.add('ready');
        // This is a timing hint only. Cross-origin data cannot be inspected.
        if (!done && item === items[0]) later(() => {
          if (item.view === view && eligible()) provider.rememberPreview?.(true);
        }, 5000);
        slot.setAttribute('aria-busy','false');
      }, 350);
      if (done) later(finish, 8200);
    };
    view.onerror = error;
    view.src = route.url;
    slot.append(view);
    // Only a manual one-shot should expire before the provider's next poll.
    if (done) later(finish, 8900);
    else later(() => { if (!loaded) error(); }, 18000);
  }
  function once(queue) {
    const item = queue.shift();
    controls(item.route.line + ' · 单次');
    for (const waiting of queue) waiting.label.textContent = '等待查询';
    render(item, () => {
      if (queue.length) later(() => once(queue), 450);
      else {
        stop();
        controls('单次预报已结束');
      }
    });
  }
  function stream() {
    // Each official page polls independently. Stagger only the initial
    // navigation and keep one shared crash marker for the whole board.
    controls('约 10 秒更新');
    items.forEach((item, index) => {
      item.failed = false;
      if (index) {
        item.label.textContent = '等待查询';
        later(() => render(item), 900 * index);
      } else render(item);
    });
    function heartbeat() {
      mark(true);
      later(heartbeat, 60000);
    }
    later(heartbeat, 60000);
  }
  let fastUntil = 0;
  function start(sequence, manual = false) {
    fastUntil = 0;
    const reconnect = manual && paused;
    if (manual) paused = false;
    stop();
    if (!eligible()) return suspend();
    if (paused) return controls('已暂停 · 点刷新');
    if (!auto && !manual) return controls('自动刷新已关');
    const token = generation;
    running = true;
    mark(true);
    controls('连接中…');
    refresh.disabled = true;
    later(() => { refresh.disabled = !eligible(); }, 1300);
    provider.preparePreviews(ok => {
      if (token !== generation) return;
      if (!eligible()) return suspend();
      if (!ok) return fail();
      provider.preparePreviews(null);
      // Contain the provider's history.back() if city initialization fails.
      try {
        if (!window.history.state?.busBoard)
          window.history.pushState({...window.history.state, busBoard:true}, '');
      } catch { return fail(); }
      if (auto && provider.fastStart?.()) fastUntil = Date.now() + 3000;
      if (auto) stream();
      else once([...(sequence || items)]);
    }, reconnect);
  }
  function show(nextItems) {
    stop();
    items = nextItems;
    bar.hidden = $('departureHint').hidden = !items.length;
    for (const item of items) draw(item);
    if (items.length) start();
  }
  refresh.addEventListener('click', () => start(null,true));
  toggle.addEventListener('click', () => {
    auto = !auto;
    if (auto) start(null,true);
    else {
      stop();
      controls('自动刷新已关');
    }
  });
  window.addEventListener('popstate', () => {
    if (!running || dialog.open || window.history.state?.busBoard) return;
    if (Date.now() < fastUntil && provider.fastStart?.() && eligible()) {
      // An early provider back() can mean stale city storage. Reconnect
      // once with the full grace period, keeping the user on the board.
      paused = true;
      start(null, true);
      return;
    }
    fail();
  });
  function visibility() {
    const now = !away && !document.hidden;
    if (visible === now) return;
    visible = now;
    if (!visible) suspend();
    else if (items.length && !dialog.open) start();
  }
  window.addEventListener('pagehide', () => { away = true; visibility(); });
  window.addEventListener('pageshow', () => { away = false; visibility(); });
  document.addEventListener('visibilitychange', visibility);
  new MutationObserver(() => {
    if (dialog.open) suspend();
    else if (items.length && auto) start();
    else controls(paused ? '已暂停 · 点刷新' : '自动刷新已关');
  }).observe(dialog, {attributes:true, attributeFilter:['open']});
  window.BusArrivals = Object.freeze({show,suspend});
})();
