(() => {
  'use strict';
  /* Install the preserved accessibility owner before any VIP open. */
  function prepareVIPFocus() {
    /* TDB VIP keyboard/focus layer v1.1.2.
     * Bundled before site-asset-loader in tdb-footer-runtime.min.js. Reads the
     * existing drawer classes without replacing loading or interaction ownership. */
    (() => {
      'use strict';
      const drawer = document.getElementById('tdb-vip-drawer');
      const body = drawer?.querySelector('.tdb-vip-drawer-body');
      const handle = drawer?.querySelector('.tdb-vip-drawer-handle');
      if (!drawer || !body || !handle || drawer.dataset.tdbVipFocusBound === 'true') return;
      drawer.dataset.tdbVipFocusBound = 'true';
      // Programmatic focus from the announcement can retain :focus-visible
      // after a pointer activation. Suppress only the handle's pointer outline;
      // keyboard input immediately restores the site's existing focus styling.
      // Appearance lives in Designer; this layer projects state and measured timing.
      const native = drawer.dataset.tdbVipNative === '1';
      if (!native) {
        const focusStyle = document.createElement('style');
        focusStyle.dataset.tdbVipPointerFocus = 'true';
        focusStyle.textContent =
          '#tdb-vip-drawer .tdb-vip-drawer-handle[data-tdb-vip-pointer-focus]:focus{outline:none!important}';
        document.head.appendChild(focusStyle);
      }
      const arrow = drawer.querySelector('.tdb-vip-arrow-content');
      const pulse = drawer.querySelector('[data-tdb-pulse]');
      const reducedMotion =
        window.TDBMotionPolicy?.reduced ||
        window.TDBMotion?.reduced ||
        matchMedia('(prefers-reduced-motion: reduce)');
      let interacted = false;
      const modalAttributes = {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'VIP waitlist',
        tabindex: '-1',
      };
      const original = Object.keys(modalAttributes).map((name) => [
        name,
        drawer.getAttribute(name),
      ]);
      const background = new Set();
      const selector =
        'a[href],area[href],button,input:not([type="hidden"]),select,textarea,iframe,[tabindex],[contenteditable="true"]';
      let active = false;
      let origin = null;
      let latestTrigger = null;
      let restoring = 0;

      const isFocusable = (element) =>
        element instanceof HTMLElement &&
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        !element.closest('[inert],[hidden]') &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== 'hidden';
      const controls = () => Array.from(drawer.querySelectorAll(selector)).filter(isFocusable);
      const nestedConsentOpen = () =>
        window.CookieScript?.instance?.isOpen?.() ??
        Boolean(document.querySelector('#tdb-consent-root.is-consent-active'));
      const focus = (element) => {
        try {
          element?.focus({ preventScroll: true });
        } catch (_) {}
      };
      const preferredFocus = () => (isFocusable(handle) ? handle : controls()[0] || drawer);
      const outsideTriggers = 'a[href*="#vip" i],[data-vip-open],[data-vip-target]';

      function rememberTrigger(event) {
        const candidate = event.target.closest?.(outsideTriggers);
        if (candidate && !drawer.contains(candidate)) latestTrigger = candidate;
      }
      document.addEventListener(
        'pointerdown',
        (event) => {
          handle.setAttribute('data-tdb-vip-pointer-focus', '');
          if (native) handle.classList.add('is-vip-pointer-focus');
          rememberTrigger(event);
        },
        true,
      );
      document.addEventListener('click', rememberTrigger, true);
      window.addEventListener('tdb:vip-open-intent', (event) => {
        const source = event.detail?.source;
        if (source instanceof HTMLElement && !drawer.contains(source)) latestTrigger = source;
      });
      document.addEventListener(
        'keydown',
        (event) => {
          if (!event.metaKey && !event.altKey && !event.ctrlKey) {
            handle.removeAttribute('data-tdb-vip-pointer-focus');
            handle.classList.remove('is-vip-pointer-focus');
          }
          if (event.key === 'Enter' || event.key === ' ') rememberTrigger(event);
        },
        true,
      );

      function lockBackground() {
        for (let node = drawer; node && node !== document.body; node = node.parentElement) {
          const parent = node.parentElement;
          if (!parent) break;
          for (const sibling of parent.children) {
            // Cookie settings is a separate, higher dialog with its own focus trap.
            if (
              sibling === node ||
              sibling.id === 'tdb-consent-root' ||
              ['SCRIPT', 'STYLE', 'LINK'].includes(sibling.tagName) ||
              sibling.hasAttribute('inert')
            )
              continue;
            background.add(sibling);
            sibling.setAttribute('inert', '');
          }
        }
      }
      function unlockBackground() {
        for (const node of background) node.removeAttribute('inert');
        background.clear();
      }
      function setAttributes(attributes) {
        for (const [name, value] of attributes) {
          if (value === null) drawer.removeAttribute(name);
          else drawer.setAttribute(name, value);
        }
      }
      function endModal() {
        active = false;
        unlockBackground();
        setAttributes(original);
        const candidate = origin;
        origin = null;
        latestTrigger = null;
        cancelAnimationFrame(restoring);
        restoring = requestAnimationFrame(() => {
          restoring = 0;
          if (active || nestedConsentOpen()) return;
          if (candidate?.isConnected && !drawer.contains(candidate) && isFocusable(candidate))
            focus(candidate);
          else {
            const fallback = Array.from(document.querySelectorAll(outsideTriggers)).find(
              (node) => !drawer.contains(node) && isFocusable(node),
            );
            focus(fallback);
          }
        });
      }
      function sync() {
        // The first-visit shortcut owns the native shell until its form is ready.
        if (drawer.classList.contains('is-vip-opening')) return;
        const open = drawer.classList.contains('is-open');
        const closing = drawer.classList.contains('is-closing');
        const peek = drawer.classList.contains('is-peeking');
        if (native) {
          body.classList.toggle('is-vip-open', open);
          arrow?.classList.toggle('is-vip-open', open);
          arrow?.classList.toggle('is-vip-closing', closing);
          // Webflow drops variable transition-delay values from published CSS.
          // Keep the measured delay here; native styles still own the rotation.
          arrow?.style.setProperty(
            'transition-delay',
            open ? 'var(--tdb-vip-drawer-duration,500ms)' : '0ms',
          );
          if (open) interacted = true;
          // The shared UI pulse invites the first open, then stays quiet for this visit.
          pulse?.setAttribute(
            'data-tdb-pulse',
            String(peek && !interacted && !reducedMotion.matches),
          );
        }
        const modal = open || (active && closing);
        const hide = (node, hidden) => {
          node.toggleAttribute('inert', hidden);
          if (hidden) node.setAttribute('aria-hidden', 'true');
          else node.removeAttribute('aria-hidden');
        };
        if (modal) {
          hide(drawer, false);
          hide(body, false);
          if (!active) {
            cancelAnimationFrame(restoring);
            restoring = 0;
            const focused = document.activeElement;
            origin = latestTrigger?.isConnected
              ? latestTrigger
              : focused instanceof HTMLElement && !drawer.contains(focused)
                ? focused
                : null;
            active = true;
            setAttributes(Object.entries(modalAttributes));
            lockBackground();
            if (!nestedConsentOpen()) focus(preferredFocus());
          }
        } else {
          if (active) endModal();
          hide(body, true);
          hide(drawer, !peek);
        }
      }
      document.addEventListener(
        'keydown',
        (event) => {
          if (!active || nestedConsentOpen() || event.key !== 'Tab') return;
          const available = controls();
          if (!available.length) {
            event.preventDefault();
            focus(drawer);
            return;
          }
          const index = available.indexOf(document.activeElement);
          if (event.shiftKey && index <= 0) {
            event.preventDefault();
            focus(available.at(-1));
          } else if (!event.shiftKey && (index < 0 || index === available.length - 1)) {
            event.preventDefault();
            focus(available[0]);
          }
          // Escape remains wholly owned by TDBVIPDrawer.
        },
        true,
      );
      document.addEventListener(
        'focusin',
        (event) => {
          if (!active || nestedConsentOpen() || drawer.contains(event.target)) return;
          focus(preferredFocus());
        },
        true,
      );
      document.addEventListener('CookieScriptCurrentState', () => {
        if (active && !nestedConsentOpen() && !drawer.contains(document.activeElement))
          focus(preferredFocus());
      });
      new MutationObserver(sync).observe(drawer, { attributes: true, attributeFilter: ['class'] });
      reducedMotion.addEventListener('change', sync);
      sync();
    })();
  }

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
      load('tdb-vip-form.js', {
        attribute: 'data-tdb-vip-form',
        ready: () => Boolean(window.TDBForms && window.TDBVIPForm),
      }),
      load('tdb-vip-content.js', { ready: () => Boolean(window.TDBVIPContent?.mount) }),
      load('tdb-vip-content.css', { type: 'style' }),
      load('tdb-vip-chrome.css', {
        type: 'style',
        attribute: 'data-tdb-vip-chrome-css',
        ready: () => cssReady('--tdb-vip-chrome-ready'),
      }),
    ])
      .then(async () => {
        if (!current() || !cssReady('--tdb-ui-ready')) return;
        // Its native preload is already in flight. Execute only after the real shell styles
        // are ready so the regular loader can safely adopt the controller in either order.
        await load('tdb-vip-drawer.js', {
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
})();
