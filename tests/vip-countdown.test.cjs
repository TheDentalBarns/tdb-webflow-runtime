const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const read = (file) =>
  require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');
const source = read('src/shared/vip-countdown.js');
const end = '2026-12-26T10:30:00.000Z';
function mount(
  t,
  { target = end, off = false, now = Date.parse(end) - 1001, motion = false } = {},
) {
  const { window: w } = new JSDOM(
    '<section class="section_hero-vimeo"><h1>Original</h1><div hidden data-vip-countdown><span data-vip-target>' +
      target +
      '</span><span data-vip-complete-heading>Open</span><span data-vip-complete-message>Check texts</span>' +
      '<div data-vip-unit></div>'.repeat(4) +
      '</div><p class="text-size-tag">Before</p><a href="#vipform">Join</a></section>',
    { runScripts: 'outside-only', pretendToBeVisual: true },
  );
  t.after(() => w.close());
  const d = w.document,
    root = d.querySelector('[data-vip-countdown]');
  if (off) root.className = 'w-condition-invisible';
  let pending;
  w.Date.now = () => now;
  w.matchMedia = () => ({ matches: !motion });
  w.setTimeout = (fn, delay) => {
    pending = { fn, delay };
    return 1;
  };
  w.clearTimeout = () => {
    pending = null;
  };
  if (motion) {
    w.TDBMotion = { reduced: { addEventListener() {}, removeEventListener() {} } };
    w.TDBModules = { load: async () => {} };
    w.TDBRelease = { asset: (x) => x };
    w.eval(read('src/shared/native-ticker.js'));
  }
  w.eval(source);
  return {
    w,
    d,
    root,
    delay: () => pending?.delay,
    step(ms) {
      now += ms;
      pending.fn();
    },
    visible(flag, ms = 0) {
      now += ms;
      Object.defineProperty(d, 'hidden', { configurable: true, value: !flag });
      d.dispatchEvent(new w.Event('visibilitychange'));
    },
    digits: () => [...root.querySelectorAll('[data-vip-unit]')].map((n) => n.textContent).join(':'),
  };
}
test('seconds round up, expire exactly, preserve form link', (t) => {
  const c = mount(t);
  assert.equal(c.digits(), '00:00:00:02');
  assert.equal(c.delay(), 1);
  c.step(1);
  assert.equal(c.digits(), '00:00:00:01');
  c.step(1000);
  assert.ok(c.root.hidden);
  assert.equal(c.d.querySelector('h1').textContent, 'Open');
  assert.equal(c.d.querySelector('p').textContent, 'Check texts');
  assert.equal(c.d.querySelector('a').hash, '#vipform');
  assert.equal(c.delay(), undefined);
});
for (const opts of [
  { off: true },
  { target: '' },
  { target: 'invalid' },
  { target: '2027-03-28 01:30' },
])
  test('inactive ' + JSON.stringify(opts), (t) => {
    const c = mount(t, opts);
    assert.ok(c.root.hidden);
    assert.equal(c.delay(), undefined);
  });
test('background resume skips missed time', (t) => {
  const c = mount(t);
  c.visible(false);
  assert.equal(c.delay(), undefined);
  c.visible(true, 5000);
  assert.ok(c.root.hidden);
  assert.equal(c.d.querySelector('h1').textContent, 'Open');
});
test('UK summer time', (t) =>
  assert.equal(
    mount(t, { target: '2027-06-18 10:30', now: Date.parse('2027-06-17T08:28:57Z') }).digits(),
    '01:01:01:03',
  ));
test('UK winter time', (t) =>
  assert.equal(mount(t, { target: '2026-12-26 10:30' }).digits(), '00:00:00:02'));
test('native ticker mounts, updates and settles', async (t) => {
  const c = mount(t, { motion: true });
  await new Promise(setImmediate);
  assert.equal(c.root.querySelectorAll('.vip-countdown_current').length, 4);
  c.step(1);
  assert.equal(c.digits(), '00:00:00:01');
  c.step(1000);
  assert.ok(c.root.hidden);
});
