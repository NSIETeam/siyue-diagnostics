'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(require('node:path').join(__dirname,'../assets/platform.js'),'utf8');
function fakeStorage() {
  const data = new Map();
  return {getItem:k=>data.get(k) ?? null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k)};
}
(async () => {
  const local = fakeStorage(), temp = fakeStorage();
  let signedIn = 'A', unavailable = false;
  const received = [], redirects = [], handlers = {}, timers = [];
  function load(account) {
    const storage = new Map();
    const doc = {hidden:false,querySelector:()=>account ? {content:account} : null,
      documentElement:{setAttribute:(k,v)=>storage.set(k,v),removeAttribute:k=>storage.delete(k)},
      addEventListener:(n,f)=>{handlers[n]=f;}};
    const win = {document:doc,localStorage:local,sessionStorage:temp,crypto:require('node:crypto').webcrypto,
      addEventListener:(n,f)=>{handlers[n]=f;},setInterval(){},clearTimeout(){},setTimeout:f=>{timers.push(f);},
      location:{reload:()=>redirects.push('reload')},
      fetch:async (url,init)=>{
        if(url.endsWith('session')) return {ok:true,json:async()=>({userKey:signedIn})};
        if(unavailable) return {ok:false,status:503};
        received.push({user:init.headers['X-Diagnostics-User'],body:JSON.parse(init.body)});
        return {ok:true,status:204};
      }};
    vm.runInNewContext(code,{window:win});
    return win;
  }
  const plain=load(null); assert.equal(plain.SiyueStorage,undefined);
  const a=load('A'); assert.throws(()=>a.SiyueStorage.setItem('student','early'));
  await a.SiyuePlatformReady;
  a.SiyueStorage.setItem('student','example'); assert.equal(local.getItem('student'),null);
  unavailable=true; a.SiyuePlatform.event('student_saved',{subject:'math',name:'private'});
  await new Promise(setImmediate); assert.equal(received.length,0); assert.equal(timers.length,1);
  unavailable=false; await timers.shift()(); assert.equal(received[0].user,'A');
  assert.deepEqual(Object.keys(received[0].body).sort(),['event','id','subject']);
  handlers.pagehide(); assert.throws(()=>a.SiyueStorage.setItem('student','hidden'));
  signedIn='B'; handlers.pageshow({persisted:true}); await new Promise(setImmediate);
  assert.deepEqual(redirects,['reload']);
  const b=load('B'); await b.SiyuePlatformReady;
  assert.equal(b.SiyueStorage.getItem('student'),null); assert.equal(a.SiyueStorage.getItem('student'),null);
  console.log('Account isolation, events, retry, bfcache and revoked identity passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
