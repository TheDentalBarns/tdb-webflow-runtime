const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = path => fs.readFileSync(path, 'utf8');
const marker = '[data-tdb-consent-join-vip]';

function fixture({ campaign = true, saved, native = false, reduced = false } = {}) {
  const dom = new JSDOM('<body' + (campaign ? ' data-tdb-vip-campaign' : '') + '>' +
    '<header data-tdb-vip-photo-hero><div id="vip-join"><a href="#vipform">Join VIP<span>&uarr;</span></a></div></header>' +
    (native ? '<div id="tdb-vip-drawer" data-tdb-vip-native="1" class="tdb-vip-drawer"><a class="tdb-vip-drawer-handle" href="#VIP">Join VIP</a><div class="tdb-vip-drawer-body"></div></div>' : '') +
    read('src/consent/banner.html') +
    '<section id="VIP-inline"><input id="vip-inline-name" autocomplete="given-name" name="Name"></section></body>',
    { url: 'https://dentalbarns.webflow.io/vip/test', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const timers = new Map(), events = [], requests = [], scrolled = [], locks = new Set();
  let seq = 0, now = 0, writes = 0, cookie = saved ? 'CookieScriptConsent=' + encodeURIComponent(JSON.stringify(saved)) : '';
  Object.defineProperty(d, 'readyState', {value:'complete'});
  Object.defineProperty(d, 'currentScript', {value:{ src: 'https://cdn.example/dist/tdb-foundation.js' }});
  Object.defineProperty(d, 'cookie', {
    get:() => cookie, set:value => {cookie = value.split(';')[0]; writes++;}
  });
  d.querySelector('.tdb-consent-actions').insertAdjacentHTML('afterend', read('src/consent/vip-action.html'));
  const button = d.querySelector(marker), hero = d.querySelector('header a'), field = d.querySelector('input');
  w.setTimeout = (fn,delay=0) => { timers.set(++seq, {fn,at:now+delay}); return seq; };
  w.clearTimeout = id => timers.delete(id);
  w.requestAnimationFrame = fn => w.setTimeout(fn,16); w.cancelAnimationFrame = w.clearTimeout;
  w.matchMedia = q => ({matches:reduced && q.includes('reduce')});
  w.HTMLElement.prototype.scrollIntoView = function (options) {scrolled.push([this,options.block]);};
  w.Element.prototype.getAnimations = () => [];
  w.Element.prototype.animate = () => ({cancel(){}});
  w.TDBScrollLock = {acquire:() => { const owner = {}; locks.add(owner); return () => locks.delete(owner); }};
  w.TDBModules = { load:async url => { requests.push(new URL(url).pathname.split('/').pop()); } };
  for (const name of ['CookieScriptReject','CookieScriptAcceptAll','CookieScriptCategory-strict',
    'CookieScriptCategory-performance','CookieScriptCategory-targeting','CookieScriptCategory-functionality'])
    w.addEventListener(name, () => events.push(name));
  w.eval(read('src/shared/consent-decision.js'));
  w.eval(read('src/consent/banner.js'));
  w.eval(read('src/consent/consent.js'));
  const api=w.CookieScript.instance;
  function advance(ms) {
    const end=now+ms;
    for(;;) {
      const task=[...timers].filter(([,t]) => t.at<=end).sort((a,b) => a[1].at-b[1].at)[0];
      if(!task) break;
      const [id,{fn,at}]=task; timers.delete(id);now=at;fn();
    }
    now=end;
  }
  return {w,d,api,button,hero,field,locks,events,requests,scrolled,writes:()=>writes,advance,close:()=>w.close()};
}

test('only the first VIP join gesture starts the pinned form and drawer requests alongside runtime', () => {
  for (const action of ['join', 'accept', 'reject', 'other-page', 'missing-drawer', 'warm', 'legacy']) {
    const f = fixture({campaign: action !== 'other-page', native: action !== 'missing-drawer'});
    try {
      const touched = [];
      f.w.TDBRelease = {base:'https://cdn.example/dist/'};
      const href = Object.getOwnPropertyDescriptor(f.w.HTMLLinkElement.prototype,'href');
      Object.defineProperty(f.w.HTMLLinkElement.prototype,'href',{...href,set(url) {
        assert.deepEqual([...f.api.currentState().categories], ['strict']);
        assert.equal(f.api.currentState().action,'reject');
        assert.ok(f.requests.includes('tdb-runtime.js'));
        touched.push(new URL(url).pathname.split('/').pop());
        return href.set.call(this,url);
      }});
      if (action === 'warm') f.w.TDBRuntime = {joinVIP() {}};
      if (action === 'legacy') f.button.value='';
      const hints = [...f.button.querySelectorAll('link')];
      assert.equal(hints.length, 5);
      assert.ok(hints.every(n => !n.hasAttribute('href')));
      if (action === 'accept' || action === 'reject') f.d.getElementById('cookiescript_' + action).click();
      else f.button.click();
      if (action === 'join' || action === 'legacy') {
        f.button.click();
        const expected=hints.map(n => n.dataset.file);

        assert.deepEqual(touched, expected);
        assert.equal(f.requests.filter(f => f==='tdb-vip-join.js').length, action==='join'?1:0);
        assert.ok(hints.every(n => n.rel === 'preload' && n.href === 'https://cdn.example/dist/' + n.dataset.file));
        assert.equal(f.d.querySelectorAll('script[src*="tdb-vip"]').length, 0);
        f.api.vipIntent(false);
        assert.ok(hints.every(n => !n.isConnected));
      } else {
        assert.deepEqual(touched, []);
        assert.ok(hints.every(n => !n.hasAttribute('href')));
      }
    } finally {f.close();}
  }
});

test('the native shell and outgoing consent overlap in the gesture even with all enhancements missing', () => {
  const f=fixture({native:true});
  try {
    const drawer=f.d.querySelector('#tdb-vip-drawer'), consent=f.d.querySelector('#tdb-consent-root');
    drawer.setAttribute('inert','');drawer.setAttribute('aria-hidden','true');
    f.button.click();
    assert(drawer.matches('.is-ready.is-open.is-vip-opening'));
    assert(!drawer.hasAttribute('inert'));assert(!drawer.hasAttribute('aria-hidden'));
    assert(consent.matches('.is-consent-active'));assert.equal(consent.inert,true);
    assert.equal(consent.getAttribute('aria-hidden'),'true');assert.equal(consent.style.zIndex,'2147482999');
    assert.equal(f.d.activeElement,drawer.firstElementChild);assert.equal(f.locks.size,1);
    assert.equal(drawer.firstElementChild.getAttribute('aria-busy'),'true');
    assert.equal(f.api.isOpen(),false);assert.deepEqual([...f.api.currentState().categories],['strict']);
    let opens=0;
    const finish=f.api.vipIntent;
    finish(source=>{assert.equal(source,f.hero);assert(drawer.matches('.is-open:not(.is-vip-opening)'));opens++;});
    finish(()=>assert.fail('duplicate reveal'));f.advance(3000);
    assert.equal(opens,1);assert(drawer.classList.contains('is-open'));
    assert(!drawer.firstElementChild.hasAttribute('aria-busy'));
    assert.equal(f.locks.size,0);assert.equal(consent.classList.contains('is-consent-active'),false);
    assert.equal(f.d.activeElement,drawer.firstElementChild);
  } finally {f.close();}
});

for(const action of ['click','Enter',' ','Escape','settings','pagehide']) test('pending native drawer cancels on '+JSON.stringify(action)+' before its runtime arrives',()=>{
  const f=fixture({native:true});
  try{
    f.button.click();const finish=f.api.vipIntent,drawer=f.d.querySelector('#tdb-vip-drawer'),handle=drawer.firstElementChild;
    const tab=new f.w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});handle.dispatchEvent(tab);
    assert(tab.defaultPrevented);assert.equal(f.d.activeElement,handle);
    if(action==='click') handle.click();
    else if(action==='settings') f.api.show();
    else if(action==='pagehide') f.w.dispatchEvent(new f.w.Event('pagehide'));
    else handle.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:action,bubbles:true,cancelable:true}));
    assert(!drawer.matches('.is-open,.is-vip-opening'));assert.equal(f.api.vipIntent,undefined);
    assert(drawer.hasAttribute('inert'));
    finish(()=>assert.fail('late drawer'));f.advance(3000);
    if(action==='settings') {assert.equal(f.api.isOpen(),true);assert.equal(f.locks.size,1);assert.equal(f.d.querySelector('#tdb-consent-root').style.zIndex,'');}
    else {assert.equal(f.d.activeElement,f.hero);assert.equal(f.locks.size,0);}
    assert.equal(f.scrolled.length,0);
  }finally{f.close();}
});

