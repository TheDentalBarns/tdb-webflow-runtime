// Run explicitly when the Signature clinician's published Webflow profile changes.
// The approved crop is specific to this photograph. Never guess a new face position.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const collection = '678a972937c33cb35f6aedeb';
const member = '678a9759aa44b39911d958fd';
const approved =
  'https://cdn.prod.website-files.com/67837ee85ee175873126e461/6afec9fc4f0c6da2137efcca_68653a50f6c44066a5e7d547_the-dental-barns-blackbrook-lichfield-dr-keely-thorne-smile-consultation.webp';
async function refresh() {
  const response = await fetch(
    'https://api.webflow.com/v2/collections/' + collection + '/items/' + member + '/live',
    {
      headers: { Authorization: 'Bearer ' + process.env.WEBFLOW_API_TOKEN.trim() },
      redirect: 'error',
    },
  );
  if (!response.ok) throw Error('Cannot read published team member');
  const item = await response.json();
  const fields = item.fieldData;
  if (
    item.id !== member ||
    item.isDraft ||
    item.isArchived ||
    !fields['profile-enabled'] ||
    fields.slug !== 'dr-keely-thorne' ||
    fields.name !== 'Dr Keely Thorne' ||
    fields['profile-hero-image']?.url !== approved
  )
    throw Error('Review clinician, diary mapping and crop before refreshing');
  const source = await fetch(approved, { redirect: 'error' });
  if (!source.ok) throw Error('Portrait unavailable');
  const image = sharp(Buffer.from(await source.arrayBuffer()));
  const { width, height } = await image.metadata();
  const size = Math.round(width / 3.85);
  const thumb = await image
    .extract({
      left: Math.round((width - size) * 0.347),
      top: Math.round((height - size) * 0.1),
      width: size,
      height: size,
    })
    .resize(112, 112)
    .webp({ quality: 78 })
    .toBuffer();
  const profile = {
    slug: fields.slug,
    name: fields.name,
    portrait: 'data:image/webp;base64,' + thumb.toString('base64'),
  };
  fs.writeFileSync(
    path.resolve(__dirname, '../../src/banner/signature-profile.json'),
    JSON.stringify(profile, null, 2) + '\n',
  );
  console.log(profile.name, thumb.length);
}
refresh().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
