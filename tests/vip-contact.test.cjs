const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'),fs=require('node:fs');
const generate=require('../tools/runtime-build/vip-contact-entry.cjs');
const read=k=>fs.readFileSync(k,'utf8');
const source=read('src/forms/vip-contact.js');
const fieldHTML=String.raw`<div class="w-form"><form id="vip-inline-form" ms-code-submit-form data-tdb-vip-form><input id="t" type="tel" name="phone" required pattern="^(?:\+447\d{9}|447\d{9}|07\d{9}|7\d{9})$"><input id="m" name="Email" type="email" required><input type="submit"></form></div>`;
function setup(path='/vip/instagram'){
 const dom=new JSDOM(fieldHTML,{url:'https://dentalbarns.webflow.io'+path,runScripts:'outside-only'});
 const w=dom.window,f=w.document.forms[0],tel=f.elements.phone,email=f.elements.Email,btn=f.querySelector('[type=submit]');
 w.eval(source);return {w,f,tel,email,btn,api:w.TDBVIPContact};
}
test('VIP parser accepts familiar formats but never extracts digits from mixed text',()=>{
 const {api,w}=setup();
 try{
 for(const value of ['07700900123','07700 900123','7700900123','+44 7700 900123','447700900123','+44 (0)7700-900123','(+44) 7700 900123','0044 7700 900123','07700\u00a0900123','07700\u200b900123','＋４４ ７７００ ９００１２３'])
 assert.equal(api.mobile(value).value,'+447700900123',value);
 for(const value of ['077009001234','0770090012','07700ABC900123','07000900123','07600900123','++447700900123','07700900123 x1','+1 202 555 0100'])assert.notEqual(api.mobile(value).kind,'ready',value);
 assert.equal(api.mobile('07624 900123').value,'+447624900123');
 }finally{w.close()}
});
test('an unavailable transport keeps typed details and offers the current practice number only after the wait',()=>{
 const {w,tel,email,f,btn}=setup();
 try{
  const phone=w.document.createElement('a');phone.href='tel:01543753357';w.document.body.append(phone);
  let expired;const original=w.setTimeout.bind(w);
  w.setTimeout=(cb,ms)=>ms===8000?(expired=cb,17):original(cb,ms);
  w.eval(read('src/forms/vip-entry-guard.js'));w.TDBVIPForm={};
  tel.value='07700900123';email.value='test@example.invalid';
  btn.click();btn.click();assert.equal(f.querySelector('[data-vip-retry]'),null);
  expired();expired();
  const links=f.querySelectorAll('[data-vip-retry][role=alert] a');
  assert.equal(links.length,1);assert.equal(links[0].href,phone.href);
  assert.equal(tel.value,'07700900123');assert.equal(email.value,'test@example.invalid');
  assert.equal(f.hasAttribute('aria-busy'),false);
  phone.href='tel:wrong';btn.click();expired();
  assert.equal(f.querySelector('[data-vip-retry] a'),null);
 }finally{w.close()}
});

