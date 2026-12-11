import { PARTNER_COLLECTION, BLOG_COLLECTION, projectPartners, projectPartnerArticles } from './partners.mjs';
import {
  projectReviews,
  REVIEW_COLLECTIONS,
  REVIEW_BATCH_PATH,
  reviewRevisionKey,
  reviewIndex,
  reviewBatchQuery,
} from './reviews.mjs';
/* Public projections of published Webflow CMS data. No CMS credentials or raw
 * records are returned. Route-specific projections can be added for other feeds. */
export const COLLECTION = '6ab7b3c409814bb83c9902de';
export const CATEGORY = '6ab7b743e5d9f17124ef7ab3';
export const PRACTICE_CATEGORY = '6ab7b41d76a5f592a5b6dd3f';
export const PATIENTS_CATEGORY = '6ab7b9fabdfdf7aa5db3558f';
export const SMILE_COLLECTION = '69a07fdcd392dc2c0d92967f';
export const FIRST_IMPRESSIONS_COLLECTION = '6ab78cf13064e85727165c73';
// Explicit CMS treatment references; a context never falls back to featured cases.
export const SMILE_TREATMENTS = {
  veneers: { id: '678a8a4699de45047ec331a7', priority: 'veneers-priority' },
  'composite-bonding': { id: '678a8a2fd292f9ea2a228b3c', priority: 'composite-bonding-priority' },
  invisalign: { id: '678a8a0fc4638735effb336e', priority: 'invisalign-priority' },
  'teeth-whitening': { id: '678a8a3bb9789257faea7f25' },
  'clear-aligners': { id: '68d264b7dfa02ef34b8c4b01' },
  'airflow-hygiene-therapy': { id: '678a8a519ea063ea8979f273' },
};
const FRESH_MS = 300000;
const MAX_AGE_MS = 3600000;
const RETRY_MS = 30000;
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

function fail() {
  throw Error('invalid_cms_data');
}
function text(value, max = 2000) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) fail();
  return value.trim();
}
const patientProfile = 'https://www.instagram.com/thedentalbarns/';
function safeURL(value, kind, allowPatientProfile = false) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail();
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) fail();
  if (kind === 'post') {
    if (!['instagram.com', 'www.instagram.com'].includes(url.hostname)) fail();
    if (allowPatientProfile && /^\/thedentalbarns\/?$/.test(url.pathname)) return patientProfile;
    if (!/^\/(?:p|reel|tv)\/[\w-]+\/?$/.test(url.pathname)) fail();
    return 'https://www.instagram.com' + url.pathname.replace(/\/?$/, '/');
  }
  if (
    url.hostname !== 'cdn.prod.website-files.com' ||
    !url.pathname.startsWith('/67837ee85ee175873126e461/')
  )
    fail();
  return url.href;
}
function metric(value) {
  if (value == null || value === '') return null;
  if (!Number.isSafeInteger(value) || value < 0) fail();
  return value;
}
function date(value) {
  const raw = text(value, 40);
  if (!raw) return '';
  const stamp = Date.parse(raw);
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(raw) ||
    !Number.isFinite(stamp) ||
    new Date(stamp).toISOString().slice(0, 10) !== raw.slice(0, 10)
  )
    fail();
  return raw.slice(0, 10);
}

export function projectInstagram(items, category = CATEGORY) {
  if (!Array.isArray(items)) fail();
  const selected = items.filter((item) => {
    const f = item?.fieldData;
    // /live supplies the published version, even when the staged item has newer
    // edits. Never use the staged endpoint or copy its fields into this feed.
    return (
      item?.lastPublished &&
      item.isArchived === false &&
      f?.visible === true &&
      Array.isArray(f.categories) &&
      f.categories.includes(category)
    );
  });
  selected.sort((a, b) => {
    const order = (item) =>
      Number.isFinite(item.fieldData['display-order']) ? item.fieldData['display-order'] : Infinity;
    const aOrder = order(a),
      bOrder = order(b);
    return (
      (aOrder < bOrder ? -1 : aOrder > bOrder ? 1 : 0) ||
      (Date.parse(b.fieldData.date) || 0) - (Date.parse(a.fieldData.date) || 0) ||
      String(a.id).localeCompare(String(b.id))
    );
  });
  const seen = new Set();
  return selected.slice(0, 20).map((item) => {
    const f = item.fieldData;
    const url = safeURL(f['instagram-link'], 'post', category === PATIENTS_CATEGORY);
    const image = safeURL(f.image?.url, 'image');
    const identity = url === patientProfile ? new URL(image).pathname : url;
    if (seen.has(identity)) fail();
    seen.add(identity);
    return {
      url,
      image: {
        src: image,
        alt: text(f['alt-text'] || f.image?.alt || f.name),
      },
      date: date(f.date),
      mediaType: text(f['source-media-type'], 80),
      likes: metric(f['instagram-likes']),
      comments: metric(f['instagram-comments']),
      shares: metric(f['instagram-shares']),
    };
  });
}

