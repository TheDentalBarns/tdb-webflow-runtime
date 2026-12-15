const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const page = fs.readFileSync('src/smile-gallery/page.html', 'utf8');
const source = fs.readFileSync('src/smile-gallery/standalone.js', 'utf8');
const feed = fs
  .readFileSync('src/smile-gallery/feed.js', 'utf8')
  .replace(
    '__TDB_SMILE_TEMPLATE__',
    JSON.stringify(fs.readFileSync('src/smile-gallery/template.html', 'utf8')),
  );
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// Mirror the native Designer controls without copying the artwork or styling.
function mountNativeControls(d) {
  const button = (name, label, icon = '') =>
    `<button type="button" data-smile-action="${name}">${icon}<span>${label}</span></button>`;
  const row = `<div class="smile-tools_row" inert>
    ${button('save', 'Save', '<svg></svg>')}${button('share', 'Share', '<svg></svg>')}
  </div>`;
  for (const card of d.querySelectorAll('[data-tdb-sg-case]')) card.insertAdjacentHTML('beforeend', row);
  d.querySelector('[data-smile-case-description]').insertAdjacentHTML('beforebegin', row);
  for (const group of d.querySelectorAll('[data-smile-filter-group="treatment"]')) {
    group.insertAdjacentHTML('beforebegin', `<div class="smile-tools_views" inert>
      ${button('all','All smiles')}${button('saved','Saved smiles<span>&nbsp;(<span data-smile-saved-count><span class="smile-filter_count">0</span></span>)</span>')}${button('shared','Shared')}
    </div>`);
  }
  d.querySelector('[data-smile-page-stage]').insertAdjacentHTML('afterbegin', `
    <div class="smile-saved" inert><div><h3 tabindex="-1">All smiles</h3><p></p></div>
      <div class="smile-saved_actions">
        ${button('saved','Saved smiles')}${button('collection','Share collection')}
        ${button('cancel-clear','Cancel')}${button('clear','Clear saved')}${button('all','All smiles')}
      </div>
    </div>`);
  d.querySelector('.smile-page_templates').insertAdjacentHTML('beforeend', `
    <div class="smile-tools_notice" hidden><span></span>${button('show-saved','View saved')}</div>
    <dialog class="smile-share">
      <div class="smile-share_top"><span></span>
        <button type="button" class="tdb-drawer_close"><span class="tdb-drawer_close-icon"></span></button>
      </div>
      <div class="smile-share_preview"><img><div><h3></h3><p></p><p></p></div></div>
      <div class="smile-share_choices"><a><svg></svg>WhatsApp</a>
        ${button('copy','Copy link')}${button('more','More options')}
      </div>
      <a class="smile-share_email" aria-describedby="smile-share-note">Share with The Dental Barns</a>
      <p id="smile-share-note">Tell us what you’re interested in so we can tailor your appointment to you.</p>
      <div role="status" hidden><span>Select and copy this link</span><input readonly></div>
    </dialog>`);
}
function setup({
  display = '',
  origin = 'https://dentalbarns.webflow.io',
  allowed = true,
  fail = false,
  saved = null,
  cases,
  nativePreview = false,
} = {}) {
  const records = cases || [
    ['A', 'From £3,000', 'Aligners', 'Dr A', '2 hours', 'Male'],
    ['B', 'From £1,000', 'Bonding', 'Dr B', '6–8 weeks', 'Female'],
    ['C', 'From £2,000', 'Whitening', 'Dr A', '180 minutes', ''],
  ];
  const cms =
    '<div data-smile-page-source>' +
    records
      .map(
        ([title, price, treatment, doctor, duration, gender]) =>
          `<div data-tdb-sg-case><div data-smile-grid-photo role="button" tabindex="-1" aria-disabled="true"><img data-tdb-sg-image src="https://cdn.prod.website-files.com/smile-${title}.webp" srcset="https://cdn.prod.website-files.com/smile-${title}-500.webp 500w, https://cdn.prod.website-files.com/smile-${title}.webp 1080w" sizes="(max-width: 640px) 100vw, 33vw" alt="Smile ${title}"></div><span data-tdb-sg-title>${title}</span><span data-tdb-sg-description>Details ${title}</span><span data-tdb-sg-price-value>${price}</span><span data-tdb-sg-duration-value>${duration}</span><span data-tdb-sg-clinician-value>${doctor}</span><span data-tdb-sg-gender-value>${gender}</span>${[
            treatment,
          ]
            .flat()
            .map((name) => `<span data-tdb-sg-treatment-name>${name}</span>`)
            .join('')}</div>`,
      )
      .join('') +
    '</div>';
  const dom = new JSDOM(page, {
    pretendToBeVisual: true,
    url: origin + '/smile-gallery' + display,
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole(),
  });
  const w = dom.window,
    d = w.document,
    subscriptions = new Set();
  d.querySelector('[data-smile-page-stage]').innerHTML = cms;
  mountNativeControls(d);
  d.querySelector('[data-tdb-smile-page]').setAttribute('aria-busy', 'true');
  if (nativePreview) {
    for (const card of d.querySelectorAll('[data-tdb-sg-case]')) {
      const photo = card.querySelector('[data-smile-grid-photo]');
      const original = photo.querySelector('img');
      original.className = 'smile-grid_image';
      const before = original.cloneNode();
      before.removeAttribute('data-tdb-sg-image');
      before.setAttribute('data-smile-before-image', '');
      before.className = 'smile-grid_before-image';
      const divider = d.createElement('div');
      divider.className = 'smile-grid_divider';
      divider.setAttribute('data-smile-divider', '');
      photo.append(before, divider);
      const label = d.createElement('span');
      label.className = 'smile-grid_label';
      label.textContent = 'After';
      photo.append(label);
      const icon = d.createElement('img');
      icon.className = 'smile-grid_icon';
      card.append(icon);
      const treatments = d.createElement('div');
      treatments.className = 'smile-grid_treatments';
      treatments.setAttribute('data-smile-grid-treatments', '');
      treatments.append(...card.querySelectorAll('[data-tdb-sg-treatment-name]'));
      card.append(treatments);
      card.querySelector('[data-tdb-sg-title]').className = 'smile-grid_title';
      for (const value of card.querySelectorAll(
        '[data-tdb-sg-price-value],[data-tdb-sg-duration-value],[data-tdb-sg-clinician-value]',
      ))
        value.className = 'smile-grid_value';
    }
  }
  for (const original of d.querySelectorAll('button')) {
    const native = d.createElement('div');
    for (const attr of original.attributes) native.setAttribute(attr.name, attr.value);
    native.append(...original.childNodes);
    original.replaceWith(native);
  }
  let opened = 0,
    destroyed = 0,
    loadFails = fail;
  Object.defineProperty(d, 'currentScript', {
    value: { src: 'https://cdn.example/dist/tdb-smile-page.js' },
  });
  const reduced = new w.EventTarget();
  reduced.matches = false;
  w.TDBMotionPolicy = { reduced };
  w.matchMedia = () => ({ matches: false });
  w.eval(fs.readFileSync('src/shared/motion.js', 'utf8'));
  w.TDBMotion = {
    resizeHeight: w.TDBMotion.resizeHeight,
    reduced,
    duration: () => 500,
    carousel: {
      copyOut: 150,
      copyIn: 400,
      nextDelay: 100,
      previousDelay: 140,
      copyEaseIn: 'ease-in',
      copyEaseOut: 'ease-out',
    },
  };
  const animations = [];
  w.HTMLElement.prototype.animate = function (frames, options) {
    animations.push({ node: this, frames, options });
    return { finished: Promise.resolve(), cancel() {} };
  };
  if (saved) w.sessionStorage.setItem('tdb-smile-gallery-view', JSON.stringify(saved));
  w.eval(fs.readFileSync('src/shared/filters.js', 'utf8'));
  const { mountDisclosures, mountDock } = w.TDBFilters;
  w.matchMedia = () => ({ matches: false });
  w.TDBConsent = {
    allows: () => allowed,
    subscribe(fn) {
      subscriptions.add(fn);
      return () => subscriptions.delete(fn);
    },
  };
  w.TDBModules = {
    async load() {
      if (loadFails) throw Error('offline');
    },
  };
  w.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
  w.Image = class {
    set src(_) {
      queueMicrotask(() => this.onload?.());
    }
    decode() {
      return Promise.resolve();
    }
  };
  w.TDBSliderLoader = { async prepare() {}, async load() {} };
  w.TDBNativeTicker = {
    mount(slot) {
      return {
        update(value) {
          slot.textContent = value;
        },
        destroy() {},
      };
    },
  };
  w.TDBFilters = {
    mountDisclosures,
    mountDock,
    mount(panel, options) {
      const api = {
        isOpen: false,
        setCount() {},
        collapseAll() {},
        set(value) {
          if (this.isOpen === value) return;
          this.isOpen = value;
          options.onChange(value);
        },
        reset() {
          this.set(false);
        },
        destroy() {},
      };
      options.toggle.addEventListener('click', () => api.set(!api.isOpen));
      return api;
    },
  };
  w.TDBDrawer = {
    mount(root, options) {
      root.hidden = true;
      return {
        open() {
          opened++;
          root.hidden = false;
          options.onOpen();
        },
        close() {
          if (!root.hidden) {
            root.hidden = true;
            options.onClose();
            options.onClosed?.();
          }
          return Promise.resolve();
        },
        destroy() {
          destroyed++;
          this.close();
        },
      };
    },
  };
  w.TDBSwiper = {
    prune() {},
    mount(_, root) {
      root.querySelector('.swiper').swiper = {
        realIndex: 0,
        allowClick: true,
        slideToLoop(index) {
          this.realIndex = index;
        },
        on() {},
      };
    },
  };
  w.eval(feed);
  w.eval(source);
  return {
    w,
    d,
    animations,
    get opened() {
      return opened;
    },
    get destroyed() {
      return destroyed;
    },
    fix() {
      loadFails = false;
    },
    permit(value) {
      allowed = value;
      subscriptions.forEach((fn) => fn());
    },
    close() {
      w.TDBSmilePage.destroy();
      w.close();
    },
  };
}
function galleryWithSaves(options) {
  const x = setup(options);
  x.d.querySelectorAll('[data-tdb-sg-case]').forEach((card, index) => {
    card.dataset.smileSlug = 'published-smile-' + String(index + 1).padStart(3, '0');
  });
  x.w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  x.w.HTMLDialogElement.prototype.close = function () { this.open = false; this.onclose?.(); };
  x.action = (name, scope = '') => x.d.querySelector(scope + ' [data-smile-action="' + name + '"]');
  x.results = () => [...x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden]) [data-tdb-sg-title]')]
    .map(node => node.textContent).join('');
  return x;
}

