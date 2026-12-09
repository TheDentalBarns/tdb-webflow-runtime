const { bindVIPAssets } = require('../tools/runtime-build/vip-assets.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const bundle=fs.readFileSync('dist/tdb-vip-form.js','utf8');
const loader=bindVIPAssets(fs.readFileSync('src/forms/loader.js','utf8'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const markup=(options='')=>`<div class="vip-form_wrapper w-form"><p data-tdb-vip-intro></p><form id="email-form" ms-code-submit-form><input name="phone" value="07123456789" required><select name="Treatment-Of-Interest" required><option value="">Choose</option>${options||'<option>Signature Assessment</option><option>Invisalign</option><option>Smile Design</option>'}</select><button type="submit" name="action" value="enquire">Send</button></form><div class="w-form-done" style="display:none">Done</div></div>`;
function setup(path='/treatments/invisalign',html=markup()){
 const d=new JSDOM(html,{url:'https://dentalbarns.webflow.io'+path,runScripts:'outside-only',pretendToBeVisual:true});
 const w=d.window;w.TDBConsent={allows:()=>false};
 return {d,w,form:w.document.querySelector('form'),select:w.document.querySelector('select'),load(){w.eval(bundle);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));}};
}
test('late loading preserves a populated treatment, including on focus/refresh/pageshow',()=>{
 const x=setup();try{x.select.value='Smile Design';x.load();assert.equal(x.select.value,'Smile Design');x.w.TDBVIPForm.refresh();x.select.focus();x.w.dispatchEvent(new x.w.PageTransitionEvent('pageshow',{persisted:true}));assert.equal(x.select.value,'Smile Design');assert.match(x.w.document.querySelector('[data-tdb-vip-intro]').textContent,/Prefer to start/);}finally{x.w.close();}
});
test('untouched empty form receives page suggestion once; later restoration is authoritative',()=>{
 const x=setup();try{x.load();assert.equal(x.select.value,'Invisalign');x.select.value='';x.w.dispatchEvent(new x.w.PageTransitionEvent('pageshow',{persisted:true}));x.select.focus();assert.equal(x.select.value,'');assert(x.select.classList.contains('placeholder'));}finally{x.w.close();}
});
test('successful reset uses native defaults and does not resurrect a manual choice',async()=>{
 const x=setup();try{x.load();x.select.value='Smile Design';x.select.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.form.reset();await flush();x.select.focus();assert.equal(x.select.value,'');assert(x.form.querySelector('button').disabled);assert(x.select.classList.contains('placeholder'));}finally{x.w.close();}
});
test('cancelled reset preserves selection and field state',async()=>{
 const x=setup();try{x.load();x.select.value='Smile Design';x.select.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.form.addEventListener('reset',e=>e.preventDefault());x.form.reset();await flush();assert.equal(x.select.value,'Smile Design');assert(x.select.classList.contains('is-filled'));}finally{x.w.close();}
});

test('two native VIP instances reset independently and visible panels never send a conversion',async()=>{
 const html=['vip-inline-form','email-form'].map(id=>markup().replace('id="email-form"',`id="${id}" data-tdb-vip-form`)).join('');
 const x=setup('/vip/instagram',html);
 try {
  let leads=0;x.w.fbq=()=>leads++;x.w.TDBConsent.allows=category=>category==='performance';
  x.w.HTMLElement.prototype.getClientRects=()=>[{}];x.load();
  const forms=[...x.w.document.querySelectorAll('form')];
  for(const form of forms){const select=form.querySelector('select');select.value='Smile Design';select.dispatchEvent(new x.w.Event('change',{bubbles:true}));}
  forms[0].reset();await flush();
  assert.equal(forms[0].querySelector('select').value,'');assert(forms[0].querySelector('button').disabled);
  assert.equal(forms[1].querySelector('select').value,'Smile Design','reset remains scoped to the selected form');
  for(const form of forms){form.closest('.w-form').querySelector('.w-form-done').style.display='block';await flush();}
  assert.equal(leads,0,'displaying either success panel is not a conversion');
  x.w.TDBVIPForm.refresh();
  for(const done of x.w.document.querySelectorAll('.w-form-done'))done.classList.add('changed');
  await flush();assert.equal(leads,0,'refresh must not produce a conversion');
 } finally {x.w.close();}
});
for(const legacy of ['Fast Track','Signature Assessment ✦'])test('normalises '+legacy+' without losing selection',()=>{
 const x=setup('/',markup(`<option selected>${legacy}</option><option>Invisalign</option>`));try{x.load();assert.equal(x.select.value,'Signature Assessment');assert.equal(x.select.selectedOptions[0].textContent,'Signature Assessment ✦');assert([...x.select.options].some(o=>o.value==='Smile Design'));}finally{x.w.close();}
});
test('missing assessment option does not block Smile Design or unsure ordering',()=>{
 const x=setup('/',markup('<option>I’m not sure</option><option selected>Invisalign</option>'));try{x.load();assert.equal(x.select.value,'Invisalign');assert([...x.select.options].some(o=>o.value==='Smile Design'));assert.equal(x.select.lastElementChild.textContent,'I’m not sure');}finally{x.w.close();}
});
test('calculator action deliberately updates both forms without later refresh overwriting',()=>{
 const x=setup();try{x.load();x.w.TDBVIPInterest.fromCalculator('Smile Design');x.w.TDBVIPForm.refresh();assert.equal(x.select.value,'Smile Design');}finally{x.w.close();}
});

for(const route of ['/treatments/dental-implants','/pricing/precision-implants'])test('implant enquiry context and copy: '+route,()=>{
 const html=markup().replace('<p data-tdb-vip-intro>','<div class="vip-form_top"><div class="text-style-tagline">Join VIP</div></div><p data-tdb-vip-intro>').replace('<button type="submit" name="action" value="enquire">Send</button>','<input type="submit" value="Request an Appointment">');
 const x=setup(route,html);
 try{x.load();assert.equal(x.select.value,'Implants');assert.equal([...x.select.options].filter(o=>o.value==='Implants').length,1);assert.match(x.w.document.querySelector('[data-tdb-vip-intro]').textContent,/January 2027/);assert.equal(x.form.querySelector('[type="submit"]').value,'Join the Implant Waiting List');assert.equal(new x.w.FormData(x.form).get('Treatment-Of-Interest'),'Implants');x.w.TDBVIPForm.refresh();assert.equal([...x.select.options].filter(o=>o.value==='Implants').length,1);x.select.value='Invisalign';x.select.dispatchEvent(new x.w.Event('change',{bubbles:true}));assert.equal(x.form.querySelector('[type="submit"]').value,route.startsWith('/vip/')?'Reserve my place':'Request an Appointment');assert(!x.w.document.querySelector('[data-tdb-vip-intro]').textContent.includes('January 2027'));}finally{x.w.close();}
});

for (const slug of ['become-a-patient','a-future-campaign','signature-assessment'])
test('VIP CMS copy and option labels survive interest, focus, reset and refresh on '+slug, async()=>{
 const options=slug==='signature-assessment'?'<option value="Signature Assessment">Assessment as authored</option>':'<option value="">Pick an interest</option><option value="Implants">Implants as authored</option><option value="Smile Design">Smile as authored</option>';
 const x=setup('/vip/'+slug+'?interest=Implants','<div class="vip-form_wrapper w-form"><div class="vip-form_top"><div class="text-style-tagline">CMS heading</div></div><p data-tdb-vip-intro>CMS paragraph</p><form data-tdb-vip-form><select name="Treatment-Of-Interest">'+options+'</select><input type="submit" value="CMS submit"></form></div><aside id="tdb-vip-drawer"><a class="tdb-vip-drawer-handle"><span class="tdb-vip-drawer-label">CMS handle</span></a></aside>');
 try{
   const d=x.w.document,check=()=>{assert.equal(d.querySelector('.text-style-tagline').textContent,'CMS heading');assert.equal(d.querySelector('[data-tdb-vip-intro]').textContent,'CMS paragraph');assert.equal(d.querySelector('[type=submit]').value,'CMS submit');assert.equal(d.querySelector('.tdb-vip-drawer-label').textContent,'CMS handle');assert.equal(d.querySelector('select').innerHTML,options);};
   x.load();check();assert.equal(x.select.value,slug==='signature-assessment'?'Signature Assessment':'Implants');
   for(const value of [...x.select.options].map(o=>o.value)){x.select.value=value;x.select.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.select.focus();check();}
   x.w.TDBVIPInterest.fromCalculator('Smile Design');x.w.TDBVIPForm.refresh();x.form.reset();await flush();check();
 }finally{x.w.close();}
});

test('Implants is available on unrelated forms without replacing an existing selection',()=>{
 const x=setup('/contact',markup('<option selected>Invisalign</option><option>I’m not sure</option>'));
 try{x.load();assert.equal(x.select.value,'Invisalign');assert([...x.select.options].some(o=>o.value==='Implants'));assert.equal(x.select.lastElementChild.textContent,'I’m not sure');x.w.TDBVIPInterest.fromCalculator('Implants');assert.equal(x.select.value,'Implants');}finally{x.w.close();}
});
for(const consent of [false,true])test('a displayed panel never sends the retired Lead, including after a permission change: '+consent,async()=>{
 const x=setup('/');try{let sent=0;x.w.fbq=()=>sent++;x.w.TDBConsent.allows=category=>consent&&category==='performance';x.w.HTMLElement.prototype.getClientRects=()=>[{}];x.load();const done=x.w.document.querySelector('.w-form-done');done.style.display='block';await flush();assert.equal(sent,0);x.w.TDBConsent.allows=()=>true;done.classList.add('changed');await flush();assert.equal(sent,0,'no retroactive or duplicate lead');}finally{x.w.close();}
});
test('share supports a focused child, key repeat and separate keyboard activations', async () => {
  const x = setup('/', markup() + '<a data-tdb-vip-share role="button" tabindex="0"><span tabindex="0">Share</span></a>');
  try {
    const calls = [];
    x.w.navigator.share = async data => calls.push(data.url);
    x.load();
    const child = x.w.document.querySelector('[data-tdb-vip-share] span');
    const key = (value, repeat = false) => child.dispatchEvent(new x.w.KeyboardEvent('keydown', {
      key: value, repeat, bubbles: true, cancelable: true,
    }));
    key('Enter');
    key(' ');
    await flush();
    key(' ', true);
    key(' ');
    assert.deepEqual(calls, Array(2).fill('https://www.thedentalbarns.co.uk/vip/become-a-patient'));
  } finally { x.w.close(); }
});

test('a rejected share copies only the production campaign URL and announces it in the matching form', async () => {
  const success = '<div class="w-form-done"><a href="#" data-tdb-vip-share>Share</a></div>';
  const x = setup('/vip/signature-assessment/?utm_source=example#vipform', markup() + success + success);
  try {
    const copied = [];
    x.w.navigator.share = async () => { throw new x.w.DOMException('Blocked', 'NotAllowedError'); };
    x.w.navigator.clipboard = { writeText: async url => copied.push(url) };
    x.load();
    const buttons = x.w.document.querySelectorAll('[data-tdb-vip-share]');
    buttons[1].click();
    await flush();
    assert.deepEqual(copied, ['https://www.thedentalbarns.co.uk/vip/signature-assessment']);
    assert.equal(buttons[0].parentElement.querySelector('[role="status"]'), null);
    assert.match(buttons[1].parentElement.querySelector('[role="status"]').textContent, /link copied/i);
  } finally { x.w.close(); }
});

test('a newly mounted drawer can share once even though its body contains bubbling clicks', async () => {
  const x = setup('/vip/signature-assessment');
  try {
    const calls = [];
    x.w.navigator.share = async data => calls.push(data.url);
    x.load();
    const drawer = x.w.document.createElement('div');
    drawer.innerHTML = '<div class="w-form-done"><a href="#" data-tdb-vip-share><span>Share</span></a></div>';
    drawer.addEventListener('click', event => event.stopPropagation());
    x.w.document.body.append(drawer);
    const event = new x.w.MouseEvent('click', { bubbles: true, cancelable: true });
    drawer.querySelector('span').dispatchEvent(event);
    await flush();
    assert.equal(event.defaultPrevented, true);
    assert.deepEqual(calls, ['https://www.thedentalbarns.co.uk/vip/signature-assessment']);
  } finally { x.w.close(); }
});

test('blocked clipboard leaves a selectable link and a retry replaces the previous feedback', async () => {
  const x = setup('/vip/instagram', markup() + '<div><button data-tdb-vip-share>Share</button></div>');
  try {
    x.w.navigator.canShare = () => false;
    let shares = 0;
    x.w.navigator.share = async () => { shares++; };
    x.w.navigator.clipboard = { writeText: async () => { throw new Error('Unavailable'); } };
    x.load();
    const button = x.w.document.querySelector('[data-tdb-vip-share]');
    button.click();
    await flush();
    const field = button.parentElement.querySelector('input[readonly]');
    assert.equal(field.value, 'https://www.thedentalbarns.co.uk/vip/instagram');
    assert.equal(field.selectionEnd - field.selectionStart, field.value.length);
    assert.equal(x.w.document.activeElement, field);
    x.w.navigator.clipboard.writeText = async () => {};
    button.click();
    await flush();
    assert.equal(shares, 0);
    assert.equal(button.parentElement.querySelector('input[readonly]'), null);
    assert.equal(button.parentElement.querySelectorAll('[role="status"]').length, 1);
  } finally { x.w.close(); }
});

test('dismissing the native sheet offers a link without changing the clipboard or stealing focus', async () => {
  const x = setup('/vip/signature-assessment', markup() + '<div><button data-tdb-vip-share>Share</button></div>');
  try {
    let copies = 0;
    x.w.navigator.clipboard = { writeText: async () => { copies++; } };
    x.w.navigator.share = async () => { throw new x.w.DOMException('Dismissed', 'AbortError'); };
    x.load();
    const button = x.w.document.querySelector('[data-tdb-vip-share]');
    button.focus();
    button.click();
    await flush();
    assert.equal(copies, 0);
    assert.ok(button.parentElement.querySelector('[data-tdb-vip-share-link]'));
    assert.equal(x.w.document.activeElement, button);
  } finally { x.w.close(); }
});
function withLoader(route,html){
 const x=setup(route,html);let calls=0,resolve,reject;const observers=[];
 x.w.IntersectionObserver=class{constructor(cb){this.cb=cb;observers.push(this);}observe(){}disconnect(){}};
 x.w.TDBModules={load(){calls++;return new Promise((a,b)=>{resolve=()=>{x.load();a();};reject=b;});}};
 x.w.eval(`const TDBRuntimeModuleRoot=new URL('https://cdn.jsdelivr.net/gh/TheDentalBarns/tdb-webflow-runtime@release/dist/');\n${loader}\nprepareFormsLoader();`);
 x.w.document.dispatchEvent(new x.w.Event('DOMContentLoaded'));
 return Object.assign(x,{calls:()=>calls,resolve:()=>resolve(),reject:()=>reject(Error('offline')),near:()=>observers[0].cb([{isIntersecting:true}])});
}
test('no eager request; proximity and repeated intent share one flight',async()=>{
 const x=withLoader();try{assert.equal(x.calls(),0);x.near();x.select.focus();x.near();assert.equal(x.calls(),1);x.resolve();await flush();assert(x.w.TDBFormsLoader.status().loaded);}finally{x.w.close();}
});
test('empty selection made while loading stays empty',async()=>{
 const x=withLoader();try{x.select.dispatchEvent(new x.w.Event('change',{bubbles:true}));x.near();x.resolve();await flush();assert.equal(x.select.value,'');}finally{x.w.close();}
});
test('first submit waits, normalises phone and delivers once with original submitter',async()=>{
 const x=withLoader();try{x.select.value='Smile Design';let sent=[];x.form.addEventListener('submit',e=>{sent.push({phone:x.form.elements.phone.value,submitter:e.submitter});e.preventDefault();});const button=x.form.querySelector('button');x.form.requestSubmit(button);x.form.requestSubmit(button);assert.equal(sent.length,0);assert.equal(x.calls(),1);assert.equal(x.form.getAttribute('aria-busy'),'true');x.resolve();await flush();assert.equal(sent.length,1);assert.equal(sent[0].phone,'+447123456789');assert.equal(sent[0].submitter,button);assert.equal(x.form.getAttribute('aria-busy'),null);}finally{x.w.close();}
});
test('failed preparation preserves data, reports failure and allows retry',async()=>{
 const x=withLoader();try{x.select.value='Smile Design';let sent=0;x.form.addEventListener('submit',e=>{sent++;e.preventDefault();});x.form.requestSubmit(x.form.querySelector('button'));x.reject();await flush();assert.equal(sent,0);assert.equal(x.select.value,'Smile Design');assert(x.form.querySelector('[role="alert"]'));assert.equal(x.form.getAttribute('aria-busy'),null);x.form.requestSubmit(x.form.querySelector('button'));assert.equal(x.calls(),2);x.resolve();await flush();assert.equal(sent,1);}finally{x.w.close();}
});
test('native validation still blocks an invalid form after deferred preparation',async()=>{
 const x=withLoader();try{x.select.value='Smile Design';let sent=0;x.form.addEventListener('submit',e=>{sent++;e.preventDefault();});x.form.requestSubmit(x.form.querySelector('button'));x.form.elements.phone.value='';x.resolve();await flush();assert.equal(sent,0);}finally{x.w.close();}
});
test('calculator intent before loading is applied after readiness',async()=>{
 const x=withLoader();try{x.w.TDBVIPInterest.fromCalculator('Smile Design');x.resolve();await flush();assert.equal(x.select.value,'Smile Design');}finally{x.w.close();}
});
for(const ready of [false,true])test('implant pricing button retains its drawer link and sets implant intent, forms ready: '+ready,async()=>{
 const price='<div class="w-dyn-item" schema-type="pricing-block"><div schema-price="title">Precision Implants</div><div class="pricing_btm-accordion"><a href="#VIP" data-wf--button---primary--variant="base"><span>Join VIP</span></a></div></div>';
 const x=withLoader('/dental-cost-lichfield',markup()+price);
 try{const button=x.w.document.querySelector('a');assert.equal(button.textContent,'Join the Implant Waiting List');assert.equal(button.getAttribute('href'),'#VIP');if(ready){x.near();x.resolve();await flush();x.select.value='Invisalign';}x.w.document.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();},true);button.firstElementChild.click();if(!ready){assert.equal(x.calls(),1);x.resolve();await flush();}assert.equal(x.select.value,'Implants');assert.match(x.w.document.querySelector('[data-tdb-vip-intro]').textContent,/January 2027/);x.w.TDBVIPForm.refresh();assert.equal(x.select.value,'Implants');}finally{x.w.close();}
});
test('combined and legacy bundles cannot duplicate the forms owner',()=>{
 const x=setup();try{x.load();const owner=x.w.TDBForms;x.w.eval(fs.readFileSync('dist/tdb-forms.min.js','utf8'));assert.equal(x.w.TDBForms,owner);}finally{x.w.close();}
});
