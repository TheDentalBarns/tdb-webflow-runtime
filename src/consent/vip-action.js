/* Visible and accessible progress only on a first campaign decision. The
 * functional native action, deadline and existing drawer are independent of it. */
(() => {
  'use strict';
  if (window.TDBVIPConsent || !document.body.hasAttribute('data-tdb-vip-campaign')) return;
  let cleanup;
  function start(join, hero) {
    if (cleanup) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true };
    for (const control of [join, hero]) control?.setAttribute('aria-busy', 'true');
    let cue;
    try {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      cue = hero?.lastElementChild?.animate?.(
        { opacity: reduced ? [0.55, 0.55] : [0.4, 1] },
        { duration: 650, iterations: Infinity, direction: 'alternate' },
      );
    } catch {
      /* The native choice and form do not depend on Web Animations. */
    }
    const cancel = () => window.CookieScript?.instance?.vipIntent?.(false);
    document.addEventListener(
      'focusin',
      (event) => {
        if (event.target.closest?.('#VIP-inline')) cancel();
      },
      options,
    );
    window.addEventListener('pagehide', cancel, options);
    cleanup = () => {
      listeners.abort();
      cue?.cancel();
      for (const control of [join, hero]) control?.removeAttribute('aria-busy');
      cleanup = null;
    };
  }
  window.TDBVIPConsent = Object.freeze({ start, stop: () => cleanup?.() });
  if (window.CookieScript?.instance?.vipIntent)
    start(
      document.querySelector('#tdb-consent-dialog [data-tdb-consent-join-vip]'),
      document.querySelector('[data-tdb-vip-photo-hero] a[href="#vipform"]'),
    );
})();
