const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const read = file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const scope='https://example.org/BusCommute/';
const previous='versions/V0208/';
const init=read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
function enter(stored,search=''){
  const calls=[];
  vm.runInNewContext(init,{
    URLSearchParams, window:{},localStorage:{getItem(k){if(stored===false)throw Error();return k==='buscommute.version'?stored:null}},
    location:{pathname:'/BusCommute/',search,replace:url=>calls.push(url)},
    fetch:url=>{calls.push(url);return Promise.resolve(null)}
  });
  return calls;
}
assert.deepEqual(enter('V0207'),['./versions/V0207/']);
assert.deepEqual(enter('V0208'),['./'+previous]);
for(const args of [['V0208','?current=V0209'],[false],['V0206'],[null]])
  assert.deepEqual(enter(...args),['./routes.json?v=V0209']);
assert(read('index.html').includes('./'+previous+'?select=V0208'));
assert(read(previous+'index.html').includes('../../?current=V0209'));
assert(!read(previous+'app.js').includes('serviceWorker.register'));
const handlers={}, files=new Map();
const cache={
  async addAll(requests){
    for(const r of requests)files.set(r.url,read(new URL(r.url).pathname.slice('/BusCommute/'.length)));
  },
  async match(req){return files.get(req.url||req)}
};
let network=0;
vm.runInNewContext(read('sw.js'),{
  URL,Request,Response,caches:{open:async()=>cache},
  self:{registration:{scope},addEventListener:(k,fn)=>handlers[k]=fn,skipWaiting(){}},
  async fetch(){network++;throw Error('offline')}
});
function get(url,mode='cors'){
  let response;
  handlers.fetch({request:{method:'GET',url:new URL(url,scope).href,mode},respondWith:r=>response=r});
  return response;
}
(async()=>{
  let install;
  handlers.install({waitUntil:r=>install=r});
  await install;
  for(const root of ['',previous,'versions/V0207/']){
    const html=read(root+'index.html');
    for(const [,name] of html.matchAll(/(?:src|href)="\.\/([^"]+\?v=[^"]+)"/g))
      assert.equal(await get(root+name),read(root+name.split('?')[0]));
    assert.equal(await get(root+'routes.json'+(root===previous?'?v=V0208':root?'':'?v=V0209')),read(root+'routes.json'));
  }
  assert.equal(network,0);
  assert.equal(await get('?current=V0209','navigate'),read('index.html'));
  assert.equal(await get(previous+'?select=V0208','navigate'),read(previous+'index.html'));
  assert.equal(network,2);
  assert.equal(get('https://h5.mygolbs.com/ApiData.do'),undefined);
  assert.equal(get('beta/','navigate'),undefined);
  console.log('PASS version selection, local storage denial, offline documents and cache isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
