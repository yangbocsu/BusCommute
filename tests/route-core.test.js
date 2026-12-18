const assert = require('node:assert/strict');
const C = require('../route-core.js');
const db = C.validateCatalog(require('../routes.json'));
const tests = [];
function test(name,fn){try{fn();tests.push({name,pass:true})}catch(e){tests.push({name,pass:false,error:e.message})}}
const home='云澜府（居）',work='锦浪科技';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('4 complete direction records and 160 station orders',()=>{
  assert.deepEqual(db.routes.map(r=>r.stations.length),[30,32,49,49]);assert.equal(db.routes.reduce((n,r)=>n+r.stations.length,0),160);
});
test('home to work exact two verified URLs',()=>{
  const routes=C.match(db,home,work);assert.deepEqual(routes.map(r=>[r.line,r.direction,r.start.order,r.end.order]),[['130路',1,25,28],['G222路',1,2,5]]);
  assert.deepEqual(routes.map(r=>r.url),['https://h5.mygolbs.com/line.html?linename=130%25E8%25B7%25AF&direction=1&stationorder=25','https://h5.mygolbs.com/line.html?linename=G222%25E8%25B7%25AF&direction=1&stationorder=2']);
});
test('work to home exact two verified URLs',()=>{
  const routes=C.match(db,work,home);assert.deepEqual(routes.map(r=>[r.line,r.direction,r.start.order,r.end.order]),[['130路',2,3,7],['G222路',2,44,48]]);
  assert.deepEqual(routes.map(r=>r.url),['https://h5.mygolbs.com/line.html?linename=130%25E8%25B7%25AF&direction=2&stationorder=3','https://h5.mygolbs.com/line.html?linename=G222%25E8%25B7%25AF&direction=2&stationorder=44']);
});
test('arbitrary new endpoints 130 only',()=>assert.deepEqual(C.match(db,'客运东站','金通路首末站').map(r=>[r.line,r.direction,r.start.order]),[['130路',1,1]]));
test('arbitrary new endpoints G222 only',()=>assert.deepEqual(C.match(db,'石浦客运中心','大目湾站').map(r=>[r.line,r.direction,r.start.order]),[['G222路',2,1]]));
test('asymmetric direction, one-way only',()=>{assert.equal(C.match(db,'崇军站','云澜府（居）').length,2);assert.equal(C.match(db,'云澜府（居）','崇军站').length,0);assert(C.validateConfig(db,{schemaVersion:1,origin:'崇军站',destination:home}))});
test('same / missing / unrelated stops rejected',()=>{assert.equal(C.match(db,home,home).length,0);assert.equal(C.match(db,'不存在',work).length,0);assert.equal(C.match(db,'客运东站','石浦客运中心').length,0)});
test('temporary closed stations excluded',()=>{assert.equal(C.match(db,'腾飞路（东）',work).length,0);assert(!C.stationNames(db).includes('腾飞路（东）'))});
test('Chinese parenthesis normalization',()=>assert.equal(C.match(db,'云澜府 ( 居 )','锦浪科技').length,2));
test('catalog validation rejects missing or corrupted order',()=>{assert.throws(()=>C.validateCatalog({}));const clone=structuredClone(db);clone.routes[0].stations[1].order=99;assert.throws(()=>C.validateCatalog(clone))});
test('first launch storage empty',()=>assert.equal(C.readConfig(db,memory()).config,null));
test('save, reopen, and edit persisted config',()=>{const s=memory();assert.equal(C.saveConfig(db,s,C.DEFAULT).persistent,true);assert.deepEqual(C.readConfig(db,s).config,C.DEFAULT);const changed={schemaVersion:1,origin:'客运东站',destination:'金通路首末站'};assert(C.saveConfig(db,s,changed).persistent);assert.deepEqual(C.readConfig(db,s).config,changed)});
test('query mode preferences and legacy configuration',()=>{
  const s=memory(),cfg={...C.DEFAULT,line:'130路'};
  for(const queryMode of ['inline','direct']){
    C.saveConfig(db,s,{...cfg,queryMode});
    assert.deepEqual(C.readConfig(db,s).config,{...cfg,queryMode});
  }
  for(const queryMode of [undefined,null,'bad']){
    s.setItem(C.STORAGE_KEY,JSON.stringify({...cfg,queryMode}));
    assert.deepEqual(C.readConfig(db,s).config,cfg);
  }
});
test('invalid storage does not crash',()=>{const s=memory();s.setItem(C.STORAGE_KEY,'x');assert.equal(C.readConfig(db,s).config,null);s.setItem(C.STORAGE_KEY,JSON.stringify({schemaVersion:999,origin:home,destination:work}));assert.equal(C.readConfig(db,s).config,null)});
test('invalid edit does not overwrite saved configuration',()=>{const s=memory();C.saveConfig(db,s,C.DEFAULT);assert.equal(C.saveConfig(db,s,{schemaVersion:1,origin:home,destination:home}).config,null);assert.deepEqual(C.readConfig(db,s).config,C.DEFAULT)});
test('unavailable storage gracefully allows session use',()=>{const s={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};assert.equal(C.readConfig(db,s).config,null);const result=C.saveConfig(db,s,C.DEFAULT);assert.equal(result.persistent,false);assert.deepEqual(result.config,C.DEFAULT)});
test('all ordered endpoint pairs return only actual active routes',()=>{
  const names=C.stationNames(db);let count=0;
  for(const a of names)for(const b of names){
    const actual=C.match(db,a,b);
    const expected=db.routes.filter(r=>r.stations.some(s=>s.active&&C.normalize(s.name)===C.normalize(a)&&r.stations.some(t=>t.active&&C.normalize(t.name)===C.normalize(b)&&t.order>s.order))&&C.normalize(a)!==C.normalize(b));
    assert.deepEqual(actual.map(x=>[x.line,x.direction]),expected.map(x=>[x.line,x.direction]));
    for(const x of actual){assert(x.start.active&&x.end.active&&x.start.order<x.end.order);assert(x.url.endsWith('&stationorder='+x.start.order))}
    count++;
  }
  console.log('Matching permutations:',count,'unique active names:',names.length);
});
for(const t of tests)console.log((t.pass?'PASS':'FAIL')+' '+t.name+(t.error?' : '+t.error:''));
console.log(tests.filter(t=>t.pass).length+'/'+tests.length+' passing');
if(tests.some(t=>!t.pass))process.exitCode=1;
