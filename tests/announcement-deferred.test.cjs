const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const tick = () => new Promise((resolve) => setTimeout(resolve, 25));
const data = {
  deadline: null,
  nextSlot: '2099-11-04T14:30:00.000Z',
  title: 'Smile Design · Appointments released in',
  rest: 'Join The Dental Barns VIP',
  bookedTitle: 'Smile Design · Fully Booked',
  signature: 'Signature Assessment ✦ Next opportunity',
  action: 'Enquire about appointments',
};
function setup({ consent = true, native = false, signature = false, load } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="tdb-elfsight-timer-shell" data-tdb-announcement-pending></div></body></html>', {
    url: 'https://dentalbarns.webflow.io/', runScripts: 'outside-only', pretendToBeVisual: true,
  });
  const w = dom.window, shell = w.document.querySelector('div');
  if (native) shell.innerHTML = read('src/banner/template.html');
  else shell.setAttribute('data-tdb-announcement-lazy', '');
  if (signature) shell.dataset.announcementMode = 'signature';
  w.document.documentElement.style.setProperty('--tdb-ui-ready', '1');
  w.requestAnimationFrame = (callback) => w.setTimeout(() => callback(0), 0);
  let factory, subscriber, reads = 0, creates = 0, opened = null, swiperOptions;
  w.fetch = () => { throw Error('No live network requests allowed'); };
  w.TDBConsent = { status: () => ({ elfsight: consent }) };
  w.TDBMotion = { reduced: { matches: false }, defaults: { base: 420 } };
  w.TDBFeatureCSS = { ui: () => Promise.resolve() };
  w.TDBAvailability = {
    seed: () => ({ state: 'idle', data: null }),
    read: () => { reads++; return (load ? load() : Promise.resolve({ state: 'ready', data })).catch((error) => { subscriber?.({ state: 'unavailable', data: null }); throw error; }); },
    subscribe(fn) { subscriber = fn; return () => {}; },
  };
  w.TDBVIPDrawerLoader = { open: (button) => { opened = button; } };
  w.TDBNativeTicker = { mount: (node) => ({ update: (value) => { node.textContent = value; }, settle() {} }) };
  w.TDBSwiper = {
    register: (_name, value) => { factory = value.mount; },
    mount: (_name, target) => factory(target),
    create(viewport, options) {
      creates++; swiperOptions = options;
      const instance = {
        slides: [...viewport.querySelectorAll('[data-message]')], activeIndex: 0, realIndex: 0,
        allowClick: true, snapGrid: [0, 1], snapIndex: 0,
        on() {}, setTransition() {}, setTranslate() {}, transitionEnd() {},
        slideNext() { this.move(1); }, slidePrev() { this.move(-1); },
        move(direction) {
          options.on.beforeTransitionStart();
          this.activeIndex = this.realIndex = (this.realIndex + direction + this.slides.length) % this.slides.length;
          options.on.slideChange(this); options.on.transitionEnd();
        },
      };
      return instance;
    },
  };
  w.eval(read('dist/tdb-announcement.js'));
  return { w, shell, close: () => w.close(), get reads() { return reads; }, get creates() { return creates; },
    get opened() { return opened; }, get options() { return swiperOptions; },
    update: (snapshot) => subscriber(snapshot), mount: () => w.TDBAnnouncement.mount(shell) };
}
test('announcement stays empty until consent and data are ready, then mounts once', async () => {
  let resolve;
  const h = setup({ consent: false, load: () => new Promise((r) => { resolve = r; }) });
  try {
    const api = h.mount();
    const states=[];h.w.addEventListener('tdb:announcement-state',event=>states.push(event.detail));
    assert.equal(h.shell.hasAttribute('data-tdb-announcement-ready'),false);
    assert.equal(h.shell.childElementCount, 0); assert.equal(h.reads, 0);
    h.w.dispatchEvent(new h.w.Event('CookieScriptReject'));
    assert.equal(h.reads, 1); assert.equal(h.shell.childElementCount, 0);
    assert(h.shell.hasAttribute('data-tdb-announcement-pending'));
    resolve({ state: 'ready', data }); await tick(); await tick();
    assert.equal(h.shell.querySelectorAll('.tdb-announcement').length, 1);
    assert.equal(h.shell.querySelector('.tdb-announcement-template'), null);
    assert.equal(h.shell.querySelector('.tdb-announcement-title').textContent, data.signature);
    assert.equal(h.shell.hasAttribute('data-tdb-announcement-pending'), false);
    assert.equal(h.shell.hasAttribute('data-tdb-announcement-ready'),true);
    assert(states.some(state=>state.ready));
    assert.equal(h.mount(), api); assert.equal(h.creates, 1);
    assert.equal(h.options.speed, 420);
  } finally { h.close(); }
});
test('deferred content retains rotation controls, countdown and VIP activation', async () => {
  const h = setup();
  try {
    h.mount(); await tick(); await tick();
    const button = h.shell.querySelector('.tdb-announcement');
    h.update({ state: 'ready', data: { ...data, deadline: new Date(Date.now() + 900000).toISOString() } });
    button.dispatchEvent(new h.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    assert.equal(button.dataset.mode, 'countdown');
    assert.equal(button.dataset.rotation, 'manual');
    assert.equal(h.shell.querySelector('.tdb-announcement-countdown').hidden, false);
    assert.equal(h.shell.querySelector('[data-announcement-action]').hidden, true);
    button.click(); assert.equal(h.opened, button);
  } finally { h.close(); }
});
test('a focused announcement stays in the accessibility tree until focus leaves, and can reopen', async () => {
  const h = setup();
  try {
    h.mount(); await tick(); await tick();
    const doc = h.w.document, root = doc.documentElement;
    const link = h.shell.querySelector('.tdb-announcement');
    const next = doc.body.appendChild(doc.createElement('button'));
    link.focus();
    assert.equal(doc.activeElement, link);
    root.classList.add('tdb-timer-hidden'); await tick();
    assert(link.hasAttribute('inert'));
    assert.equal(link.tabIndex, -1);
    if (doc.activeElement === link) assert.equal(h.shell.getAttribute('aria-hidden'), 'false');
    next.focus(); await tick();
    assert.equal(h.shell.getAttribute('aria-hidden'), 'true');
    root.classList.remove('tdb-timer-hidden'); await tick();
    assert.equal(h.shell.getAttribute('aria-hidden'), 'false');
    assert.equal(link.hasAttribute('inert'), false);
    assert.equal(link.tabIndex, 0);
    assert.equal(doc.activeElement, next);
  } finally { h.close(); }
});
test('failed data uses existing generic fallback and online recovery updates safely', async () => {
  let fail = true;
  const h = setup({ load: () => fail ? Promise.reject(Error('offline')) : Promise.resolve({ state: 'ready', data }) });
  try {
    h.mount(); await tick(); await tick();
    assert(h.shell.querySelector('.tdb-announcement'));
    assert.equal(h.shell.querySelector('.tdb-announcement-slot').textContent, data.action);
    fail = false; h.w.dispatchEvent(new h.w.Event('online')); await tick();
    assert.equal(h.shell.querySelector('.tdb-announcement-title').textContent, data.signature);
    h.update({ state: 'ready', data: { ...data, signature: '<img src=x onerror=alert(1)>' } });
    assert.equal(h.shell.querySelector('.tdb-announcement-title img'), null);
    assert.match(h.shell.querySelector('.tdb-announcement-title').textContent, /<img/);
    assert.equal(h.shell.querySelectorAll('.tdb-announcement').length, 1);
  } finally { h.close(); }
});
test('native announcement keeps its original nodes and signature-only mode', async () => {
  const h = setup({ native: true, signature: true });
  try {
    const originalButton = h.shell.querySelector('.tdb-announcement');
    h.mount(); await tick();
    assert.equal(h.shell.querySelector('.tdb-announcement'), originalButton);
    assert.equal(h.shell.querySelector('[data-message="smile"]'), null);
    assert.equal(h.options.loop, false); assert.equal(h.options.allowTouchMove, false);
    assert.equal(originalButton.dataset.rotation, 'static');
  } finally { h.close(); }
});

test('the Signature banner displays its campaign CMS heading and otherwise uses Banner Settings', async () => {
  for (const heading of ['Our appointment heading', '']) {
    const h = setup();
    try {
      const meta = h.w.document.createElement('meta');
      meta.name = 'tdb-vip-campaign'; meta.dataset.smileDesign = 'false';
      meta.dataset.signatureAssessment = 'true'; meta.dataset.signatureHeading = heading;
      h.w.document.head.append(meta); h.mount(); await tick(); await tick();
      assert.equal(h.shell.querySelector('.tdb-announcement-title').textContent, heading || data.signature);
      assert.equal(h.shell.querySelector('[data-message="smile"]'), null);
    } finally { h.close(); }
  }
});

test('the shared shell shows the matched practitioner only for a real future Signature slot', async () => {
  const h = setup();
  try {
    h.w.Object.hasOwn = undefined; // Older Safari
    h.shell.dataset.signaturePractitioner = 'dr-keely-thorne';
    const api = h.mount(); await tick(); await tick();
    const button = h.shell.querySelector('.tdb-announcement');
    const portrait = button.querySelector('.tdb-announcement-portrait');
    const name = button.querySelector('.tdb-announcement-name');
    assert.equal(h.options.spaceBetween, 4);
    assert.match(portrait.src, /^data:image\/webp;base64,/);
    assert.equal(portrait.hidden, false);
    assert.equal(name.textContent, 'Dr Keely Thorne');
    assert.match(button.getAttribute('aria-label'), /with Dr Keely Thorne/);
    const arrow = key => button.dispatchEvent(new h.w.KeyboardEvent('keydown',{key,bubbles:true}));
    arrow('ArrowRight');
    assert.equal(portrait.hidden, false);
    assert.equal(portrait.closest('[data-message]').dataset.message, 'signature');
    assert.equal(portrait.closest('[data-message]').getAttribute('aria-hidden'), 'true');
    assert.doesNotMatch(button.getAttribute('aria-label'), /Keely/);
    arrow('ArrowLeft');
    assert.equal(portrait.hidden, false);
    for (const nextSlot of [null, '2020-01-01T00:00:00.000Z']) {
      h.update({ state:'ready', data:{...data,nextSlot} });
      assert.equal(name.hidden,true);
      assert.equal(portrait.hidden,true);
      assert.equal(button.querySelector('.tdb-announcement-slot').textContent,data.action);
    }
    h.update({state:'ready',data});
    assert.equal(portrait.hidden,false);
    h.update({state:'unavailable',data:null});
    assert.equal(portrait.hidden,true);
    h.update({state:'ready',data});
    api.configure({nextSlot:'2099-09-30T10:00:00.000Z'});
    assert.equal(portrait.hidden,true);
    assert.equal(name.textContent,'');
  } finally { h.close(); }
});
test('unmatched profiles, preview and countdown-only pages never load a portrait',async()=>{
  for (const mode of ['other','preview','countdown']) {
    const h=setup();
    try {
      h.shell.dataset.signaturePractitioner=mode==='other'?'other':'dr-keely-thorne';
      if(mode==='preview')h.w.history.replaceState(null,'','/?banner-preview');
      if(mode==='countdown') h.w.document.head.insertAdjacentHTML('beforeend','<meta name="tdb-vip-campaign" data-signature-assessment="false" data-smile-design="true">');
      h.mount();await tick();await tick();
      assert.equal(h.shell.querySelector('.tdb-announcement-portrait[src]'),null);
      assert.equal(h.shell.querySelector('.tdb-announcement').hasAttribute('data-practitioner'),false);
    } finally {h.close();}
  }
});
test('countdown mounts and settles on older Safari without replaceChildren or Array.at', () => {
  const h = setup();
  try {
    const w = h.w;
    w.Element.prototype.replaceChildren = undefined;
    w.Array.prototype.at = undefined;
    delete w.TDBNativeTicker;
    w.TDBMotion.reduced = { matches: true, addEventListener() {}, removeEventListener() {} };
    w.eval(read('dist/tdb-ticker.js'));
    const slot = w.document.createElement('span');
    slot.textContent = '00';
    const ticker = w.TDBNativeTicker.mount(slot);
    ticker.update('01');
    assert.equal(slot.textContent, '01');
    ticker.sequence(['02', '03']);
    assert.equal(slot.textContent, '03');
    ticker.destroy();
    assert.equal(slot.textContent, '03');
  } finally { h.close(); }
});
