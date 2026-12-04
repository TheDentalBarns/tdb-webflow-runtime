/* The campaign enhancement marks pending controls busy and cancels abandoned
 * intent. Foundation owns the native shell, keyboard and cancel control. */
(() => {
  'use strict';
  if (window.TDBVIPConsent || !document.body.hasAttribute('data-tdb-vip-campaign')) return;
  let cleanup;
  function start(join, hero, drawer = document.getElementById('tdb-vip-drawer')) {
    if (cleanup) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true };
    const handle = drawer?.querySelector('.tdb-vip-drawer-handle');
    const controls = [join, hero, handle];
    for (const control of controls) control?.setAttribute('aria-busy', 'true');
    // Foundation owns shell motion, keyboard and pending cancellation even when this file is late.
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
      for (const control of controls) control?.removeAttribute('aria-busy');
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
