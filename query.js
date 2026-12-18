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
  let frame, timer, deadline, current;

  function cityUrl(text) {
    const url = new URL('https://h5.mygolbs.com/index.html');
    url.searchParams.set('areacode', 'xiangshan001');
    // The provider runs unescape() then decodeURIComponent() on text.
    if (text) url.searchParams.set('text', encodeURIComponent(text));
    return url.href;
  }

  function clearFrame() {
    clearTimeout(timer);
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
    slot.setAttribute('aria-busy', String(Boolean(text && frame)));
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
    const view = document.createElement('iframe');
    frame = view;
    view.title = route ? route.line + '实时到站' : '象山公交线路搜索结果';
    view.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
    view.setAttribute('allow', "geolocation 'none'");
    view.referrerPolicy = 'strict-origin-when-cross-origin';
    let phase = route ? 'city' : 'results';
    function watch() {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        if (frame !== view) return;
        clearFrame();
        status('官网加载时间较长。请重试，或打开官网选择线路。');
      }, 18000);
    }
    status(route ? '正在连接象山公交…' : '正在查询线路…');
    view.onload = () => {
      if (view !== frame) return;
      clearTimeout(deadline);
      if (phase === 'city') {
        phase = 'waiting';
        // CMD 205 runs after DOM ready. Cross-origin load is not an acknowledgement.
        // Keep the city search in this frame's history if the provider goes back.
        timer = setTimeout(() => {
          if (view !== frame) return;
          phase = 'details';
          status('正在查询' + route.start.name + '的到站信息…');
          watch();
          view.src = route.url;
        }, 2000);
      } else if (phase !== 'waiting') {
        status('');
        view.removeAttribute('inert');
      }
    };
    view.setAttribute('inert', '');
    view.src = url;
    watch();
    slot.prepend(view);
  }

  function open(route) {
    if (panel.open) return;
    current = {route, text: route ? route.line.replace(/路$/, '') : ''};
    form.hidden = Boolean(route);
    $('queryTitle').textContent = route ? route.line + ' · ' + route.start.name : '查线路';
    $('queryHint').textContent = route ? '开往 ' + route.terminal + ' · 第 ' + route.start.order + ' 站上车' : '象山县 · 掌上公交';
    field.value = '';
    fallback.href = cityUrl(current.text);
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
    else load();
  });
  $('queryClose').addEventListener('click', () => panel.close());
  panel.addEventListener('close', () => {
    if (panel.open) return;
    clearFrame();
    field.setCustomValidity('');
    current = null;
  });
  window.addEventListener('offline', () => {
    if (panel.open && current.text) {
      clearFrame();
      status(offlineText);
    }
  });
  $('openSearch').addEventListener('click', event => {
    if (!panel.showModal) return;
    event.preventDefault();
    open(null);
  });
  window.BusQuery = Object.freeze({open, cityUrl});
})();
