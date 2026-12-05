const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require(process.env.TDB_JSDOM || 'jsdom');

test('the VIP notice adds one native button and preserves the standard privacy choices', () => {
  const dom = new JSDOM(fs.readFileSync('src/consent/banner.html', 'utf8'));
  try {
    const d = dom.window.document;
    const dialog = d.querySelector('#tdb-consent-dialog');
    const buttons = dialog.querySelector('#cookiescript_buttons');
    const original = buttons.outerHTML;
    const marker = '[data-tdb-consent-join-vip]';
    assert.equal(d.querySelector(marker), null);
    assert.deepEqual([...buttons.querySelectorAll('button')].map(b => b.id), ['cookiescript_accept', 'cookiescript_reject']);
    buttons.insertAdjacentHTML('afterend', fs.readFileSync('src/consent/vip-action.html', 'utf8'));
    const action = dialog.querySelector(marker);
    assert.equal(dialog.querySelectorAll(marker).length, 1);
    assert.equal(action.tagName, 'BUTTON');
    assert.equal(action.type, 'button');
    assert.equal(action.value, 'tdb-vip-join.js');
    const icon = action.querySelector('[aria-hidden="true"].icon-embed-xxsmall.is-up.tdb-direct-arrow');
    assert.ok(icon, 'same upward arrow classes as the shared hero button');
    assert.equal(icon.textContent, '');
    const hints = [...action.querySelectorAll('[hidden][data-tdb-vip-assets] > link')];
    assert.deepEqual(hints.map(n => [n.dataset.file, n.as || n.getAttribute('as')]), [
      ['tdb-vip-form.js', 'script'], ['tdb-vip-drawer.js', 'script'], ['tdb-vip-content.js', 'script'],
      ['tdb-vip-content.css', 'style'], ['tdb-vip-chrome.css', 'style'],
    ]);
    assert.ok(hints.every(n => !n.hasAttribute('rel') && !n.hasAttribute('href') && !n.hasAttribute('crossorigin')));
    const label = action.cloneNode(true);
    label.querySelectorAll('[aria-hidden="true"]').forEach(n => n.remove());
    assert.equal(label.textContent.trim(), 'Join VIP without optional cookies');
    assert.equal(buttons.outerHTML, original);
    assert.equal(dialog.querySelector('script, style, [onclick]'), null);
  } finally {
    dom.window.close();
  }
});
