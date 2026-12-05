const { bindVIPAssets } = require('../tools/runtime-build/vip-assets.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = bindVIPAssets(fs.readFileSync(path.join(__dirname, '../src/vip-drawer/campaign-join.js'), 'utf8'));
const settle = () => new Promise(resolve => setImmediate(resolve));
function setup({ native = true, action = 'reject', pending = true, open = false, fail, cancel, ui = true } = {}) {
  const steps = [], body = {}, drawer = {querySelector:()=>body}, origin = {}, emit = [];
  const consent = { currentState: () => ({ action }), isOpen: () => open };
  if (pending) consent.vipIntent = fn => { steps.push('finish'); delete consent.vipIntent; fn(origin); };
  const win = {
    CookieScript: { instance: consent }, TDBRelease: { asset: s => s },
    TDBModules: { load: async s => {steps.push(s); if(s === fail) throw Error('network'); } },
    TDBVIPContent: { mount: async el => {assert.equal(el,drawer);assert.equal(body.inert,true);steps.push('registered'); if(cancel) delete consent.vipIntent; } },
    TDBVIPDrawer: { open: () => steps.push('open') },
    dispatchEvent: e => emit.push(e)
  };
  vm.runInNewContext(code,{window:win,document:{querySelector:s=>native && s.includes('[data-tdb-vip-campaign]') ? drawer : null,documentElement:{}},
    getComputedStyle:()=>({getPropertyValue:()=>ui?'1':''}),prepareVIPFocus:()=>steps.push('focus'),
    CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail;}}});
  return {steps,emit,origin,consent};
}
test('the campaign gesture uses the real form registration and focus layer before opening once',async()=>{
  const {steps,emit,origin}=setup(); await settle();
  assert.deepEqual(steps.slice(-4),['focus','registered','finish','open']);
  assert.equal(emit[0].type,'tdb:vip-open-intent');assert.equal(emit[0].detail.source,origin);
  assert.equal(steps.filter(s=>s.endsWith('.js')||s.endsWith('.css')).length,5);
});
test('ordinary pages, undecided or accepted users, and an open consent dialog have no fast path',async()=>{
  for(const args of [{native:false},{action:'accept'},{pending:false},{open:true}]){
    const {steps}=setup(args);await settle();assert.deepEqual(steps,[]);
  }
});
test('cancellation, missing styles, and failed downloads never expose or reopen the form',async()=>{
  for(const args of [{cancel:true},{ui:false},{fail:'tdb-vip-content.js'}]){
    const {steps}=setup(args);await settle();assert(!steps.includes('finish'));assert(!steps.includes('open'));
  }
});