test('private hearts sync between grid, drawer and both filters, survive reset and unmount cleanly', async () => {
  const x = galleryWithSaves();
  try {
    await x.w.TDBSmilePage.mount();
    x.action('save', '[data-tdb-sg-case]').click();
    assert.equal(x.opened, 0);
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002"]');
    for (const button of x.d.querySelectorAll('[data-smile-action="saved"]'))
      assert.match(button.textContent, /\(1\)/);
    x.d.querySelector('[data-smile-grid-photo]').click();
    assert.equal(x.action('save','[data-smile-case-drawer]').getAttribute('aria-pressed'),'true');
    x.d.querySelector('[data-smile-case-next]').click();
    x.action('save','[data-smile-case-drawer]').click();
    assert.equal(x.action('save','[data-smile-slug$="003"]').getAttribute('aria-pressed'),'true');
    x.w.TDBSmilePage.destroy();
    assert.equal(x.d.querySelectorAll('.smile-tools_row[inert]').length, 4);
    assert.equal(x.d.querySelectorAll('.smile-tools_views[inert]').length, 2);
    assert.ok(x.d.querySelector('.smile-page_templates .smile-tools_notice[hidden]'));
    assert.ok(x.d.querySelector('.smile-page_templates dialog:not([open])'));
    await x.w.TDBSmilePage.mount();
    x.action('saved','[data-smile-embedded-filter]').click(); await tick();
    assert.equal(x.results(),'BC');
    x.d.querySelector('[data-smile-embedded-filter] [data-smile-filter-reset]').click(); await tick();
    assert.equal(x.results(),'BCA');
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002","003"]');
    x.action('saved','[data-smile-filter-panel]').click();
    assert.equal(x.results(),'BCA');
    x.d.querySelector('[data-smile-filter-apply]').click(); await tick();
    assert.equal(x.results(),'BC');
    x.action('save','[data-smile-slug$="003"]').click(); await tick();
    assert.equal(x.results(),'B');
    x.action('save','[data-smile-slug$="002"]').click(); await tick();
    assert.equal(x.results(),'');
    assert.match(x.d.querySelector('.smile-saved h3').textContent,/No saved smiles/);
    assert.equal(x.d.querySelector('[data-smile-filter-apply]').getAttribute('aria-label'),'View saved');
    x.action('all','.smile-saved').click(); await tick();
    assert.equal(x.results(),'BCA');
  } finally { x.close(); }
});

test('both Saved tabs tick only a changed number and preserve the original brackets', async () => {
  const x = galleryWithSaves({ display: '#smiles=001.002' });
  try {
    const slots = [...x.d.querySelectorAll('[data-smile-saved-count]')];
    const brackets = slots.map(slot => [slot.previousSibling, slot.nextSibling]);
    const calls = [];
    const mount = x.w.TDBNativeTicker.mount;
    x.w.TDBNativeTicker.mount = slot => {
      const ticker = mount(slot);
      const frame = slot.closest('[data-smile-saved-count]');
      if (!frame) return ticker;
      assert.equal(slot.className, 'smile-filter_count');
      return { ...ticker, update(value, direction) {
        calls.push([slots.indexOf(frame), value, direction]);
        ticker.update(value);
      }};
    };
    x.w.localStorage.setItem('tdb-saved-smiles-v1', '["002"]');
    await x.w.TDBSmilePage.mount();
    assert.equal(slots.length, 2);
    assert.deepEqual(calls.slice().sort(), [[0,'1',1],[1,'1',1]]);
    x.action('clear','.smile-saved').click();
    await tick();
    assert.equal(calls.length, 2);
    x.action('save','[data-smile-slug$="002"]').click();
    assert.deepEqual(calls.slice(2).sort(), [[0,'0',-1],[1,'0',-1]]);
    slots.forEach((slot,i) => {
      assert.equal(slot.previousSibling,brackets[i][0]);
      assert.equal(slot.nextSibling,brackets[i][1]);
      assert.equal(slot.closest('button').getAttribute('aria-label'),'Saved smiles (0)');
    });
  } finally { x.close(); }
});

test('View rolls up once at half visibility and cancels the Reviews hold for a new total', async () => {
  for (const scenario of ['visible', 'filter', 'reduced', 'focus', 'destroy']) {
    const x = galleryWithSaves();
    try {
      const button = x.d.querySelector('[data-smile-view-results]');
      button.getBoundingClientRect = () => ({top: x.w.innerHeight + 20});
      x.w.TDBMotion.reviews = {summaryHold: 10};
      let enter;
      x.w.IntersectionObserver = class {
        constructor(callback) { this.callback = callback; }
        observe(node) {
          if (node === button)
            enter = ratio => this.callback([{isIntersecting: !!ratio, intersectionRatio: ratio}]);
        }
        disconnect() {}
      };
      const calls = [];
      const mount = x.w.TDBNativeTicker.mount;
      x.w.TDBNativeTicker.mount = slot => {
        const ticker = mount(slot);
        if (!button.contains(slot)) return ticker;
        return {...ticker, update(value, direction, animate) {
          calls.push([value, direction, animate]);
          ticker.update(value);
        }};
      };
      await x.w.TDBSmilePage.mount();
      assert.equal(button.getAttribute('aria-label'), 'View 3 smiles');
      assert.deepEqual(calls, [['2', 1, false]]);
      enter(0.5);
      enter(0.3);
      await new Promise(resolve => setTimeout(resolve, 25));
      assert.equal(calls.length, 1);
      enter(1);
      if (scenario === 'filter')
        x.d.querySelector('[data-smile-embedded-filter] [data-smile-option="treatment"]').click();
      if (scenario === 'reduced') {
        x.w.TDBMotion.reduced.matches = true;
        x.w.TDBMotion.reduced.dispatchEvent(new x.w.Event('change'));
      }
      if (scenario === 'focus') button.dispatchEvent(new x.w.Event('focus'));
      if (scenario === 'destroy') x.w.TDBSmilePage.destroy();
      await new Promise(resolve => setTimeout(resolve, 30));
      if (scenario === 'filter') assert.deepEqual(calls.slice(1), [['1', -1, true]]);
      else if (scenario === 'destroy') assert.equal(calls.length, 1);
      else assert.deepEqual(calls.slice(1), [['3', 1, scenario === 'visible']]);
    } finally { x.close(); }
  }
});

