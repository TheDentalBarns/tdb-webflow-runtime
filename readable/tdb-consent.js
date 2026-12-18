/* TDBScrollLock v1.0.4. Shared, independently releasable scroll-lock owners.
 * No body positioning or scroll reset: keep the document and navbar geometry.
 * Touch/wheel containment allows nested scrollers and prevents edge chaining.
 */
(() => {
  'use strict';
  if (window.TDBScrollLock) return;
  const owners = new Map();
  const html = document.documentElement;
  let previousLenis,
    touch = null;
  function roots() {
    return [...owners.values()]
      .flatMap((options) =>
        typeof options.allow === 'function' ? options.allow() : options.allow || [],
      )
      .filter(Boolean);
  }
  function canScroll(target, dx, dy) {
    const allowed = roots();
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const delta = horizontal ? dx : dy;
    if (!delta) return true;
    let node = target instanceof Element ? target : target?.parentElement;
    for (
      ;
      node && allowed.some((root) => root === node || root.contains(node));
      node = node.parentElement
    ) {
      const css = getComputedStyle(node);
      if (!/(auto|scroll|overlay)/.test(horizontal ? css.overflowX : css.overflowY)) continue;
      const position = horizontal ? node.scrollLeft : node.scrollTop;
      const extent = horizontal
        ? node.scrollWidth - node.clientWidth
        : node.scrollHeight - node.clientHeight;
      if (extent > 1 && (delta < 0 ? position > 0 : position < extent - 1)) return true;
    }
    return false;
  }
  function wheel(event) {
    if (!event.ctrlKey && !canScroll(event.target, event.deltaX, event.deltaY))
      event.preventDefault();
  }
  function start(event) {
    touch =
      event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null;
  }
  function move(event) {
    if (!touch || event.touches.length !== 1) return;
    const point = event.touches[0];
    const dx = touch[0] - point.clientX,
      dy = touch[1] - point.clientY;
    touch = [point.clientX, point.clientY];
    if (!canScroll(event.target, dx, dy)) event.preventDefault();
  }
  function lock() {
    // Measure the unlocked page before lock writes.
    const gap = Math.max(0, innerWidth - html.clientWidth);
    const padding = parseFloat(getComputedStyle(document.body).paddingRight) || 0;
    if (!document.querySelector('style[data-tdb-scroll-lock-css]')) {
      const style = document.createElement('style');
      style.setAttribute('data-tdb-scroll-lock-css', '');
      style.textContent =
        'html.tdb-scroll-locked{overflow:hidden !important;overscroll-behavior:none}html.tdb-scroll-locked body{padding-right:var(--tdb-scroll-lock-padding) !important}';
      document.head.append(style);
    }
    previousLenis = document.body.getAttribute('data-lenis-prevent');
    html.style.setProperty('--tdb-scroll-lock-padding', `${padding + gap}px`);
    document.body.setAttribute('data-lenis-prevent', '');
    html.classList.add('tdb-scroll-locked');
    document.addEventListener('wheel', wheel, { capture: true, passive: false });
    document.addEventListener('touchstart', start, { capture: true, passive: true });
    document.addEventListener('touchmove', move, { capture: true, passive: false });
  }
  function unlock() {
    html.classList.remove('tdb-scroll-locked');
    html.style.removeProperty('--tdb-scroll-lock-padding');
    if (document.body.getAttribute('data-lenis-prevent') === '') {
      if (previousLenis === null) document.body.removeAttribute('data-lenis-prevent');
      else document.body.setAttribute('data-lenis-prevent', previousLenis);
    }
    document.removeEventListener('wheel', wheel, true);
    document.removeEventListener('touchstart', start, true);
    document.removeEventListener('touchmove', move, true);
    touch = null;
  }
  function acquire(options = {}) {
    const token = {};
    if (!owners.size) lock();
    owners.set(token, options);
    return () => {
      if (owners.delete(token) && !owners.size) unlock();
    };
  }
  window.TDBScrollLock = Object.freeze({
    version: '1.0.4',
    acquire,
    get active() {
      return owners.size > 0;
    },
  });
})();

/* The early desktop scroll and campaign-asset gates need only a validated action.
 * The native consent owner interprets category preferences when it starts. */
(() => {
  'use strict';
  if (window.TDBConsentCookie) return;
  const raw = () => document.cookie.match(/(?:^|;\s*)CookieScriptConsent=([^;]*)/)?.[1];
  function read() {
    let data;
    try {
      const cookie = raw();
      if (cookie) {
        try {
          data = JSON.parse(cookie);
        } catch {
          data = JSON.parse(decodeURIComponent(cookie));
        }
      }
    } catch {
      /* Storage is optional. Invalid or inaccessible values stay undecided. */
    }
    return data || {};
  }
  function action(record = read()) {
    const choice = record.action ?? record.a;
    return choice === 'acceptall'
      ? 'accept'
      : ['accept', 'reject'].includes(choice)
        ? choice
        : undefined;
  }
  window.TDBConsentCookie = Object.freeze({ read, raw, action });
})();

