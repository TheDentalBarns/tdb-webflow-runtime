const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const postcss = require('postcss');
const { JSDOM } = require('jsdom');

test('VIP surface treatment leaves the shared secondary button and its icon to Designer', () => {
  const css = postcss.parse(fs.readFileSync('src/styles/tdb-vip-pages.css', 'utf8'));
  const rules = [];
  css.walkRules((rule) => {
    if (rule.nodes.some((n) => n.prop === 'backdrop-filter' && n.value === 'none')) rules.push(rule);
  });
  assert.equal(rules.length, 1);
  const flat = rules[0].selectors.filter((selector) => !selector.includes('::'));
  const dom = new JSDOM('<body data-tdb-vip-page><div class="ig-native_glass"></div><a class="button is-secondary"><span>Join VIP</span></a><button class="button is-secondary is-alternate" disabled>Update journey</button></body>');
  const { document } = dom.window;
  const isFlat = (selector) => flat.some((rule) => document.querySelector(selector).matches(rule));
  assert.equal(isFlat('body'), true);
  assert.equal(isFlat('.ig-native_glass'), true);
  for (const selector of ['a', 'a > span', 'button:disabled']) assert.equal(isFlat(selector), false);
  document.body.removeAttribute('data-tdb-vip-page');
  assert.equal(isFlat('.ig-native_glass'), false);
  dom.window.close();
});

test('the VIP review filter gives its body and sticky bars a solid brand surface', () => {
  const css = postcss.parse(fs.readFileSync('src/styles/tdb-vip-pages.css', 'utf8'));
  const dom = new JSDOM('<body data-tdb-vip-page><aside data-tdb-review-filter-panel><header class="tdb-review-filter_heading"></header><main class="tdb-review-filter_surface"></main><footer class="tdb-review-filter_actions"></footer></aside></body>');
  const doc = dom.window.document;
  const match = (node) => css.nodes.some(rule => rule.type === 'rule' && node.matches(rule.selector) &&
    rule.nodes.some(n => n.prop === 'background-color' && n.value === 'var(--base-color-brand--orange-2, #ebe2d2)'));
  const surfaces = [...doc.querySelector('aside').children];
  assert(surfaces.every(match));
  doc.body.removeAttribute('data-tdb-vip-page');
  assert(surfaces.every(node => !match(node)));
  dom.window.close();
});
