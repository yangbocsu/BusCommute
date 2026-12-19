const assert = require('node:assert/strict');
const fs = require('node:fs');
const visit = require('../city');
const data = new Map();
const env = {
  history: {state:{other:7}, replaceState(v){ this.state = v; }},
  localStorage: {
    getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v), removeItem:k=>data.delete(k)
  }
};
const start = visit(env);
assert(!start.isReady());
start.beforeVisit('city','back');
assert(!start.isReady());
assert(!visit({...env,history:{state:null}}).isReady());
const reconstructed = visit(env);
assert.deepEqual(reconstructed.resume(true), {mode:'back', line:undefined, quickReturn:false});
assert.deepEqual(env.history.state,{other:7});
assert(visit(env).isReady());
assert.equal(reconstructed.resume(true),null);
reconstructed.beforeVisit('detail','go','G222路');
assert.deepEqual(reconstructed.resume(true), {mode:'go', line:'G222路', quickReturn:true});
assert(reconstructed.isReady());
reconstructed.beforeVisit('city','back');
assert(!visit(env).isReady());
assert.equal(visit(env).resume(false),null);
assert(!visit(env).isReady());
const denied = visit({get localStorage(){throw Error('disabled')},get history(){throw Error('disabled')}});
denied.beforeVisit('city','go');
assert.equal(denied.resume(true).mode,'go');
assert(denied.isReady());
denied.reset();
assert(!denied.isReady());
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const version=html.match(/class="version">(V\d{4})<\/span>/)[1];
const worker=fs.readFileSync(require.resolve('../sw.js'),'utf8');
assert(worker.includes('bus-commute-shell-'+version));
for(const [,file] of html.matchAll(/(?:src|href)="(\.\/[^"]+\?v=[^"]+)"/g)){
  assert(file.endsWith('?v='+version));
  assert(worker.includes("'"+file+"'"));
}
assert(fs.readFileSync(require.resolve('../app.js'),'utf8').includes('sw.js?v='+version));
console.log('PASS first visit, return, separate tab, storage denial, reconnect and version consistency');
