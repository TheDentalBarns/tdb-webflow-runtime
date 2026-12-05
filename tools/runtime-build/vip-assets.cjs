/* Build-time only. The native VIP button declares the resources it can warm.
 * Resolve both drawer loaders from that same authored markup, without shipping a manifest. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const markup = fs.readFileSync(path.join(__dirname, '../../src/consent/vip-action.html'), 'utf8');
const assets = new Map();
for (const link of JSDOM.fragment(markup).querySelectorAll('[data-tdb-vip-assets] > link')) {
  const key = link.dataset.vipAsset;
  const file = link.dataset.file;
  if (!/^[A-Z_]+$/.test(key || '') || assets.has(key) || !/^tdb-vip-[a-z-]+\.(js|css)$/.test(file))
    throw Error('Invalid or duplicate native VIP asset: ' + key);
  if (
    link.hasAttribute('href') ||
    link.hasAttribute('rel') ||
    link.getAttribute('as') !== (file.endsWith('.css') ? 'style' : 'script')
  )
    throw Error('VIP asset hints must be dormant and have the correct destination: ' + file);
  assets.set(key, file);
}
function bindVIPAssets(source) {
  return source.replace(/\b__TDB_VIP_ASSET_([A-Z_]+)__\b/g, (_, key) => {
    if (!assets.has(key)) throw Error('Missing native VIP asset: ' + key);
    return JSON.stringify(assets.get(key));
  });
}
module.exports = { bindVIPAssets };
