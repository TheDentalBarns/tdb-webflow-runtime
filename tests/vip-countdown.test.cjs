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
    '<section class="section_hero-vimeo"><h1>Original</h1><div data-vip-countdown><span data-vip-target>' +
      target +
      '</span><span data-vip-complete-heading>Open</span><span data-vip-complete-message>Check texts</span>' +
      '<div data-vip-unit>00</div>'.repeat(4) +
      '</div><p class="text-size-tag">Before</p><a href="#vipform">Join</a></section>',
    { runScripts: 'outside-only', pretendToBeVisual: true },
  );
  t.after(() => w.close());
  const d = w.document,
    root = d.querySelector('[data-vip-countdown]');
  if (off) root.className = 'w-condition-invisible';
  let pending;
  const tasks = new Map();
  w.Date.now = () => now;
  w.matchMedia = () => ({ matches: !motion });
  w.setTimeout = (fn, delay) => {
    pending = { fn, delay };
    tasks.set(delay, fn);
    return delay;
  };
  w.clearTimeout = (id) => {
    tasks.delete(id);
    pending = null;
  };
  if (motion) {
    w.TDBMotion = {
      defaults: { ticker: 400 },
      reduced: { addEventListener() {}, removeEventListener() {} },
    };
    w.TDBModules = { load: async () => {} };
    w.TDBRelease = { asset: (x) => x };
    w.eval(read('src/shared/native-ticker.js'));
  }
  w.eval(source);
  return {
    w,
    d,
    root,
    tasks,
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

test('visible native zero row rolls upwards with stagger and rejoins the wall clock', async (t) => {
  const c = mount(t, { motion: true, now: Date.parse(end) - 93784000 });
  assert.equal(c.digits(), '00:00:00:00');
  assert.equal(c.root.hidden, false);
  const frames = [];
  c.w.Element.prototype.animate = function (f) {
    frames.push(f);
    return { cancel() {} };
  };
  await new Promise(setImmediate);
  assert.deepEqual([...c.tasks.keys()], [80, 160, 240, 1000]);
  for (const delay of [80, 160, 240]) c.tasks.get(delay)();
  assert.equal(frames.length, 8);
  assert.equal(frames[0][1].transform, 'translateY(-100%)');
  assert.deepEqual(
    [...c.root.querySelectorAll('.vip-countdown_next')].map((n) => n.textContent),
    ['01', '02', '03', '04'],
  );
  c.step(1000);
  assert.equal(frames.at(-1)[0].transform, 'translateY(-100%)');
  c.visible(false);
  assert.equal(c.digits(), '01:02:03:03');
});
test('slow ticker falls back to the correct digits without replaying zeros', async (t) => {
  const c = mount(t, { motion: true, now: Date.parse(end) - 93784000 });
  assert.equal(c.delay(), 650);
  c.step(650);
  assert.equal(c.digits(), '01:02:03:04');
  await new Promise(setImmediate);
  assert.equal(c.digits(), '01:02:03:04');
  assert.equal(c.delay(), 350);
});
