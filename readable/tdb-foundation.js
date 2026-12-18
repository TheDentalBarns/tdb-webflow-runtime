/* TDB motion policy v1.1.0. Owner-approved full motion for design review.
 * The shared entry establishes this before fetching foundation. Foundation
 * includes the same idempotent policy for direct loads. It does not fetch or
 * eagerly initialize the shared motion module.
 * It changes TDB's behavior only; the browser's media queries remain intact.
 */
(() => {
  'use strict';
  if (window.TDBMotionPolicy) return;
  // The CMS template opts in natively, before startup/foundation or any
  // deferred feature mounts. Functional carousel, drawer and ticker motion
  // keeps the shared full-motion policy; only decorative page effects stop.
  const vipCampaign = Boolean(document.querySelector('[data-tdb-vip-campaign]'));
  const pageEffects = Object.freeze({
    textReveals: !vipCampaign,
    imageParallax: !vipCampaign,
    stickyPricing: !vipCampaign,
  });
  const reduced = Object.freeze({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  window.TDBMotionPolicy = Object.freeze({ version: '1.1.0', mode: 'full', reduced, pageEffects });
  document.documentElement.dataset.tdbMotion = 'full';
})();

/* All pages share this origin for announcement and public CMS JSON. */
(() => {
  const origin = 'https://tdb-public-availability.david-070.workers.dev';
  if (
    [...document.querySelectorAll('link[rel~="preconnect"]')].some(
      (link) =>
        new URL(link.href, document.baseURI).origin === origin &&
        link.hasAttribute('crossorigin') &&
        link.crossOrigin !== 'use-credentials',
    )
  )
    return;
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = origin;
  link.crossOrigin = 'anonymous';
  link.setAttribute('data-tdb-content-preconnect', '');
  document.head.append(link);
})();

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

/* Continue the same spinner rotation until its opacity transition finishes. */
(() => {
  'use strict';
  if (!document.querySelector('[data-tdb-hero-toggle]')) return;

  function loadingFade(event) {
    const art = event.target;
    if (
      event.propertyName !== 'opacity' ||
      event.pseudoElement !== '::after' ||
      !art.matches?.('.tdb-hero-toggle-art') ||
      !art.closest('[data-tdb-hero-toggle]')
    )
      return;

    if (event.type === 'transitionrun') {
      art.style.setProperty('--tdb-hero-spin', 'running');
    } else {
      // Loading-state CSS still runs the animation if the fade was reversed.
      art.style.removeProperty('--tdb-hero-spin');
    }
  }

  document.addEventListener('transitionrun', loadingFade);
  document.addEventListener('transitionend', loadingFade);
  document.addEventListener('transitioncancel', loadingFade);
})();

/* The photo hero owns its layout and conditional visibility in Designer.
 * A zoned ISO instant or a UK wall clock is independent of the visitor's zone. */
(() => {
  'use strict';
  const root = document.querySelector('[data-vip-countdown]');
  if (!root || root.hasAttribute('data-running')) return;
  const read = (name) => root.querySelector('[data-vip-' + name + ']')?.textContent.trim();
  function instant(value) {
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value))
      return Date.parse(value);
    if (!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d$/.test(value)) return NaN;
    const uk = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const local = value.replace(' ', 'T');
    const base = Date.parse(local + ':00Z');
    if (!Number.isFinite(base)) return NaN;
    return [base, base - 3600000].find((ms) => {
      const p = Object.fromEntries(uk.formatToParts(ms).map(({ type, value }) => [type, value]));
      return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute === local;
    });
  }
  const deadline = instant(read('target'));
  const slots = [...root.querySelectorAll('[data-vip-unit]')];
  if (root.closest('.w-condition-invisible') || !Number.isFinite(deadline) || slots.length !== 4) {
    root.hidden = true;
    return;
  }
  const hero = root.closest('.section_hero-vimeo');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer, tickers, previous;
  const stagger = [];
  function resume(event) {
    if (event.persisted) render();
  }
  root.setAttribute('data-running', '');
  function pause() {
    clearTimeout(timer);
    stagger.splice(0).forEach((id) => clearTimeout(id));
    tickers?.forEach((t) => t.settle());
  }
  function complete() {
    root.hidden = true;
    const heading = read('complete-heading');
    const message = read('complete-message');
    const title = hero?.querySelector('h1:not(.w-condition-invisible)');
    const subtitle = hero?.querySelector('.text-size-tag');
    if (title && heading) title.textContent = heading;
    if (subtitle && message) subtitle.textContent = message;
    document.removeEventListener('visibilitychange', render);
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('pagehide', pause);
    tickers?.forEach((t) => t.destroy());
  }
  function render(enter = false) {
    pause();
    if (document.hidden) return;
    const ms = deadline - Date.now();
    if (ms <= 0) return complete();
    // Aim the entrance at the second that will be showing when it settles.
    const intro = enter === true && !reduce.matches && ms > 2000;
    const gap = 80;
    const elapsed = intro ? (window.TDBMotion.defaults?.ticker || 400) + 3 * gap : 0;
    const s = Math.ceil((ms - elapsed) / 1000);
    const values = [
      Math.floor(s / 86400),
      Math.floor(s / 3600) % 24,
      Math.floor(s / 60) % 60,
      s % 60,
    ];
    slots.forEach((node, i) => {
      const value = String(values[i]).padStart(2, '0');
      if (intro) {
        const roll = () => tickers[i].update(value, 1, !reduce.matches);
        if (i) stagger.push(setTimeout(roll, gap * i));
        else roll();
      } else if (tickers) tickers[i].update(value, -1, previous === s + 1 && !reduce.matches);
      else if (node.textContent !== value) node.textContent = value;
    });
    root.hidden = false;
    previous = s;
    timer = setTimeout(render, ms - (s - 1) * 1000);
  }
  document.addEventListener('visibilitychange', render);
  window.addEventListener('pageshow', resume);
  window.addEventListener('pagehide', pause);
  if (deadline - Date.now() <= 2000 || reduce.matches || !window.TDBModules || !window.TDBRelease) {
    render();
    if (deadline <= Date.now() || reduce.matches || !window.TDBModules || !window.TDBRelease)
      return;
  } else {
    // Slow or unavailable animation assets must never strand the placeholders.
    timer = setTimeout(render, 650);
  }
  const load = (file, ready) => window.TDBModules.load(window.TDBRelease.asset(file), { ready });
  Promise.all([
    load('tdb-motion.js', () => !!window.TDBMotion),
    load('tdb-ticker.js', () => !!window.TDBNativeTicker),
  ])
    .then(() => {
      if (deadline <= Date.now() || !root.isConnected) return;
      const template = root.querySelector('[data-vip-ticker-template]');
      tickers = slots.map((slot) =>
        window.TDBNativeTicker.mount(slot, {
          template,
          valueClass: 'vip-countdown_current',
          incomingClass: 'vip-countdown_next',
        }),
      );
      if (previous === undefined) render(true);
    })
    .catch(() => {
      render();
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

/* Physical phone orientation avoids triggering when the portrait keyboard opens. */
(() => {
  const touch = matchMedia('(pointer: coarse)');
  const landscape = matchMedia('(orientation: landscape)');
  function update() {
    const shortSide = Math.min(screen.width, screen.height);
    const type = screen.orientation?.type;
    const rotated = type
      ? type.startsWith('landscape')
      : typeof window.orientation === 'number'
        ? Math.abs(window.orientation) === 90
        : landscape.matches;
    const active = touch.matches && shortSide > 0 && shortSide <= 600 && rotated;
    if (active && !document.querySelector('style[data-tdb-phone-landscape-css]')) {
      const style = document.createElement('style');
      style.setAttribute('data-tdb-phone-landscape-css', '');
      style.textContent =
        'html.tdb-phone-landscape #tdb-elfsight-timer-shell,html.tdb-phone-landscape #tdb-vip-drawer:not(.is-open,.is-closing):is(.is-peeking,:not([data-tdb-vip-campaign] *)),html.tdb-phone-landscape:not(:has(.navbar10_component :is(.w--open,[data-nav-menu-open]))) :is(.navbar10_component,.navbar-bg_layer){display:none !important}';
      document.head.append(style);
    }
    document.documentElement.classList.toggle('tdb-phone-landscape', active);
  }
  update();
  for (const source of [touch, landscape, screen.orientation])
    source?.addEventListener('change', update);
  for (const type of ['orientationchange', 'resize'])
    window.addEventListener(type, update, { passive: true });
})();

/* TDBNavbarState v1.0.0. One change observer shared by the basic/enhanced nav.
 * Native Webflow remains the source of truth; consumers select their state.
 */
(() => {
  'use strict';
  if (window.TDBNavbarState) return;
  const instances = new WeakMap();
  function forNav(nav) {
    if (instances.has(nav)) return instances.get(nav);
    const subscriptions = new Set();
    const phone = matchMedia('(max-width:767px)');
    const desktop = matchMedia('(min-width:992px)');
    function sync() {
      for (const item of subscriptions) {
        const value = item.read();
        if (item.ready && Object.is(value, item.value)) continue;
        const previous = item.value;
        item.ready = true;
        item.value = value;
        item.render(value, previous);
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(nav, {
      subtree: true,
      attributes: true,
      attributeFilter: [
        'class',
        'aria-expanded',
        'data-nav-menu-open',
        'data-tdb-desktop-dropdown',
        'data-tdb-nav-floating-visible',
      ],
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    phone.addEventListener('change', sync);
    desktop.addEventListener('change', sync);
    const api = Object.freeze({
      phone,
      desktop,
      refresh: sync,
      watch(read, render) {
        const item = { read, render, ready: false };
        subscriptions.add(item);
        const value = read();
        item.value = value;
        item.ready = true;
        render(value, undefined);
        return () => subscriptions.delete(item);
      },
    });
    instances.set(nav, api);
    return api;
  }
  function whenReady(start) {
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
  window.TDBNavbarState = Object.freeze({ version: '1.1.0', forNav, whenReady });
})();

/* Disclosure initial state is authored in Designer. Only user toggles enable motion. */
(() => {
  'use strict';
  if (window.TDBDisclosure) return;
  const e = new WeakMap();
  let t = 0;
  function n(e) {
    if (!e.id || document.getElementById(e.id) !== e) {
      let n;
      do {
        n = 'tdb-disclosure-' + ++t;
      } while (document.getElementById(n));
      e.id = n;
    }
    return e.id;
  }
  function a(t) {
    if (e.has(t)) return e.get(t);
    const a = t.nextElementSibling,
      r = a?.hasAttribute('data-tdb-disclosure-panel')
        ? a
        : document.getElementById(t.getAttribute('aria-controls'));
    if (!r?.hasAttribute('data-tdb-disclosure-panel')) return null;
    function i(e, keepAnchor = false) {
      const before = keepAnchor ? t.getBoundingClientRect() : null;
      (!(e = Boolean(e)) && r.contains(document.activeElement) && t.focus({ preventScroll: !0 }),
        (r.hidden = !e),
        (r.inert = !e),
        r.setAttribute('aria-hidden', String(!e)),
        t.setAttribute('aria-expanded', String(e)),
        t.classList.toggle('is-open', e),
        r.classList.toggle('is-open', e),
        t.closest('[data-tdb-disclosure-item]')?.classList.toggle('is-open', e),
        t.querySelector('[data-tdb-chevron]')?.classList.toggle('is-open', e));
      // Sticky price headers return to normal flow when their panel closes.
      // Correct that layout displacement before notifying the chrome owner, so
      // the resulting scroll is not counted as a new navigation gesture.
      if (before?.height > 0) {
        const delta = t.getBoundingClientRect().top - before.top;
        if (Math.abs(delta) > 0.5) {
          const top = Math.max(0, window.scrollY + delta);
          if (window.lenis?.scrollTo) window.lenis.scrollTo(top, { immediate: true, force: true });
          else window.scrollTo({ top, behavior: 'instant' });
        }
      }
      t.dispatchEvent(new CustomEvent('tdb:disclosure-change', { bubbles: true }));
    }
    (t.setAttribute('aria-controls', n(r)), r.setAttribute('aria-labelledby', n(t)));
    const d = (e) => {
        e.defaultPrevented ||
          'true' === t.getAttribute('aria-disabled') ||
          (e.preventDefault(),
          t
            .closest('[data-tdb-disclosure-item]')
            ?.setAttribute('data-tdb-disclosure-interacted', ''),
          i('true' !== t.getAttribute('aria-expanded'), true));
      },
      o = 'BUTTON' === t.tagName,
      s = (e) => {
        !o && ['Enter', ' '].includes(e.key) && (e.repeat ? e.preventDefault() : d(e));
      };
    (t.addEventListener('click', d),
      o || t.addEventListener('keydown', s),
      i('true' === t.getAttribute('aria-expanded')));
    const c = Object.freeze({
      set: i,
      destroy() {
        (t.removeEventListener('click', d), t.removeEventListener('keydown', s), e.delete(t));
      },
    });
    return (e.set(t, c), c);
  }
  function r(e = document) {
    (e.matches?.('[data-tdb-disclosure-trigger]') && a(e),
      e.querySelectorAll('[data-tdb-disclosure-trigger]').forEach(a));
  }
  // Reveal the native target before Webflow/the browser handles the anchor scroll.
  function openHash(hash) {
    let id;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      return;
    }
    if (!id) return;
    const target = document.getElementById(id)?.closest('[data-tdb-price-section]');
    if (!target) return;
    const trigger = target.querySelector(':scope > [data-tdb-disclosure-trigger]');
    if (trigger && trigger.getAttribute('aria-expanded') !== 'true') a(trigger)?.set(true);
    target.dispatchEvent(new CustomEvent('tdb:price-anchor', { bubbles: true }));
  }
  document.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button > 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target.closest?.('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self'))
        return;
      const url = new URL(link.href, location.href);
      if (
        url.origin === location.origin &&
        url.pathname === location.pathname &&
        url.search === location.search
      )
        openHash(url.hash);
    },
    true,
  );
  window.addEventListener('hashchange', () => openHash(location.hash));
  function start() {
    r();
    openHash(location.hash);
  }
  ((window.TDBDisclosure = Object.freeze({
    version: '1.2.4',
    observe: function (e, t, n = () => 'true' === e.getAttribute('aria-expanded')) {
      let a;
      function r() {
        const e = Boolean(n());
        e !== a && ((a = e), t(e));
      }
      const i = new MutationObserver(r);
      return (
        i.observe(e, { attributes: !0, attributeFilter: ['aria-expanded', 'class'] }),
        r(),
        () => i.disconnect()
      );
    },
    mount: a,
    refresh: r,
    openHash,
  })),
    'loading' === document.readyState
      ? document.addEventListener('DOMContentLoaded', start, { once: !0 })
      : start());
})();
/* Mirror native Webflow state without motion or an extra observer. */
(() => {
  'use strict';
  if (window.TDBNavbarNative) return;
  function start() {
    document.querySelectorAll('[data-tdb-navbar-native]').forEach((nav) => {
      const state = window.TDBNavbarState.forNav(nav);
      nav.querySelectorAll('.navbar10_dropdown-toggle,.navbar10_menu-button').forEach((control) => {
        state.watch(
          () => control.classList.contains('w--open'),
          (expanded) => {
            control.setAttribute('data-tdb-expanded', String(expanded));
            const spacer = control.closest('.navbar10_menu-dropdown')?.nextElementSibling;
            if (spacer?.matches('.accordion-spacer'))
              spacer.setAttribute('data-tdb-expanded', String(expanded));
          },
        );
      });
    });
  }
  window.TDBNavbarNative = Object.freeze({ version: '2.0.0' });
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

/* Native sticky category and treatment headers share the disclosure/navbar
 * controllers. An approaching open treatment pushes its category out of view. */
(() => {
  function start() {
    if (window.TDBMotionPolicy?.pageEffects?.stickyPricing === false) return;
    const sections = [...document.querySelectorAll('[data-tdb-price-section]')];
    if (!sections.length) return;
    const navbar = document.querySelector('.navbar10_component');
    const categories = new Map(
      sections.map((section) => [
        section,
        {
          heading: section.querySelector(':scope > [data-tdb-disclosure-trigger]'),
          treatments: [...section.querySelectorAll('[data-tdb-price-trigger]')],
          closing: null,
        },
      ]),
    );
    let active = null;
    let anchor = null;
    let approaching = false;
    let waitingForScroll = false;
    let frame = 0;
    let vipIntent = false;
    const vipTrigger = '#tdb-vip-drawer, [href*="#vip" i], [data-vip-open]';
    function pushCategoryHeadings(returningHeading) {
      // Read all geometry before writing. Native sticky positioning owns the
      // pin; this collision offset only makes room for an expanded treatment.
      const positions = [...categories.values()].map((category) => {
        const { heading, treatments } = category;
        let push = 0;
        if (heading?.getAttribute('aria-expanded') === 'true') {
          const height = heading.getBoundingClientRect().height;
          for (const trigger of treatments) {
            if (
              (trigger.getAttribute('aria-expanded') !== 'true' && trigger !== category.closing) ||
              trigger.closest('[hidden],[inert]')
            )
              continue;
            const item = trigger.closest('[data-tdb-disclosure-item]');
            if (!item) continue;
            const rect = item.getBoundingClientRect();
            if (trigger === category.closing && (rect.top >= height || rect.bottom <= 0))
              category.closing = null;
            push = Math.min(
              push,
              -Math.min(height, Math.max(0, height - rect.top), Math.max(0, rect.bottom)),
            );
          }
        }
        return { heading, value: `${Math.round(push * 100) / 100}px` };
      });
      for (const { heading, value } of positions) {
        if (heading && heading.style.getPropertyValue('--tdb-price-category-push') !== value) {
          if (
            heading === returningHeading &&
            parseFloat(value) >
              (parseFloat(heading.style.getPropertyValue('--tdb-price-category-push')) || 0)
          )
            heading.setAttribute('data-tdb-price-returning', '');
          heading.style.setProperty('--tdb-price-category-push', value);
        }
      }
    }
    function clearCategoryReturns() {
      for (const { heading } of categories.values())
        heading?.removeAttribute('data-tdb-price-returning');
    }
    for (const { heading } of categories.values())
      heading?.addEventListener('transitionend', (event) => {
        if (event.target === heading && event.propertyName === 'transform')
          heading.removeAttribute('data-tdb-price-returning');
      });
    const eligible = (section) => {
      const { heading, treatments } = categories.get(section);
      const categoryOpen = heading?.getAttribute('aria-expanded') === 'true';
      const treatmentOpen = treatments.some(
        (trigger) =>
          trigger.getAttribute('aria-expanded') === 'true' && !trigger.closest('[hidden],[inert]'),
      );
      if (!categoryOpen && !treatmentOpen) return false;
      const rect = section.getBoundingClientRect();
      const visible = rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
      if (section === anchor && visible) approaching = false;
      const categoryAtChrome = categoryOpen && rect.top <= (navbar?.offsetHeight || 0);
      return (
        (visible && (treatmentOpen || categoryAtChrome || section === anchor)) ||
        (section === anchor && approaching)
      );
    };
    function release() {
      if (!active) return;
      active = null;
      anchor = null;
      approaching = false;
      waitingForScroll = false;
      window.TDBNavScroll?.release({ respectDirection: true });
      document.documentElement.classList.remove('tdb-slider-focus');
    }
    function sync(returningHeading) {
      pushCategoryHeadings(returningHeading);
      // An explicit enquiry takes priority over parking chrome for pricing.
      // Layout/resize callbacks during opening must not hide the form again.
      if (vipIntent) return;
      const next = (anchor && eligible(anchor) && anchor) || sections.find(eligible);
      if (
        !waitingForScroll &&
        next === active &&
        (!next || document.documentElement.classList.contains('tdb-slider-focus'))
      )
        return;
      if (!next) return waitingForScroll ? undefined : release();
      active = next;
      waitingForScroll = false;
      // The shared focus class moves the handle away without discarding its
      // scroll pose. Only close a fully open form; a peek must survive release.
      if (document.querySelector('#tdb-vip-drawer.is-open')) window.TDBVIPDrawer?.close?.();
      window.TDBNavScroll?.focus(release, () => !!active && eligible(active));
      document.documentElement.classList.add('tdb-slider-focus');
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    }
    function yieldToVIP(event) {
      if (event.type !== 'tdb:vip-open-intent' && !event.target.closest?.(vipTrigger)) return;
      vipIntent = true;
      release();
    }
    document.addEventListener('click', yieldToVIP, true);
    window.addEventListener('tdb:vip-open-intent', yieldToVIP);
    document.addEventListener('tdb:price-anchor', (event) => {
      if (!sections.includes(event.target)) return;
      anchor = event.target;
      approaching = true;
      sync();
    });
    // Native anchor scrolling owns movement/history/focus. A fresh gesture can
    // interrupt that journey; never leave an offscreen destination holding chrome.
    function interruptAnchor(event) {
      if (
        event.type === 'keydown' &&
        !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(
          event.key,
        )
      )
        return;
      // A click-driven return can ease into place; a fresh scroll gesture must
      // immediately resume the existing geometry-driven sticky handover.
      clearCategoryReturns();
      if (vipIntent) {
        if (
          event.target.closest?.(vipTrigger) ||
          document.querySelector(
            '#tdb-vip-drawer.is-open, #tdb-vip-drawer.is-closing, #tdb-vip-drawer [aria-busy="true"]',
          )
        )
          return;
        // Resume pricing only on a fresh background gesture after the enquiry.
        vipIntent = false;
      }
      if (!approaching) return;
      approaching = false;
      sync();
    }
    for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown'])
      document.addEventListener(type, interruptAnchor, { capture: true, passive: true });
    document.addEventListener('tdb:disclosure-change', (event) => {
      const category = categories.get(event.target.closest('[data-tdb-price-section]'));
      if (!category) return;
      let returningHeading = null;
      category.heading?.removeAttribute('data-tdb-price-returning');
      if (event.target.hasAttribute('data-tdb-price-trigger')) {
        if (
          event.target.getAttribute('aria-expanded') === 'true' &&
          category.closing &&
          category.closing !== event.target
        )
          returningHeading = category.heading;
        // Closing is not scroll intent. Keep the row the user just pressed
        // uncovered until it naturally clears the sticky category's band.
        category.closing =
          event.target.getAttribute('aria-expanded') === 'false' &&
          parseFloat(category.heading?.style.getPropertyValue('--tdb-price-category-push')) < 0
            ? event.target
            : null;
      } else if (category.heading?.getAttribute('aria-expanded') !== 'true')
        category.closing = null;
      if (active && !sections.some(eligible)) {
        // Closing changes layout, not scroll intent. Leave every chrome surface
        // parked and restart the shared navigation distance counters. Observer
        // callbacks caused by the collapse must not reveal them either.
        waitingForScroll = true;
        window.TDBNavScroll?.focus(
          release,
          () => !waitingForScroll && !!active && eligible(active),
        );
        return;
      }
      sync(returningHeading);
    });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(sync);
      sections.forEach((section) => observer.observe(section));
    }
    // An observer may enter at the exact edge (zero visible area) and then
    // emit nothing as the section moves further in. Recheck on scroll in
    // either direction; closed categories never need a geometry read.
    window.addEventListener(
      'scroll',
      () => {
        if (waitingForScroll && !window.TDBNavScroll) return release();
        schedule();
      },
      { passive: true },
    );
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('pagehide', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      clearCategoryReturns();
      release();
    });
    // The first disclosure pass may have opened a deep link before this owner
    // was listening. Replay only the current hash after all listeners exist.
    window.TDBDisclosure?.openHash(location.hash);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

/* Native mobile-menu lock, available before consent and through enhancement. */
window.TDBNavbarState.whenReady(() => {
  'use strict';
  const nav = document.querySelector('[data-tdb-navbar-native]');
  if (!nav || nav.hasAttribute('data-tdb-nav-scroll-lock')) return;
  const state = window.TDBNavbarState.forNav(nav);
  const button = nav.querySelector('.w-nav-button');
  const menu = nav.querySelector('.w-nav-menu');
  if (!button || !menu) return;
  let release = null,
    suspended = false;
  nav.setAttribute('data-tdb-nav-scroll-lock', '');
  function sync() {
    const open =
      !suspended &&
      !state.desktop.matches &&
      (button.classList.contains('w--open') || menu.hasAttribute('data-nav-menu-open'));
    if (open && !release)
      release = window.TDBScrollLock?.acquire({
        allow: () => [menu, nav.querySelector('.w-nav-overlay')],
      });
    else if (!open && release) {
      release();
      release = null;
    }
  }
  state.watch(
    () =>
      [
        state.desktop.matches,
        button.classList.contains('w--open'),
        menu.hasAttribute('data-nav-menu-open'),
      ].join('|'),
    sync,
  );
  // The head consent bundle normally precedes this deferred footer bundle.
  // Recover an already-open menu if the shared owner arrives late.
  if (!window.TDBScrollLock)
    document
      .querySelector('script[data-tdb-consent-js]')
      ?.addEventListener('load', sync, { once: true });
  addEventListener('pagehide', () => {
    suspended = true;
    sync();
  });
  addEventListener('pageshow', () => {
    suspended = false;
    sync();
  });
});

/* Essential native navigation. Consent/runtime own eligibility and downloads. */
window.TDBNavbarState.whenReady(() => {
  'use strict';
  const nav = document.querySelector('.navbar10_component');
  if (!nav || window.TDBNavbarLoader || window.TDBNavbar) return;
  // Install the basic-menu lock before any open state can be applied.
  if (!document.querySelector('style[data-tdb-basic-nav-lock]')) {
    const lockStyle = document.createElement('style');
    lockStyle.setAttribute('data-tdb-basic-nav-lock', '');
    lockStyle.textContent = 'html[data-tdb-nav-basic-open]{overflow:hidden}';
    document.head.append(lockStyle);
  }
  const state = window.TDBNavbarState.forNav(nav);
  const html = document.documentElement;
  const duration = nav.getAttribute('data-duration');
  const transparent = nav.getAttribute('transparent-nav') === 'true';
  const surfaces = [
    ...nav.querySelectorAll('#nav-button-link,.navbar10_logo-link,.navbar10_link,.menu-icon5'),
    nav,
  ].map((node) => [node, node.classList.contains('is-trans')]);
  let installer,
    schedule,
    stopWatching,
    requested = false,
    queued = false,
    ready = false,
    open = false;
  const isOpen = () =>
    Boolean(
      nav.querySelector('.w-nav-button.w--open,.w-dropdown-toggle.w--open,[data-nav-menu-open]'),
    );
  function setDuration(value) {
    nav.setAttribute('data-duration', String(value));
    const config = window.jQuery?.data(nav, '.w-nav')?.config;
    if (config) config.duration = Number(value);
  }
  function sync() {
    if (ready) return;
    const next = isOpen();
    if (next !== open) {
      open = next;
      html.toggleAttribute('data-tdb-nav-basic-open', open);
      if (transparent)
        surfaces.forEach(([node, original]) => node.classList.toggle('is-trans', open || original));
    }
    if (open || !requested || !installer || queued) return;
    queued = true;
    Promise.resolve()
      .then(() =>
        schedule(() => {
          // A user can open the native menu while an idle callback is waiting.
          if (ready || isOpen()) return;
          setDuration(duration || 500);
          installer();
          // Basic-mode closes create a Tram controller whose inherited transition
          // is "none". Reusing it produces an invalid "none, transform ..." list.
          // Reset only this closed menu so its next use reads the enhanced styles.
          const menu = nav.querySelector('.w-nav-menu');
          if (menu && typeof window.tram === 'function') {
            window.tram(menu).destroy();
            menu.style.removeProperty('transition');
          }
          ready = true;
          stopRetrying();
          stopWatching?.();
          html.removeAttribute('data-tdb-nav-basic-open');
          nav.removeAttribute('data-tdb-nav-basic');
          nav.setAttribute('data-tdb-nav-enhanced', '');
        }),
      )
      .catch((error) => {
        if (!ready) {
          setDuration(0);
          nav.addEventListener('pointerdown', retry, { passive: true });
          nav.addEventListener('focusin', retry);
          window.addEventListener('online', retry);
        }
        console.warn('TDB navbar: retaining native navigation.', error);
      })
      .finally(() => {
        queued = false;
      });
  }
  function retry() {
    sync();
  }
  function stopRetrying() {
    nav.removeEventListener('pointerdown', retry);
    nav.removeEventListener('focusin', retry);
    window.removeEventListener('online', retry);
  }
  nav.querySelectorAll('.navbar10_blog-item-image').forEach((image) => {
    image.sizes = '(max-width: 479px) 100vw, (max-width: 991px) 50vw, 22vw';
  });
  nav.setAttribute('data-tdb-nav-basic', '');
  setDuration(0);
  (window.Webflow ||= []).push(() => {
    if (!ready) setDuration(0);
  });
  stopWatching = state.watch(isOpen, sync);
  window.TDBNavbarLoader = Object.freeze({
    version: '2.0.3',
    prepare: () => window.TDBRuntime?.enhanceNavbar?.() || Promise.resolve(false),
    register(callback) {
      if (!ready) {
        installer = callback;
        sync();
      }
    },
    activate(background) {
      if (ready) return;
      schedule = background;
      requested = true;
      sync();
    },
    status: () => ({
      ready,
      registered: Boolean(installer),
      waitingForClose: requested && !ready,
      decided: Boolean(window.TDBConsent?.allows()),
    }),
  });
  window.dispatchEvent(new Event('tdb:navbar-ready'));
});
