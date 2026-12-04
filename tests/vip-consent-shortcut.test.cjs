const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = path => fs.readFileSync(path, 'utf8');
const marker = '[data-tdb-consent-join-vip]';

function fixture({ campaign = true, saved, enhancer = true } = {}) {
  const dom = new JSDOM('<body' + (campaign ? ' data-tdb-vip-campaign' : '') + '>' +
    '<header data-tdb-vip-photo-hero><a href="#vipform">Join VIP<span>↑</span></a></header>' +
    read('src/consent/banner.html') +
    '<section id="VIP-inline"><input autocomplete="given-name" name="Name"></section></body>',
    { url: 'https://dentalbarns.webflow.io/vip/test', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const timers = new Map(), events = [], requests = [], scrolled = [];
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
  w.matchMedia = () => ({matches:false});
  w.HTMLElement.prototype.scrollIntoView = function (options) {scrolled.push([this,options.block]);};
  w.Element.prototype.getAnimations = () => [];
  w.Element.prototype.animate = () => ({cancel(){}});
  w.TDBScrollLock = {acquire:() => () => {}};
  w.TDBModules = { load:async url => { requests.push(new URL(url).pathname.split('/').pop()); } };
  for (const name of ['CookieScriptReject','CookieScriptAcceptAll','CookieScriptCategory-strict',
    'CookieScriptCategory-performance','CookieScriptCategory-targeting','CookieScriptCategory-functionality'])
    w.addEventListener(name, () => events.push(name));
  const enhance=()=>w.eval(read('src/consent/vip-action.js'));
  if(enhancer) enhance();
  w.eval(read('src/shared/consent-decision.js'));
  w.eval(read('src/consent/banner.js').replace('__TDB_CONSENT_INSTANT_CSS__', "''"));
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
  return {w,d,api,button,hero,field,events,requests,scrolled,writes:()=>writes,advance,enhance,close:()=>w.close()};
}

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

test('even a late progress helper and delayed runtime keep the original 2.5 second deadline and never reopen after fallback', () => {
  const f=fixture({enhancer:false});
  try {
    f.button.click(); const late=f.api.vipIntent;
    f.advance(1300); f.enhance(); assert.equal(f.hero.getAttribute('aria-busy'),'true');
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