export function projectSmiles(items, treatment = '') {
  if (!Array.isArray(items)) fail();
  if (treatment && !Object.hasOwn(SMILE_TREATMENTS, treatment)) fail();
  const context = treatment ? SMILE_TREATMENTS[treatment] : null;
  const published = items.filter((item) => item?.lastPublished && item.isArchived === false);
  // Match the native Home list: blank priorities first, then ascending priority,
  // with creation order resolving ties. The /live endpoint excludes unpublished cases.
  const selected = published.filter((item) => context
    ? Array.isArray(item.fieldData?.['treatment-s-carried-out']) &&
      item.fieldData['treatment-s-carried-out'].includes(context.id)
    : item.fieldData?.featured === true);
  selected.sort((a, b) => {
    // Treatment lists were created-newest-first, then stably sorted by the
    // authored treatment priority (blank last). Preserve that published order.
    const priority = (item) => {
      const value = item.fieldData[context ? context.priority : 'pin-priority'];
      return Number.isFinite(value) ? value : context ? 999999 : -Infinity;
    };
    const x = priority(a),
      y = priority(b);
    return (
      (x < y ? -1 : x > y ? 1 : 0) ||
      (context ? -1 : 1) * ((Date.parse(a.createdOn) || 0) - (Date.parse(b.createdOn) || 0)) ||
      String(a.id).localeCompare(String(b.id))
    );
  });
  const seen = new Set();
  const cases = selected.slice(0, 100).map((item) => {
    const f = item.fieldData;
    const id = text(item.id, 80),
      title = text(f.header, 500);
    if (!id || !title || seen.has(id)) fail();
    seen.add(id);
    if (!Array.isArray(f['treatment-s-carried-out'])) fail();
    const refs = f['treatment-s-carried-out'];
    const treatments = [
      [refs.includes('678a8a0fc4638735effb336e'), 'Invisalign®'],
      [refs.includes('678a8a3bb9789257faea7f25'), 'Enlighten® Whitening'],
      [f['composite-veneers-2'] === true, 'Composite Veneers'],
      [f['compoiste-edge-bonding'] === true, 'Composite Edge Bonding'],
      [refs.includes('678a8a4699de45047ec331a7'), 'e.max® Porcelain Veneers'],
      [f['e-max-crowns'] === true, 'e.max® Porcelain Crowns'],
    ]
      .filter(([show]) => show)
      .map(([, label]) => label);
    // Option IDs are the same controlled choices used by the native card.
    const clinician = { '2adb229d526cbad7bcbf34f3c508943e': 'Dr Keely Thorne' }[
      f['cosmetic-lead-1']
    ];
    if (!clinician) fail();
    return {
      id,
      title,
      description: text(f.description, 4000),
      image: {
        src: safeURL(f['before-and-after-picture']?.url, 'image'),
        alt: text(f['before-and-after-picture']?.alt || title),
      },
      price: text(f.price, 100),
      duration: text(f.duration, 100),
      clinician,
      treatments,
    };
  });
  return context ? { cases, total: selected.length, treatment } : { cases, total: published.length };
}

