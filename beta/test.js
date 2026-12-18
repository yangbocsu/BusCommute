(()=>{
'use strict';
const $=id=>document.getElementById(id), key='bus.beta.2.1.log', relay=!!$('continue');
const mode=navigator.standalone||matchMedia('(display-mode: standalone)').matches?'网页 App':'浏览器';
const routes=[
 ['130路',1,25,'云澜府（居）','金通路首末站'],['130路',2,3,'锦浪科技','客运东站'],
 ['G222路',1,2,'云澜府（居）','石浦客运中心'],['G222路',2,44,'锦浪科技','大目湾站']
].map(([line,direction,order,stop,end])=>({line,direction,order,stop,end,label:line+' · '+stop+' → '+end,url:BusCommuteCore.routeUrl(line,direction,order)}));
const cases=[
 ['T01','当前窗口查询','模拟正式版的后台请求'],
 ['T02','新窗口链接','普通链接 · _blank'],
 ['T03','脚本打开','点击时直接调用 window.open'],
 ['T04','公交搜索首页','不带线路和站序'],
 ['T05','普通外部网站','打开苹果中国网站'],
 ['T06','当前窗口查询','不发后台请求，与 T01 对照'],
 ['T07','同站中转','进入中转页后再点一次']
];
const init=()=>({version:'2.1-beta.1',route:0,events:[],last:null,marks:{},seq:0});
let state=init(),persistent=true;
function read(){
 if(!persistent)return;
 try{const v=JSON.parse(localStorage.getItem(key));if(v?.version===state.version&&Array.isArray(v.events))state=v}
 catch{warn()}
}
function warn(){persistent=false;$('warning').hidden=false;$('warning').textContent='无法保存在本机，关闭或跳转可能丢失记录，请及时复制。'}
function write(){if(persistent)try{localStorage.setItem(key,JSON.stringify(state))}catch{warn()}}
read();
const screenId=Math.random().toString(36).slice(2,9);
function record(type,data={},attempt=state.last?.id){
 const now=Date.now();
 state.events.push({seq:++state.seq,time:new Date(now).toISOString(),ms:now,screenId,mode,page:relay?'relay':'main',attempt,type,visible:document.visibilityState,online:navigator.onLine,...data});
 state.events=state.events.slice(-500);write();
 if(!relay){$('count').textContent=state.events.length+' 条';if($('details').open)$('raw').value=output()}
}
const output=()=>JSON.stringify({...state,exportedAt:new Date().toISOString(),persistent},null,2);
const environment={ua:navigator.userAgent,language:navigator.language,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,standalone:navigator.standalone,viewport:[innerWidth,innerHeight],navigation:performance.getEntriesByType('navigation')[0]?.type,sw:!!navigator.serviceWorker?.controller};
record('load',environment);
for(const name of ['pagehide','pageshow','focus','blur','online','offline']){
 window.addEventListener(name,e=>{
   if(name==='pageshow'||name==='focus'){read();if(!relay)render()}
   record(name,{persisted:e.persisted});
 });
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){read();if(!relay)render()}record('visibilitychange')});
window.addEventListener('error',e=>record('error',{message:e.message,line:e.lineno}));
window.addEventListener('unhandledrejection',e=>record('rejection',{reason:String(e.reason).slice(0,200)}));
if(relay){
 const route=routes[new URLSearchParams(location.search).get('route')]||routes[state.route];
 $('routeText').textContent=route.label;$('continue').href=route.url;
 $('continue').onclick=()=>record('relay-click',{url:route.url});
 $('back').onclick=()=>record('relay-back');
 return;
}
$('mode').textContent=mode;
routes.forEach((r,i)=>$('route').add(new Option(r.label,i)));
function target(code){
 if(code==='T04')return 'https://h5.mygolbs.com/linelist.html?key=xiangshan001';
 if(code==='T05')return 'https://www.apple.com.cn/';
 if(code==='T07')return new URL('./relay.html?route='+state.route,location.href).href;
 return routes[state.route].url;
}
function render(){
 $('route').value=state.route;
 const last=state.last;
 $('report').hidden=!last;
 if(last){
   $('last').textContent=last.code+' · '+routes[last.route].line+' 结果';
   $('note').value=last.note||'';
   $('result').textContent=last.result||'请标记';
   for(const el of $('choices').children)el.setAttribute('aria-pressed',el.textContent===last.result);
 }
 let n=0;
 for(const [code] of cases){
   const a=$(code);if(a.tagName==='A')a.href=target(code);
   const mark=state.marks[state.route+code];
   a.querySelector('em').textContent=mark||'›';
   if(mark)n++;
 }
 $('progress').textContent='本线路已标记 '+n+' / 7';
}
$('route').onchange=e=>{state.route=Number(e.target.value);record('route-change',{route:state.route});render()};
for(const [code,title,hint] of cases){
 const a=document.createElement(code==='T03'?'button':'a');
 a.id=code;
 if(a.tagName==='A'){a.target=code==='T02'?'_blank':'_self';if(code==='T02')a.rel='noopener noreferrer'}
 a.innerHTML='<b>'+code+'</b><span>'+title+'<small>'+hint+'</small></span><em></em>';
 a.onclick=e=>{
   const url=target(code),id=Date.now()+'-'+code;
   state.last={id,code,route:state.route};
   delete state.marks[state.route+code];
   record('click',{code,url,route:state.route,method:code==='T03'?'window.open':a.target,trusted:e.isTrusted,userActive:navigator.userActivation?.isActive});
   if(code==='T01'){
     // Model a keepalive request without touching production counters.
     fetch('./manifest.webmanifest',{cache:'no-store',keepalive:true}).then(r=>record('background-response',{status:r.status},id)).catch(e=>record('background-error',{message:e.message},id));
   }
   if(code==='T03'){
     try{const w=window.open(url,'_blank','noopener');record('open-return',{handle:!!w})}
     catch(err){record('open-error',{message:err.message})}
   }
   render();window.scrollTo(0,0);
 };
 $('cases').append(a);
}
for(const outcome of ['正常','闪回','白屏','无反应']){
 const b=document.createElement('button');b.textContent=outcome;
 b.onclick=()=>{const t=state.last;t.result=outcome;state.marks[t.route+t.code]=outcome;record('mark',{outcome});render()};
 $('choices').append(b);
}
$('note').oninput=()=>{state.last.note=$('note').value;write()};
$('note').onchange=()=>record('note',{note:$('note').value});
$('details').ontoggle=()=>{$('raw').value=output()};
function manual(){
 $('details').open=true;$('raw').value=output();$('raw').focus();$('raw').select();
 $('info').textContent='请长按文本，全选后复制。';
}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(output());$('info').textContent='日志已复制，可直接粘贴到对话中。'}catch{manual()}};
function file(){return new File([output()],'BusBeta-'+Date.now()+'.json',{type:'application/json'})}
function download(){
 try{const f=file(),a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);$('info').textContent='若未出现下载，可改用复制日志。'}
 catch{manual()}
}
$('save').onclick=download;
$('export').onclick=async()=>{
 try{
  const files=[file()];
  if(navigator.canShare?.({files}))await navigator.share({files});
  else download();
 }catch(e){if(e.name!=='AbortError')manual()}
};
$('clear').onclick=()=>{if(confirm('清空本机的 Beta 日志和标记？')){state=init();write();render();$('info').textContent='已清空';$('count').textContent='0 条';$('raw').value=''}};
render();
})();
