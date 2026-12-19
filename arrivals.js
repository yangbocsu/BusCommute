// The official H5 page renders and refreshes the arrival strip itself.
// Do not read its cross-origin document or count the preview as a user click.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const bar = $('arrivalBar'), hint = $('arrivalHint'), refresh = $('reloadArrivals');
  const dialog = $('queryPanel'), provider = window.BusQuery;
  if (!provider?.preparePreviews) return;

  const mobile = /Android|iPhone|SymbianOS|Windows Phone|iPad|iPod/.test(navigator.userAgent);
  let items = [], running = false, away = false, cycle = 0;
  // One history entry represents the open board. A provider that cannot
  // resolve the city calls history.back(). Never add entries per iframe,
  // direction change, timer tick or return from the detail dialog.
  let paused = false, userBack = false, retrying = false, started = 0;
  const timers = new Set();
  const views = new Set();

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }
  function stop() {
    running = false;
    cycle++;
    provider.preparePreviews(null);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const view of views) {
      view.onload = view.onerror = null;
      view.remove();
    }
    views.clear();
    refresh.disabled = false;
  }
  function message(text) {
    for (const {slot} of items) {
      slot.textContent = text;
      slot.setAttribute('aria-busy', 'false');
    }
  }
  function fail() {
    stop();
    hint.textContent = '未连接';
    message('暂时无法显示到站预报，请刷新或点实时查询。');
  }
  function active() {
    return !paused && items.length && !away && !document.hidden && !dialog.open &&
      !$('homePane').hidden && navigator.onLine !== false;
  }
  function render({slot,route}, token) {
    const view = document.createElement('iframe');
    views.add(view);
    view.className = mobile ? 'arrival-view' : 'arrival-view desktop';
    view.title = route.line + ' · ' + route.start.name + ' · 掌上公交到站预报';
    view.setAttribute('sandbox','allow-scripts allow-same-origin');
    view.setAttribute('allow',"geolocation 'none'");
    view.setAttribute('inert','');
    view.tabIndex = -1;
    view.referrerPolicy = 'strict-origin-when-cross-origin';
    const info = document.createElement('span');
    info.textContent = '正在加载到站预报…';
    slot.setAttribute('aria-busy', 'true');
    let loaded = false;
    view.onload = () => {
      if (cycle !== token || loaded) return;
      loaded = true;
      later(() => {
        info.remove();
        slot.setAttribute('aria-busy','false');
      }, 350);
    };
    view.onerror = () => { if (cycle === token) fail(); };
    view.src = route.url;
    slot.replaceChildren(view, info);
    later(() => {
      if (cycle === token && !loaded) fail();
    }, 18000);
  }
  function sync(reconnect = false) {
    if (!active()) {
      stop();
      const offline = navigator.onLine === false;
      hint.textContent = offline ? '离线' : '已暂停';
      refresh.disabled = offline;
      $('arrivalAction').textContent = paused ? '恢复' : '刷新';
      refresh.setAttribute('aria-label', paused ? '恢复到站预报' : '刷新到站预报');
      message(offline ? '恢复网络后自动更新' : '到站预报已暂停');
      return;
    }
    if (running) return;
    running = true;
    $('arrivalAction').textContent = '刷新';
    refresh.setAttribute('aria-label','刷新到站预报');
    const token = ++cycle;
    refresh.disabled = true;
    hint.textContent = '连接中…';
    message('正在连接象山公交…');
    provider.preparePreviews(ok => {
      if (cycle !== token || !active()) return;
      if (!ok) { fail(); return; }
      provider.preparePreviews(null);
      try {
        if (!window.history.state?.busBoard) {
          window.history.pushState({...window.history.state, busBoard:true}, '');
        }
      } catch {
        // Without an in-page return destination, never start a page which
        // might send the user back to a different website automatically.
        fail();
        return;
      }
      started = Date.now();
      later(() => { retrying = false; }, 3500);
      // Stagger initial requests so an early provider rollback can cancel
      // the next request instead of causing two simultaneous back actions.
      render(items[0],token);
      for (const item of items.slice(1)) {
        later(() => { if (cycle === token && active()) render(item,token); }, 900);
      }
      hint.textContent = '约 10 秒更新';
      later(() => { refresh.disabled = false; }, 1800);
    },reconnect);
  }
  function show(next) {
    stop();
    items = next;
    bar.hidden = $('departureHint').hidden = !items.length;
    sync();
  }
  function resume() {
    paused = false;
    retrying = false;
    stop();
    sync(true);
  }
  refresh.addEventListener('click', resume);
  window.navigation?.addEventListener('navigate', e => {
    userBack = e.navigationType === 'traverse' && e.userInitiated;
  });
  window.addEventListener('popstate', () => {
    if (window.history.state?.busBoard) {
      if (paused) { paused = false; sync(); }
      return;
    }
    if (!running || dialog.open) return;
    const early = !userBack && Date.now() - started < 3500;
    if (!early) { paused = true; sync(); return; }
    if (retrying) { fail(); return; }
    stop();
    retrying = true;
    hint.textContent = '正在重连';
    message('正在重新连接象山公交…');
    later(() => { if (active()) sync(); }, 3000);
  });
  window.addEventListener('pagehide', () => { away = true; sync(); });
  window.addEventListener('pageshow', () => { away = false; sync(); });
  document.addEventListener('visibilitychange', () => sync());
  new MutationObserver(() => sync()).observe(dialog, {attributes:true, attributeFilter:['open']});
  window.BusArrivals = Object.freeze({show});
})();
