/* Offline replay. Every HTTP request is fulfilled from disk, mocked or aborted. */
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto');
const { JSDOM } = require('jsdom');
const pw = require(process.env.TDB_PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '../..'),
  evidence = path.resolve(process.env.TDB_FIXTURES || path.join(root, '../evidence'));
const host = 'https://www.thedentalbarns.co.uk',
  assets = 'https://fixture-assets.test',
  id = '1326762815429148',
  ev = 'Appointment_Request',
  site = '677cf86cf9952f978d94d80c';
const endpoint = 'https://webflow.com/api/v1/form/' + site;
const read = (p) => fs.readFileSync(p, 'utf8'),
  fixed = (p) => read(path.join(evidence, p)),
  runtime = (p) => read(path.join(root, 'dist', p));
const webflow = fixed('wf-entry.js'),
  jq = read(require.resolve('jquery/dist/jquery.min.js'));
const snap = {
  vip: '/vip/become-a-patient',
  instagram: '/vip/instagram',
  facebook: '/vip/facebook',
  contact: '/contact',
  home: '/',
  treatment: '/treatments/veneers',
  assessment: '/vip/signature-assessment',
};
const snippets = {};
for (const [key] of Object.entries(snap)) {
  const w = new JSDOM(fixed(key + '.html')).window;
  const d = w.document;
  snippets[key] = [...d.querySelectorAll('form[data-tdb-vip-form]')].map(
    (f) => f.closest('.w-form').outerHTML,
  );
  const wf = [...d.scripts].find((s) => s.src.includes('/js/webflow.'));
  if (key === 'vip')
    assert.equal(
      'sha384-' + crypto.createHash('sha384').update(webflow).digest('base64'),
      wf.integrity || wf.getAttribute('integrity'),
    );
  w.close();
}
const dw = new JSDOM(read(path.join(root, 'src/vip-drawer/content.html'))).window;
const drawer = dw.document.querySelector('form').closest('.w-form').outerHTML;
dw.close();
const states = {
  all: ['strict', 'performance', 'targeting', 'functionality'],
  targeting: ['strict', 'targeting'],
  performance: ['strict', 'performance'],
  reject: ['strict'],
  undecided: ['strict'],
};
function setup({ state, blockSDK, throwSDK, unprotected, matching }) {
  const w = window,
    t = (w.__qa = {
      events: [],
      starts: [],
      calls: [],
      wires: [],
      state,
      blockSDK,
      throwSDK,
      unprotected,
      matching,
    });
  const choices = {
    all: ['strict', 'performance', 'targeting', 'functionality'],
    targeting: ['strict', 'targeting'],
    performance: ['strict', 'performance'],
    reject: ['strict'],
    undecided: ['strict'],
  };
  w.CookieScript = {
    instance: {
      __tdbNative: true,
      currentState: () => ({
        action: t.state === 'undecided' ? undefined : t.state === 'reject' ? 'reject' : 'accept',
        categories: choices[t.state],
      }),
      isOpen: () => true,
    },
  };
  t.change = (s) => {
    t.state = s;
    w.dispatchEvent(new CustomEvent('CookieScriptCurrentState'));
    w.TDBConsent?.refresh();
  };
  w.addEventListener('Appointment_Request', (e) =>
    t.events.push([e.type, e.target === w, 'detail' in e]),
  );
  w.addEventListener('Appointment_Request_In_Progress', (e) =>
    t.starts.push([e.type, e.target === w, 'detail' in e]),
  );
  w.alert = () => {};
}
const sdk = `(()=>{const f=window.fbq;if(!f)throw Error('no existing base');let pixels=[];f.instance={optIns:{isOptedIn:(_id,k)=>k==='ProtectedDataMode'?!window.__qa.unprotected:k==='AutomaticMatching'&&window.__qa.matching},pluginConfig:{get:()=>({standardParams:{}})}};f.getState=()=>({pixels});f.callMethod=(...a)=>{window.__qa.calls.push(a);if(a[0]==='init'){pixels.push({id:a[1]});return;}let kind,px;if(a[0]==='track'){kind=a[1];px=pixels[0]?.id;}else if(a[0]==='trackSingleCustom'){kind=a[2];px=a[1];if(window.__qa.throwSDK)throw Error('synthetic SDK failure');}else return;let u=new URL('https://www.facebook.com/tr/');u.searchParams.set('id',px);u.searchParams.set('ev',kind);u.searchParams.set('dl',window.__qa.unprotected?location.href:location.origin);if(document.referrer)u.searchParams.set('rl',window.__qa.unprotected?document.referrer:new URL(document.referrer).origin);const img=new Image();window.__qa.wires.push(img);img.src=u;};for(const a of f.queue.splice(0))f.callMethod(...a);})();`;
const cases = [
  { key: 'all-vip', route: 'vip' },
  { key: 'all-instagram-drawer', route: 'instagram', drawer: true },
  { key: 'all-contact', route: 'contact' },
  { key: 'all-home-drawer', route: 'home', drawer: true },
  { key: 'all-facebook-renamed', route: 'facebook', rename: true },
  { key: 'drawer-no-ids', route: 'contact', drawer: true, rename: true },
  { key: 'unknown-neutral-campaign', route: 'vip', url: '/vip/another-campaign' },
  { key: 'treatment-embedded', route: 'treatment' },
  { key: 'treatment-drawer', route: 'treatment', drawer: true },
  { key: 'assessment-embedded', route: 'assessment' },
  {
    key: 'query-and-fragment-stripped',
    route: 'instagram',
    url: '/vip/instagram?qa=synthetic#test',
  },
  {
    key: 'same-site-referrer-path-stripped',
    route: 'contact',
    referrer: host + '/treatments/veneers',
  },
  {
    key: 'unknown-referrer-held',
    route: 'contact',
    referrer: 'https://sensitive-referral.example.org/intake',
    ad: 0,
    startAd: 0,
  },
  { key: 'protection-disabled', route: 'treatment', unprotected: true, ad: 0, startAd: 0 },
  { key: 'matching-enabled', route: 'treatment', matching: true, ad: 0, startAd: 0 },
  { key: 'targeting-existing-pixel', change: 'targeting' },
  { key: 'targeting-fresh', state: 'targeting', ad: 0 },
  { key: 'performance-only', state: 'performance', ad: 0 },
  { key: 'reject', state: 'reject', ad: 0 },
  { key: 'undecided', state: 'undecided', ad: 0 },
  { key: 'declined-then-granted', state: 'reject', during: 'all', ad: 0 },
  { key: 'withdrawn-before-submit', change: 'reject', ad: 0 },
  { key: 'withdrawn-before-ack', during: 'reject', ad: 0 },
  { key: 'withdrawn-and-reaccepted', during: 'regrant', ad: 0 },
  { key: 'error-http', status: 500, local: 0, ad: 0 },
  { key: 'error-application', code: 400, local: 0, ad: 0 },
  { key: 'invalid', invalid: true, local: 0, ad: 0 },
  { key: 'abandoned', abandon: true, local: 0, ad: 0 },
  { key: 'duplicate-ui-and-init', duplicate: true },
  { key: 'refresh', refresh: true },
  { key: 'two-enquiries', repeat: true, local: 2, ad: 2 },
  { key: 'unrelated-with-identical-copy', other: true, local: 0, ad: 0 },
  { key: 'blocked-sdk', blockSDK: true, ad: 0 },
  { key: 'throwing-sdk', throwSDK: true },
  { key: 'shipping-default-no-send', releaseOff: true, ad: 0 },
  { key: 'cold-replay-denied-then-granted', cold: true, state: 'reject', duringCold: 'all', ad: 0 },
  { key: 'cold-replay-allowed', cold: true },
  { key: 'cold-replay-withdraw-regrant', cold: true, duringCold: 'regrant', ad: 0 },
];
const profiles = {
  chromium: { engine: pw.chromium, context: { viewport: { width: 1365, height: 900 } } },
  webkit: { engine: pw.webkit, context: { ...pw.devices['iPhone 13'] } },
};
for (const [app, signature] of [
  ['instagram', ' Instagram 0.0 (local fixture)'],
  ['facebook', ' [FBAN/FBIOS;FBAV/0.0;]'],
]) {
  const phone = pw.devices['iPhone 13'];
  profiles[app] = {
    engine: pw.webkit,
    context: { ...phone, userAgent: phone.userAgent + signature },
    subset: [
      'all-vip',
      'all-instagram-drawer',
      'performance-only',
      'withdrawn-before-ack',
      'blocked-sdk',
    ],
  };
}
function documentFor(c) {
  const sel = c.route || 'vip',
    m = snippets[sel]
      .map((h, i) => '<section data-qa-slot="inline' + i + '">' + h + '</section>')
      .join('');
  const other =
    '<div class="w-form"><form><input name="Synthetic" value="Only"><input type="submit" value="Reserve my place"></form><div class="w-form-done">Received</div><div class="w-form-fail">Try again</div></div>';
  return (
    '<!doctype html><html data-wf-site="' +
    site +
    '"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>.w-form-done,.w-form-fail{display:none} input,select{margin:1px} body{margin:4px}</style></head><body>' +
    m +
    '<section data-qa-slot="drawer" data-tdb-vip-native></section><section data-qa-slot="other">' +
    other +
    '</section>' +
    '<script src="' +
    assets +
    '/jquery.js"></script><script src="' +
    assets +
    '/webflow.js"></script><script data-tdb-start ' +
    (c.releaseOff ? '' : 'data-tdb-meta-appointments="on"') +
    ' src="' +
    assets +
    '/tdb-start.min.js"></script>' +
    (c.cold ? '' : '<script src="' + assets + '/tdb-vip-form.js"></script>') +
    '<script src="' +
    assets +
    '/tdb-attribution.min.js"></script></body></html>'
  );
}
async function runCase(browser, profile, c) {
  const state = c.state || 'all';
  const ctx = await browser.newContext({ ...profile.context, serviceWorkers: 'block' });
  await ctx.addInitScript(setup, {
    state,
    blockSDK: !!c.blockSDK,
    throwSDK: !!c.throwSDK,
    unprotected: !!c.unprotected,
    matching: !!c.matching,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5500);
  let pending = null,
    posts = 0,
    fields = 0,
    ack = 0,
    adWire = 0,
    startWire = 0,
    pvWire = 0,
    errors = [],
    otherNetwork = 0,
    coldRelease;
  const adRows = [];
  const cHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  };
  const clear = async (r, s, b, t) =>
    r.fulfill({ status: s, contentType: t, headers: cHeaders, body: b });
  await ctx.route('**/*', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      name = u.pathname.slice(1);
    try {
      if (req.isNavigationRequest() && u.origin === host)
        return clear(r, 200, documentFor(c), 'text/html');
      if (u.origin === assets && req.method() === 'GET') {
        if (name === 'jquery.js') return clear(r, 200, jq, 'application/javascript');
        if (name === 'webflow.js') return clear(r, 200, webflow, 'application/javascript');
        if (/^[a-z0-9.-]+\.(?:js|css)$/.test(name) && fs.existsSync(path.join(root, 'dist', name)))
          return clear(
            r,
            200,
            runtime(name),
            name.endsWith('.css') ? 'text/css' : 'application/javascript',
          );
      }
      if (req.url() === endpoint && req.method() === 'OPTIONS')
        return clear(r, 204, '', 'text/plain');
      if (req.url() === endpoint && req.method() === 'POST') {
        posts++;
        const raw = req.postData() || '';
        const params = new URLSearchParams(raw);
        fields = Math.max(fields, [...params.keys()].filter((k) => /^fields\[tdb_/.test(k)).length);
        assert(!raw.includes('Appointment_Request'));
        if (!c.other) assert(raw.includes('example.invalid') || raw.includes('example%2Einvalid'));
        if (c.during)
          await new Promise((resolve) => {
            pending = resolve;
          });
        ack++;
        return clear(
          r,
          c.status || 200,
          JSON.stringify({ code: c.code || 200 }),
          'application/json',
        );
      }
      if (u.hostname === 'connect.facebook.net' && u.pathname.endsWith('/fbevents.js'))
        return c.blockSDK ? r.abort() : clear(r, 200, sdk, 'application/javascript');
      if (u.hostname === 'www.facebook.com' && u.pathname === '/tr/') {
        const kind = u.searchParams.get('ev');
        if (kind === ev || kind === ev + '_In_Progress') {
          if (kind === ev) adWire++;
          else startWire++;
          adRows.push({
            keys: [...u.searchParams.keys()],
            id: u.searchParams.get('id'),
            page: u.searchParams.get('dl'),
            referrer: u.searchParams.get('rl'),
          });
        }
        if (kind === 'PageView') pvWire++;
        return clear(r, 204, '', 'text/plain');
      }
      otherNetwork++;
      return r.abort('blockedbyclient');
    } catch (e) {
      errors.push(String(e));
      await r.abort().catch(() => {});
    }
  });
  const url = host + (c.url || snap[c.route || 'vip']);
  try {
    await page.goto(url, {
      waitUntil: 'domcontentloaded',
      ...(c.referrer ? { referer: c.referrer } : {}),
    });
    await page.waitForFunction(
      () => !!window.TDBConsent && !!window.Webflow?.require?.('forms') && !!window.TDBAttribution,
    );
    if (['all', 'performance'].includes(state) && !c.blockSDK)
      await page.waitForFunction(() => !!window.fbq?.callMethod);
    if (c.drawer)
      await page.evaluate((html) => {
        document.querySelector('[data-qa-slot=drawer]').innerHTML = html;
        window.Webflow.require('forms').ready();
        window.TDBForms?.refresh();
        window.TDBVIPForm?.refresh();
      }, drawer);
    const slot = c.other ? 'other' : c.drawer ? 'drawer' : 'inline0',
      form = page.locator('[data-qa-slot="' + slot + '"] form').first();
    if (c.rename)
      await form.evaluate((f) => {
        f.removeAttribute('id');
        f.removeAttribute('name');
        f.removeAttribute('data-name');
        f.removeAttribute('data-wf-element-id');
        f.querySelector('[type=submit]').value = 'A changed label';
      });
    if (c.change) await page.evaluate((v) => window.__qa.change(v), c.change);
    if (c.cold) {
      const loader = read(path.join(root, 'src/forms/loader.js')).replace(
        '__TDB_VIP_ASSET_FORM__',
        '"tdb-vip-form.js"',
      );
      await page.evaluate((code) => {
        const load = window.TDBModules;
        window.__qa.cold = false;
        window.__qa.release = () => window.__qa.coldResolve?.();
        window.TDBModules = {
          ...load,
          load: async (src, opts) => {
            if (!String(src).endsWith('tdb-vip-form.js')) return load.load(src, opts);
            window.__qa.cold = true;
            await new Promise((ok) => (window.__qa.coldResolve = ok));
            return load.load(src, opts);
          },
        };
        new Function('TDBRuntimeModuleRoot', code + ';prepareFormsLoader();')(
          'https://fixture-assets.test/',
        );
      }, loader);
    }
    async function fill() {
      if (!c.cold) {
        const field = form
          .locator('input[type="email"],input[type="text"],input:not([type])')
          .first();
        const before = await page.evaluate(() => window.__qa.starts.length);
        await field.focus();
        await field.evaluate((el) => el.dispatchEvent(new Event('input', { bubbles: true })));
        assert.equal(
          await page.evaluate(() => window.__qa.starts.length),
          before,
          'focus and scripted population do not count',
        );
        await field.pressSequentially('ab');
        assert.equal(
          await page.evaluate(() => window.__qa.starts.length),
          before + (c.other ? 0 : 1),
          'one start for two trusted edits',
        );
      }
      await form.evaluate((f) => {
        for (const el of f.elements) {
          if (el.type === 'submit' || el.type === 'hidden') continue;
          if (el.type === 'checkbox') el.checked = true;
          else if (el.tagName === 'SELECT')
            el.selectedIndex = Array.from(el.options).findIndex((o) => !!o.value);
          else
            el.value =
              el.type === 'email'
                ? 'qa-vip@example.invalid'
                : el.type === 'tel'
                  ? '07700900123'
                  : 'LocalSynthetic';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        f.querySelector('[type=submit]').scrollIntoView({ block: 'center' });
      });
    }
    if (!c.invalid) await fill();
    if (!c.abandon) {
      if (c.invalid) await form.evaluate((f) => f.requestSubmit());
      else await form.locator('[type=submit]').click();
      if (c.cold) {
        await page.waitForFunction(() => window.__qa.cold);
        if (c.duringCold)
          await page.evaluate((s) => {
            if (s === 'regrant') window.__qa.change('reject');
            window.__qa.change(s === 'regrant' ? 'all' : s);
          }, c.duringCold);
        await page.evaluate(() => window.__qa.release());
      }
      if (c.during) {
        for (let i = 0; i < 110 && !pending; i++) await new Promise((r) => setTimeout(r, 30));
        assert(pending, 'No Webflow POST to hold');
        await page.evaluate((v) => {
          if (v === 'regrant') window.__qa.change('reject');
          window.__qa.change(v === 'regrant' ? 'all' : v);
        }, c.during);
        pending();
        pending = null;
      }
      if (!c.invalid) {
        const target = c.status || c.code ? '.w-form-fail' : '.w-form-done';
        await page
          .locator('[data-qa-slot="' + slot + '"] ' + target)
          .first()
          .waitFor({ state: 'visible' });
        if (c.duplicate) {
          await page.addScriptTag({ url: assets + '/tdb-start.min.js' });
          await page.evaluate(() => {
            window.TDBVIPForm?.refresh();
            document.querySelector('.w-form-done').classList.add('changed');
          });
        }
        if (c.repeat) {
          await form.evaluate((f) => {
            f.style.display = '';
            f.closest('.w-form').querySelector('.w-form-done').style.display = 'none';
          });
          await fill();
          await form.locator('[type=submit]').click();
          await page.waitForFunction(() => window.__qa.events.length === 2);
        }
      }
    }
    const n = c.local ?? 1,
      ad = c.ad ?? 1;
    const result = await page.evaluate(() => ({
      events: window.__qa.events,
      starts: window.__qa.starts,
      calls: window.__qa.calls,
      form: window.TDBVIPForm?.version,
    }));
    assert.equal(result.events.length, n, 'local confirmations');
    assert.deepEqual(
      result.starts,
      Array.from({ length: c.invalid || c.other || c.cold ? 0 : c.repeat ? 2 : 1 }, () => [
        'Appointment_Request_In_Progress',
        true,
        false,
      ]),
      'detail-free local starts',
    );
    const startAd =
      c.startAd ??
      (c.invalid ||
      c.other ||
      c.cold ||
      c.blockSDK ||
      c.releaseOff ||
      c.change === 'reject' ||
      !['all'].includes(state)
        ? 0
        : c.repeat
          ? 2
          : 1);
    assert.deepEqual(
      result.calls.filter((a) => a[0] === 'trackSingleCustom' && a[2] === ev + '_In_Progress'),
      Array.from({ length: startAd }, () => ['trackSingleCustom', id, ev + '_In_Progress']),
      'consent-gated real edits, no field data',
    );
    assert(
      result.events.every((a) => a[0] === ev && a[1] && !a[2]),
      'detail-free local event',
    );
    const a = result.calls.filter((v) => v[0] === 'trackSingleCustom' && v[2] === ev);
    assert.deepEqual(
      a,
      Array.from({ length: ad }, () => ['trackSingleCustom', id, ev]),
      'Pixel argument list',
    );
    assert(!result.calls.some((x) => x.includes('Lead')), 'legacy Lead');
    const wait = new Promise((r) => setTimeout(r, 45));
    await wait;
    assert.equal(adWire, c.throwSDK ? 0 : ad, 'intercepted mocked ad requests');
    assert.equal(startWire, c.throwSDK ? 0 : startAd, 'intercepted mocked start requests');
    const pv =
      ['all', 'performance'].includes(state) || c.during === 'all' || c.duringCold === 'all';
    assert.equal(pvWire, c.blockSDK ? 0 : pv ? 1 : 0, 'unchanged PageView');
    for (const row of adRows) {
      assert.equal(row.id, id);
      assert.equal(row.page, host);
      if (row.referrer) assert.equal(row.referrer, new URL(c.referrer).origin);
      assert.deepEqual(
        row.keys.sort(),
        row.referrer ? ['dl', 'ev', 'id', 'rl'] : ['dl', 'ev', 'id'],
      );
      assert(
        !/example\.invalid|LocalSynthetic|07700900|interest=|veneers|assessment/i.test(
          JSON.stringify(row),
        ),
      );
    }
    const expectPosts = c.invalid || c.abandon ? 0 : c.repeat ? 2 : 1;
    assert.equal(posts, expectPosts, 'captured Webflow POSTs');
    if (posts && !c.other) assert(fields > 0, 'first-party attribution fields serialized');
    if (c.refresh) {
      await page.reload({ waitUntil: 'load' });
      assert.equal(await page.evaluate(() => window.__qa.events.length), 0);
      assert.equal(posts, 1);
    }
    assert.deepEqual(errors, []);
    return {
      case: c.key,
      local: n,
      localStarts: result.starts.length,
      mockedMetaCalls: ad,
      mockedMetaRequests: adWire,
      mockedMetaStartCalls: startAd,
      mockedMetaStartRequests: startWire,
      pageViewsBeforeRefresh: result.calls.filter((x) => x[0] === 'track' && x[1] === 'PageView')
        .length,
      webflowPosts: posts,
      attributionFieldCount: fields,
      otherRequestsBlocked: otherNetwork,
      adRows,
    };
  } catch (e) {
    throw Error(
      c.key +
        ' / ' +
        String(e) +
        ' / ' +
        JSON.stringify({
          posts,
          ack,
          pvWire,
          adWire,
          errors,
          state: await page
            .evaluate(() => ({
              events: window.__qa?.events,
              calls: window.__qa?.calls,
              consent: window.TDBConsent?.currentState(),
              form: !!window.TDBVIPForm,
              attr: !!window.TDBAttribution,
            }))
            .catch(() => null),
        }),
    );
  } finally {
    if (pending) pending();
    await ctx.close();
  }
}
(async () => {
  const wanted = process.argv[2] || 'chromium',
    part = process.argv[3],
    profile = profiles[wanted];
  const b = await profile.engine.launch();
  let rows = [],
    failures = [];
  try {
    for (const c of cases.filter((c) =>
      part ? c.key === part : !profile.subset || profile.subset.includes(c.key),
    )) {
      try {
        rows.push(await runCase(b, profile, c));
        console.log('PASS ' + c.key);
      } catch (e) {
        failures.push(String(e));
        console.log('FAIL ' + String(e).slice(0, 1100));
        if (process.env.TDB_FAIL_FAST) break;
      }
    }
  } finally {
    await b.close();
  }
  const output = {
    engine: wanted,
    device: profile.subset
      ? 'iPhone WebKit with simulated ' + wanted + ' user agent'
      : wanted === 'webkit'
        ? 'emulated iPhone 13'
        : 'desktop',
    passed: rows.length,
    failed: failures.length,
    requestsReleasedToInternet: 0,
    rows,
    failures,
  };
  fs.writeFileSync(
    path.join(evidence, 'browser-' + wanted + (part ? '-' + part : '') + '.json'),
    JSON.stringify(output, null, 2) + '\n',
  );
  if (failures.length) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