test('only one consent-released CMS smile can start ahead of the idle queue', async () => {
  const loader = fs.readFileSync('src/runtime/smile-feature-loader.js', 'utf8');
  const runtime = fs.readFileSync('src/runtime/runtime.js', 'utf8');
  const link = '/smile-gallery#smile=002';
  for (const [path, count, allowed, banner, expected] of [
    [link, 1, true, false, 1],
    [link, 1, false, false, 0],
    [link, 1, true, true, 0],
    [link, 2, true, false, 0],
    [link, 0, true, false, 0],
    ['/smile-gallery', 1, true, false, 0],
    ['/smile-gallery#smiles=002.005', 1, true, false, 0],
    ['/smile-gallery#smile=999', 1, true, false, 0],
    ['/smile-gallery#smile=002.005', 1, true, false, 0],
    ['/#smile=002', 1, true, false, 0],
    ['/team-members/dr-keely-thorne#smile=002', 1, true, false, 0],
  ]) {
    const card = '<div data-tdb-sg-case data-smile-slug="case-002"></div>';
    const {window: w} = new JSDOM('<main data-tdb-smile-page>' + card.repeat(count) + '</main>', {
      url: 'https://dentalbarns.webflow.io' + path,
      runScripts: 'outside-only',
    });
    try {
      const requests = [];
      let mounts = 0;
      Object.defineProperty(w.document, 'readyState', {value: 'complete'});
      Object.defineProperty(w.document, 'currentScript', {
        value: {src: 'https://cdn.example/dist/tdb-runtime.js'},
      });
      w.TDBRuntimeModuleRoot = new w.URL('https://cdn.example/dist/');
      w.CookieScript = {instance: {isOpen: () => banner}};
      w.TDBConsent = {
        allows: () => allowed,
        subscribe(callback) {
          callback();
          return () => {};
        },
      };
      w.TDBModules = {load: async url => { requests.push(url.pathname); }};
      w.TDBSmilePage = {mount() { mounts++; }, destroy() {}};
      w.eval(loader + '\n' + runtime);
      assert.equal(!!w.TDBSmileFeatureLoader, Boolean(expected), path);
      if (expected) w.prepareSmileFeatureLoader(); // Normal startup must reuse the same owner.
      await tick();
      assert.equal(mounts, expected, path);
      assert.deepEqual(requests, expected ? ['/dist/tdb-smile-page.js'] : [], path);
    } finally {
      w.TDBRuntime?.destroy();
      w.close();
    }
  }
});

test('only the requested public smile can start loading before the drawer is ready', async () => {
  for (const hash of ['#smile=001', '#smile=999', '#smiles=001.002', '']) {
    const x = galleryWithSaves({ display: hash });
    let finish;
    try {
      const pending = new Promise(resolve => { finish = resolve; });
      const requests = [];
      x.w.TDBModules.load = url => {
        requests.push(url.pathname);
        return pending;
      };
      const drawer = x.d.querySelector('[data-smile-case-image]');
      const mounted = x.w.TDBSmilePage.mount();
      assert.equal(x.opened, 0);
      assert.equal(requests.includes('/dist/tdb-motion.js'), hash === '#smile=001');
      if (hash === '#smile=001') {
        assert.match(drawer.srcset, /smile-A-500/);
        assert.equal(drawer.fetchPriority, 'high');
        assert.equal(drawer.loading, 'eager');
      } else assert.doesNotMatch(drawer.srcset, /smile-/);
      assert.equal(x.d.querySelectorAll('[data-smile-grid-photo] img[loading=eager]').length, 0);
      finish();
      await mounted;
      if (hash === '#smile=001') {
        x.d.querySelector('[data-smile-case-next]').click();
        assert.equal(drawer.fetchPriority, 'auto');
        assert.equal(drawer.loading, 'lazy');
      }
    } finally {
      finish();
      x.close();
    }
  }
});