/* Native TDB consent v4.0.12. Browser helper CSS is delivered by early tdb-ui.css. */
(() => {
  'use strict';
  const script = (window.CookieScript ||= function CookieScript() {});
  if (script.instance?.__tdbNative) return;
  const VERSION = '4.0.12',
    COOKIE_NAME = 'CookieScriptConsent',
    COOKIE_DAYS = 30,
    ALL_CATEGORIES = ['performance', 'strict', 'targeting', 'functionality'],
    STRICT_ONLY = ['strict'],
    ROOT_ID = 'tdb-consent-root',
    motionTime = (ms) => window.TDBMotionProfile?.time(ms) ?? ms,
    TEXT_OPEN_DELAY_MS = motionTime(70),
    TEXT_CLOSE_MS = motionTime(420),
    CLOSE_TOTAL_MS = TEXT_CLOSE_MS + 50;
  let open = false,
    closing = false,
    lastFocus = null,
    openFrame = 0,
    textOpenTimer = 0,
    closeTimer = 0,
    releaseLock = null,
    refs = null,
    visitDecision = null;
  const focus = (element) => element?.focus({ preventScroll: true });
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cookie = window.TDBConsentCookie,
    byId = (id) => document.getElementById(id);
  // A cold VIP shortcut can beat the deferred attribution module. Supply only
  // this page's campaign labels for the synchronous Webflow serialization.
  function includeJoinCampaign(event) {
    const form = event.target;
    if (
      window.TDBAttribution ||
      event.defaultPrevented ||
      !(form instanceof HTMLFormElement) ||
      !form.matches(
        'form[ms-code-submit-form]:is(#vip-drawer-form,#vip-inline-form,#email-form[data-tdb-vip-form])',
      ) ||
      form.getAttribute('action') ||
      form.matches(':invalid') ||
      readDecision().action !== 'reject'
    )
      return;
    const params = new URLSearchParams(location.search);
    const fields = [];
    for (const key of ['source', 'medium', 'campaign', 'id', 'content', 'term']) {
      const value = params.get('utm_' + key)?.trim();
      if (!value) continue;
      for (const prefix of ['tdb_utm_', 'tdb_last_utm_']) {
        const name = prefix + key;
        if (form.elements.namedItem(name)) continue;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        fields.push(input);
      }
    }
    if (!fields.length) return;
    form.append(...fields);
    setTimeout(() => {
      if (!form.dataset.tdbAttributionBound) fields.forEach((field) => field.remove());
    }, 0);
  }
  function savedDecision() {
    const record = cookie.read(),
      action = cookie.action(record);
    let selected = record.categories ?? record.c;
    if (typeof selected === 'string') {
      try {
        selected = JSON.parse(selected);
      } catch {
        selected = selected.split(',');
      }
    }
    const values = new Set(Array.isArray(selected) ? selected.map(String).filter(Boolean) : []);
    const saved = {
      action,
      categories:
        action === 'accept' && !values.size ? ALL_CATEGORIES.slice() : [...values.add('strict')],
    };
    if (record.key) saved.key = record.key;
    return saved;
  }
  window.TDBConsentDecision = Object.freeze({
    read: savedDecision,
    raw: cookie.raw,
  });
  function readDecision() {
    if (!visitDecision) return savedDecision();
    return { ...visitDecision, categories: [...visitDecision.categories] };
  }
  function writeDecision(action, categories) {
    // An explicit choice applies to this visit even when a webview silently
    // drops cookie writes. It also takes precedence over an older saved choice
    // if storage becomes unavailable when someone withdraws permission.
    // readDecision exposes a copy of the categories selected for this visit.
    visitDecision = { action, categories };
    const value = encodeURIComponent(
        JSON.stringify({
          action: action,
          categories: categories.filter((category) => category !== 'strict'),
          consenttime: Math.floor(Date.now() / 1e3),
        }),
      ),
      expires = new Date(Date.now() + COOKIE_DAYS * 864e5).toUTCString(),
      secure = location.protocol === 'https:' ? '; Secure' : '';
    try {
      document.cookie = `${COOKIE_NAME}=${value}; Expires=${expires}; Path=/; SameSite=Lax${secure}`;
      // An exact readback confirms persistence without parsing
      // the just-written preference again on the first trusted tap.
      if (cookie.raw() === value) visitDecision = null;
    } catch {
      // Persistence is optional; the in-memory decision and close events are not.
    }
  }
  function dispatch(name, detail) {
    document.dispatchEvent(
      new CustomEvent('CookieScript' + name, {
        bubbles: true,
        cancelable: true,
        detail: detail,
      }),
    );
  }
  function pushConsentUpdate(categories) {
    (window.dataLayer ||= []).push({
      event: `${COOKIE_NAME}Updated[${categories.join(',')}]`,
    });
  }
  function dispatchState() {
    dispatch('CurrentState', readDecision());
  }
  function finishAnimations(element) {
    element.getAnimations().forEach((animation) => animation.finish());
  }
  function cancelOpenFrames() {
    clearTimeout(textOpenTimer);
    cancelAnimationFrame(openFrame);
  }
  function resetTextState() {
    refs.motion.getAnimations().forEach((animation) => animation.cancel());
    refs.motion.classList.remove('is-consent-text-open');
  }
  function animateTextOut() {
    const { motion } = refs,
      computed = getComputedStyle(motion),
      opacity = computed.opacity || '1',
      transform = computed.transform || 'none',
      easing = 'cubic-bezier(0,0,.2,1)';
    resetTextState();
    motion.animate(
      {
        opacity: [opacity, 0.5, 0.15, 0, 0],
        transform: [transform, ...[0.2, 0.45, 0.75, 0.95].map((y) => `translate3d(0,${y}rem,0)`)],
        offset: [0, 0.2, 0.42, 0.68, 1],
      },
      {
        duration: TEXT_CLOSE_MS,
        easing: window.TDBMotionProfile?.easing('fade', easing) || easing,
        fill: 'forwards',
      },
    );
  }
  const inInline = (target) => target?.closest?.('#VIP-inline');
  function isEditable(target) {
    return (
      target?.isContentEditable ||
      target?.closest?.('input,textarea,select,[contenteditable="true"],[contenteditable=""]')
    );
  }
  function blockScrollKeys(event) {
    if (api.vipIntent) {
      const { key, target, type } = event,
        drawer = refs.drawer,
        handle = drawer?.firstElementChild;
      const inside = drawer?.contains(target);
      if (key === 'Tab' || (type === 'focusin' && !inside && !inInline(target))) focus(handle);
      else if (
        key === 'Escape' ||
        (type === 'focusin' && !inside) ||
        (handle?.contains(target) && (type === 'click' || key === ' ' || key === 'Enter'))
      )
        api.vipIntent(false);
      else if (key || inside) return;
      // A second touch can hit the hero while the two panels are crossing.
      // Suppress pointer focus and activation until the real modal owns input.
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!open) return;
    if (event.metaKey || event.ctrlKey || event.altKey || isEditable(event.target)) return;
    if (event.key === ' ' && event.target.closest?.('button,a,[role="button"],input')) return;
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key))
      event.preventDefault();
  }
  function mount() {
    if (refs) return refs;
    const root = byId(ROOT_ID);
    if (!root) return;
    const part = (name) => root.querySelector('.tdb-consent-' + name);
    const dialog = byId('tdb-consent-dialog'),
      motion = part('motion'),
      accept = byId('cookiescript_accept'),
      reject = byId('cookiescript_reject');
    const backdrop = part('backdrop'),
      surface = part('surface'),
      scroll = part('scroll');
    if (!dialog || !motion || !accept || !reject || !backdrop || !surface || !scroll) return null;
    const join = dialog.querySelector(
      'body[data-tdb-vip-campaign] button[data-tdb-consent-join-vip]',
    );
    refs = { root, dialog, motion, backdrop, surface, scroll, join };
    // Both Webflow consent components author native buttons. Keyboard and touch
    // dispatch the same click, including for the campaign-only third button.
    accept.addEventListener('click', api.acceptAllAction);
    reject.addEventListener('click', api.rejectAllAction);
    if (join) {
      for (const type of ['pointerdown', 'click', 'focusin'])
        window.addEventListener(type, blockScrollKeys, true);
      window.addEventListener('pagehide', () => api.vipIntent?.(false));
      join.addEventListener('click', () => {
        if (!open || closing || !join.isConnected || api.vipIntent) return;
        const drawer = (refs.drawer = byId('tdb-vip-drawer'));
        const classes = drawer?.classList;
        const hero = byId('vip-join')?.firstElementChild;
        const control = drawer?.firstElementChild || hero;

        const base = window.TDBRelease?.base;
        const hints = drawer && base && !window.TDBRuntime ? join.querySelectorAll('link') : [];
        // Transfer the existing lease while the empty shell is moving.
        const release = releaseLock;
        releaseLock = null;
        // Neither the native shell nor the decision waits on the feature runtime.
        const timer = setTimeout(finish, 2500);
        function finish(reveal) {
          if (api.vipIntent !== finish) return;
          delete api.vipIntent;
          clearTimeout(timer);
          for (const hint of hints) hint.remove();
          const cancelled = open || inInline(document.activeElement);
          classes?.remove('is-vip-opening');
          if (!reveal || cancelled) {
            classes?.remove('is-open');
            drawer?.toggleAttribute('inert', !classes.contains('is-peeking'));
          }

          control?.removeAttribute('aria-busy');
          if (reveal && !cancelled) reveal(hero);
          release?.();
          if (!reveal && !cancelled) {
            const field = reveal === false ? hero : byId('vip-inline-name');
            focus(field);
            if (reveal !== false) field?.scrollIntoView({ block: 'center', behavior: 'instant' });
          }
        }
        api.vipIntent = finish;
        if (hero) lastFocus = hero;

        drawer?.removeAttribute('inert');
        drawer?.removeAttribute('aria-hidden');
        classes?.add('is-ready', 'is-vip-opening', 'is-open');
        if (drawer && reducedMotion()) finishAnimations(drawer);
        control?.setAttribute('aria-busy', 'true');
        choose(false, true);
        document.addEventListener('submit', includeJoinCampaign, true);
        // The native component opts in. The release always supplies the executable URL.
        // Warm the five ordinary dependencies in parallel on this same gesture.
        for (const hint of hints) {
          hint.href = base + hint.dataset.file;
          hint.rel = 'preload';
        }
        if (hints.length && join.value)
          window.TDBModules?.load(base + encodeURIComponent(join.value)).catch(() => {});
        focus(control);
        window.TDBRuntime?.joinVIP?.();
      });
    }
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const last = join?.isConnected ? join : reject,
        focus = document.activeElement;
      if (event.shiftKey && (focus === accept || focus === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && focus === last) {
        event.preventDefault();
        accept.focus();
      }
    });
    document.addEventListener('keydown', blockScrollKeys, true);
    return refs;
  }
  function chrome(visible) {
    refs.surface.classList.toggle('is-consent-surface-open', visible);
    refs.scroll.classList.toggle('is-consent-content-open', visible);
    refs.backdrop.classList.toggle('is-consent-open', visible);
  }
  function expose(root, visible) {
    root.inert = !visible;
    root.setAttribute('aria-hidden', String(!visible));
  }
  function show(immediate) {
    const instant = immediate === true;
    const found = mount();
    if (!found) return;
    api.vipIntent?.(false);
    if (found.join && readDecision().action) found.join.remove();
    const { root, dialog, surface, backdrop, motion, scroll } = found;
    if (open && !closing && surface.classList.contains('is-consent-surface-open')) return;
    clearTimeout(closeTimer);
    cancelOpenFrames();
    // The shared lock reads page geometry; acquire before any banner writes.
    releaseLock ||= window.TDBScrollLock.acquire({ allow: [scroll] });
    if (closeTimer) resetTextState();
    root.style.zIndex = '';
    if (!open) lastFocus = document.activeElement;
    open = true;
    closing = false;
    expose(root, true);
    root.classList.add('is-consent-active');
    dialog.style.removeProperty('pointer-events');
    chrome(false);
    function reveal() {
      if (!open || closing) return;
      chrome(true);
      focus(dialog);
      const text = () => motion.classList.add('is-consent-text-open');
      if (instant) text();
      else textOpenTimer = setTimeout(text, TEXT_OPEN_DELAY_MS);
    }
    if (instant) {
      reveal();
      // Finish the four native opening transitions before the first paint.
      // The shared sheet no longer needs a generated CSS override.
      [backdrop, surface, scroll, motion].forEach(finishAnimations);
    } else
      openFrame = requestAnimationFrame(() => {
        openFrame = requestAnimationFrame(reveal);
      });
  }
  function releaseConsent(afterClose) {
    const { root } = refs;
    if (lastFocus?.isConnected) focus(lastFocus);
    expose(root, false);
    releaseLock?.();
    releaseLock = null;
    open = false;
    closing = false;
    afterClose();
    // hide() has no CookieScriptClose event in the compatibility contract.
    // Still settle a pending video request when settings were simply closed.
    window.TDBConsent?.settle?.();
  }
  function hide(afterClose, handoff = false) {
    const found = mount();
    if (!found) return afterClose();
    const { root } = found;
    if (closing) return;
    cancelOpenFrames();
    clearTimeout(closeTimer);
    function finish() {
      resetTextState();
      root.classList.remove('is-consent-active');
      root.style.zIndex = '';
      if (!handoff) releaseConsent(afterClose);
    }
    if (root.classList.contains('is-consent-active') && !(handoff && reducedMotion())) {
      closing = true;
      // Move only the departing, noninteractive consent below the real drawer.
      if (handoff) root.style.zIndex = '2147482999';
      animateTextOut();
      refs.dialog.style.pointerEvents = 'none';
      chrome(false);
      closeTimer = setTimeout(finish, CLOSE_TOTAL_MS);
    } else {
      chrome(false);
      finish();
    }
    if (handoff) releaseConsent(afterClose);
  }
  function choose(all, immediate, selection) {
    if (closing) return;
    const categories = selection || (all ? ALL_CATEGORIES : STRICT_ONLY);
    writeDecision(all || selection ? 'accept' : 'reject', categories);
    hide(() => {
      if (all) api.onAcceptAll();
      else if (selection) api.onAccept();
      else api.onReject();
      dispatch(all ? 'AcceptAll' : selection ? 'Accept' : 'Reject');
      dispatchState();
      categories.forEach((category) => dispatch(`Category-${category}`));
      pushConsentUpdate(categories);
    }, immediate);
  }
  const api = {
    __tdbLite: true,
    __tdbNative: true,
    version: VERSION,
    onAcceptAll() {},
    onAccept() {},
    onReject() {},
    onClose() {},
    dispatchEventNames: [],
    currentState: readDecision,
    // Remain the top dialog until the existing closing motion has finished.
    isOpen: () => open,
    categories: () => ALL_CATEGORIES.slice(),
    expireDays: () => COOKIE_DAYS,
    hash: () => `tdb-cookie-consent-lite-${VERSION}`,
    show: show,
    showDetails: show,
    hide: () => hide(() => api.onClose()),
    acceptAllAction: () => choose(true),
    rejectAllAction: () => choose(false),
    acceptAction(categories) {
      const chosen = ALL_CATEGORIES.filter(
        (c) => c === 'strict' || (Array.isArray(categories) && categories.includes(c)),
      );
      choose(
        chosen.length === ALL_CATEGORIES.length,
        false,
        chosen.length > 1 && chosen.length < ALL_CATEGORIES.length ? chosen : undefined,
      );
    },
    applyCurrentCookiesState: dispatchState,
    forceDispatchCSLoadEvent() {
      dispatch('Loaded');
    },
    getCookieValueForQueryArg() {
      try {
        const raw = cookie.raw();
        return raw == null ? '' : `${COOKIE_NAME}=${encodeURIComponent(raw)}`;
      } catch {
        return '';
      }
    },
  };
  script.instance = api;
  script.init = () => api;
  script.autoDisable = script.autoDisableStop = () => {};
  function boot() {
    const state = readDecision();
    if (!state.action) show(true);
    else if (!open) {
      // Saved choices need state/events now; bind controls only on show().
      const root = byId(ROOT_ID);
      if (root) root.inert = true;
    }
    dispatch('Loaded');
    dispatch('CurrentState', state);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', boot, {
      once: true,
    });
  else boot();
})();

