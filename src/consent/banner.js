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