test('the exact smile beats stale filters, and sharing keeps the case details while dropping tracking parameters', async () => {
  const x = galleryWithSaves({display:'?treatments=bonding&utm_source=test#smile=001',saved:{clinician:'Dr B'}});
  try {
    await x.w.TDBSmilePage.mount();
    assert.equal(x.opened,1);
    assert.equal(x.d.querySelector('[data-smile-case-title]').textContent,'A');
    x.action('share','[data-smile-case-drawer]').click();
    const message = new URL(x.d.querySelector('dialog a').href).searchParams.get('text');
    assert.equal(message, '🕒 2 hours | 🏷️ From £3,000\n\n*Treatment*\n💎 Aligners\n\nExplore this smile and find inspiration for yours at The Dental Barns.\n\nhttps://dentalbarns.webflow.io/tdb-content/share/001\n\n*Cosmetic Lead*\n💫 Dr A');
    assert.equal(x.d.querySelector('dialog .smile-share_preview img').src,'https://cdn.prod.website-files.com/smile-A.webp');
    assert.ok(x.d.querySelector('dialog .tdb-drawer_close .tdb-drawer_close-icon'));
    assert.ok(x.d.querySelector('dialog a[href^="https://wa.me/"] svg'));
    const mail = new URL(x.d.querySelector('dialog .smile-share_email').href);
    assert.equal(mail.protocol,'mailto:');
    assert.equal(mail.pathname,'smiles@thedentalbarns.com');
    assert.match(mail.searchParams.get('body'),/Aligners\r\nDr A · From £3,000 · 2 hours/);
    assert.doesNotMatch(mail.searchParams.get('body'),/💎|🌿|💷|🕒|\/tdb-content\//);
    assert.ok(mail.searchParams.get('body').endsWith('https://dentalbarns.webflow.io/smile-gallery#smile=001'));
    assert.doesNotMatch(message,/utm_source|treatments=|cdn\./);
    x.action('copy').click(); await tick();
    assert.equal(x.d.querySelector('dialog input').value,'https://dentalbarns.webflow.io/tdb-content/smile/001');
    assert.equal(x.w.localStorage.length,0);
  } finally { x.close(); }
});

test('live case and saved links supply preview URLs, with clean direct links for email and unknown hosts', async () => {
  for (const origin of ['https://www.thedentalbarns.co.uk','https://example.org']) {
    const live = origin === 'https://www.thedentalbarns.co.uk';
    const x = galleryWithSaves({origin,display:'?utm_source=ignored'});
    try {
      x.w.localStorage.setItem('tdb-saved-smiles-v1','["002","001"]');
      let copied;
      Object.defineProperty(x.w.navigator,'clipboard',{value:{writeText:async value=>{copied=value;}}});
      await x.w.TDBSmilePage.mount();
      x.action('share','[data-smile-slug$="001"]').click();
      const caption = () => new URL(x.d.querySelector('dialog a').href).searchParams.get('text');
      const first = () => caption().split('\n').find(row=>row.startsWith('https://'));
      const direct = origin + '/smile-gallery#smile=001';
      assert.equal(first(),live ? origin + '/tdb-content/share/001' : direct);
      assert.doesNotMatch(caption(),/utm_source|002|webflow\.io/);
      const email = new URL(x.d.querySelector('dialog .smile-share_email').href);
      assert.ok(email.searchParams.get('body').endsWith(direct));
      x.action('copy').click(); await tick();
      assert.equal(copied,live ? origin + '/tdb-content/smile/001' : direct);
      x.d.querySelector('dialog .tdb-drawer_close').click();
      x.action('saved','.smile-saved').click(); await tick();
      x.action('collection').click();
      const pair = origin + (live ? '/tdb-content/smiles/002.001' : '/smile-gallery#smiles=002.001');
      assert.equal(first(),pair);
      x.action('copy').click(); await tick();
      assert.equal(copied,pair);
    } finally { x.close(); }
  }
});

test('WhatsApp lists treatments on their own lines while the share dialog keeps the full names', async () => {
  const x = galleryWithSaves({cases:[
    ['Closing gaps and evening the smile line', 'From £1,580', ['Enlighten® Teeth Whitening','Composite Bonding'], 'Dr Keely Thorne', '2 Hours',''],
    ['Smile B', '', ['Invisalign®'], '', '', ''],
  ]});
  try {
    await x.w.TDBSmilePage.mount();
    x.action('share','[data-smile-slug$="001"]').click();
    const getMessage = () => new URL(x.d.querySelector('dialog a').href).searchParams.get('text');
    assert.equal(getMessage(),[
      '🕒 2 hours | 🏷️ From £1,580',
      '',
      '*Treatment*',
      '💎 Enlighten® Whitening',
      '💎 Composite bonding',
      '',
      'Explore this smile and find inspiration for yours at The Dental Barns.',
      '',
      'https://dentalbarns.webflow.io/tdb-content/share/001',
      '',
      '*Cosmetic Lead*',
      '💫 Dr Keely Thorne',
      'https://www.thedentalbarns.co.uk/team-members/dr-keely-thorne',
    ].join('\n'));
    assert.equal(x.d.querySelector('.smile-share_preview p').textContent,'Enlighten® Teeth Whitening · Composite Bonding');
    x.d.querySelector('dialog .tdb-drawer_close').click();
    x.action('share','[data-smile-slug$="002"]').click();
    assert.equal(getMessage(),'*Treatment*\n💎 Invisalign®\n\nExplore this smile and find inspiration for yours at The Dental Barns.\n\nhttps://dentalbarns.webflow.io/tdb-content/share/002');
  } finally { x.close(); }
});

test('WhatsApp only reports a veneer quantity when stated in the gallery case', async () => {
  const scenarios = [
    ['13 upper and 14 lower e.max® porcelain veneers. Completed in eight weeks.', ' (x27)'],
    ['Ten upper and ten lower teeth were then restored with individually crafted e.max® porcelain veneers.', ' (x20)'],
    ['Six porcelain veneers and four e.max® crowns restored the ten teeth.', ' (x6)'],
    ['Ten existing porcelain veneers were then replaced with individually crafted porcelain veneers.', ' (x10)'],
    ['Porcelain veneers and 4 crowns over 8 weeks.', ''],
    ['Six to eight porcelain veneers.', ''],
    ['Four porcelain veneers followed by two porcelain veneers.', ''],
    ['The treatment included replacement of one existing porcelain veneer.', 'single'],
  ];
  const x = galleryWithSaves({cases:scenarios.map((_,i)=>['Case '+i, 'From £28,855', ['e.max® Porcelain Veneers'], 'Dr Keely Thorne', '8 weeks',''])});
  try {
    x.d.querySelectorAll('[data-tdb-sg-description]').forEach((el,i) => {el.textContent=scenarios[i][0]});
    await x.w.TDBSmilePage.mount();
    for(const [i,[,count]] of scenarios.entries()){
      x.action('share','[data-smile-slug$="00'+(i+1)+'"]').click();
      const lines = new URL(x.d.querySelector('dialog a').href).searchParams.get('text').split('\n');
      assert.equal(lines[0],'🕒 8 weeks | 🏷️ From £28,855');
      assert.equal(lines[3],count === 'single' ? '💎 e.max® Porcelain Veneer' : '💎 e.max® Porcelain Veneers'+count);
      x.d.querySelector('dialog .tdb-drawer_close').click();
    }
  } finally { x.close(); }
});

test('closing share once starts from the displayed frame and waits for its own exit', async () => {
  const x = galleryWithSaves();
  try {
    await x.w.TDBSmilePage.mount();
    x.d.documentElement.dataset.tdbMotion = 'full';
    x.action('share','[data-tdb-sg-case]').click();
    const dialog = x.d.querySelector('dialog.smile-share');
    dialog.style.opacity = '0.6';
    dialog.style.transform = 'translateY(6px)';
    let done, starts = 0;
    dialog.getAnimations = () => {
      starts++;
      return [{animationName:'tdb-share-exit',finished:new Promise(resolve=>{done=resolve;})}];
    };
    const cancel = new x.w.Event('cancel',{cancelable:true});
    dialog.oncancel(cancel);
    assert.ok(cancel.defaultPrevented);
    dialog.querySelector('button').click();
    assert.equal(starts,1);
    assert.equal(dialog.style.getPropertyValue('--exit-alpha'),'0.6');
    assert.equal(dialog.style.getPropertyValue('--exit-from'),'translateY(6px)');
    assert.ok(dialog.open);
    done();await tick();
    assert.ok(!dialog.isConnected);
  } finally { x.close(); }
});

test('shared links are snapshots, separate from local hearts, and ignore retired numbers', async () => {
  const x = galleryWithSaves({display:'#smiles=001.003.999.003'});
  try {
    x.w.localStorage.setItem('tdb-saved-smiles-v1','["002"]');
    await x.w.TDBSmilePage.mount();
    assert.equal(x.results(),'CA');
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002"]');
    x.action('save','[data-smile-slug$="001"]').click();
    x.action('saved','[data-smile-embedded-filter]').click(); await tick();
    assert.equal(x.results(),'BA');
    x.action('collection').click();
    const message = new URL(x.d.querySelector('dialog a').href).searchParams.get('text');
    assert.ok(message.endsWith('/tdb-content/smiles/002.001'));
    const email = x.d.querySelector('dialog .smile-share_email');
    const note = email.nextElementSibling;
    assert.equal(note.id,email.getAttribute('aria-describedby'));
    assert.equal(note.textContent,'Tell us what you’re interested in so we can tailor your appointment to you.');
    const mail = new URL(email.href);
    assert.equal(mail.pathname, 'smiles@thedentalbarns.com');
    assert.ok(mail.searchParams.get('body').endsWith('https://dentalbarns.webflow.io/smile-gallery#smiles=002.001'));
    x.w.localStorage.removeItem('tdb-saved-smiles-v1');
    x.w.dispatchEvent(new x.w.StorageEvent('storage',{key:'tdb-saved-smiles-v1'})); await tick();
    assert.equal(x.results(),'');
  } finally { x.close(); }
});

test('the collection header stays mounted and clearing a shared view leaves personal saves intact', async () => {
  const x = galleryWithSaves({display:'#smiles=001.003'});
  try {
    x.w.localStorage.setItem('tdb-saved-smiles-v1','["002"]');
    await x.w.TDBSmilePage.mount();
    const header = x.d.querySelector('.smile-saved');
    const stage = x.d.querySelector('[data-smile-page-stage]');
    let scrolls = 0;
    stage.scrollIntoView = () => scrolls++;
    assert.equal(x.action('clear','.smile-saved').textContent,'Clear shared');
    x.action('clear','.smile-saved').click(); await tick();
    assert.equal(x.results(),'BCA');
    assert.ok(x.action('shared','[data-smile-embedded-filter]').hidden);
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002"]');
    assert.ok(!header.hidden && header.isConnected);
    assert.equal(header.querySelector('h3').textContent,'All smiles (3)');
    x.action('saved','.smile-saved').click(); await tick();
    assert.equal(x.results(),'B');
    assert.equal(header.querySelector('h3').textContent,'My saved smiles (1)');
    x.action('all','.smile-saved').click(); await tick();
    assert.equal(x.results(),'BCA');
    assert.ok(!header.hidden && header.isConnected);
    assert.equal(scrolls,0);
  } finally { x.close(); }
});

test('copy confirms in place and clearing a personal list needs confirmation', async () => {
  const x = galleryWithSaves();
  try {
    x.w.localStorage.setItem('tdb-saved-smiles-v1','["002","001"]');
    let copied;
    Object.defineProperty(x.w.navigator,'clipboard',{value:{writeText:async value=>{copied=value;}}});
    await x.w.TDBSmilePage.mount();
    x.action('saved','.smile-saved').click(); await tick();
    x.action('collection').click();
    x.action('copy').click(); await tick();
    assert.equal(copied,'https://dentalbarns.webflow.io/tdb-content/smiles/002.001');
    assert.equal(x.action('copy').textContent,'Copied');
    assert.ok(x.d.querySelector('dialog [role=status]').hidden);
    x.d.querySelector('dialog .tdb-drawer_close').click();
    assert.equal(x.d.querySelector('dialog.smile-share'),null);
    x.action('clear','.smile-saved').click();
    assert.equal(x.results(),'BA');
    x.action('cancel-clear').click();
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002","001"]');
    x.action('clear','.smile-saved').click();
    x.action('clear','.smile-saved').click(); await tick();
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),null);
    assert.equal(x.results(),'');
    assert.match(x.d.querySelector('.smile-saved h3').textContent,/No saved/);
  } finally { x.close(); }
});