test('reduced motion applies only to this handoff and a fully stalled form falls back once',()=>{
  const f=fixture({native:true,reduced:true});
  try{
    const drawer=f.d.querySelector('#tdb-vip-drawer');let finished=0;
    drawer.getAnimations=()=>[{finish(){finished++}}];f.button.click();
    assert.equal(finished,1);assert.equal(drawer.style.transitionDuration,'');
    assert.equal(f.d.querySelector('#tdb-consent-root').classList.contains('is-consent-active'),false);
    const late=f.api.vipIntent;f.advance(2500);late(()=>assert.fail('late open'));
    assert.equal(drawer.style.transitionDuration,'');
    assert(drawer.hasAttribute('inert'));
    assert.equal(f.d.activeElement,f.field);assert.deepEqual(f.scrolled,[[f.field,'center']]);
    assert.equal(f.locks.size,0);
  }finally{f.close();}
});

test('a second tap cannot focus, activate or follow the hero behind the two moving panels',async()=>{
    const f=fixture({native:true});
    try {
      const handle=f.d.querySelector('.tdb-vip-drawer-handle');let activations=0;
      f.hero.addEventListener('click',()=>activations++);
      f.button.click();const first=f.api.vipIntent;
      const down=new f.w.MouseEvent('pointerdown',{bubbles:true,cancelable:true});
      f.hero.dispatchEvent(down);assert(down.defaultPrevented);
      // Also cover user agents which focus an anchor before synthesizing click.
      f.hero.focus();assert.equal(f.d.activeElement,handle);
      f.hero.click();await new Promise(r=>setImmediate(r));
      assert.equal(f.w.location.hash,'');assert.equal(activations,0);assert.equal(f.api.vipIntent,first);
      assert.equal(f.d.activeElement,handle);assert.equal(f.writes(),1);
      handle.click();assert.equal(f.d.activeElement,f.hero);assert.equal(f.api.vipIntent,undefined);
    }finally{f.close();}
});

