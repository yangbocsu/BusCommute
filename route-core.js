(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BusCommuteCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const SCHEMA=1, STORAGE_KEY='buscommute.config.v1', DEFAULT=Object.freeze({schemaVersion:SCHEMA,origin:'客运东站',destination:'金通路首末站'});
  function normalize(s){return String(s??'').normalize('NFKC').replace(/\s+/g,'').replace(/︵/g,'(').replace(/︶/g,')').toLowerCase()}
  function validateCatalog(db){
    if(!db||db.schemaVersion!==1||!Array.isArray(db.routes)||!db.routes.length)throw new Error('线路数据库格式无效');
    const ids=new Set();
    for(const r of db.routes){
      if(typeof r.line!=='string'||!r.line||![1,2].includes(r.direction)||typeof r.terminal!=='string'||!r.terminal||!Array.isArray(r.stations)||!r.stations.length)throw new Error('线路记录无效');
      const id=r.line+'|'+r.direction;if(ids.has(id))throw new Error('重复线路方向');ids.add(id);
      r.stations.forEach((s,i)=>{if(s.order!==i+1||typeof s.name!=='string'||!s.name||typeof s.active!=='boolean')throw new Error('站序或站点记录无效')});
      if(normalize(r.stations.at(-1).name)!==normalize(r.terminal))throw new Error('终点站不匹配');
    }
    return db;
  }
  function stationNames(db){
    const names=new Map();
    for(const r of db.routes)for(const s of r.stations)if(s.active&&!names.has(normalize(s.name)))names.set(normalize(s.name),s.name);
    return [...names.values()].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  }
  function routeUrl(line,direction,stationOrder){return 'https://h5.mygolbs.com/line.html?linename='+encodeURIComponent(encodeURIComponent(line))+'&direction='+direction+'&stationorder='+stationOrder}
  function match(db,origin,destination){
    const a=normalize(origin),b=normalize(destination);if(!a||!b||a===b)return [];
    const result=[];
    for(const r of db.routes){
      let best=null;
      for(const start of r.stations){
        if(!start.active||normalize(start.name)!==a)continue;
        for(const end of r.stations){
          if(!end.active||normalize(end.name)!==b||end.order<=start.order)continue;
          if(!best||end.order-start.order<best.end.order-best.start.order)best={start,end};
        }
      }
      if(best)result.push({line:r.line,direction:r.direction,terminal:r.terminal,start:best.start,end:best.end,url:routeUrl(r.line,r.direction,best.start.order)});
    }
    return result;
  }
  function validateConfig(db,config){
    if(!config||config.schemaVersion!==SCHEMA||typeof config.origin!=='string'||typeof config.destination!=='string')return null;
    const names=stationNames(db);
    function canonical(name){
      const target=normalize(name);
      return names.find(n=>normalize(n)===target)||null;
    }
    const origin=canonical(config.origin),destination=canonical(config.destination);
    if(!origin||!destination||normalize(origin)===normalize(destination))return null;
    if(!match(db,origin,destination).length&&!match(db,destination,origin).length)return null;
    const saved={schemaVersion:SCHEMA,origin,destination};
    if(db.routes.some(r=>r.line===config.line))saved.line=config.line;
    if(config.queryMode==='inline'||config.queryMode==='direct')saved.queryMode=config.queryMode;
    return saved;
  }
  function readConfig(db,storage){
    try{
      const value=storage.getItem(STORAGE_KEY);
      const config=value?validateConfig(db,JSON.parse(value)):null;
      return {config,persistent:true,error:value&&!config?'原配置无效，请重新设置。':''};
    }
    catch(e){return {config:null,persistent:false,error:'本地配置不可读取，请重新设置。'}}
  }
  function saveConfig(db,storage,config){
    const value=validateConfig(db,config);if(!value)return {config:null,persistent:false,error:'配置无效：起点终点必须不同，且至少一个方向有直达线路。'};
    try{const serialized=JSON.stringify(value);storage.setItem(STORAGE_KEY,serialized);if(storage.getItem(STORAGE_KEY)!==serialized)throw new Error('write check');return {config:value,persistent:true,error:''}}
    catch(e){return {config:value,persistent:false,error:'本地存储不可用，本次仍可使用，关闭网页后可能需要重新设置。'}}
  }
  return Object.freeze({SCHEMA,STORAGE_KEY,DEFAULT,normalize,validateCatalog,stationNames,routeUrl,match,validateConfig,readConfig,saveConfig});
});