/* TDB shared dependency registry v2.0.0. One release root and one flight per asset. */
(() => {
  'use strict';
  if (window.TDBModules) return;
  const flights = new Map();
  const registry = document.currentScript;
  const failedNodes = new WeakSet();
  const owner = registry?.src
    ? registry
    : document.querySelector('script[data-tdb-reviews-loader][src]') ||
      document.querySelector('script[data-tdb-logo-marquee-loader][src]');
  const releaseRoot =
    window.TDBRelease?.base || (owner?.src ? new URL('./', owner.src).href : null);
  function resolve(url) {
    const requested = new URL(url, location.href);
    const firstParty =
      requested.origin === 'https://cdn.jsdelivr.net' &&
      requested.pathname.match(
        /^\/gh\/TheDentalBarns\/tdb-webflow-(?:runtime|attribution)@[^/]+\/dist\/([^/]+)$/,
      );
    return releaseRoot && firstParty ? new URL(firstParty[1], releaseRoot).href : requested.href;
  }
  function dependencyError(code, message) {
    return Object.assign(new Error(message), { code });
  }
  // A timeout does not cancel script execution. Keep the original transport until
  // it settles; only an explicit network error permits another execution attempt.
  function load(url, { attribute, ready, type = 'script', timeout = 20000 } = {}) {
    if (!['script', 'module', 'style'].includes(type))
      return Promise.reject(Error('Unknown dependency type: ' + type));
    const src = resolve(url),
      key = type + ':' + src;
    if (/\/tdb-swiper-8\.4\.7\.min\.js$/.test(src) && ready) {
      const engineReady = ready;
      ready = () =>
        engineReady() &&
        (registry?.src
          ? typeof window.TDBSwiper?.create === 'function'
          : Boolean(window.TDBSwiper));
    }
    try {
      if (ready?.()) return Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
    const previous = flights.get(key);
    if (previous) {
      if (ready && previous.complete) {
        // The tag loaded earlier, but this caller's required export is absent.
        // Do not turn a fulfilled transport promise into false readiness.
        return Promise.reject(
          dependencyError('TDB_EXPORT', 'Dependency loaded without expected export: ' + src),
        );
      }
      if (ready) previous.checks.add(ready);
      return previous.promise;
    }
    const style = type === 'style';
    const candidates = style
      ? [...document.querySelectorAll('link[rel="stylesheet"]')]
      : [...document.scripts];
    const address = (node) => (style ? node.href : node.src);
    let node =
      candidates.find((n) => !failedNodes.has(n) && address(n) === src) ||
      (attribute && document.querySelector(`${style ? 'link' : 'script'}[${attribute}]`));
    if (node && failedNodes.has(node)) node = null;
    if (node && address(node) !== src)
      return Promise.reject(Error('Conflicting dependency URL: ' + attribute));
    if (node && !style && (node.type === 'module') !== (type === 'module'))
      return Promise.reject(Error('Conflicting dependency type: ' + src));
    const fresh = !node;
    node ||= document.createElement(style ? 'link' : 'script');
    let fulfill,
      reject,
      timer,
      readyFrame = null,
      recheckedStyle = false,
      settled = false,
      timedOut = false;
    const promise = new Promise((a, b) => {
      fulfill = a;
      reject = b;
    });
    const entry = { promise, checks: new Set(ready ? [ready] : []), complete: false };
    flights.set(key, entry);
    function cleanup() {
      clearTimeout(timer);
      if (readyFrame !== null) cancelAnimationFrame(readyFrame);
      node.removeEventListener('load', done);
      node.removeEventListener('error', fail);
    }
    function invalidate() {
      failedNodes.add(node);
      if (fresh) node.remove();
      if (flights.get(key) === entry) flights.delete(key);
    }
    function fail(error) {
      if (settled) return;
      settled = true;
      cleanup();
      invalidate();
      reject(dependencyError('TDB_NETWORK', 'Dependency unavailable: ' + src));
    }
    function done() {
      if (settled || readyFrame !== null) return;
      try {
        for (const check of entry.checks)
          if (!check())
            throw dependencyError(
              'TDB_EXPORT',
              'Dependency loaded without expected export: ' + src,
            );
      } catch (error) {
        // Match the feature CSS gate: WebKit may expose a loaded stylesheet's
        // computed readiness flag only after the next style application frame.
        if (style && !recheckedStyle) {
          recheckedStyle = true;
          readyFrame = requestAnimationFrame(() => {
            readyFrame = null;
            done();
          });
          return;
        }
        settled = true;
        cleanup();
        entry.checks.clear();
        // The code already ran. Retain a terminal failure, not a retryable URL.
        const failure = dependencyError(
          'TDB_EXPORT',
          'Dependency loaded without expected export: ' + src,
        );
        entry.promise = Promise.reject(failure);
        entry.promise.catch(() => {});
        reject(failure);
        return;
      }
      settled = true;
      cleanup();
      entry.checks.clear();
      entry.complete = true;
      node.dataset.tdbLoaded = 'true';
      if (timedOut) entry.promise = Promise.resolve();
      fulfill();
    }
    // Keep rejected shared flights handled even when an abandoned consumer stops
    // listening; each consumer still receives the original rejected promise.
    promise.catch(() => {});
    if (node.dataset.tdbLoaded === 'true' || (style && node.sheet)) {
      done();
      return promise;
    }
    node.addEventListener('load', done, { once: true });
    node.addEventListener('error', fail, { once: true });
    timer = setTimeout(
      () => {
        timedOut = true;
        // Keep the listeners to adopt a late successful load or release an
        // explicit late network failure. Callers still receive the timeout now.
        reject(dependencyError('TDB_TIMEOUT', 'Dependency timed out: ' + src));
      },
      Number.isFinite(timeout) && timeout > 0 ? timeout : 20000,
    );
    if (fresh) {
      if (style) {
        node.rel = 'stylesheet';
        node.href = src;
      } else {
        node.src = src;
        node.async = true;
        if (type === 'module') node.type = 'module';
      }
      if (attribute) node.setAttribute(attribute, 'true');
      document.head.append(node);
    }
    return promise;
  }
  function loadWithRecovery(url, options = {}) {
    return load(url, options).catch((error) => {
      if (error.code !== 'TDB_NETWORK') throw error;
      return new Promise((resolve) => setTimeout(resolve, 250)).then(() => load(url, options));
    });
  }
  const busy = new WeakMap();
  async function withBusy(trigger, action, { signal, loading = true, onStart, onError } = {}) {
    if (signal?.aborted || trigger.getAttribute('aria-busy') === 'true') return;
    const token = {};
    busy.set(trigger, token);
    trigger.setAttribute('aria-busy', 'true');
    if (loading) trigger.setAttribute('data-tdb-loading', 'true');
    const clear = () => {
      if (busy.get(trigger) !== token) return;
      busy.delete(trigger);
      trigger.removeAttribute('aria-busy');
      if (loading) trigger.removeAttribute('data-tdb-loading');
    };
    signal?.addEventListener('abort', clear, { once: true });
    try {
      onStart?.();
      return await action();
    } catch (error) {
      if (!signal?.aborted && error.name !== 'AbortError') {
        if (onError) onError(error);
        else throw error;
      }
    } finally {
      signal?.removeEventListener('abort', clear);
      clear();
    }
  }
  window.TDBModules = Object.freeze({
    version: '2.0.0',
    load,
    loadWithRecovery,
    resolve,
    withBusy,
  });
})();

(() => {
  'use strict';

  const VERSION = '0.7.2';
  const base = new URL('./', document.currentScript.src);
  const GA_MEASUREMENT_ID = 'G-GCWCSWR50M';
  const META_PIXEL_ID = '1326762815429148';
  const INTELLIMIZE_SRC = 'https://cdn.intellimize.co/snippet/117204709.js';

  if (window.__tdbConsentBooted) return;
  window.__tdbConsentBooted = true;

  let pendingShowSettings = false,
    gatesReady = false;
  const subscribers = new Set();
  let decisionKey = '',
    videoPresent = false,
    pendingVideo = null;
  const videoSelector =
    '[data-vimeo-hero-shell],[data-vimeo-ambient-init],[data-vimeo-content-init]';
  const quoteSelector = '[data-tdb-team-quotes][data-tdb-team-cms]';
  let quotePresent = false;
  const pendingQuotes = new Map();
  // The journey planner is available after either cookie choice, including
  // essential-only. Before a decision, its reserved space opens the banner.
  const mapGates = new Map();
  const mapGateAttributes = {
    role: 'button',
    tabindex: '0',
    'aria-label': 'Choose cookie preferences to use the interactive map',
    'aria-haspopup': 'dialog',
  };
  function syncMapGates() {
    const blocked = !allows();
    for (const [canvas, original] of mapGates) {
      if (blocked) {
        for (const [name, value] of Object.entries(mapGateAttributes))
          canvas.setAttribute(name, value);
      } else if (canvas.getAttribute('aria-haspopup') === 'dialog') {
        for (const [name, value] of original)
          if (value === null) canvas.removeAttribute(name);
          else canvas.setAttribute(name, value);
      }
    }
  }
  function mapConsentIntent(event) {
    if (allows()) return;
    const canvas = event.target.closest?.('[data-tdb-journey-map]');
    if (!mapGates.has(canvas)) return;
    if (
      event.type === 'keydown' &&
      (event.target !== canvas || event.repeat || !['Enter', ' '].includes(event.key))
    )
      return;
    if (event.target.closest?.('a,button,input,select,textarea')) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    showCookieSettings();
  }
  let runtimeRequested = false,
    runtimeAttempts = 0;
  const notice = () => window.CookieScript?.instance;
  // The consent owner uses the same immutable asset and readiness contract for
  // every local release. It never executes third-party code through this path.
  const local = (file, marker, ready, timeout) =>
    window.TDBModules.load(base + file, { attribute: 'data-tdb-' + marker, ready, timeout });
  async function releaseRuntime() {
    if (runtimeRequested || !allows() || notice()?.isOpen?.()) return;
    runtimeRequested = true;
    runtimeAttempts++;
    try {
      await local(
        'tdb-runtime.js',
        'runtime',
        () => typeof window.TDBRuntime?.refresh === 'function',
      );
    } catch (error) {
      console.warn('TDB Runtime handoff failed:', error);
      if (runtimeAttempts < 2)
        setTimeout(() => {
          runtimeRequested = false;
          releaseRuntime();
        }, 1000);
    }
  }

  // One permission boundary. A category alone is not a valid saved decision.
  function currentState() {
    let value;
    try {
      value = notice()?.currentState?.();
    } catch (_) {}
    const { action, categories } = value || {};
    const decided = action === 'accept' || action === 'reject';
    return {
      decided,
      action: decided ? action : undefined,
      categories:
        action === 'accept' && Array.isArray(categories) ? categories.slice() : ['strict'],
    };
  }
  function allows(category) {
    const choice = currentState();
    return choice.decided && (!category || choice.categories.includes(category));
  }
  function subscribe(callback) {
    subscribers.add(callback);
    callback(currentState());
    return () => subscribers.delete(callback);
  }
  function markVideo(root, state) {
    if (!root) return;
    const waiting = state !== 'idle';
    root.querySelector('[data-vimeo-control="play"]')?.setAttribute('aria-busy', String(waiting));
    if (root.matches('[data-vimeo-hero-shell]')) {
      root.setAttribute('data-vimeo-ui', state);
      root.setAttribute('data-vimeo-pulse', String(!waiting));
    } else {
      root.setAttribute('data-vimeo-loading', String(waiting));
      root.setAttribute('data-vimeo-awaiting-consent', String(state === 'awaiting-consent'));
    }
  }
  function clearVideo() {
    markVideo(pendingVideo, 'idle');
    pendingVideo = null;
  }
  // Both consent-controlled features share the same registry and retry lifetime.
  // Each still owns its permission gate and the work to replay after loading.
  function feature(file, marker, owner, enabled, activate, reset, timeout) {
    let flight;
    return () => {
      if (!enabled()) return Promise.resolve(null);
      return (flight ||= (async () => {
        await local(file, marker, () => !!window[owner], timeout);
        return activate(window[owner]);
      })()
        .catch((error) => {
          reset();
          console.warn(error.message);
          return null;
        })
        .finally(() => {
          flight = null;
        }));
    };
  }
  const releaseVideo = feature(
    'tdb-vimeo-loader.js',
    'vimeo-loader',
    'TDBVimeoLoader',
    () => videoPresent && allows('functionality'),
    async (loader) => {
      if (!allows('functionality')) return null;
      while (pendingVideo && allows('functionality')) {
        const target = pendingVideo;
        pendingVideo = null;
        if (!target.isConnected) continue;
        target.querySelector('[data-vimeo-control="play"]')?.setAttribute('aria-busy', 'false');
        await loader.play(target);
      }
      return loader;
    },
    clearVideo,
    15000,
  );
  function settle() {
    if (!gatesReady) return;
    syncMapGates();
    if (!allows('performance')) cancelPerformanceRetries();
    const choice = currentState();
    const key = JSON.stringify([choice.action, choice.categories]);
    if (key !== decisionKey) {
      decisionKey = key;
      for (const callback of subscribers) {
        try {
          callback(choice);
        } catch (error) {
          console.warn(error.message);
        }
      }
    }
    if (allows('functionality')) releaseVideo();
    else clearVideo();
    if (allows()) releaseQuotes();
    releaseRuntime();
  }
  // Owner quotes are a local enhancement: either saved choice releases their
  // proximity observer. Explicit interaction can start just that quote sooner.
  const releaseQuotes = feature(
    'tdb-quote-carousel.js',
    'team-quote-runtime',
    'TDBQuoteCarousel',
    () => quotePresent && (allows() || pendingQuotes.size),
    async (quotes) => {
      if (allows()) quotes.refresh();
      while (pendingQuotes.size) {
        const [root, keys] = pendingQuotes.entries().next().value;
        pendingQuotes.delete(root);
        if (root.isConnected) await quotes.activate(root, keys);
      }
      return quotes;
    },
    () => pendingQuotes.clear(),
  );
  function quoteIntent(event) {
    const root = event.target.closest?.(quoteSelector);
    if (!root || window.TDBQuoteCarousel?.isMounted(root)) return;
    if (
      event.type === 'keydown' &&
      (event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        !['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key) ||
        event.target.closest?.(
          'input,textarea,select,[contenteditable]:not([contenteditable="false"])',
        ))
    )
      return;
    const keys = pendingQuotes.get(root) || [];
    if (event.type === 'keydown' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      keys.push(event.key);
    }
    pendingQuotes.set(root, keys);
    releaseQuotes();
  }
  function videoClick(event) {
    // The denied state must work before Vimeo's controller/CSS is fetched.
    // Its spinner and circular backplate are siblings of the Play control.
    const permitted = allows('functionality');
    const control = event.target.closest?.(
      permitted
        ? '[data-vimeo-control="play"]'
        : '[data-vimeo-control],.vimeo-player__loading,.vimeo-player__bg',
    );
    const root = control?.closest('[data-vimeo-content-init],[data-vimeo-hero-shell]');
    if (!root || (permitted && window.TDBVimeo?.initialised)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pendingVideo !== root) clearVideo();
    pendingVideo = root;
    markVideo(root, permitted ? 'loading' : 'awaiting-consent');
    if (permitted) releaseVideo();
    else showCookieSettings();
  }
  function prepareGates() {
    if (gatesReady) return;
    document.querySelectorAll('[data-tdb-journey-map]').forEach((canvas) => {
      mapGates.set(
        canvas,
        Object.keys(mapGateAttributes).map((name) => [name, canvas.getAttribute(name)]),
      );
    });
    if (mapGates.size) {
      document.addEventListener('click', mapConsentIntent);
      document.addEventListener('keydown', mapConsentIntent);
    }
    videoPresent = !!document.querySelector(videoSelector);
    // No video-specific observers, assets or stylesheet work before permission.
    if (videoPresent) document.addEventListener('click', videoClick, true);
    quotePresent = !!document.querySelector(quoteSelector);
    if (quotePresent) {
      ['pointerdown', 'focusin', 'keydown'].forEach((type) =>
        document.addEventListener(type, quoteIntent, true),
      );
      if (!('PointerEvent' in window))
        document.addEventListener('touchstart', quoteIntent, { capture: true, passive: true });
    }
    gatesReady = true;
    handleCookieScriptReady();
  }

  const state = {
    analytics: false,
    intellimize: false,
    meta: false,
  };

  // Keep the legacy flags as request/boot indicators; scripts exposes load outcomes.
  const performanceScripts = new Map();
  const MAX_SCRIPT_ATTEMPTS = 2,
    SCRIPT_RETRY_DELAY = 1000;

  function cancelPerformanceRetries() {
    for (const entry of performanceScripts.values()) {
      clearTimeout(entry.retryTimer);
      entry.retryTimer = 0;
    }
  }

  function requestPerformanceScript(key, src, marker) {
    if (!gatesReady || !allows('performance')) return;
    let entry = performanceScripts.get(key);
    if (!entry) {
      entry = { status: 'idle', attempts: 0, retryTimer: 0 };
      performanceScripts.set(key, entry);
    }
    if (
      !['idle', 'failed'].includes(entry.status) ||
      entry.retryTimer ||
      entry.attempts >= MAX_SCRIPT_ATTEMPTS
    )
      return;

    const existing =
      document.querySelector(`script[${marker}]`) || document.querySelector(`script[src="${src}"]`);
    if (existing) {
      // Another owner may have finished before our listeners existed. Do not
      // claim verified readiness, replace its tag, or retry its request.
      entry.status = existing.dataset.tdbLoaded === 'true' ? 'loaded' : 'existing';
      state[key] = true;
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.charset = 'UTF-8';
    script.setAttribute(marker, 'true');
    entry.status = 'requested';
    entry.attempts++;
    state[key] = true;

    function settle() {
      script.onload = script.onerror = null;
    }
    script.onload = () => {
      settle();
      script.dataset.tdbLoaded = 'true';
      entry.status = 'loaded';
    };
    script.onerror = () => {
      settle();
      script.remove();
      state[key] = false;
      entry.status = 'failed';
      // Retry explicit failures only: a timeout could still execute later.
      if (entry.attempts < MAX_SCRIPT_ATTEMPTS && allows('performance')) {
        entry.retryTimer = setTimeout(() => {
          entry.retryTimer = 0;
          requestPerformanceScript(key, src, marker);
        }, SCRIPT_RETRY_DELAY);
      }
    };
    document.head.appendChild(script);
  }

  function loadGoogleAnalytics() {
    const path = `googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    const alreadyPresent = document.querySelector(`script[src*="${path}"]`);

    requestPerformanceScript('analytics', 'https://www.' + path, 'data-tdb-ga-js');

    window.dataLayer ||= [];

    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }

    if (!alreadyPresent && !window.__tdbGaConfigured) {
      window.__tdbGaConfigured = true;
      window.gtag('js', new Date());
      window.gtag('config', GA_MEASUREMENT_ID);
    }
  }

  function loadIntellimize() {
    requestPerformanceScript('intellimize', INTELLIMIZE_SRC, 'data-tdb-intellimize-js');
  }

  function loadMetaPixel() {
    const alreadyBooted = typeof window.fbq === 'function';

    if (!alreadyBooted) {
      const fbq = function () {
        fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments);
      };

      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];

      window.fbq = window._fbq = fbq;
    }

    requestPerformanceScript(
      'meta',
      'https://connect.facebook.net/en_US/fbevents.js',
      'data-tdb-meta-js',
    );

    if (!alreadyBooted) {
      window.fbq('init', META_PIXEL_ID);
      window.fbq('track', 'PageView');
    }
  }

  function loadPerformanceScripts() {
    if (!gatesReady || !allows('performance')) return;
    loadGoogleAnalytics();
    loadIntellimize();
    loadMetaPixel();
  }

  function showCookieSettings() {
    const instance = notice();
    pendingShowSettings = typeof instance?.show !== 'function';
    if (!pendingShowSettings) instance.show();
    return !pendingShowSettings;
  }

  function handleCookieScriptReady() {
    if (!gatesReady) return;
    if (pendingShowSettings) showCookieSettings();
    loadPerformanceScripts();
    settle();
  }

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const trigger = event.target.closest?.('#cookie-settings-link');
      if (!trigger) return;

      event.preventDefault();
      showCookieSettings();
    });

    const listen = (events, handler) => {
      for (const name of events) window.addEventListener('CookieScript' + name, handler);
    };
    listen(['Loaded', 'Accept', 'AcceptAll'], handleCookieScriptReady);
    listen(['Category-performance'], loadPerformanceScripts);
    listen(
      ['Reject', 'Close', 'CurrentState', 'AcceptSelection', 'Category-functionality'],
      settle,
    );
  }

  bindEvents();

  window.openCookieSettingsPanel = showCookieSettings;

  window.TDBConsent = Object.freeze({
    version: VERSION,
    refresh: handleCookieScriptReady,
    currentState,
    allows,
    subscribe,
    settle,
    loadPerformanceScripts,
    status: () => ({
      ...state,
      scripts: Object.fromEntries(
        [...performanceScripts].map(([key, { status, attempts }]) => [key, { status, attempts }]),
      ),
    }),
  });

  // Detect the DOM once before the initial consent refresh. Early CookieScript
  // events are covered by this refresh; subsequent events use the same handler.
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', prepareGates, { once: true });
  else prepareGates();
})();