test('physical landscape preserves the offscreen campaign pose while suppressing automatic or ordinary closed chrome',()=>{
  const dom=new JSDOM('<html class="tdb-phone-landscape"><style>#tdb-vip-drawer{display:flex}'+
    read('src/styles/tdb-phone-landscape.css')+'</style><body><div id="tdb-vip-drawer"></div></body></html>');
  try {
    const d=dom.window.document,drawer=d.querySelector('#tdb-vip-drawer'),display=()=>dom.window.getComputedStyle(drawer).display;
    assert.equal(display(),'none');
    d.body.setAttribute('data-tdb-vip-campaign','');assert.equal(display(),'flex');
    drawer.className='is-ready is-peeking';assert.equal(display(),'none');
    drawer.className='is-ready is-peeking is-vip-opening is-open';assert.equal(display(),'flex');
    d.body.removeAttribute('data-tdb-vip-campaign');assert.equal(display(),'flex');
    drawer.className='is-ready is-closing';assert.equal(display(),'flex');
  }finally{dom.window.close();}
});

test('one cold native action immediately rejects optional cookies and leaves one durable drawer intent', () => {
  const f=fixture();
  try {
    assert.deepEqual(f.requests, []);
    f.button.click();
    const finish=f.api.vipIntent; assert.equal(typeof finish,'function');
    assert.equal(f.api.isOpen(),false);assert.equal(f.d.activeElement,f.hero);
    assert.equal(f.hero.getAttribute('aria-busy'),'true');
    f.button.click();
    assert.equal(f.writes(),1);
    assert.equal(f.api.currentState().action,'reject');
    assert.deepEqual([...f.api.currentState().categories],['strict']);
    assert.deepEqual(f.events,['CookieScriptReject','CookieScriptCategory-strict']);
    assert.deepEqual(f.requests,['tdb-runtime.js']);
    assert.equal(f.w.TDBConsent.allows('performance'),false);
    let opens=0; finish(()=>opens++); finish(()=>opens++); f.advance(3000);
    assert.equal(opens,1);assert.equal(f.scrolled.length,0);assert.equal(f.hero.hasAttribute('aria-busy'),false);
  } finally {f.close();}
});

