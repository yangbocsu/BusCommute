(function(){
  'use strict';
  const C=window.BusCommuteCore, $=id=>document.getElementById(id);
  let db,names=[],config=null,mode='go',embed=false,storageNotice='';
  let storage;try{storage=window.localStorage}catch(e){storage=null}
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
  function setForm(origin,destination){
    $('originSearch').value='';$('destinationSearch').value='';
    fill($('origin'),$('originSearch'),origin);fill($('destination'),$('destinationSearch'),destination);preview();
  }
  function selections(){return {schemaVersion:C.SCHEMA,origin:$('origin').value,destination:$('destination').value}}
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
    embed=false;$('cards').replaceChildren();$('homePane').hidden=true;$('configPane').hidden=false;$('settingsBtn').hidden=true;
    $('cancelBtn').hidden=!config;const q=config||C.DEFAULT;setForm(q.origin,q.destination);
    $('subtitle').textContent='首次配置或修改通勤站点';
    if(storageNotice&&!config)$('configMessage').textContent=storageNotice+' '+$('configMessage').textContent;
  }
  function renderHome(){
    if(!config){showConfig();return}
    $('configPane').hidden=true;$('homePane').hidden=false;$('settingsBtn').hidden=false;
    $('subtitle').textContent=config.origin+' ↔ '+config.destination;
    const origin=mode==='go'?config.origin:config.destination,destination=mode==='go'?config.destination:config.origin;
    $('goBtn').setAttribute('aria-pressed',String(mode==='go'));$('backBtn').setAttribute('aria-pressed',String(mode==='back'));
    $('tripTitle').textContent=origin+' → '+destination;
    $('tripNote').textContent='候车站：'+origin;
    $('modeToggle').textContent=embed?'关闭内嵌':'开启内嵌（实验）';$('modeToggle').setAttribute('aria-pressed',String(embed));
    $('modeLabel').textContent=embed?'实验模式 · 若显示异常请关闭内嵌':'稳定模式 · 不自动加载外部网页';
    const matches=C.match(db,origin,destination),cards=$('cards');cards.replaceChildren();
    if(!matches.length){
      const empty=el('div','panel empty');empty.append(el('strong','','当前方向暂无直达公交'),el('div','','可切换往返方向或修改起终点。'));cards.append(empty);
    }
    for(const route of matches){
      const card=el('article','route-card'),header=el('div','route-head');
      const badge=el('div','route-badge'+(route.line.startsWith('G')?' teal':''),route.line.replace(/路$/,''));
      const info=el('div','route-info');info.append(el('strong','','开往 '+route.terminal),el('small','','第'+route.start.order+'站上车 · 第'+route.end.order+'站下车'));
      const direct=el('a','direct','实时查询');direct.href=route.url;direct.target='_blank';direct.rel='noopener';direct.setAttribute('aria-label',route.line+' 开往 '+route.terminal+' 在 '+route.start.name+' 查看实时到站');
      header.append(badge,info,direct);card.append(header);
      if(embed&&navigator.onLine!==false){
        const frame=el('iframe');frame.title=route.line+' 实时到站';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms');frame.src=route.url;card.append(frame);
      }
      card.append(el('div','card-note','已选定 '+route.start.name+' · 无需再输入公交号'));cards.append(card);
    }
    const online=navigator.onLine!==false;
    $('homeStatus').textContent=(online?'点击「实时查询」打开官网，返回本页可继续查看其他线路。':'当前无网络，实时公交暂不可用；已保存的站点配置仍可查看。')+(storageNotice?' '+storageNotice:'');
  }
  function bind(){
    for(const field of ['origin','destination']){
      $(field+'Search').addEventListener('input',()=>{fill($(field),$(field+'Search'),$(field).value);preview()});
      $(field).addEventListener('change',preview);
    }
    $('swapBtn').addEventListener('click',()=>{const q=selections();setForm(q.destination,q.origin)});
    $('defaultBtn').addEventListener('click',()=>setForm(C.DEFAULT.origin,C.DEFAULT.destination));
    $('configForm').addEventListener('submit',event=>{event.preventDefault();const result=C.saveConfig(db,storage,selections());if(!result.config){$('configMessage').textContent=result.error;return}config=result.config;storageNotice=result.error;mode=autoDirection();embed=false;renderHome()});
    $('cancelBtn').addEventListener('click',renderHome);$('settingsBtn').addEventListener('click',showConfig);
    $('goBtn').addEventListener('click',()=>{mode='go';renderHome()});$('backBtn').addEventListener('click',()=>{mode='back';renderHome()});
    $('modeToggle').addEventListener('click',()=>{embed=!embed;renderHome()});
    window.addEventListener('online',()=>{if(!$('homePane').hidden)renderHome()});
    window.addEventListener('offline',()=>{embed=false;if(!$('homePane').hidden)renderHome()});
  }
  async function start(){
    try{
      if(!C)throw new Error('页面脚本加载失败，请重新加载。');
      const response=await fetch('./routes.json');if(!response.ok)throw new Error('线路数据库读取失败（HTTP '+response.status+'）');
      db=C.validateCatalog(await response.json());names=C.stationNames(db);mode=autoDirection();
      const result=C.readConfig(db,storage);config=result.config;storageNotice=result.error;
      $('loading').hidden=true;bind();if(config)renderHome();else showConfig();
      if(navigator.storage&&navigator.storage.persisted&&navigator.storage.persist){
        // Best-effort request; no dependency on permission being granted.
        navigator.storage.persisted().then(p=>{if(!p)return navigator.storage.persist()}).catch(()=>{});
      }
    }catch(error){$('loading').hidden=true;$('errorPane').hidden=false;$('loadError').textContent=error.message||'请联网后重试。'}
  }
  $('retryBtn').addEventListener('click',()=>location.reload());
  start();
  if('serviceWorker'in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=1.3').catch(()=>{}));
})();
