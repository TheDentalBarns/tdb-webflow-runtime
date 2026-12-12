const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const site = '677cf86cf9952f978d94d80c';
const jquery = 'sha256-9/aliU8dGd2tb6OSsuzixeV4y/faTqgFtohetphbbj0=';
const native = 'sha384-+K100QYBrLglFSfPGHD2bswzNr9HfDo2i0rAO+eZF8T1Jo8npagn3jq7ErcetwEw';
const src =
  'https://cdn.prod.website-files.com/' + site + '/js/webflow.37b2c204.8f1a9dd65f359959.js';
const lib = () => ({ fn: { jquery: '3.5.1' } });
function fixture(callback) {
  const dom = new JSDOM(
    '<html data-wf-site="' +
      site +
      '"><body><script src="https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js?site=' +
      site +
      '" integrity="' +
      jquery +
      '"></script><script src="' +
      src +
      '" integrity="' +
      native +
      '"></script></body></html>',
    { runScripts: 'outside-only', url: 'https://dentalbarns.webflow.io/vip/instagram' },
  );
  const w = dom.window,
    d = w.document,
    [jq, wf] = d.scripts;
  const s = d.createElement('script');
  s.src =
    'https://cdn.jsdelivr.net/gh/TheDentalBarns/tdb-webflow-runtime@' +
    'a'.repeat(40) +
    '/dist/tdb-start.min.js';
  Object.defineProperty(d, 'currentScript', { value: s });
  const boot = () => {
    w.eval(fs.readFileSync('dist/tdb-start.min.js', 'utf8'));
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
  };
  // jsdom exposes the assigned property without reflecting it to the HTML attribute.
  const tags = () => [...d.head.querySelectorAll('script')].filter((node) => node.integrity);
  try {
    callback({ w, jq, wf, boot, tags });
  } finally {
    w.close();
  }
}
test('recovery keeps one native queue, reloads only the verified pair and respects the startup latch', () =>
  fixture(({ w, wf, boot, tags }) => {
    const queue = [() => {}];
    w.Webflow = queue;
    boot();
    boot();
    assert.equal(tags().length, 1);
    const [fallback] = tags();
    assert.equal(fallback.src, 'https://cdn.jsdelivr.net/npm/jquery@3.5.1/dist/jquery.min.js');
    assert.equal(fallback.crossOrigin, 'anonymous');
    assert.equal(fallback.integrity, jquery);
    wf.src = 'https://example.invalid/changed.js';
    wf.setAttribute('integrity', 'modified');
    w.jQuery = lib();
    fallback.dispatchEvent(new w.Event('load'));
    boot();
    assert.equal(tags().length, 2);
    assert.equal(tags()[1].src, src);
    assert.equal(tags()[1].integrity, native);
    assert.equal(w.Webflow, queue);
    assert.equal(queue.length, 1);
  }));
test('a single Webflow retry can bypass a cached failure without replacing jQuery', () =>
  fixture(({ w, boot, tags }) => {
    const original = (w.jQuery = lib());
    boot();
    boot();
    assert.equal(tags().length, 1);
    assert.equal(tags()[0].src, src + '?tdb-retry=1');
    assert.equal(w.jQuery, original);
  }));
for (const [name, change] of Object.entries({
  healthy: ({ w }) => {
    w.jQuery = lib();
    w.Webflow = { require() {} };
  },
  partial: ({ w }) => {
    w.Webflow = {};
  },
  tram: ({ w }) => {
    w.tram = {};
  },
  futureVersion: ({ jq }) => (jq.src = jq.src.replace('3.5.1', '4.0.0')),
  unverified: ({ jq }) => jq.removeAttribute('integrity'),
  differentHost: ({ wf }) => (wf.src = 'https://example.invalid/js/webflow.111.222.js'),
  deferred: ({ wf }) => (wf.defer = true),
  otherLibrary: ({ w }) => {
    w.$ = {};
  },
  mismatch: ({ w }) => {
    w.jQuery = { fn: { jquery: '4' } };
  },
  unsigned: ({ wf }) => wf.removeAttribute('integrity'),
}))
  test('startup skips recovery for ' + name, () =>
    fixture((x) => {
      change(x);
      x.boot();
      assert.equal(x.tags().length, 0);
    }),
  );
test('a partial or failed backup never starts another Webflow instance', () =>
  fixture(({ w, boot, tags }) => {
    boot();
    const [tag] = tags();
    tag.dispatchEvent(new w.Event('error'));
    assert.equal(tags().length, 1);
    w.Webflow = { require() {} };
    w.jQuery = lib();
    tag.dispatchEvent(new w.Event('load'));
    assert.equal(tags().length, 1);
  }));
