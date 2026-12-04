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
