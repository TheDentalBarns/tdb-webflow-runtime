/* Start the existing owners on the explicit essential-only campaign gesture.
 * The regular consent handoff remains in flight and is the fallback for any failure.
 * This optional entry has no site-wide listener or request. */
(() => {
  'use strict';
  const consent = window.CookieScript?.instance;
  const finish = consent?.vipIntent;
  const drawer = document.querySelector(
    'body[data-tdb-vip-campaign] #tdb-vip-drawer[data-tdb-vip-native="1"][data-tdb-vip-lazy]',
  );
  const current = () =>
    drawer &&
    typeof finish === 'function' &&
    consent.vipIntent === finish &&
    consent.currentState().action === 'reject' &&
    !consent.isOpen();
  if (!current()) return;
  const load = (file, options) => window.TDBModules.load(window.TDBRelease.asset(file), options);
  const cssReady = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() === '1';
  // If the ordinary owner is already mounting, the shared registry and the content
  // owner's WeakMap share its downloads, Webflow registration, and form element.
  Promise.all([
    load(__TDB_VIP_ASSET_FORM__, {
      attribute: 'data-tdb-vip-form',
      ready: () => Boolean(window.TDBForms && window.TDBVIPForm),
    }),
    load(__TDB_VIP_ASSET_CONTENT_SCRIPT__, { ready: () => Boolean(window.TDBVIPContent?.mount) }),
    load(__TDB_VIP_ASSET_CONTENT_STYLE__, { type: 'style' }),
    load(__TDB_VIP_ASSET_CHROME__, {
      type: 'style',
      attribute: 'data-tdb-vip-chrome-css',
      ready: () => cssReady('--tdb-vip-chrome-ready'),
    }),
  ])
    .then(async () => {
      if (!current() || !cssReady('--tdb-ui-ready')) return;
      // Its native preload is already in flight. Execute only after the real shell styles
      // are ready so the regular loader can safely adopt the controller in either order.
      await load(__TDB_VIP_ASSET_DRAWER__, {
        attribute: 'data-tdb-vip-drawer-js',
        ready: () => Boolean(window.TDBVIPDrawer?.open),
      });
      if (!current()) return;
      prepareVIPFocus();
      // The native focus owner releases this when the registered drawer becomes a modal.
      // A field must never accept the next tap while its focus would still be redirected.
      drawer.querySelector('.tdb-vip-drawer-body').inert = true;
      await window.TDBVIPContent.mount(drawer);
      if (!current()) return;
      finish((source) => {
        window.dispatchEvent(new CustomEvent('tdb:vip-open-intent', { detail: { source } }));
        window.TDBVIPDrawer.open();
      });
    })
    .catch(() => {
      // The ordinary runtime and the consent owner's inline fallback retain the same deadline.
    });
})();
