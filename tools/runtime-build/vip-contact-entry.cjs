/* Generate a reviewable fragment for the site head. Install once across all VIP placements. */
const fs = require('node:fs'),
  path = require('node:path'),
  { minify } = require('terser'),
  CSS = require('clean-css');
const read = (p) =>
  fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
async function generate() {
  const guard = await minify(read('src/forms/vip-entry-guard.js'), { compress: { passes: 3 } });
  const css = new CSS({ level: 0 }).minify(read('src/forms/vip-contact.css'));
  if (!guard.code || css.errors.length) throw Error('Invalid guard or styles');
  return (
    '<style data-tdb-vip-contact>' +
    css.styles +
    '</style>\n<script data-tdb-vip-guard>' +
    guard.code +
    '</script>\n'
  );
}
module.exports = generate;
if (require.main === module) generate().then((code) => process.stdout.write(code));
