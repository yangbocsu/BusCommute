(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('queryPanel');
  const slot = $('queryBody');
  const message = $('queryMessage');
  const form = $('queryForm');
  const field = $('lineText');
  const retry = $('queryRetry');
  const fallback = $('queryExternal');
  const offlineText = '目前没有网络。恢复连接后，请点重试。';
  let frame, deadline, current, cityFrame, cityTimer, cityDeadline;
  let prepared = false, waiting = false, liveEntry = false;
  // The provider's city request runs asynchronously after DOM ready.
  // This allowance overlaps setup. The load event alone cannot confirm storage.
  const recentKey = 'buscommute.preview.xiangshan001';
  let fastPreview = false;
  function rememberPreview(ok) {
    try {
      if (ok) window.localStorage.setItem(recentKey,String(Date.now()));
      else window.localStorage.removeItem(recentKey);
    } catch {}
  }
  function recentPreview() {
    try {
      const age = Date.now() - Number(window.localStorage.getItem(recentKey));
      return age >= 0 && age < 24 * 3600000;
    } catch { return false; }
  }
  let retryTimer, userBack = false, onPrepared;
  // A reload or Forward can restore a history entry without its live frame.
  function resetEntry() {
    try {
      if (!window.history.state?.busLive) return;
      const {busLive, ...state} = window.history.state;
      window.history.replaceState(state, '', window.location.pathname + window.location.search);
    } catch {}
  }
  resetEntry();

  function cityUrl(text) {
    const url = new URL('https://h5.mygolbs.com/index.html');
    url.searchParams.set('areacode', 'xiangshan001');
    // The provider runs unescape() then decodeURIComponent() on text.
    if (text) url.searchParams.set('text', encodeURIComponent(text));
    return url.href;
  }

  function makeView(title) {
    const view = document.createElement('iframe');
    view.title = title;
    view.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
    view.setAttribute('allow', "geolocation 'none'");
    view.setAttribute('inert', '');
    view.referrerPolicy = 'strict-origin-when-cross-origin';
    return view;
  }

  function removeCity() {
    clearTimeout(cityTimer);
    clearTimeout(cityDeadline);
    if (cityFrame) {
      cityFrame.onload = null;
      cityFrame.remove();
      cityFrame = null;
    }
  }

  function stopCity() {
    removeCity();
    prepared = fastPreview = false;
  }

  // Only send the city code until a route is requested. The official site
  // keeps its own storage, potentially partitioned by the top-level site.
  function prepare(onDemand = false) {
    if (prepared || cityFrame || navigator.onLine === false) return;
    if (!onDemand && (navigator.connection?.saveData || document.hidden)) return;
    fastPreview = Boolean(onPrepared && !waiting && recentPreview());
    const view = cityFrame = makeView('连接象山公交');
    view.onload = () => {
      if (cityFrame !== view) return;
      view.onload = null;
      clearTimeout(cityDeadline);
      cityTimer = setTimeout(() => {
        if (cityFrame !== view) return;
        // Don't cancel CMD 205 if a slow network outlasts the grace period.
        cityDeadline = setTimeout(removeCity, 8000);
        prepared = true;
        onPrepared?.(true);
        if (waiting && panel.open && current?.route) load();
      }, fastPreview ? 500 : 1500);
    };
    cityDeadline = setTimeout(() => {
      if (cityFrame !== view) return;
      stopCity();
      onPrepared?.(false);
      if (waiting) {
        waiting = false;
        status('连接象山公交超时，请重试。');
      }
    }, 18000);
    view.src = cityUrl();
    $('cityLoader').prepend(view);
  }

  function clearFrame() {
    waiting = false;
    clearTimeout(retryTimer);
    clearTimeout(deadline);
    if (frame) {
      frame.onload = null;
      frame.remove();
      frame = null;
    }
  }

  function status(text) {
    message.textContent = text;
    message.hidden = !text;
    slot.setAttribute('aria-busy', String(Boolean(text && (frame || waiting))));
  }

  function load() {
    clearFrame();
    const {route, text} = current;
    const url = cityUrl(text);
    fallback.href = url;
    if (navigator.onLine === false) {
      status(offlineText);
      return;
    }
    if (route && !prepared) {
      waiting = true;
      status('正在连接象山公交…');
      prepare(true);
      return;
    }
    const view = frame = makeView(route ? route.line + '实时到站' : '象山公交线路搜索结果');
    status(route ? '正在查询' + route.start.name + '的到站信息…' : '正在查询线路…');
    current.started = Date.now();
    current.loaded = 0;
    view.onload = () => {
      if (view !== frame) return;
      current.loaded = Date.now();
      clearTimeout(deadline);
      status('');
      view.removeAttribute('inert');
    };
    deadline = setTimeout(() => {
      if (frame !== view) return;
      clearFrame();
      status('官网加载时间较长。请重试，或打开官网选择线路。');
    }, 18000);
    // A fresh frame avoids putting the city page in the user's back history.
    view.src = route ? route.url : url;
    slot.prepend(view);
  }

  function enterLive(full) {
    try {
      const history = window.history;
      history.pushState({...history.state, busLive:true}, '', full ? '#live' : window.location.href);
      liveEntry = true;
    } catch { /* The visible return button still works without history. */ }
  }

  function open(route, full = false) {
    if (panel.open) return;
    panel.classList.toggle('full', full);
    $('queryClose').textContent = full ? '返回' : '关闭';
    if (route) enterLive(full);
    current = {route, full, text: route ? route.line.replace(/路$/, '') : ''};
    form.hidden = Boolean(route);
    $('queryTitle').textContent = route ? route.line + ' · ' + route.start.name : '查线路';
    $('queryHint').textContent = route ? '开往 ' + route.terminal + ' · 第 ' + route.start.order + ' 站上车' : '象山县 · 掌上公交';
    field.value = '';
    fallback.href = cityUrl(current.text);
    window.BusArrivals?.suspend();
    panel.showModal();
    if (route) {
      load();
    } else {
      status('输入线路号或站名，也可点上方常用线路。');
      field.focus();
    }
  }

  function search(value) {
    const text = value.normalize('NFKC').trim().replace(/路$/, '').toUpperCase();
    if (!text || !/^[\p{L}\p{N}（）()· -]{1,32}$/u.test(text)) {
      field.setCustomValidity('请输入有效的公交线路号或站名。');
      field.reportValidity();
      return;
    }
    field.setCustomValidity('');
    field.value = text;
    field.blur();
    current.text = text;
    load();
  }

  field.addEventListener('input', () => field.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    search(field.value);
  });
  for (const button of form.querySelectorAll('[data-line]')) {
    button.addEventListener('click', () => search(button.dataset.line));
  }
  retry.addEventListener('click', () => {
    if (!form.hidden && !current.text) field.focus();
    else {
      if (current.route) {
        current.retried = false;
        stopCity();
        if (!liveEntry) enterLive(current.full);
      }
      load();
    }
  });
  $('queryClose').addEventListener('click', () => panel.close());
  window.navigation?.addEventListener('navigate', event => {
    userBack = event.navigationType === 'traverse' && event.userInitiated;
  });
  window.addEventListener('popstate', () => {
    if (!liveEntry) { resetEntry(); return; }
    if (window.history.state?.busLive) return;
    liveEntry = false;
    if (!panel.open) return;
    // line.html calls history.back() immediately if its city lookup fails.
    // Only retry during startup, never after a user-initiated navigation or
    // an explicit close. A second early return leaves a visible retry action.
    const now = Date.now();
    const early = !userBack && current?.route && frame && cityFrame &&
      now - current.started < 3000 && (!current.loaded || now - current.loaded < 200);
    if (!early) { panel.close(); return; }
    clearFrame();
    if (current.retried) {
      stopCity();
      status('暂时无法获取到站信息。请重试，或打开官网查询。');
      return;
    }
    current.retried = true;
    waiting = true;
    status('象山公交响应较慢，正在重新连接…');
    retryTimer = setTimeout(() => {
      if (!panel.open || !waiting) return;
      enterLive(current.full);
      load();
    }, 3000);
  });
  panel.addEventListener('close', () => {
    if (panel.open) return;
    clearFrame();
    field.setCustomValidity('');
    current = null;
    if (liveEntry) {
      liveEntry = false;
      if (window.history.state?.busLive) window.history.back();
    }
  });
  window.addEventListener('offline', () => {
    stopCity();
    if (panel.open && current?.text) {
      clearFrame();
      status(offlineText);
    }
  });
  $('openSearch').addEventListener('click', event => {
    if (!panel.showModal) return;
    event.preventDefault();
    open(null);
  });
  // Share one city initialization with the homepage, including after retries.
  function preparePreviews(callback, reconnect = false) {
    if (!callback) {
      // The city loader runs a map too. Release it before mounting a board.
      if (onPrepared && !waiting) removeCity();
      onPrepared = null;
      return;
    }
    onPrepared = callback;
    if (reconnect) { rememberPreview(false); stopCity(); }
    if (prepared) callback(true);
    else prepare(true);
  }
  window.BusQuery = Object.freeze({open, cityUrl, prepare, preparePreviews,
    rememberPreview, fastStart: () => fastPreview && !userBack});
})();