test('unavailable storage keeps hearts usable and discloses the temporary state', async () => {
  const x = galleryWithSaves();
  try {
    Object.defineProperty(x.w,'localStorage',{get(){ throw new Error('unavailable'); }});
    await x.w.TDBSmilePage.mount();
    x.action('save','[data-tdb-sg-case]').click();
    assert.match(x.d.querySelector('.smile-tools_notice').textContent,/visit only/);
    x.action('show-saved').click(); await tick();
    assert.equal(x.results(),'B');
    assert.match(x.d.querySelector('.smile-saved p').textContent,/only while/);
  } finally { x.close(); }
});

test('invalid or ambiguous codes never open a different smile', async () => {
  const x = galleryWithSaves({display:'#smile=001'});
  try {
    x.d.querySelector('[data-smile-slug$="002"]').dataset.smileSlug='another-001';
    await x.w.TDBSmilePage.mount();
    assert.equal(x.opened,0);
    assert.equal(x.results(),'');
    assert.ok(x.action('share','[data-smile-slug$="001"]').closest('.smile-tools_row').hidden);
    x.action('all','.smile-saved').click(); await tick();
    assert.equal(x.results(),'BCA');
  } finally { x.close(); }
});

test('same-tab share links reopen their target and never override the viewer’s saved collection', async () => {
  const x = galleryWithSaves();
  try {
    await x.w.TDBSmilePage.mount();
    x.action('save','[data-smile-slug$="002"]').click();
    for (const hash of ['#smiles=001.003','#smile=003']) {
      x.w.history.replaceState(null,'',hash);
      x.w.dispatchEvent(new x.w.Event('hashchange'));
      await tick();
      if (hash.startsWith('#smiles=')) assert.equal(x.results(),'CA');
      else assert.equal(x.d.querySelector('[data-smile-case-title]').textContent,'C');
    }
    assert.equal(x.w.localStorage.getItem('tdb-saved-smiles-v1'),'["002"]');
  } finally { x.close(); }
});

test('standalone mounts all native CMS cases by price and opens the selected square image', async () => {
  const x = setup({ display: '?display=before-after' });
  try {
    await x.w.TDBSmilePage.mount();
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
    assert.equal(x.d.querySelector('[data-smile-filter-toggle]').tagName, 'BUTTON');
    assert.equal(x.d.querySelector('[data-smile-case-next]').tagName, 'BUTTON');
    assert.equal(x.d.querySelector('[data-smile-page-status]').textContent, '3 smiles');
    x.d.querySelector('[data-smile-grid-photo]').click();
    assert.equal(x.opened, 1);
    assert.equal(x.d.querySelector('[data-smile-case-title]').textContent, 'B');
    assert.match(x.d.querySelector('[data-smile-case-image]').src, /smile-B/);
    x.d.querySelector('[data-smile-case-next]').click();
    assert.equal(x.d.querySelector('[data-smile-case-title]').textContent, 'C');
    assert.ok(x.d.querySelector('[data-smile-case-drawer] [data-smile-filter-dock]'));
    const submit = new x.w.Event('submit', { bubbles: true, cancelable: true });
    x.d.querySelector('[data-smile-filter-panel] form').dispatchEvent(submit);
    assert.equal(submit.defaultPrevented, true);
  } finally {
    x.close();
  }
});
test('comparison changes in place in both views and persists its display mode', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const range = x.d.querySelector('.smile-comparison_control');
    range.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    for (let i = 0; i < 27; i++)
      range.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(x.opened, 0);
    assert.equal(range.getAttribute('aria-valuetext'), '27% before, 73% after');
    assert.equal(range.parentElement.style.getPropertyValue('--smile-reveal'), '27%');
    x.d.querySelector('[data-smile-grid-photo]').click();
    assert.equal(x.d.querySelectorAll('[data-smile-case-drawer] [role="slider"]').length, 1);
    x.d.querySelector('[name="smile-display"][value="before-after"]').checked = true;
    x.d.querySelector('[data-smile-filter-apply]').click();
    await tick();
    assert.equal(
      JSON.parse(x.w.sessionStorage.getItem('tdb-smile-gallery-view')).display,
      'before-after',
    );
    assert.equal(x.d.querySelectorAll('.smile-comparison_control').length, 0);
    assert.equal(x.d.querySelector('[data-smile-case-drawer]').hidden, false);
    assert.equal(new URL(x.w.location.href).searchParams.get('display'), 'before-after');
    assert.equal(
      x.d.querySelector('[name="embedded-smile-display"][value="before-after"]').checked,
      true,
    );
  } finally {
    x.close();
  }
});
test('embedded filters update every image in place and preserve the selected case', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    const select = async (value) => {
      const input = x.d.querySelector('[name="embedded-smile-display"][value="' + value + '"]');
      input.checked = true;
      input.dispatchEvent(new x.w.Event('change', { bubbles: true }));
      await tick();
    };
    await select('slider');
    assert.equal(x.d.querySelectorAll('.smile-comparison_control').length, 4);
    assert.equal(x.d.querySelector('[name="smile-display"][value="slider"]').checked, true);
    await select('before-after');
    assert.equal(x.d.querySelectorAll('.smile-comparison_control').length, 0);
    await select('slider');
    assert.equal(x.d.querySelectorAll('.smile-comparison_control').length, 4);
    x.d.querySelector('[data-smile-grid-photo]').click();
    assert.equal(x.d.querySelector('[data-smile-case-title]').textContent, 'B');
    x.d.querySelector('[data-smile-case-next]').click();
    assert.equal(x.d.querySelector('[data-smile-case-price]').textContent, 'From £2,000');
    assert.equal(x.d.querySelector('[data-smile-case-clinician]').textContent, 'Dr A');
  } finally {
    x.close();
  }
});
test('main-page filter opens inside the shared modal drawer', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    x.d.querySelector('[data-smile-filter-toggle]').click();
    assert.equal(x.opened, 1);
    assert.equal(x.d.querySelector('[data-smile-case-drawer]').hidden, false);
    assert.ok(x.d.querySelector('[data-smile-case-drawer]').classList.contains('is-filter-only'));
    assert.ok(x.d.querySelector('[data-tdb-drawer-panel] [data-smile-filter-panel]'));
    assert.equal(x.d.activeElement.textContent, 'Filter smiles');
    x.d.querySelector('[data-smile-filter-panel] [data-smile-group-toggle="display"]').click();
    assert.equal(
      x.d
        .querySelector('[data-smile-embedded-filter] [data-smile-group-toggle="display"]')
        .getAttribute('aria-expanded'),
      'false',
    );
  } finally {
    x.close();
  }
});
test('empty filter results recover and consent teardown permits a clean remount', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    x.d.querySelectorAll('[name="smile-treatment"]').forEach((input) => (input.checked = true));
    x.d.querySelector('[data-smile-filter-apply]').click();
    await tick();
    assert.equal(x.d.querySelector('[data-smile-empty]').hidden, false);
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 0);
    x.d.querySelector('[data-smile-filter-panel] [data-smile-filter-reset]').click();
    x.d.querySelector('[data-smile-filter-apply]').click();
    await tick();
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
    assert.equal(x.d.documentElement.dataset.smileDisplay, 'slider');
    assert.equal(
      x.d.querySelector('[data-smile-filter-panel] [data-smile-filter-reset]').disabled,
      true,
    );
    x.permit(false);
    assert.equal(x.destroyed, 1);
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
    x.permit(true);
    await x.w.TDBSmilePage.mount();
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
  } finally {
    x.close();
  }
});
test('failed startup keeps the native grid and hides retry after recovery', async () => {
  const x = setup({ fail: true });
  try {
    await assert.rejects(x.w.TDBSmilePage.mount());
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
    assert.equal(x.d.querySelector('[data-smile-page-retry]').hidden, false);
    x.fix();
    await x.w.TDBSmilePage.mount();
    assert.equal(x.d.querySelector('[data-smile-page-retry]').hidden, true);
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
  } finally {
    x.close();
  }
});
test('dragging comparison suppresses opening a case and the next click still opens it', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const photo = x.d.querySelector('[data-smile-grid-photo]');
    const range = photo.querySelector('[role=slider]');
    photo.getBoundingClientRect = () => ({ left: 0, width: 400 });
    const pointer = (type, clientX) =>
      range.dispatchEvent(
        new x.w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX }),
      );
    pointer('pointerdown', 200);
    pointer('pointermove', 320);
    pointer('pointerup', 320);
    range.click();
    assert.equal(range.getAttribute('aria-valuenow'), '80');
    assert.equal(x.opened, 0);
    assert.ok([...photo.querySelectorAll('img')].every((image) => !image.draggable));
    const opener = photo.querySelector('button');
    opener.dispatchEvent(
      new x.w.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 60 }),
    );
    opener.dispatchEvent(
      new x.w.MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 60 }),
    );
    opener.click();
    assert.equal(x.opened, 1);
  } finally {
    x.close();
  }
});