test('VIP feedback reveals covered copy only for the current mobile submission',async()=>{
 for(const state of ['covered','visible','error','drawer','desktop','zoom','locked','wheel','hide','replaced','repeat tap']){
  const {w,f,btn,api}=setup();
  try{
   const $=require('jquery')(w), doc=w.document;
   w.jQuery=$;w.innerWidth=state==='desktop'?1280:390;
   Object.defineProperty(doc,'hidden',{value:false});
   w.requestAnimationFrame=fn=>w.setTimeout(fn,0);
   doc.documentElement.dataset.wfSite='local';
   if(state==='drawer') f.id='vip-drawer-form';
   if(state==='locked') w.TDBScrollLock={active:true};
   if(state==='zoom') w.visualViewport={scale:1.5};
   const panel=doc.createElement('div'),banner=doc.createElement('header');
   panel.className=state==='error'?'w-form-fail':'w-form-done';
   panel.innerHTML='<div class="succes-message_container"><div>Message</div><button>Share</button></div>';
   f.parentElement.append(panel,banner);
   const message=panel.firstChild.firstChild;
   let moved=0;
   panel.getClientRects=()=>[{}];
   message.getBoundingClientRect=()=>({top:21,bottom:59,height:38,left:20,width:200});
   doc.elementFromPoint=()=>state==='visible'?message:banner;
   panel.scrollIntoView=()=>moved++;
   const req=$.Deferred();api.bind(f);api.watch(f);
   $(doc).trigger('ajaxSend',[req,{type:'POST',url:'https://webflow.com/api/v1/form/local'}]);
   assert.equal(f.getAttribute('aria-busy'),'true');
   if(state==='repeat tap')btn.dispatchEvent(new w.Event('pointerdown',{bubbles:true}));
   if(state==='wheel')w.dispatchEvent(new w.Event('wheel'));
   if(state==='hide')w.dispatchEvent(new w.Event('pagehide'));
   if(state==='replaced')f.remove();
   if(state==='error')req.reject({status:500});else req.resolve({code:200});
   await new Promise(resolve=>setTimeout(resolve,35));
   assert.equal(f.hasAttribute('aria-busy'),false,state);
   assert.equal(moved,['covered','error','repeat tap'].includes(state)?1:0,state);
  }finally{w.close()}
 }
});
test('email preparation preserves address identity and suggests a domain only',()=>{
 const {w,api,f,email}=setup();
 try{
 const address="O'Neil+VIP@Example.com";
 assert.equal(api.email('\u202f'+address+'\u200e').value,address);
 for(const value of ['a@','a@@b.co','hello@domain','a b@example.org','a..b@example.org','a.@example.org','a\u200bb@example.org'])assert.notEqual(api.email(value).kind,'ready');
 api.bind(f);api.bind(f);email.value='test+vip@gmial.com';email.dispatchEvent(new w.Event('input'));
 assert.equal(email.value,'test+vip@gmial.com');assert.equal(f.querySelectorAll('[data-contact-help] button').length,1);
 f.querySelector('[data-contact-help] button').click();assert.equal(email.value,'test+vip@gmail.com');
 }finally{w.close()}
});
test('before native pattern validation, a silent fill can be corrected then submitted once',()=>{
 const {w,api,tel,email,f,btn}=setup();
 try{
 w.eval(read('src/forms/vip-entry-guard.js'));w.TDBVIPForm={};w.jQuery={data:()=>({handler(){}})};
 api.bind(f);let success=0;
 f.addEventListener('submit',e=>{e.preventDefault();success++});
 tel.value='07700 900 123';email.value='wrong@@example.org';btn.click();
 assert.equal(success,0);assert.equal(email.getAttribute('aria-invalid'),'true');
 email.value='\u00a0Lab+vip@example.org\u00a0';btn.click();
 assert.equal(success,1);assert.equal(email.value,'Lab+vip@example.org');assert.equal(tel.value,'+447700900123');
 f.setAttribute('data-tdb-sending','');btn.click();assert.equal(success,1);
 }finally{w.close()}
});
test('guard never sends a native form on missing transport or after a cancelled wait',()=>{
 const {w,tel,email,f,btn}=setup();
 try{
 w.eval(read('src/forms/vip-entry-guard.js'));w.TDBVIPForm={};
 tel.value='07700900123';email.value='a@example.org';let count=0;
 f.addEventListener('submit',e=>{e.preventDefault();count++});btn.click();btn.click();assert.equal(count,0);
 assert.equal(f.getAttribute('aria-busy'),'true');email.dispatchEvent(new w.Event('input',{bubbles:true}));assert.ok(!f.hasAttribute('aria-busy'));
 }finally{w.close()}
});
test('shared VIP placements run before native validation on regular pages and ignore unrelated forms',async()=>{
 for (const id of ['vip-inline-form','vip-drawer-form','email-form','other']) {
  const {w,f,api,btn,tel,email}=setup('/contact');
  try{
   w.eval(read('src/forms/vip-entry-guard.js'));w.TDBVIPForm={};w.jQuery={data:()=>({handler(){}})};
   f.id=id;if(id==='vip-drawer-form')f.removeAttribute('data-tdb-vip-form');
   tel.value='07700 9 00123';email.value='test@example.invalid';
   let count=0;f.addEventListener('submit',e=>{e.preventDefault();count++});
   const original=f.cloneNode(true);original.id='email-form';original.removeAttribute('data-tdb-vip-form');
   assert.equal(api.bind(original),undefined);
   const missing=f.cloneNode(true);missing.removeAttribute('ms-code-submit-form');assert.equal(api.bind(missing),undefined);
   btn.click();
   assert.equal(count,id==='other'?0:1,id);
   assert.equal(tel.value,id==='other'?'07700 9 00123':'+447700900123',id);
   assert.equal(tel.dataset.tdbContactState,id==='other'?undefined:'ready');
  }finally{w.close()}
 }
 const fragment=await generate();assert.match(fragment,/data-tdb-vip-guard/);assert.doesNotMatch(fragment,/script src|https?:\/\//);
 assert.match(fragment,/data-tdb-contact-state=ready/);
});
test('every spacing of an eleven-digit local number gives the same display and submission',()=>{
 const {w,api}=setup();
 try{
  const number='07700900123';
  for(let mask=0;mask<1024;mask++){
   const raw=number.split('').map((digit,i)=>(mask&(1<<i)?digit+' ':digit)).join('');
   const parsed=api.mobile(raw);
   assert.equal(parsed.value,'+447700900123',raw);
   assert.equal(parsed.display,number,raw);
   assert.notEqual(api.mobile(raw.slice(0,-1)).kind,'ready',raw);
   assert.notEqual(api.mobile(raw+'4').kind,'ready',raw);
  }
 }finally{w.close()}
});
test('colour tracks the parser immediately, leaves the caret alone, and clears after reset',async()=>{
 const {w,f,tel,email,api}=setup('/');
 try{
  api.bind(f);email.value='test@example.invalid';assert.equal(tel.dataset.tdbContactState,'incomplete');
  for(const [value,display] of [
   ['07700 9 00123','07700900123'],['077009 00123','07700900123'],['7700 900 123','07700900123'],
   ['+44 (0)7700 900 123','+447700900123'],['0044 7700 900123','+447700900123'],
   ['07700\u202f900\u00a0123','07700900123'],['０７７００ ９００１２３','07700900123'],
   ['07700 900 12'],['07700 900 1234'],['+44 7700 90012'],['07700A900123'],['07000 900123'],['020 7946 0000']
  ]){
   tel.focus();tel.value=value;tel.setSelectionRange(3,3);tel.dispatchEvent(new w.Event('input'));
   assert.equal(tel.dataset.tdbContactState,display?'ready':'incomplete',value);
   assert.equal(tel.value,value);assert.equal(tel.selectionStart,3);
   tel.blur();assert.equal(tel.value,display||value);assert.equal(api.prepare(f),!!display,value);
   if(display){assert.equal(tel.value,'+447700900123');assert.ok(tel.validity.valid)}
   else {assert.equal(tel.value,value);assert.equal(tel.getAttribute('aria-invalid'),'true')}
  }
  tel.value='7700-900-123';tel.dispatchEvent(new w.Event('change'));assert.equal(tel.dataset.tdbContactState,'ready');
  f.reset();await Promise.resolve();assert.equal(tel.value,'');assert.equal(tel.dataset.tdbContactState,'incomplete');
  assert.ok(!tel.hasAttribute('aria-invalid'));
 }finally{w.close()}
});
test('all four contact colours follow the same checks through editing, autofill, correction and reset',async()=>{
 const {w,f,tel,email,api}=setup('/');
 try{
  f.insertAdjacentHTML('afterbegin','<input type="text" autocomplete="given-name"><input type="text" autocomplete="family-name"><input type="text" name="other"><select><option selected>Example</option></select><input type="checkbox">');
  const [first,last,other]=f.querySelectorAll('[type=text]');
  const all=[first,last,tel,email];
  const states=()=>all.map(t=>t.dataset.tdbContactState);
  const write=(el,v,type='input')=>{el.value=v;el.dispatchEvent(new w.Event(type,{bubbles:true}))};
  api.bind(f);api.bind(f);
  assert.deepEqual(states(),Array(4).fill('incomplete'));
  write(first,'  ');write(last,'Lee','change');write(tel,'07700 900 12');write(email,'one@example');
  assert.deepEqual(states(),['incomplete','ready','incomplete','incomplete']);
  write(first,'Ava');write(email,'ava+lab@example.invalid');write(tel,'0 7 7 0 0 9 0 0123');
  assert.deepEqual(states(),Array(4).fill('ready'));
  write(tel,'07700 900 12');assert.equal(api.prepare(f),false);
  assert.deepEqual(states(),['ready','ready','incomplete','ready']);
  tel.value='7700 900 123';email.value='name..test@example.invalid';
  assert.equal(api.prepare(f),false);assert.deepEqual(states(),['ready','ready','ready','incomplete']);
  write(email,'ava@example.invalid');assert.equal(api.prepare(f),true);assert.equal(tel.value,'+447700900123');
  assert.deepEqual(states(),Array(4).fill('ready'));
  f.reset();await Promise.resolve();assert.deepEqual(states(),Array(4).fill('incomplete'));
  for(const el of [other,f.querySelector('select'),f.querySelector('[type=checkbox]'),f.querySelector('[type=submit]')])assert.equal(el.dataset.tdbContactState,undefined);
  const fragment=await generate();
  assert.match(fragment,/--base-color-brand--orange-2/);assert.doesNotMatch(fragment,/#ebe1db/i);
  assert.match(fragment,/:-webkit-autofill/);assert.match(fragment,/forced-colors/);
 }finally{w.close()}
});