test('a missing shell and delayed runtime keep the original 2.5 second deadline and never reopen after fallback', () => {
  const f=fixture();
  try {
    f.button.click(); const late=f.api.vipIntent;
    f.advance(1300); assert.equal(f.hero.getAttribute('aria-busy'),'true');
    f.advance(1199);assert.notEqual(f.d.activeElement,f.field);
    f.advance(1);assert.equal(f.d.activeElement,f.field);assert.deepEqual(f.scrolled,[[f.field,'center']]);
    late(()=>assert.fail('stale arrival stole the inline form'));
    assert.equal(f.writes(),1);assert.equal(f.hero.hasAttribute('aria-busy'),false);
  } finally {f.close();}
});

test('Escape, reopened settings, and an already edited inline form never get a late drawer', () => {
  for(const action of ['Escape','settings','editing']) {
    const f=fixture();
    try {
      f.button.click();const late=f.api.vipIntent;
      if(action==='Escape') f.d.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      else if(action==='settings') f.api.show();
      else { f.field.focus(); f.field.value='Preserved'; }
      late(()=>assert.fail('stale open after '+action));f.advance(3000);
      assert.equal(f.scrolled.length,0);assert.equal(f.hero.hasAttribute('aria-busy'),false);
      if(action==='settings') { assert.equal(f.api.isOpen(),true);assert.equal(f.d.querySelector(marker),null); }
      if(action==='editing') assert.equal(f.field.value,'Preserved');
    } finally {f.close();}
  }
});

test('the shortcut is available only in the first campaign prompt and its third real Tab stop wraps', () => {
  for(const action of ['accept','reject']) {
    const f=fixture({saved:{action,categories:[]}});
    try {
      assert.equal(f.api.isOpen(),false); f.api.show();assert.equal(f.d.querySelector(marker),null);
      f.button.click();assert.equal(f.writes(),0);assert.equal(f.api.vipIntent,undefined);
    } finally {f.close();}
  }
  const ordinary=fixture({campaign:false});
  try {ordinary.button.click();assert.equal(ordinary.api.isOpen(),true);assert.equal(ordinary.writes(),0);}
  finally { ordinary.close(); }
  const f=fixture();
  try {
    const accept=f.d.getElementById('cookiescript_accept');
    const key=shiftKey=>new f.w.KeyboardEvent('keydown',{key:'Tab',shiftKey,bubbles:true,cancelable:true});
    accept.focus();accept.dispatchEvent(key(true));assert.equal(f.d.activeElement,f.button);
    f.button.dispatchEvent(key(false));assert.equal(f.d.activeElement,accept);
  } finally { f.close(); }
});