test('vertical scrolling never moves the comparison, while a fresh horizontal gesture does', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const photo = x.d.querySelector('[data-smile-grid-photo]');
    const range = photo.querySelector('[role=slider]');
    photo.getBoundingClientRect = () => ({ left: 0, width: 400 });
    const pointer = (type, clientX, clientY) => {
      const event = new x.w.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX,
        clientY,
      });
      range.dispatchEvent(event);
      return event;
    };
    pointer('pointerdown', 200, 200);
    assert.equal(
      range.getAttribute('aria-valuenow'),
      '50',
      'touching the image must not jump the divider',
    );
    assert.equal(pointer('pointermove', 204, 240).defaultPrevented, false);
    assert.equal(
      pointer('pointermove', 350, 245).defaultPrevented,
      false,
      'vertical intent remains locked despite later sideways drift',
    );
    pointer('pointerup', 350, 245);
    range.click();
    assert.equal(range.getAttribute('aria-valuenow'), '50');
    assert.equal(x.opened, 0, 'scrolling must not open the case');
    pointer('pointerdown', 200, 200);
    assert.equal(pointer('pointermove', 320, 204).defaultPrevented, true);
    pointer('pointerup', 320, 204);
    assert.equal(range.getAttribute('aria-valuenow'), '80');
    pointer('pointerdown', 320, 204);
    pointer('pointercancel', 320, 240);
    pointer('pointermove', 100, 240);
    assert.equal(
      range.getAttribute('aria-valuenow'),
      '80',
      'a cancelled touch cannot continue dragging',
    );
  } finally {
    x.close();
  }
});

test('touch pan cancellation never moves the divider or blocks the next image tap', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const photo = x.d.querySelector('[data-smile-grid-photo]'),
      opener = photo.querySelector('button'),
      slider = photo.querySelector('[role=slider]');
    photo.getBoundingClientRect = () => ({ width: 400 });
    const pointer = (target, type, clientX, clientY) => {
      const event = new x.w.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX,
        clientY,
      });
      Object.defineProperties(event, { pointerId: { value: 12 }, pointerType: { value: 'touch' } });
      target.dispatchEvent(event);
      return event;
    };
    assert.equal(
      photo.querySelector('input[type=range]'),
      null,
      'native range cannot intercept Android scrolling',
    );
    assert.equal(pointer(opener, 'pointerdown', 50, 100).defaultPrevented, false);
    pointer(opener, 'pointermove', 80, 150);
    pointer(opener, 'pointercancel', 80, 150);
    opener.dispatchEvent(new x.w.MouseEvent('click', { bubbles: true, detail: 1 }));
    assert.equal(x.opened, 0);
    assert.equal(slider.getAttribute('aria-valuenow'), '50');
    pointer(opener, 'pointerdown', 50, 100);
    pointer(opener, 'pointerup', 50, 100);
    opener.dispatchEvent(new x.w.MouseEvent('click', { bubbles: true, detail: 1 }));
    assert.equal(x.opened, 1, 'a fresh image tap opens the case');
    pointer(slider, 'pointerdown', 180, 100);
    assert.equal(slider.getAttribute('aria-valuenow'), '50');
    pointer(slider, 'pointermove', 220, 101);
    pointer(slider, 'pointerup', 220, 101);
    assert.equal(
      slider.getAttribute('aria-valuenow'),
      '60',
      'grabbing the edge of the 44px target uses relative movement without jumping',
    );
  } finally {
    x.close();
  }
});

test('a short tap on the divider opens the case without moving its value', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const slider = x.d.querySelector('[data-smile-grid-photo] [role=slider]');
    for (const type of ['pointerdown', 'pointerup', 'click'])
      slider.dispatchEvent(
        new x.w.MouseEvent(type, {
          bubbles: true,
          detail: 1,
          button: 0,
          clientX: 180,
          clientY: 100,
        }),
      );
    assert.equal(slider.getAttribute('aria-valuenow'), '50');
    assert.equal(x.opened, 1);
  } finally {
    x.close();
  }
});

test('unavailable combinations are disabled while valid additions and deselection remain available', async () => {
  const x = setup({
    cases: [
      ['A', 'From £3,000', ['Aligners', 'Whitening'], 'Dr A', '2 hours', ''],
      ['B', 'From £1,000', ['Bonding', 'Whitening'], 'Dr B', '2 hours', ''],
      ['C', 'From £2,000', ['Bonding'], 'Dr A', '2 hours', ''],
    ],
  });
  try {
    await x.w.TDBSmilePage.mount();
    const option = (prefix, group, value) =>
      x.d.querySelector(`[name="${prefix}smile-${group}"][value="${value}"]`);
    const choose = async (input, checked = true) => {
      input.checked = checked;
      input.dispatchEvent(new x.w.Event('change', { bubbles: true }));
      await tick();
    };
    await choose(option('embedded-', 'treatment', 'aligners'));
    assert.equal(option('embedded-', 'treatment', 'bonding').disabled, true);
    assert.equal(option('embedded-', 'treatment', 'whitening').disabled, false);
    assert.equal(option('embedded-', 'treatment', 'aligners').disabled, false);
    assert.equal(option('embedded-', 'clinician', 'Dr B').disabled, true);
    x.d.querySelector('[data-smile-filter-toggle]').click();
    assert.equal(
      option('', 'treatment', 'bonding').disabled,
      true,
      'modal starts with the same availability',
    );
    await choose(option('', 'treatment', 'aligners'), false);
    assert.equal(
      option('', 'treatment', 'bonding').disabled,
      false,
      'removing a choice restores possibilities in the draft',
    );
    assert.equal(
      option('embedded-', 'treatment', 'bonding').disabled,
      true,
      'an unapplied modal draft does not change the grid',
    );
    x.d.querySelector('[data-smile-filter-apply]').click();
    await tick();
    assert.equal(option('embedded-', 'treatment', 'bonding').disabled, false);
    await choose(option('embedded-', 'clinician', 'Dr B'));
    assert.equal(option('embedded-', 'treatment', 'aligners').disabled, true);
    x.d.querySelector('[data-smile-embedded-filter] [data-smile-filter-reset]').click();
    await tick();
    assert.ok(
      [...x.d.querySelectorAll('[name="embedded-smile-treatment"]')].every(
        (input) => !input.disabled,
      ),
    );
  } finally {
    x.close();
  }
});

test('new treatments and their diamonds remain hidden until the shared carousel travel finishes', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    x.d.querySelector('[data-smile-grid-photo]').click();
    x.animations.length = 0;
    x.d.querySelector('[data-smile-case-next]').click();
    const incoming = x.animations.find((a) => a.node.hasAttribute('data-smile-case-treatments'));
    assert.deepEqual(JSON.parse(JSON.stringify(incoming.frames)), [{ opacity: 0 }, { opacity: 1 }]);
    assert.equal(incoming.options.fill, 'both', 'the first frame applies throughout the delay');
    assert.equal(incoming.options.delay, 600);
    assert.equal(incoming.options.duration, 400);
    assert.equal(incoming.options.easing, 'ease-in');
    const outgoing = x.animations.find((a) =>
      a.node.matches('.smile-page_case-outgoing.smile-page_case-treatments'),
    );
    assert.ok(
      outgoing,
      'the previous treatment list fades as one unit, including its diamond pseudo-elements',
    );
    assert.equal(outgoing.options.duration, 150);
    assert.equal(outgoing.options.easing, 'ease-out');
  } finally {
    x.close();
  }
});

test('sorts prices and mixed duration units while deferred gender is ignored', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    const titles = () =>
      [...x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden]) [data-tdb-sg-title]')].map(
        (n) => n.textContent,
      );
    const choose = async (group, value) => {
      const input = x.d.querySelector(
        '[name="embedded-smile-' + group + '"][value="' + value + '"]',
      );
      input.checked = true;
      input.dispatchEvent(new x.w.Event('change', { bubbles: true }));
      await tick();
    };
    await choose('order', 'price-desc');
    assert.deepEqual(titles(), ['A', 'C', 'B']);
    await choose('order', 'duration-asc');
    assert.deepEqual(titles(), ['A', 'C', 'B']);
    await choose('order', 'duration-desc');
    assert.deepEqual(titles(), ['B', 'C', 'A']);
    await choose('gender', 'male');
    assert.deepEqual(titles(), ['B', 'C', 'A']);
    assert.ok(
      [...x.d.querySelectorAll('[data-smile-filter-group="gender"]')].every(
        (group) => group.hidden,
      ),
    );
    x.d.querySelector('[data-smile-embedded-filter] [data-smile-filter-reset]').click();
    await tick();
    assert.deepEqual(titles(), ['B', 'C', 'A']);
    assert.equal(x.d.querySelector('[name="smile-order"][value="price-asc"]').checked, true);
    assert.equal(new URL(x.w.location.href).searchParams.has('gender'), false);
  } finally {
    x.close();
  }
});