export function projectFirstImpressions(items) {
  if (!Array.isArray(items)) fail();
  const selected = items.filter((item) => item?.lastPublished && item.isArchived === false);
  selected.sort((a, b) => {
    const order = (item) => Number.isFinite(item.fieldData?.['display-order'])
      ? item.fieldData['display-order'] : Infinity;
    const x = order(a), y = order(b);
    return (x < y ? -1 : x > y ? 1 : 0) || String(a.id).localeCompare(String(b.id));
  });
  const seen = new Set();
  return { cards: selected.slice(0, 100).map((item) => {
    const f = item.fieldData || {}, id = text(item.id, 80);
    const words = ['word-one', 'word-two', 'word-three'].map((key) => text(f[key], 100));
    const initials = text(f.initials, 40), month = text(f['review-month'], 7);
    if (!id || seen.has(id) || !initials || words.some((word) => !word) ||
      (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))) fail();
    seen.add(id);
    return {
      id, words, initials,
      image: {
        src: safeURL(f['card-image']?.url, 'image'),
        alt: text(f['image-description'] || f['card-image']?.alt ||
          initials + '’s handwritten first-visit card: ' + words.join(', ')),
      },
      verified: f['verified-patient'] === true,
      date: date(f['review-date']),
      month,
    };
  }) };
}

const FEEDS = {
  '/tdb-content/v1/first-impressions.json': {
    name: 'first-impressions', key: 'first-impressions:published:v1',
    collection: FIRST_IMPRESSIONS_COLLECTION, project: projectFirstImpressions,
    valid: (snapshot) => Array.isArray(snapshot.cards) && snapshot.cards.length <= 100,
  },
  '/tdb-content/v2/partners.json': {
    name: 'partners', key: 'partners:related-articles:v2',
    collections: [PARTNER_COLLECTION, BLOG_COLLECTION], project: projectPartnerArticles,
    valid: (snapshot) => Array.isArray(snapshot.partners) && snapshot.partners.length <= 1000,
  },
  '/tdb-content/v1/partners.json': {
    name: 'partners', key: 'partners:published:v1', collection: PARTNER_COLLECTION,
    project: projectPartners,
    valid: (snapshot) => Array.isArray(snapshot.partners) && snapshot.partners.length <= 1000,
  },
  '/tdb-content/v1/reviews.json': {
    name: 'reviews',
    key: 'reviews:published:statistics:v1',
    collections: REVIEW_COLLECTIONS,
    project: projectReviews,
    valid: (snapshot) =>
      Array.isArray(snapshot.records) &&
      snapshot.records.length <= 1000 &&
      Array.isArray(snapshot.featured) &&
      Number.isFinite(snapshot.average) &&
      snapshot.average >= 0 &&
      snapshot.average <= 5 &&
      Number.isSafeInteger(snapshot.total) &&
      snapshot.total >= 0,
  },
  '/tdb-content/v1/instagram.json': {
    name: 'instagram',
    key: 'instagram:awards:v1',
    collection: COLLECTION,
    project: (items) => ({ posts: projectInstagram(items) }),
    valid: (snapshot) => Array.isArray(snapshot.posts) && snapshot.posts.length <= 20,
  },
  '/tdb-content/v1/instagram-practice.json': {
    name: 'instagram',
    key: 'instagram:practice:v1',
    collection: COLLECTION,
    project: (items) => ({ posts: projectInstagram(items, PRACTICE_CATEGORY) }),
    valid: (snapshot) => Array.isArray(snapshot.posts) && snapshot.posts.length <= 20,
  },
  '/tdb-content/v1/instagram-patients.json': {
    name: 'instagram',
    key: 'instagram:patients:v1',
    collection: COLLECTION,
    project: (items) => ({ posts: projectInstagram(items, PATIENTS_CATEGORY) }),
    valid: (snapshot) => Array.isArray(snapshot.posts) && snapshot.posts.length <= 20,
  },
  '/tdb-content/v1/smiles.json': {
    name: 'smiles',
    key: 'smiles:home:v1',
    collection: SMILE_COLLECTION,
    project: projectSmiles,
    valid: (snapshot) =>
      Array.isArray(snapshot.cases) &&
      snapshot.cases.length <= 100 &&
      Number.isSafeInteger(snapshot.total) &&
      snapshot.total >= snapshot.cases.length,
  },
};

