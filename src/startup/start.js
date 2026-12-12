/* The only Webflow JS entry. Start essential foundation as soon as the DOM is ready.
 * Consent releases runtime; runtime owns the existing proximity/intent gates. */
(() => {
  'use strict';
  if (window.TDBStart) return;
  let state = 'waiting',
    error = null;
  let complete;
  const ready = new Promise((resolve) => {
    complete = resolve;
  });
  window.TDBStart = Object.freeze({ ready, status: () => ({ state, error }) });
  // This deferred entry runs after the two parser-blocking Webflow tags.
  // A network failure can leave the native queue intact but no form or nav
  // owner. Recover that pair only. Never replace an active or partial runtime.
  function recoverWebflow() {
    const idle = () => !window.Webflow || Array.isArray(window.Webflow);
    if (!idle() || window.tram || window.jQuery?.fn?.tram) return;
    const site = document.documentElement.getAttribute('data-wf-site');
    if (!/^[a-f0-9]{24}$/.test(site)) return;
    const integrity = 'sha256-9/aliU8dGd2tb6OSsuzixeV4y/faTqgFtohetphbbj0=';
    const jq = document.querySelector(
      'script[src="https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js?site=' +
        site +
        '"]',
    );
    const native = jq?.nextElementSibling;
    const prefix = 'https://cdn.prod.website-files.com/' + site + '/js/';
    if (
      jq?.getAttribute('integrity') !== integrity ||
      native?.tagName !== 'SCRIPT' ||
      !native.src.startsWith(prefix) ||
      !/^webflow\.[a-f0-9]+\.[a-f0-9]+\.js$/.test(native.src.slice(prefix.length)) ||
      !/^sha384-[a-zA-Z0-9+/]{64}$/.test(native.getAttribute('integrity')) ||
      jq.async ||
      jq.defer ||
      native.async ||
      native.defer
    )
      return;
    const insert = (src, hash, loaded) => {
      const tag = document.createElement('script');
      tag.crossOrigin = 'anonymous';
      tag.referrerPolicy = 'no-referrer';
      tag.integrity = hash;
      tag.src = src;
      tag.onload = loaded;
      document.head.append(tag);
    };
    const retry = !!window.jQuery;
    const webflowURL = native.src + (retry ? '?tdb-retry=1' : '');
    const webflowIntegrity = native.getAttribute('integrity');
    const boot = () => {
      if (idle() && !window.tram && window.jQuery?.fn?.jquery === '3.5.1' && !window.jQuery.fn.tram)
        insert(webflowURL, webflowIntegrity, null);
    };
    // Keep the queue (including early VIP intent) intact. No submission is
    // retried here. The VIP guard checks the actual handler before releasing.
    window.Webflow ||= [];
    if (window.jQuery) boot();
    else if (!window.$)
      insert('https://cdn.jsdelivr.net/npm/jquery@3.5.1/dist/jquery.min.js', integrity, boot);
  }
  function start() {
    document.body.setAttribute('data-wf-scroll-motion', 'none');
    // Capture a held press before foundation/runtime downloads or idle startup.
    prepareHoldAudioLoader(true);
    state = 'loading';
    window.TDBModules.loadWithRecovery(window.TDBRelease.asset('tdb-foundation.js'), {
      attribute: 'data-tdb-foundation-js',
      ready: () => Boolean(window.TDBConsent && window.TDBNavbarState),
    }).then(
      () => {
        state = 'ready';
        complete(true);
      },
      (failure) => {
        state = 'failed';
        error = failure.code || failure.message;
        console.warn('TDB startup unavailable.', failure);
        complete(false);
      },
    );
    if (!window.Webflow?.require) recoverWebflow();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
