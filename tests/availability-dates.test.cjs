const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('appointment dates work with strict ISO parsing and legacy Webflow date labels', () => {
  const dom = new JSDOM('', { url: 'https://dentalbarns.webflow.io/', runScripts: 'outside-only' });
  try {
    const w = dom.window;
    const parse = w.Date.parse;
    // WebKit rejects a numeric ISO date combined with a space and a GMT suffix.
    w.Date.parse = value => /^\d{4}-\d{2}-\d{2} /.test(value) ? NaN : parse(value);
    w.eval(fs.readFileSync(path.join(__dirname, '../src/shared/availability.js'), 'utf8'));
    const { ukDate } = w.TDBAvailability;
    assert.equal(ukDate('2026-12-08', '08:30'), '2026-12-08T08:30:00.000Z');
    assert.equal(ukDate('2026-07-08', '08:30'), '2026-07-08T07:30:00.000Z');
    assert.equal(ukDate('October 2, 2026', '14:55'), '2026-10-02T13:55:00.000Z');
    assert.equal(ukDate('2026-03-29', '01:30'), null);
  } finally {
    dom.window.close();
  }
});