test('stale patient preferences are cleared and both count buttons retain ticker slots', async () => {
  const x = setup({ display: '?gender=male', saved: { gender: 'female' } });
  try {
    await x.w.TDBSmilePage.mount();
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 3);
    assert.equal(new URL(x.w.location.href).searchParams.has('gender'), false);
    const cta = x.d.querySelector('[data-smile-view-results]');
    assert.equal(cta.getAttribute('aria-label'), 'View 3 smiles');
    const option = x.d.querySelector('[name="embedded-smile-treatment"][value="bonding"]');
    option.checked = true;
    option.dispatchEvent(new x.w.Event('change', { bubbles: true }));
    await tick();
    assert.equal(cta.getAttribute('aria-label'), 'View 1 smile');
    assert.equal(cta.querySelector('[data-smile-action-count]').textContent, '1');
    assert.equal(
      x.d.querySelector('[data-smile-filter-apply]').getAttribute('aria-label'),
      'View 1 smile',
    );
    assert.equal(cta.querySelector('[data-smile-count-reserve]').textContent, '3');
    assert.ok(cta.querySelector('[data-smile-count-plural]').classList.contains('is-singular'));
  } finally {
    x.close();
  }
});

test('filter dock starts at the smile results and never rewrites position on scroll', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    const root = x.d.querySelector('[data-tdb-smile-page]'),
      stage = x.d.querySelector('[data-smile-page-stage]'),
      home = x.d.querySelector('[data-smile-filter-home]'),
      dock = x.d.querySelector('[data-smile-filter-dock]'),
      landing = x.d.querySelector('[data-smile-filter-landing]'),
      anchor = root.querySelector('.tdb-filter-sticky-anchor'),
      rail = anchor.parentElement;
    root.getBoundingClientRect = () => ({ top: 100 });
    stage.getBoundingClientRect = () => ({ top: 900 });
    home.getBoundingClientRect = () => ({ top: 760 });
    landing.getBoundingClientRect = () => ({ top: 1500, height: 96 });
    anchor.getBoundingClientRect = () => ({ height: 48 });
    x.w.dispatchEvent(new x.w.Event('resize'));
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(rail.style.top, '800px');
    assert.equal(rail.style.height, '672px');
    assert.equal(rail.style.clipPath, '');
    assert.equal(anchor.style.position, 'sticky');
    assert.equal(anchor.style.top, '');
    assert.equal(anchor.style.bottom, '1.25rem');
    assert.equal(rail.style.justifyContent, 'flex-end');
    const position = rail.style.cssText;
    home.getBoundingClientRect = () => {
      throw Error('scroll must not measure the home');
    };
    x.w.dispatchEvent(new x.w.Event('scroll'));
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(rail.style.cssText, position);
    home.getBoundingClientRect = () => ({ top: 760 });
    x.d.querySelector('[data-smile-filter-toggle]').click();
    assert.equal(dock.parentElement.hasAttribute('data-tdb-drawer-panel'), true);
    x.d.querySelector('[data-smile-filter-toggle]').click();
    assert.equal(dock.parentElement, anchor);
    x.permit(false);
    assert.equal(root.querySelector('.tdb-filter-sticky-rail'), null);
    assert.equal(dock.parentElement, home);
  } finally {
    x.close();
  }
});

test('native initial state is untouched until mount; saved displays respect URL precedence and failures reveal CMS content', async () => {
  assert.doesNotMatch(fs.readFileSync('src/smile-gallery/head.html', 'utf8'), /<script\b/i);
  for (const [display, saved, expected] of [
    ['', null, 'slider'],
    ['', { display: 'before-after' }, 'before-after'],
    ['', { display: 'slider' }, 'slider'],
    ['?display=before-after', { display: 'slider' }, 'before-after'],
    ['?display=slider', { display: 'before-after' }, 'slider'],
  ]) {
    const x = setup({ display, saved, allowed: false });
    try {
      assert.equal(x.d.documentElement.dataset.smileDisplay, undefined);
      assert.equal(
        x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady,
        undefined,
      );
      assert.equal(x.d.querySelector('[data-smile-grid-photo]').tabIndex, -1);
      assert.equal(x.d.querySelectorAll('.smile-comparison_control').length, 0);
      x.fix();
      x.permit(true);
      await x.w.TDBSmilePage.mount();
      assert.equal(x.d.documentElement.dataset.smileDisplay, expected);
      assert.equal(x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady, 'true');
      assert.equal(
        x.d.querySelector('[data-smile-grid-photo]').hasAttribute('aria-disabled'),
        false,
      );
      assert.equal(
        x.d.querySelectorAll('.smile-comparison_control').length,
        expected === 'slider' ? 4 : 0,
      );
    } finally {
      x.close();
    }
  }
  const x = setup({ display: '?display=slider', fail: true });
  try {
    await assert.rejects(x.w.TDBSmilePage.mount());
    assert.equal(x.d.documentElement.dataset.smileDisplay, undefined);
    assert.equal(x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady, 'true');
    assert.equal(x.d.querySelector('[data-tdb-sg-image]').hidden, false);
    assert.equal(x.d.querySelector('[data-smile-grid-photo]').tabIndex, -1);
  } finally {
    x.close();
  }
});

test('slider layers reuse responsive sources and the drawer requests an appropriate image size', async () => {
  const x = setup({ display: '?display=slider' });
  try {
    await x.w.TDBSmilePage.mount();
    const photo = x.d.querySelector('[data-smile-grid-photo]');
    const original = photo.querySelector('[data-tdb-sg-image]');
    for (const image of photo.querySelectorAll(
      '.smile-comparison_before img, .smile-comparison_after img',
    )) {
      assert.equal(image.src, original.src);
      assert.equal(image.srcset, original.srcset);
      assert.equal(image.sizes, original.sizes);
      assert.equal(image.loading, 'lazy');
      assert.equal(image.decoding, 'async');
    }
    photo.click();
    const drawer = x.d.querySelector('[data-smile-case-image]');
    assert.equal(drawer.srcset, original.srcset);
    assert.match(drawer.sizes, /75rem/);
    x.d.querySelector('[data-smile-case-next]').click();
    assert.match(drawer.srcset, /smile-C/);
    assert.equal(
      x.d.querySelector('.smile-page_drawer-photo .smile-comparison_after img').srcset,
      drawer.srcset,
    );
  } finally {
    x.close();
  }
});

test('native before/after previews become sliders without adding image layers, and survive teardown', async () => {
  const x = setup({ nativePreview: true });
  try {
    const photo = x.d.querySelector('[data-smile-grid-photo]');
    const originalImages = [...photo.querySelectorAll('img')];
    const divider = photo.querySelector('[data-smile-divider]');
    await x.w.TDBSmilePage.mount();
    assert.deepEqual([...photo.querySelectorAll('img')], originalImages);
    assert.equal(photo.querySelector('.smile-comparison_handle'), divider);
    assert.equal(photo.querySelector('[data-tdb-sg-image]').hidden, false);
    const range = photo.querySelector('[role="slider"]');
    range.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.equal(photo.style.getPropertyValue('--smile-reveal'), '100%');
    x.permit(false);
    assert.deepEqual([...photo.querySelectorAll('img')], originalImages);
    assert.equal(photo.querySelector('[data-smile-divider]'), divider);
    assert.equal(divider.classList.contains('smile-comparison_handle'), false);
    assert.equal(photo.querySelector('[role="slider"]'), null);
    assert.equal(photo.tabIndex, -1);
    assert.equal(photo.getAttribute('aria-disabled'), 'true');
    assert.equal(x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady, undefined);
  } finally {
    x.close();
  }
});

