const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { JSDOM } = require('jsdom'),
  jquery = require('jquery');
const root = path.join(__dirname, '..'),
  read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const code = read('src/forms/enquiry-browser.js'),
  occurrence = read('src/forms/appointment-request.js');
const title =
  'I agree to The Dental Barns sharing details of my enquiry with its advertising partners to help other patients find the practice.';
function fixture(
  t,
  {
    layout = 'inline',
    targeting = false,
    mode = 'on',
    early = false,
    replay = true,
    bind = true,
    enableId = true,
  } = {},
) {
  const dom = new JSDOM('<html data-wf-site="site"><body><main></main></body></html>', {
    runScripts: 'outside-only',
    url: 'https://www.thedentalbarns.co.uk/',
  });
  t.after(() => dom.window.close());
  const w = dom.window,
    d = w.document,
    $ = (w.jQuery = jquery(w));
  let active = targeting;
  w.TDBConsent = { allows: (k) => k === 'targeting' && active, subscribe() {} };
  w.TDBFormsLoader = { permitsReplay: () => replay };
  const script = d.createElement('script');
  if (enableId) script.setAttribute('data-tdb-enquiry-id', 'internal');
  if (mode) script.setAttribute('data-tdb-brevo-browser', mode);
  Object.defineProperty(d, 'currentScript', { configurable: true, value: script });
  if (early) w.eval(code);
  w.eval(occurrence);
  w.eval(code);
  w.eval(code);
  const owner = d.createElement('div');
  owner.setAttribute(layout === 'drawer' ? 'data-tdb-vip-native' : 'data-tdb-vip-form', '');
  owner.innerHTML =
    '<div class="w-form"><form><input type="checkbox" required name="Marketing"><input type="checkbox" required name="Checkbox"></form></div>';
  d.body.append(owner);
  const form = owner.querySelector('form');
  if (bind) $.data(form, '.w-form', { form: $(form) });
  const ticks = Array.from(form.elements);
  ticks.forEach((x) => (x.checked = true));
  const seen = [];
  d.addEventListener('submit', (ev) => {
    const data = new w.FormData(form);
    seen.push({
      id: data.get('tdb_enquiry_event_id'),
      external: data.getAll('tdb_client_user_agent'),
      internal: data.getAll('tdb_enquiry_user_agent'),
    });
    ev.preventDefault();
  });
  return {
    w,
    d,
    form,
    ticks,
    seen,
    submit() {
      form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
      return seen.at(-1);
    },
    set(v) {
      active = v;
    },
  };
}
test('both required controls and the approved statement are present in the lazy drawer source', () => {
  const d = new JSDOM(read('src/vip-drawer/content.html')).window.document;
  const ticks = [...d.querySelectorAll('input[type="checkbox"]')];
  assert.equal(ticks.length, 2);
  assert.ok(ticks.every((t) => t.required && !t.checked));
  assert.equal(ticks[1].closest('label').textContent.trim(), title);
});
for (const layout of ['inline', 'drawer'])
  for (const targeting of [true, false])
    for (const early of [false, true])
      test(`${layout}, targeting ${targeting}, legacy listener first ${early}`, async (t) => {
        const x = fixture(t, { layout, targeting, early });
        assert.equal(x.form.querySelectorAll('input[type=hidden]').length, 0);
        const got = x.submit();
        assert.match(got.id, /^[\da-f-]{36}$/i);
        assert.deepEqual(got.external, targeting ? [x.w.navigator.userAgent] : []);
        assert.deepEqual(got.internal, targeting ? [] : [x.w.navigator.userAgent]);
        await new Promise((r) => setTimeout(r, 3));
        assert.equal(
          x.form.querySelectorAll('[name=tdb_client_user_agent],[name=tdb_enquiry_user_agent]')
            .length,
          0,
        );
      });
for (const opt of [{ mode: null }, { bind: false }, { enableId: false }])
  test('missing prerequisite ' + JSON.stringify(opt), (t) => {
    const x = fixture(t, opt);
    const got = x.submit();
    assert.deepEqual([got.external, got.internal], [[], []]);
  });
test('unchecked or disabled choices do not capture the browser', (t) => {
  const x = fixture(t);
  for (const tick of x.ticks) {
    tick.checked = false;
    assert.deepEqual(x.submit().internal, []);
    tick.checked = true;
    tick.disabled = true;
    assert.deepEqual(x.submit().internal, []);
    tick.disabled = false;
  }
});
test('changes to the cookie choice or deferred replay never promote an internal field', (t) => {
  const x = fixture(t, { targeting: true, replay: false });
  assert.deepEqual(x.submit().external, []);
  const y = fixture(t, { targeting: true });
  y.set(false);
  assert.deepEqual(y.submit().internal, [y.w.navigator.userAgent]);
});
for (const layout of ['inline', 'drawer']) {
  for (const choice of ['accept_all', 'essential_only', 'vip_without_optional_cookies']) {
    test('fresh VIP submission sharing: ' + layout + ' / ' + choice, (t) => {
      const x = fixture(t, { layout, targeting: choice === 'accept_all', mode: 'vip-submit' });
      const calls = [];
      x.w.fbq = (...args) => calls.push(args);
      x.ticks.forEach((tick) => tick.dispatchEvent(new x.w.Event('change', { bubbles:true })));
      assert.equal(x.seen.length, 0);
      assert.equal(x.form.querySelector('[name=tdb_client_user_agent]'), null);
      assert.deepEqual(calls, []);
      const before = x.d.cookie;
      const sent = x.submit();
      assert.deepEqual(sent.external, [x.w.navigator.userAgent]);
      assert.deepEqual(sent.internal, []);
      assert.match(sent.id, /^[a-f0-9-]{36}$/);
      assert.equal(x.d.cookie, before);
      assert.deepEqual(calls, []);
    });
  }
}
test('VIP submit mode requires a valid native submission and both actual ticks', (t) => {
  for (const options of [{}, { bind:false }, { enableId:false }]) {
    const x = fixture(t, { ...options, mode:'vip-submit' });
    for (const tick of x.ticks) {
      tick.checked = false;
      assert.deepEqual(x.submit().external, []);
      tick.checked = true;
    }
    if (Object.keys(options).length) assert.deepEqual(x.submit().external, []);
  }
});
