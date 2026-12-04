/* Install this consumer's state CSS before its controls can run. */
(() => {
  if (document.querySelector('style[data-tdb-vip-shell-integration]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-tdb-vip-shell-integration', '');
  style.textContent =
    '#tdb-mobile-vip-cta{display:none!important}\n\n@media(max-width:767px){#tdb-vip-drawer.is-open{-webkit-overflow-scrolling:touch}}\nhtml.tdb-vip-desktop-open{overflow:hidden!important}';
  document.head.append(style);
})();

/* Shared vertical-panel motion. Bundled with each consumer; no loading gate. */
(() => {
  if (window.TDBPanelMotion?.bind) return;
  const rootProfile = window.TDBMotionProfile;
  function create(profile) {
    const easing =
      profile?.easing('panel', 'cubic-bezier(0.165,0.84,0.44,1)') ||
      'cubic-bezier(0.165,0.84,0.44,1)';
    const duration = (height = document.documentElement.clientHeight || innerHeight || 375) =>
      profile?.vertical(height) ??
      Math.round(Math.min(950, Math.max(400, 400 * Math.sqrt(height / 375))));
    return Object.freeze({
      version: '1.1.0',
      duration,
      easing,
      // Capture one clock for each native panel cycle, including close cleanup.
      bind(node, prefix) {
        let milliseconds;
        function prepare() {
          milliseconds = duration();
          node.style.setProperty(prefix + '-duration', milliseconds + 'ms');
          node.style.setProperty(prefix + '-ease', easing);
        }
        prepare();
        return Object.freeze({
          prepare,
          get cleanup() {
            return milliseconds + 50;
          },
        });
      },
    });
  }
  const families = new Map();
  const base = create(rootProfile);
  window.TDBPanelMotion = Object.freeze({
    ...base,
    forFamily(name) {
      if (!families.has(name))
        families.set(name, create(rootProfile?.forFamily?.(name) || rootProfile));
      return families.get(name);
    },
  });
})();

(() => {
  'use strict';

  const VERSION = '0.8.2';
  const mobileQuery = matchMedia('(max-width:767px)');
  const desktopQuery = matchMedia('(min-width:768px)');
  const drawer = document.getElementById('tdb-vip-drawer');
  if (!drawer || drawer.dataset.tdbVipUnifiedInit === 'true') return;

  const handle = drawer.querySelector('.tdb-vip-drawer-handle');
  const label = drawer.querySelector('.tdb-vip-drawer-label');
  const body = drawer.querySelector('.tdb-vip-drawer-body');
  if (!handle || !label || !body) return;
  // Keep native checkbox interaction with the mounted drawer. Its concealed
  // controls need no pointer or focus listeners before the shell is ready.
  if (drawer.dataset.tdbVipNative === '1') {
    function sync() {
      for (const input of drawer.querySelectorAll('input[type=checkbox]')) {
        const icon = input.closest('.w-checkbox')?.querySelector('.tdb-vip-checkbox');
        icon?.classList.toggle('is-vip-checked', input.checked);
        icon?.classList.toggle('is-vip-focused', document.activeElement === input);
      }
    }
    sync();
    window.addEventListener('pageshow', sync);
    for (const type of ['change', 'focusin', 'focusout', 'reset']) {
      drawer.addEventListener(type, (event) => {
        if (type === 'reset' || (type === 'focusout' && event.target.type === 'checkbox'))
          queueMicrotask(sync);
        else if (event.target.type === 'checkbox') sync();
      });
    }
  }
  const introduction = document.querySelector('[data-tdb-stepped-intro]');
  const originalVisibility = drawer.style.visibility;
  let introductionEnd = 0;
  const panelMotion = window.TDBPanelMotion.bind(drawer, '--tdb-vip-drawer');

  drawer.dataset.tdbVipUnifiedInit = 'true';
  drawer.dataset.tdbVipInit = 'true';
  drawer.dataset.tdbVipDesktopInit = 'true';
  [drawer, body].forEach((node) =>
    ['', '-touch', '-wheel', '-vertical'].forEach((suffix) =>
      node.setAttribute(`data-lenis-prevent${suffix}`, ''),
    ),
  );

  const html = document.documentElement;
  const ua = navigator.userAgent;
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const fieldSelector =
    'input:not([type=hidden],[type=checkbox],[type=radio],[type=submit],[type=button],[type=reset]),textarea,select';
  const isField = (node) => Boolean(node?.matches?.(fieldSelector));
  const activeField = () => {
    const field = document.activeElement;
    return isField(field) && drawer.contains(field) ? field : null;
  };
  const isVipHash = () => /^#vip/i.test(location.hash);
  const nestedConsentOpen = () =>
    window.CookieScript?.instance?.isOpen?.() ??
    Boolean(document.querySelector('#tdb-consent-root.is-consent-active'));
  const lenis = (method) => {
    try {
      window.lenis?.[method]?.();
    } catch (error) {}
  };
  const UP_THRESHOLD = 120;
  const DOWN_THRESHOLD = 140;

  handle.removeAttribute('href');
  handle.removeAttribute('data-vip-open');
  handle.setAttribute('role', 'button');
  handle.tabIndex = 0;
  handle.setAttribute('aria-expanded', 'false');

  let state = 0;
  let up = 0;
  let down = 0;
  let tick = 0;
  let near = 0;
  let timer = 0;
  const pageY = () => Math.max(scrollY, html.scrollTop, 0);
  let lastY = pageY();
  let routeY = lastY;
  let awayLocked = false;
  let openedFromNativeMenu = false;
  let keyboardMoving = false;
  let keyboardTimer = 0;
  let lastWidth = innerWidth;
  const readMode = () => (mobileQuery.matches ? 'mobile' : 'desktop');
  let lastMode = readMode();
  let releaseScroll = null;
  let opening = null;
  let pendingOpen = false;
  // Only a live drawer needs cancelable document input. Retain its nested
  // consent exception, and release the guard with the shared scroll lease.
  function guardScroll(event) {
    if (state === 2 && !nestedConsentOpen() && !drawer.contains(event.target))
      event.preventDefault();
  }
  function guardInput(active) {
    for (const type of ['wheel', 'touchmove']) {
      if (active) document.addEventListener(type, guardScroll, { passive: false, capture: true });
      else document.removeEventListener(type, guardScroll, true);
    }
  }

  const withinIntroduction = (y = pageY()) => Boolean(introduction && y < introductionEnd);
  function syncIntroVisibility() {
    if (!introduction) return;
    // Suppress automatic chrome throughout the intro, including the last
    // screen's exit. An explicit Join VIP action can still open the drawer.
    const visibility = withinIntroduction() && state < 2 ? 'hidden' : originalVisibility;
    if (drawer.style.visibility !== visibility) drawer.style.visibility = visibility;
  }
  function holdIntroduction(y) {
    if (!withinIntroduction(y) || state >= 2) {
      syncIntroVisibility();
      return false;
    }
    if (state === 1) {
      state = 0;
      render();
    } else syncIntroVisibility();
    up = down = 0;
    lastY = y;
    tick = 0;
    return true;
  }
  function measureIntroduction() {
    if (!introduction) return;
    introductionEnd = pageY() + introduction.getBoundingClientRect().bottom;
    holdIntroduction(pageY());
  }
  if (introduction) {
    measureIntroduction();
    addEventListener('load', measureIntroduction, { once: true });
    addEventListener('resize', measureIntroduction, { passive: true });
    if (typeof ResizeObserver === 'function')
      new ResizeObserver(measureIntroduction).observe(introduction);
  }

  function setViewportHeight() {
    drawer.style.setProperty('--tdb-vh', `${innerHeight}px`);
  }

  function visualTop() {
    const top =
      mobileQuery.matches && state === 2
        ? Math.max(0, Math.min(window.visualViewport?.offsetTop || 0, 72))
        : 0;
    drawer.style.setProperty('--tdb-vip-visual-top', `${top}px`);
  }

  function blurField() {
    activeField()?.blur();
  }

  function keyboardGrace(ms = isAndroid ? 1000 : 700) {
    keyboardMoving = true;
    clearTimeout(keyboardTimer);
    keyboardTimer = setTimeout(() => {
      keyboardMoving = false;
    }, ms);
  }

  function nativeMenuOpen() {
    const button = document.querySelector('.navbar10_menu-button,.w-nav-button');
    const menu = document.querySelector('.navbar10_menu,.w-nav-menu');
    if (button?.matches('.w--open,[aria-expanded=true]') || menu?.matches('.w--open')) return true;
    const overlay = document.querySelector('.w-nav-overlay');
    if (!overlay || overlay.getBoundingClientRect().height <= 20) return false;
    const styles = getComputedStyle(overlay);
    return styles.display !== 'none' && styles.visibility !== 'hidden';
  }

  function setAway(on) {
    if (!mobileQuery.matches) {
      awayLocked = false;
      openedFromNativeMenu = false;
      return;
    }
    awayLocked = on;
    if (!on) openedFromNativeMenu = false;
    html.classList.toggle('tdb-vip-menu-away', on && !openedFromNativeMenu && !nativeMenuOpen());
  }

  // Form wording, defaults and field states have one owner.
  function refresh() {
    window.TDBVIPForm?.refresh();
  }

  function render() {
    if (drawer.classList.contains('is-vip-opening')) return;
    syncIntroVisibility();
    drawer.classList.toggle('is-peeking', state === 1);
    drawer.classList.toggle('is-open', state === 2);
    drawer.classList.toggle('is-closing', state === 3);
    handle.setAttribute('aria-expanded', state === 2 ? 'true' : 'false');

    if (desktopQuery.matches) {
      html.classList.toggle('tdb-vip-desktop-open', state >= 2);
      html.classList.toggle('tdb-vip-menu-away', state >= 2);
    } else {
      html.classList.remove('tdb-vip-desktop-open');
      if (state >= 2) setAway(true);
    }
  }

  function reset() {
    pendingOpen = false;
    handle.removeAttribute('aria-busy');
    clearTimeout(timer);
    clearTimeout(keyboardTimer);
    state = up = down = 0;
    tick = 0;
    keyboardMoving = false;
    awayLocked = false;
    openedFromNativeMenu = false;
    releaseScroll?.();
    releaseScroll = null;
    guardInput(false);
    drawer.style.setProperty('--tdb-vip-visual-top', '0px');
    render();
    html.classList.remove('tdb-vip-menu-away');
    lastY = routeY = pageY();
    lenis('start');
    lenis('resize');
  }

  function closeDrawer() {
    pendingOpen = false;
    handle.removeAttribute('aria-busy');
    if (state === 2) {
      blurField();
      state = 3;
      render();
      timer = setTimeout(reset, panelMotion.cleanup);
    } else {
      reset();
    }
  }

  function peek() {
    if (state || near || withinIntroduction()) return;
    state = 1;
    render();
  }

  function openDrawer() {
    if (
      !drawer.hasAttribute('data-tdb-vip-lazy') ||
      drawer.hasAttribute('data-tdb-vip-content-ready')
    )
      return revealDrawer();
    pendingOpen = true;
    handle.setAttribute('aria-busy', 'true');
    if (opening) return opening;
    opening = window.TDBVIPDrawerLoader.prepareContent()
      .then(() => {
        if (pendingOpen) revealDrawer();
      })
      .catch(() => {
        if (pendingOpen) window.TDBVIPDrawerLoader.fallback();
      })
      .finally(() => {
        pendingOpen = false;
        opening = null;
        handle.removeAttribute('aria-busy');
      });
    return opening;
  }

  function revealDrawer() {
    pendingOpen = false;
    clearTimeout(timer);
    // Native display:none keeps these lazy images out of the initial fetch.
    // Release once, before measuring/opening; preserve artwork during closing.
    drawer.querySelector('.tdb-vip-barns')?.classList.remove('is-vip-artwork-pending');
    if (state < 2) panelMotion.prepare();
    lastY = pageY();
    state = 2;
    // The native mobile menu can still own a lock. Register this drawer as an
    // allowed scroller and keep its own lease until the closing motion settles.
    releaseScroll ||= window.TDBScrollLock?.acquire({ allow: () => [drawer] });
    guardInput(true);
    drawer.scrollTop = 0;

    const mobile = mobileQuery.matches;
    if (mobile) openedFromNativeMenu = nativeMenuOpen();
    render();
    if (mobile) visualTop();
    else lenis('stop');
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        refresh();
        if (mobile) {
          lenis('start');
          lenis('resize');
        } else drawer.scrollTop = 0;
      }),
    );
  }

  function restorePageY(y) {
    try {
      if (typeof window.lenis?.scrollTo === 'function')
        return window.lenis.scrollTo(y, { immediate: true, force: true });
    } catch {}
    scrollTo(0, y);
  }

  function routeVipHash() {
    if (!desktopQuery.matches || !isVipHash()) return false;
    const y = routeY;
    try {
      history.replaceState(history.state, '', location.pathname + location.search);
    } catch (error) {}
    restorePageY(y);
    lastY = y;
    openDrawer();
    return true;
  }

  function scrollCheck(mobile) {
    if (!mobile && state >= 2) {
      tick = 0;
      return;
    }
    const y = pageY();
    if (holdIntroduction(y) || holdPendingOpen(y)) return;
    const delta = y - lastY;
    if (delta > 0) {
      up = 0;
      down += delta;
      if (down > DOWN_THRESHOLD && state === 1) reset();
    } else if (delta < 0) {
      down = 0;
      up -= delta;
      if (mobile && awayLocked && up > 40 && state === 0) setAway(false);
      if (up > UP_THRESHOLD && y > innerHeight * 0.5 && state === 0 && !near) peek();
    }
    if (y <= innerHeight * 0.5 && (mobile || state !== 0)) reset();
    if (mobile && y <= 40 && awayLocked) setAway(false);
    if (near && (mobile ? state < 2 : state !== 0)) reset();
    lastY = y;
    tick = 0;
  }

  function holdPendingOpen(y) {
    if (!pendingOpen) return false;
    // A tap owns the next reveal while content prepares. Residual scrolling
    // must not dismiss the peek and discard that tap; explicit close still cancels.
    lastY = y;
    up = down = tick = 0;
    return true;
  }

  drawer.addEventListener('transitionend', (event) => {
    if (event.target === drawer && event.propertyName === 'transform' && state === 3) reset();
  });

  addEventListener(
    'scroll',
    () => {
      if (desktopQuery.matches) {
        if (!isVipHash() && state < 2) routeY = pageY();
        if (state === 2 || tick) return;
        tick = 1;
        requestAnimationFrame(() => scrollCheck(false));
        return;
      }

      if (!mobileQuery.matches) return;
      if (state === 2) {
        if (!activeField() && !keyboardMoving) scrollTo(0, lastY);
        return;
      }
      if (tick) return;
      tick = 1;
      requestAnimationFrame(() => scrollCheck(true));
    },
    { passive: true },
  );

  addEventListener(
    'resize',
    () => {
      if (mobileQuery.matches && innerWidth !== lastWidth) {
        lastWidth = innerWidth;
        setViewportHeight();
      }
      visualTop();
    },
    { passive: true },
  );

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', visualTop, { passive: true });
    window.visualViewport.addEventListener('scroll', visualTop, { passive: true });
  }

  for (const type of ['mousedown', 'touchstart', 'click', 'touchmove', 'wheel']) {
    body.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
  }

  drawer.addEventListener(
    'focusin',
    (event) => {
      if (!mobileQuery.matches || !isField(event.target)) return;
      visualTop();
      keyboardGrace(isAndroid ? 1100 : 650);
      if (state !== 2 || isIOS) return;
      setTimeout(
        () => {
          visualTop();
          if (event.target && drawer.contains(event.target)) {
            const offset =
              event.target.getBoundingClientRect().top - drawer.getBoundingClientRect().top;
            drawer.scrollTo({
              top: Math.max(0, drawer.scrollTop + offset - 120),
              behavior: 'smooth',
            });
          }
        },
        isAndroid ? 250 : 150,
      );
    },
    true,
  );

  drawer.addEventListener(
    'focusout',
    (event) => {
      if (mobileQuery.matches && isField(event.target)) keyboardGrace();
    },
    true,
  );

  document.addEventListener(
    'touchstart',
    (event) => {
      if (!mobileQuery.matches || state !== 2 || !activeField()) return;
      const keep = event.target.closest?.(
        `${fieldSelector},input[type="checkbox"],input[type="radio"],label,.w-checkbox,.w-checkbox-input,.w-form-label,button,a,[role="button"]`,
      );
      if (keep) return;
      blurField();
      keyboardGrace();
    },
    { passive: true, capture: true },
  );

  document.addEventListener(
    'click',
    (event) => {
      const stop = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (
        mobileQuery.matches &&
        state === 2 &&
        !nestedConsentOpen() &&
        !drawer.contains(event.target)
      ) {
        blurField();
        keyboardGrace();
        stop();
        closeDrawer();
      }
      const link = event.target.closest?.('a[href*="#vip" i]');
      if (link && !drawer.contains(link)) {
        stop();
        if (desktopQuery.matches) routeY = pageY();
        openDrawer();
      } else if (handle.contains(event.target)) {
        stop();
        state === 2 ? closeDrawer() : openDrawer();
      }
    },
    true,
  );

  handle.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    state === 2 ? closeDrawer() : openDrawer();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (state === 2 || opening) && !nestedConsentOpen()) closeDrawer();
  });

  addEventListener('hashchange', routeVipHash);

  const vipSection = [...document.querySelectorAll('#VIP-inline, #VIP')].find(
    (node) => !drawer.contains(node),
  );
  if (vipSection && 'IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near && !pendingOpen && state === 1) reset();
      },
      { rootMargin: '120px 0px' },
    ).observe(vipSection);
  }

  function syncMode() {
    const mode = readMode();
    if (mode !== lastMode) reset();
    lastMode = mode;

    if (mobileQuery.matches) {
      setViewportHeight();
      html.classList.remove('tdb-vip-desktop-open');
    } else {
      html.classList.remove('tdb-vip-menu-away');
      lastY = routeY = pageY();
    }

    drawer.classList.add('is-ready');
    refresh();
    if (desktopQuery.matches) requestAnimationFrame(routeVipHash);
  }

  for (const query of [mobileQuery, desktopQuery]) {
    if (query.addEventListener) query.addEventListener('change', syncMode);
    else query.addListener?.(syncMode);
  }

  syncMode();

  // The homepage loader tracks direction while this runtime downloads. Preserve
  // that gesture without opening over the native VIP form or above the threshold.
  function resumeScroll(seed) {
    if (!seed || state !== 0) return;
    lastY = routeY = pageY();
    up = Math.max(0, Number(seed.up) || 0);
    down = Math.max(0, Number(seed.down) || 0);
    if (vipSection) {
      const rect = vipSection.getBoundingClientRect();
      near = rect.bottom >= -120 && rect.top <= innerHeight + 120;
    }
    if (seed.peek && lastY > innerHeight * 0.5 && !near) peek();
  }

  const api = Object.freeze({
    version: VERSION,
    resumeScroll,
    refresh,
    open: openDrawer,
    close: closeDrawer,
    reset,
    routeVipHash,
    status: () => ({
      state,
      mode: readMode(),
    }),
  });

  window.TDBVIPDrawer = api;
  window.TDBVIPDrawerDesktop = api;
})();