for (const treatment of Object.keys(SMILE_TREATMENTS)) {
  FEEDS[`/tdb-content/v1/smiles-${treatment}.json`] = {
    ...FEEDS['/tdb-content/v1/smiles.json'],
    key: `smiles:treatment:${treatment}:v1`,
    project: (items) => projectSmiles(items, treatment),
    valid: (snapshot) => snapshot.treatment === treatment &&
      FEEDS['/tdb-content/v1/smiles.json'].valid(snapshot),
  };
}

async function readPublished(fetcher, token, feed) {
  if (feed.collections) {
    const inputs = await Promise.all(
      feed.collections.map((collection) =>
        readPublished(fetcher, token, { collection, project: (items) => items }),
      ),
    );
    return feed.project(...inputs);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const items = [],
      ids = new Set();
    let total;
    const limit = feed.collection === '6ac150e4098f2e48768331b9' ? 20000 : 1000;
    for (let offset = 0; offset < limit; offset += 100) {
      const response = await fetcher(
        `https://api.webflow.com/v2/collections/${feed.collection}/items/live?limit=100&offset=${offset}`,
        {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          redirect: 'manual',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        },
      );
      if (!response.ok) throw Error('cms_http_error');
      const body = await response.text();
      if (body.length > 2097152) fail();
      const page = JSON.parse(body);
      if (
        !Array.isArray(page.items) ||
        !Number.isSafeInteger(page.pagination?.total) ||
        page.pagination.total < 0 ||
        page.pagination.total > limit ||
        page.pagination.offset !== offset ||
        page.items.length > 100
      )
        fail();
      if (total !== undefined && total !== page.pagination.total)
        throw Error('cms_changed_during_read');
      total = page.pagination.total;
      for (const item of page.items) {
        if (!item.id || ids.has(item.id)) throw Error('cms_changed_during_read');
        ids.add(item.id);
        items.push(item);
      }
      if (items.length === total) return feed.project(items);
      if (page.items.length !== 100 || items.length > total) fail();
    }
    fail();
  } finally {
    clearTimeout(timeout);
  }
}

