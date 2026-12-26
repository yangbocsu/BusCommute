(function(){
  'use strict';
  if(window.switchingVersion)return;
  const C=window.BusCommuteCore, $=id=>document.getElementById(id);
  let db,names=[],config=null,mode='go',storageNotice='';
  let storage;try{storage=window.localStorage}catch(e){storage=null}
  const city=window.createCityVisit?.(window);
  let returned=null;
  function restoreVisit(restored){
    const visit=city.resume(restored);
    if(!visit)return;
    returned=visit;
    mode=visit.mode;
    if(config&&!$('homePane').hidden)renderHome();
  }
  function recordVisit(event,kind,line){
    if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button>0)return;
    if(navigator.onLine===false){event.preventDefault();return}
    returned=null;
    city.beforeVisit(kind,mode,line);
  }
  function officialUrl(route){
    const text=route.line.replace(/路$/,'');
    return window.BusQuery?.cityUrl(text) ||
      'https://h5.mygolbs.com/index.html?areacode=xiangshan001&text='+encodeURIComponent(text);
  }
  function autoDirection(){
    let hour;try{hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',hourCycle:'h23'}).format(new Date()))}catch(e){hour=new Date().getHours()}
    return hour>=12?'back':'go';
  }
  function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x}
  function fill(select,search,value){
    const query=C.normalize(search.value);let filtered=names.filter(n=>C.normalize(n).includes(query));
    // Keep the current choice visible when searching; users still choose a station explicitly.
    if(value&&names.includes(value)&&!filtered.includes(value))filtered=[value,...filtered];
    select.replaceChildren();const placeholder=el('option','',filtered.length?'请选择公交站':'没有匹配站点');placeholder.value='';select.append(placeholder);
    for(const name of filtered){const option=el('option','',name);option.value=name;select.append(option)}
    select.value=filtered.includes(value)?value:'';
  }
  const lines={'130路':'line130','G222路':'lineG222'};
  let selectedLine;
  function selectLine(line,origin,destination){
    selectedLine=line;
    for(const [name,id] of Object.entries(lines))$(id).setAttribute('aria-pressed',String(name===line));
    const routes=db.routes.filter(r=>r.line===line);
    names=[];const ordered=new Map();
    // Merge return-only stops near their outbound neighbours.
    for(const r of routes){
      const stops=r.stations.filter(s=>s.active);
      if(r.direction===2)stops.reverse();
      let pos=0;
      for(const s of stops){
        const key=C.normalize(s.name);
        if(!ordered.has(key)){ordered.set(key,s.name);names.splice(pos,0,s.name)}
        pos=names.indexOf(ordered.get(key))+1;
      }
    }
    setForm(origin,destination);
  }
  function setForm(origin,destination){
    $('originSearch').value='';$('destinationSearch').value='';
    fill($('origin'),$('originSearch'),origin);fill($('destination'),$('destinationSearch'),destination);preview();
  }
  function selections(){return {schemaVersion:C.SCHEMA,line:selectedLine,queryMode:$('inlineMode').checked?'inline':'direct',origin:$('origin').value,destination:$('destination').value}}
  function preview(){
    const q=selections(),same=C.normalize(q.origin)===C.normalize(q.destination);
    const go=C.match(db,q.origin,q.destination),back=C.match(db,q.destination,q.origin);
    $('goCount').textContent=go.length+' 条';$('backCount').textContent=back.length+' 条';
    $('goMatches').textContent=go.map(r=>r.line).join('、')||'暂无直达';$('backMatches').textContent=back.map(r=>r.line).join('、')||'暂无直达';
    const available=Boolean(q.origin&&q.destination&&!same&&(go.length||back.length));$('saveBtn').disabled=!available;
    let text='已匹配往返线路，可以保存。',warn=false;
    if(!q.origin||!q.destination){text='请选择起点和终点。';warn=true}
    else if(same){text='起点和终点不能相同。';warn=true}
    else if(!go.length&&!back.length){text='当前线路库没有该区间的直达公交，请更换站点。';warn=true}
    else if(!go.length||!back.length){text='仅一个方向有直达线路，另一方向会提示暂无直达。';warn=true}
    $('configMessage').textContent=text;$('configMessage').classList.toggle('warning',warn);
  }
  function showConfig(){
    window.BusArrivals?.show([]);
    $('cards').replaceChildren();$('homePane').hidden=true;$('configPane').hidden=false;$('settingsBtn').hidden=true;
    $('cancelBtn').hidden=!config;const q=config||C.DEFAULT;
    $('directMode').checked=q.queryMode!=='inline';
    $('inlineMode').checked=q.queryMode==='inline';
    const options=[...C.match(db,q.origin,q.destination),...C.match(db,q.destination,q.origin)];
    selectLine(options.find(r=>r.line===q.line)?.line||options[0].line,q.origin,q.destination);
    $('subtitle').textContent='设置通勤站点和实时查询方式';
    if(storageNotice&&!config)$('configMessage').textContent=storageNotice+' '+$('configMessage').textContent;
  }
  // The provider starts at stop 1 for orders 1–6, then shows three
  // preceding stops. Size the eight columns from the local catalog only.
  function nearbyStations(route){
    const {stations}=db.routes.find(r=>r.line===route.line&&r.direction===route.direction);
    const order=route.start.order;
    const first=order<=6?0:Math.max(0,Math.min(order-4,stations.length-8));
    return stations.slice(first,first+8);
  }
  function renderHome(){
    if(!config){showConfig();return}
    $('configPane').hidden=true;$('homePane').hidden=false;$('settingsBtn').hidden=false;
    $('subtitle').textContent=config.origin+' ↔ '+config.destination;
    const origin=mode==='go'?config.origin:config.destination,destination=mode==='go'?config.destination:config.origin;
    $('goBtn').setAttribute('aria-pressed',String(mode==='go'));$('backBtn').setAttribute('aria-pressed',String(mode==='back'));
    $('tripTitle').textContent=origin+' → '+destination;
    $('tripNote').textContent='候车站：'+origin;
    const matches=C.match(db,origin,destination),cards=$('cards');cards.replaceChildren();
    if(!matches.length){
      const empty=el('div','panel empty');empty.append(el('strong','','当前方向暂无直达公交'),el('div','','可切换往返方向或修改起终点。'));cards.append(empty);
    }
    const inline=config.queryMode==='inline';
    const online=navigator.onLine!==false;
    const full=!inline&&!city.isReady();
    const canDisplay=Boolean(window.BusQuery&&$('queryPanel').showModal);
    const recover=$('recoverQuery');
    const missed=returned?.quickReturn&&matches.find(r=>r.line===returned.line);
    recover.hidden=!missed||!canDisplay||inline||!online;
    recover.onclick=()=>{
      if(!missed)return;
      city.reset();
      returned=null;
      renderHome();
      window.BusQuery.open(missed,true);
    };
    const previews=[];
    for(const route of matches){
      const card=el('article','route-card'),header=el('div','route-head');
      const badge=el('div','route-badge'+(route.line.startsWith('G')?' teal':''),route.line.replace(/路$/,''));
      const info=el('div','route-info');info.append(el('strong','','开往 '+route.terminal),el('small','','第'+route.start.order+'站上车 · 第'+route.end.order+'站下车'));
      const direct=el('a','direct','实时查询');
      direct.target='_self';
      direct.href=full||inline?officialUrl(route):route.url;
      if(!inline&&!full){
        direct.addEventListener('click',event=>recordVisit(event,'detail',route.line));
      }else if(canDisplay){
        direct.addEventListener('click',event=>{
          if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button>0)return;
          event.preventDefault();
          window.BusQuery.open(route,full);
        });
      }
      direct.setAttribute('aria-label',route.line+' 开往 '+route.terminal+' 在 '+route.start.name+' 查看实时到站');
      header.append(badge,info,direct);card.append(header);
      const slot=el('div','arrival-slot','正在连接象山公交…');
      const stations=nearbyStations(route);
      const longest=Math.max(6,...stations.map(s=>s.name.length));
      slot.style.setProperty('--extra-rows',Math.min(5,longest-6));
      slot.setAttribute('aria-label',route.line+' · '+route.start.name+'到站预报');
      slot.setAttribute('role','group');
      if(window.BusArrivals)previews.push({slot,route,stations});
      else slot.textContent='请点实时查询查看到站信息。';
      card.append(slot);cards.append(card);
    }
    window.BusArrivals?.show(previews);
    const help=!recover.hidden?'若官网自动返回，可在本页打开刚才的候车站。':
      inline?'已启用内嵌查询。关闭后可继续查看其他线路。':'';
    $('homeStatus').textContent=(online?help:'当前无网络，实时公交暂不可用。已保存的站点仍可查看。')+(storageNotice?' '+storageNotice:'');
  }
  function bind(){
    for(const id of ['officialHome','queryExternal']){
      $(id).addEventListener('click',event=>recordVisit(event,'city'));
    }
    window.addEventListener('pageshow',e=>{
      if(e.persisted)restoreVisit(true);
    });
    // A separate WeChat WebView or an iOS in-app browser may only hide the page.
    let wasHidden=false;
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){wasHidden=true;return}
      if(wasHidden)restoreVisit(true);
      wasHidden=false;
    });
    for(const [line,id] of Object.entries(lines))$(id).addEventListener('click',()=>{
      if(line!==selectedLine){const q=selections();selectLine(line,q.origin,q.destination)}
    });
    for(const field of ['origin','destination']){
      $(field+'Search').addEventListener('input',()=>{fill($(field),$(field+'Search'),$(field).value);preview()});
      $(field).addEventListener('change',preview);
    }
    $('swapBtn').addEventListener('click',()=>{const q=selections();setForm(q.destination,q.origin)});
    $('defaultBtn').addEventListener('click',()=>selectLine('130路',C.DEFAULT.origin,C.DEFAULT.destination));
    $('configForm').addEventListener('submit',event=>{
      event.preventDefault();
      const result=C.saveConfig(db,storage,selections());
      if(!result.config){$('configMessage').textContent=result.error;return}
      if(config?.origin!==result.config.origin||config?.destination!==result.config.destination)mode=autoDirection();
      config=result.config;storageNotice=result.error;renderHome();
    });
    $('cancelBtn').addEventListener('click',renderHome);$('settingsBtn').addEventListener('click',showConfig);
    $('goBtn').addEventListener('click',()=>{if(mode!=='go'){mode='go';renderHome()}});$('backBtn').addEventListener('click',()=>{if(mode!=='back'){mode='back';renderHome()}});
    window.addEventListener('online',()=>{if(!$('homePane').hidden)renderHome()});
    window.addEventListener('offline',()=>{if(!$('homePane').hidden)renderHome()});
  }
  async function start(){
    try{
      if(!C||!city)throw new Error('页面脚本加载失败，请重新加载。');
      const response=await (window.routeRequest || fetch('./routes.json?v=V0209'));
      if(!response)throw new Error('线路数据库读取失败，请检查网络。');
      if(!response.ok)throw new Error('线路数据库读取失败（HTTP '+response.status+'）');
      db=C.validateCatalog(await response.json());mode=autoDirection();
      // Commit a switch only after the destination catalog validates.
      if(location.search && ['V0208','V0209'].includes(new URLSearchParams(location.search).get('current'))){
        try{storage?.removeItem('buscommute.version')}catch{}
        try{window.history.replaceState(window.history.state,'',location.pathname+location.hash)}catch{}
      }
      const result=C.readConfig(db,storage);config=result.config;storageNotice=result.error;
      const navigation=window.performance?.getEntriesByType?.('navigation')?.[0];
      restoreVisit(navigation?.type==='back_forward'||window.performance?.navigation?.type===2);
      $('loading').hidden=true;bind();if(config)renderHome();else showConfig();
      if(navigator.storage&&navigator.storage.persisted&&navigator.storage.persist){
        // Best-effort request; no dependency on permission being granted.
        navigator.storage.persisted().then(p=>{if(!p)return navigator.storage.persist()}).catch(()=>{});
      }
    }catch(error){$('loading').hidden=true;$('errorPane').hidden=false;$('loadError').textContent=error.message||'请联网后重试。'}
  }
  $('retryBtn').addEventListener('click',()=>location.reload());
  start();
  if('serviceWorker'in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=V0209').catch(()=>{}));
})();