// Exercise a late-mounted Webflow form before the deferred attribution owner arrives.
for (const id of ['vip-drawer-form', 'vip-inline-form', 'email-form']) {
  test('essential-only shortcut keeps current UTMs on a valid ' + id + ' submit', () => {
    const f = fixture({native:true});
    try {
      const {w,d}=f;
      w.history.replaceState(null,'','?utm_source=meta&utm_medium=paid&utm_campaign=Boxing+Day&utm_id=123&utm_term=upper&utm_content=creative%2B2&fbclid=secret&email=private');
      f.button.click();
      f.api.vipIntent(false);
      const writes=f.writes();
      const form=d.createElement('form');
      form.id=id;
      if (id==='email-form') form.setAttribute('data-tdb-vip-form','');
      form.setAttribute('ms-code-submit-form','');
      form.innerHTML='<input type="checkbox" required><input type="checkbox" required>';
      d.body.append(form);
      const sent=[];
      d.addEventListener('submit', e=>{
        e.preventDefault();
        sent.push([...new w.FormData(e.target)].filter(([k])=>k.startsWith('tdb_')));
      });
      form.requestSubmit();
      assert.equal(sent.length,0);
      assert.equal(form.querySelectorAll('[type=hidden]').length,0);
      for (const input of form.elements) input.checked=true;
      form.requestSubmit();
      f.advance(1);
      assert.equal(form.querySelectorAll('[type=hidden]').length,0);
      form.requestSubmit();
      for (const fields of sent) {
        assert.equal(fields.length,12);
        const data=Object.fromEntries(fields);
        for (const prefix of ['tdb_','tdb_last_']) {
          for (const [name,value] of Object.entries({source:'meta',medium:'paid',campaign:'Boxing Day',id:'123',term:'upper',content:'creative+2'}))
            assert.equal(data[prefix+'utm_'+name],value);
        }
      }
      assert.equal(sent.length,2);
      assert.equal(f.writes(),writes);
      assert.equal(w.localStorage.length+w.sessionStorage.length,0);
      assert.deepEqual([...f.api.currentState().categories],['strict']);
      w.eval(read('src/attribution/attribution.js'));
      form.requestSubmit();
      assert.equal(sent[2].length,61);
      assert.equal(new Set(sent[2].map(([k])=>k)).size,61);
      assert.equal(Object.fromEntries(sent[2]).tdb_utm_source,'meta');
      assert.equal(w.localStorage.length+w.sessionStorage.length,0);
    } finally {f.close();}
  });
}
test('shortcut fallback ignores unrelated, external, undecorated and ordinary reject paths',()=>{
  for(const mode of ['other','external','untagged','reject','withdrawn']){
    const f=fixture({native:true});
    try {
      const {w,d}=f;
      if(mode!=='untagged') w.history.replaceState(null,'','?utm_source=meta');
      if(mode==='reject') d.getElementById('cookiescript_reject').click();
      else f.button.click();
      const form=d.createElement('form');
      form.id=mode==='other'?'newsletter':'vip-inline-form';
      form.setAttribute('ms-code-submit-form','');
      if(mode==='external') form.action='https://example.org/';
      if(mode==='withdrawn') w.history.replaceState(null,'','/vip/test');
      d.body.append(form);
      d.addEventListener('submit',e=>e.preventDefault());
      form.requestSubmit();
      assert.equal(form.elements.length,0);
    } finally {f.close();}
  }
});
test('Webflow serializes shortcut UTMs before deferred attribution, including retry', {skip:!process.env.TDB_WEBFLOW_FORMS_FIXTURE}, ()=>{
  const f=fixture({native:true});
  const {w,d}=f;
  try {
    d.documentElement.setAttribute('data-wf-site','test');
    w.history.replaceState(null,'','?utm_source=meta&utm_content=ad42&fbclid=private');
    f.button.click();
    f.api.vipIntent(false);
    d.body.insertAdjacentHTML('beforeend','<div class="w-form"><form id="vip-drawer-form" ms-code-submit-form><input type="checkbox" required checked name="Consent"><input type="checkbox" required checked name="Share"><input type="submit" value="Join"></form><div class="w-form-done"></div><div class="w-form-fail"></div></div>');
    const $=require('jquery')(w), requests=[],registry={};
    $.ajax=opts=>{const result=$.Deferred();requests.push({result,fields:opts.data.fields});return result;};
    let api;
    const cache={3949:{env:()=>false,define:(_,init)=>{api=init($,{debounce:fn=>fn});}}};
    w.webpackChunk={push:entry=>Object.assign(registry,entry[1])};
    w.eval(read(process.env.TDB_WEBFLOW_FORMS_FIXTURE));
    function req(id){if(cache[id])return cache[id];const m={exports:{}};registry[id](m,m.exports,req);return cache[id]=m.exports;}
    req(7527);
    api.ready();
    const send=()=>d.querySelector('#vip-drawer-form [type=submit]').click();
    send();
    assert.equal(requests.length,1);
    requests[0].result.reject();
    f.advance(1);
    send();
    assert.equal(requests.length,2);
    for(const {fields} of requests){
      assert.equal(fields.tdb_utm_source,'meta');
      assert.equal(fields.tdb_last_utm_content,'ad42');
      assert.equal(Object.keys(fields).filter(k=>k.startsWith('tdb_')).length,4);
    }
    assert.equal(w.localStorage.length+w.sessionStorage.length,0);
  } finally {f.close();}
});