export function createFeedService({
  fetcher = (...args) => fetch(...args),
  now = Date.now,
  report = () => {},
  hostname = 'dentalbarns.webflow.io',
} = {}) {
  const handlers = new Map(
    Object.entries(FEEDS).map(([path, feed]) => [path, createHandler(feed)]),
  );
  // Both representations share the same CMS refresh and latest snapshot.
  handlers.set(REVIEW_BATCH_PATH, handlers.get('/tdb-content/v1/reviews.json'));
  return (request, env = {}, ctx) => {
    const url = new URL(request.url);
    const handler = url.hostname === hostname && handlers.get(url.pathname);
    return handler
      ? handler(request, env, ctx)
      : Response.json({ error: 'Not found' }, { status: 404, headers });
  };
  function createHandler(feed) {
    let memory,
      flight,
      retryAt = 0,
      pinnedRevision = 0,
      pinFlight;
    const valid = (snapshot) =>
      snapshot?.version === 1 &&
      snapshot.feed === feed.name &&
      Number.isSafeInteger(snapshot.checkedAt) &&
      snapshot.checkedAt <= now() &&
      now() - snapshot.checkedAt < MAX_AGE_MS &&
      feed.valid(snapshot);
    function log(code) {
      try {
        report({ event: 'content_feed_failure', feed: feed.name, code });
      } catch {}
    }
    async function refresh(env) {
      if (flight) return flight;
      flight = (async () => {
        if (typeof env.WEBFLOW_API_TOKEN !== 'string' || !env.WEBFLOW_API_TOKEN.trim())
          throw Error('missing_token');
        const projection = await readPublished(fetcher, env.WEBFLOW_API_TOKEN, feed);
        const snapshot = { version: 1, feed: feed.name, checkedAt: now(), ...projection };
        // Publish only complete, validated projections; keep the previous snapshot
        // if pagination, the CMS API, or an individual published post is invalid.
        memory = snapshot;
        retryAt = 0;
        try {
          await env.CONTENT_FEEDS.put(feed.key, JSON.stringify(snapshot), { expirationTtl: 3600 });
        } catch {
          log('snapshot_write_failed');
        }
        return snapshot;
      })()
        .catch(() => {
          retryAt = now() + RETRY_MS;
          log('refresh_failed');
          return null;
        })
        .finally(() => {
          flight = null;
        });
      return flight;
    }
    return async function handle(request, env = {}, ctx) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      }
      const reply = (body, status = 200, extra = {}) =>
        new Response(request.method === 'HEAD' ? null : JSON.stringify(body), {
          status,
          headers: {
            ...headers,
            ...(Number.isSafeInteger(body?.checkedAt)
              ? { 'X-TDB-Checked-At': String(body.checkedAt) }
              : {}),
            ...extra,
          },
        });
      const url = new URL(request.url),
        batched = url.pathname === REVIEW_BATCH_PATH;
      let query;
      try {
        query = batched ? reviewBatchQuery(url) : null;
      } catch {
        return reply({ error: 'Invalid review request' }, 400);
      }
      if (!env.CONTENT_FEEDS?.get || !env.CONTENT_FEEDS?.put) {
        log('missing_storage');
        return reply({ error: 'Feed temporarily unavailable' }, 503);
      }
      if (query) {
        // Never replace an active browser's index with a newer ordering midway
        // through pagination. A new browser session obtains the latest revision.
        let pinned = memory?.checkedAt === query.revision ? memory : null;
        if (!pinned) {
          try {
            pinned = await env.CONTENT_FEEDS.get(reviewRevisionKey(query.revision), 'json');
          } catch {
            return reply({ error: 'Feed temporarily unavailable' }, 503);
          }
        }
        if (!valid(pinned) || pinned.checkedAt !== query.revision)
          return reply({ error: 'Review session expired. Reload to refresh reviews.' }, 410);
        const byId = new Map(pinned.records.map((record) => [record.id, record]));
        if (query.ids.some((id) => !byId.has(id)))
          return reply({ error: 'Review unavailable' }, 404);
        return reply(
          {
            version: 2,
            feed: 'reviews',
            checkedAt: pinned.checkedAt,
            records: query.ids.map((id) => byId.get(id)),
          },
          200,
          { 'Cache-Control': 'public, max-age=30, must-revalidate' },
        );
      }
      let snapshot = valid(memory) ? memory : null;
      if (!snapshot) {
        try {
          const saved = await env.CONTENT_FEEDS.get(feed.key, 'json');
          if (valid(saved)) memory = snapshot = saved;
        } catch {
          log('snapshot_read_failed');
        }
      }
      if (!snapshot || now() - snapshot.checkedAt >= FRESH_MS) {
        if (now() >= retryAt) {
          // Keep a usable snapshot on screen while the Worker refreshes it.
          // Cold starts and expired snapshots still require a successful read.
          if (snapshot && ctx?.waitUntil) ctx.waitUntil(refresh(env));
          else snapshot = (await refresh(env)) || snapshot;
        }
      }
      if (!valid(snapshot))
        return reply({ error: 'Feed temporarily unavailable' }, 503, { 'Retry-After': '30' });
      if (batched && pinnedRevision !== snapshot.checkedAt) {
        // Store once per revision/isolate before handing out its index. Other
        // isolates can then serve arbitrary batches without another CMS read.
        if (!pinFlight || pinFlight.revision !== snapshot.checkedAt) {
          const current = snapshot;
          const promise = env.CONTENT_FEEDS.put(
            reviewRevisionKey(current.checkedAt),
            JSON.stringify(current),
            {
              expirationTtl: Math.max(
                60,
                Math.ceil((MAX_AGE_MS - (now() - current.checkedAt)) / 1000),
              ),
            },
          ).then(() => {
            pinnedRevision = current.checkedAt;
          });
          pinFlight = { revision: current.checkedAt, promise };
        }
        try {
          await pinFlight.promise;
        } catch {
          pinFlight = null;
          return reply({ error: 'Feed temporarily unavailable' }, 503);
        }
      }
      const stale = now() - snapshot.checkedAt >= FRESH_MS;
      return reply(batched ? reviewIndex(snapshot) : snapshot, 200, {
        'Cache-Control': 'public, max-age=30, must-revalidate',
        'X-TDB-Feed-State': stale ? 'stale' : 'fresh',
      });
    };
  }
}