test('cached CMS photos reveal once when load races decode and keep their responsive sources', async () => {
  const x = setup({ nativePreview: true });
  try {
    const photo = x.d.querySelector('[data-smile-grid-photo]');
    const image = photo.querySelector('[data-tdb-sg-image]');
    const before = photo.querySelector('[data-smile-before-image]');
    const changes = [];
    const observer = new x.w.MutationObserver(records => changes.push(...records));
    observer.observe(photo, { subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'sizes'] });
    Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 1080 } });
    const decodes = [];
    image.decode = () => new Promise(resolve => decodes.push(resolve));
    await x.w.TDBSmilePage.mount();
    assert.equal(photo.dataset.smileImageReady, 'false');
    image.dispatchEvent(new x.w.Event('load'));
    for (const resolve of decodes.reverse()) {
      resolve();
      await tick();
    }
    observer.disconnect();
    assert.equal(photo.dataset.smileImageReady, 'true');
    assert.equal(changes.length, 0);
    for (const layer of [image, before])
      assert.equal(x.animations.filter(animation => animation.node === layer).length, 1);
  } finally { x.close(); }
});

test('both sets of tabs wait for the collection before showing a single active view', async () => {
  const x = galleryWithSaves({ display: '#smiles=001.002' });
  try {
    const views = [...x.d.querySelectorAll('.smile-tools_views')];
    assert.equal(views.length, 2);
    for (const view of views) assert.ok(view.hasAttribute('inert'));
    await x.w.TDBSmilePage.mount();
    for (const view of views) {
      assert.ok(!view.hasAttribute('inert'));
      const selected = [...view.querySelectorAll('[aria-pressed="true"]')];
      assert.deepEqual(selected.map(n => n.dataset.smileAction), ['shared']);
      assert.equal(selected[0].hidden, false);
    }
  } finally { x.close(); }
});

test('saved filtering finishes before content is revealed; photo frames, labels and fact icons never fade', async () => {
  const x = setup({ nativePreview: true, saved: { treatments: ['bonding'] } });
  try {
    assert.equal(x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady, undefined);
    assert.equal(x.d.querySelector('[data-tdb-smile-page]').getAttribute('aria-busy'), 'true');
    await x.w.TDBSmilePage.mount();
    assert.equal(x.d.querySelector('[data-smile-page-stage]').dataset.smileContentReady, 'true');
    assert.equal(x.d.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length, 1);
    assert.equal(
      x.d.querySelector('[data-tdb-sg-case]:not([hidden]) [data-tdb-sg-title]').textContent,
      'B',
    );
    assert.ok(x.animations.some(({ node }) => node.matches('[data-tdb-sg-title]')));
    assert.ok(
      x.animations.every(
        ({ node }) =>
          !node.matches(
            '[data-smile-page-stage],[data-smile-grid-photo],.smile-grid_label,.smile-grid_icon',
          ),
      ),
    );
    const photo = x.d.querySelector('[data-tdb-sg-case]:not([hidden]) [data-smile-grid-photo]');
    assert.equal(photo.dataset.smileImageReady, 'false');
    photo.querySelector('[data-tdb-sg-image]').dispatchEvent(new x.w.Event('load'));
    await tick();
    assert.equal(photo.dataset.smileImageReady, 'true');
    assert.ok(
      x.animations.some(({ node }) => node === photo.querySelector('.smile-grid_before-image')),
    );
  } finally {
    x.close();
  }
});

test('view results honours native header clearance without triggering a second delegated anchor scroll', async () => {
  const x = setup();
  try {
    await x.w.TDBSmilePage.mount();
    const stage = x.d.querySelector('[data-smile-page-stage]');
    stage.style.scrollMarginTop = '96px';
    let delegated = false;
    let destination;
    x.d.addEventListener('click', () => {
      delegated = true;
    });
    x.w.lenis = {
      scrollTo: (node, options) => {
        destination = { node, options };
      },
    };
    x.d.querySelector('[data-smile-view-results]').click();
    assert.equal(delegated, false);
    assert.equal(destination.node, stage);
    assert.equal(destination.options.offset, -96);
  } finally {
    x.close();
  }
});

test('only width changes hold content for a layout fade; mobile toolbar height changes do not', async () => {
  const x = setup({ nativePreview: true });
  try {
    await x.w.TDBSmilePage.mount();
    const stage = x.d.querySelector('[data-smile-page-stage]');
    Object.defineProperty(x.w, 'innerHeight', { value: 650, configurable: true });
    x.w.dispatchEvent(new x.w.Event('resize'));
    assert.equal(stage.hasAttribute('data-smile-pending'), false);
    Object.defineProperty(x.w, 'innerWidth', { value: 390, configurable: true });
    x.w.dispatchEvent(new x.w.Event('resize'));
    assert.equal(stage.dataset.smilePending, 'true');
    await new Promise((resolve) => setTimeout(resolve, 180));
    assert.equal(stage.hasAttribute('data-smile-pending'), false);
    assert.equal(x.d.querySelector('[data-smile-grid-photo]').style.aspectRatio, '');
    assert.equal(x.d.querySelector('[data-smile-grid-treatments]').style.minHeight, '');
  } finally {
    x.close();
  }
});

function holdGalleryHeight(x) {
  const stage = x.d.querySelector('[data-smile-page-stage]');
  stage.getBoundingClientRect = () => ({
    height: stage.querySelectorAll('[data-tdb-sg-case]:not([hidden])').length *
      (x.d.documentElement.dataset.smileDisplay === 'before-after' ? 200 : 100),
  });
  const original = x.w.HTMLElement.prototype.animate;
  const heights = [];
  x.w.HTMLElement.prototype.animate = function (frames, options) {
    if (this !== stage) return original.call(this, frames, options);
    let finish, reject;
    const finished = new Promise((resolve, fail) => { finish = resolve; reject = fail; });
    const animation = { frames, options, finish, finished, cancel() {
      reject(new x.w.DOMException('Cancelled', 'AbortError'));
    } };
    heights.push(animation);
    return animation;
  };
  const choose = (name, value) => {
    const input = x.d.querySelector(`[name="embedded-smile-${name}"][value="${value}"]`);
    input.checked = true;
    input.dispatchEvent(new x.w.Event('change', { bubbles: true }));
  };
  return { stage, heights, choose };
}

test('filter and display updates settle the gallery height before revealing content', async () => {
  const x = setup({ nativePreview: true });
  try {
    await x.w.TDBSmilePage.mount();
    const { stage, heights, choose } = holdGalleryHeight(x);
    for (const [name, value, from, to] of [
      ['treatment', 'bonding', 300, 100],
      ['display', 'before-after', 100, 200],
    ]) {
      x.animations.length = 0;
      choose(name, value); await tick();
      assert.equal(stage.dataset.smilePending, 'true');
      assert.equal(stage.style.overflow, 'clip');
      const height = heights.at(-1);
      assert.deepEqual(JSON.parse(JSON.stringify(height.frames)), [{height:`${from}px`},{height:`${to}px`}]);
      assert.ok(x.animations.every(a => a.frames.at(-1).opacity !== 1), 'new content is held throughout height movement');
      height.finish(); await tick();
      assert.equal(stage.dataset.smilePending, undefined);
      assert.equal(stage.style.overflow, '');
      assert.ok(x.animations.some(a => a.node.matches('[data-tdb-sg-title]') && a.frames.at(-1).opacity === 1));
      assert.ok(x.animations.every(a => !a.node.matches('.smile-grid_label,.smile-grid_icon,[data-smile-grid-photo]')));
    }
  } finally { x.close(); }
});

test('a superseded gallery expansion cannot reveal stale content; width resize clears the hold', async () => {
  const x = setup({ nativePreview: true });
  try {
    await x.w.TDBSmilePage.mount();
    const { stage, heights, choose } = holdGalleryHeight(x);
    choose('display', 'before-after'); await tick();
    const previous = heights[0];
    choose('display', 'slider'); await tick();
    previous.finish(); await tick();
    assert.equal(stage.dataset.smilePending, 'true');
    heights[1].finish(); await tick();
    assert.equal(stage.dataset.smilePending, undefined);
    assert.equal(x.d.documentElement.dataset.smileDisplay, 'slider');
    choose('display', 'before-after'); await tick();
    Object.defineProperty(x.w, 'innerWidth', { value: 390, configurable: true });
    x.w.dispatchEvent(new x.w.Event('resize'));
    await new Promise(resolve => setTimeout(resolve, 180));
    assert.equal(stage.dataset.smilePending, undefined);
    assert.equal(stage.style.overflow, '');
  } finally { x.close(); }
});
