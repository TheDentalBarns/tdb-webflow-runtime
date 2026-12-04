/* Native TDB consent v4.0.11. Browser helper CSS is delivered by early tdb-ui.css. */
(() => {
  'use strict';
  if (window.CookieScript?.instance?.__tdbNative) return;
  const VERSION = '4.0.11',
    COOKIE_NAME = 'CookieScriptConsent',
    COOKIE_DAYS = 30,
    ALL_CATEGORIES = ['performance', 'strict', 'targeting', 'functionality'],
    STRICT_ONLY = ['strict'],
    ROOT_ID = 'tdb-consent-root',
    TEXT_OPEN_DELAY_MS = window.TDBMotionProfile?.time(70) ?? 70,
    TEXT_CLOSE_MS = window.TDBMotionProfile?.time(420) ?? 420,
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
  function readDecision() {
    return visitDecision
      ? { action: visitDecision.action, categories: visitDecision.categories.slice() }
      : window.TDBConsentDecision.read();
  }
  function writeDecision(action, categories) {
    // An explicit choice applies to this visit even when a webview silently
    // drops cookie writes. It also takes precedence over an older saved choice
    // if storage becomes unavailable when someone withdraws permission.
    // Both category lists are private constants. Only readDecision exposes a copy.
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
    } catch {
      // Persistence is optional; the in-memory decision and close events are not.
    }
    const saved = window.TDBConsentDecision.read();
    if (
      saved.action === action &&
      saved.categories.length === categories.length &&
      categories.every((category) => saved.categories.includes(category))
    )
      // Keep cross-tab changes and cookie deletion authoritative where storage
      // works. Retain memory only when the explicit choice could not be saved.
      visitDecision = null;
  }
  function dispatch(name, detail) {
    document.dispatchEvent(
      new CustomEvent(name, {
        bubbles: true,
        cancelable: true,
        detail: detail,
      }),
    );
  }
  function pushConsentUpdate(categories) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: `CookieScriptConsentUpdated[${categories.join(',')}]`,
    });
  }
  function dispatchState() {
    dispatch('CookieScriptCurrentState', api.currentState());
  }
  function activateWithKeyboard(element, callback) {
    element.addEventListener('click', callback);
    if (element.tagName === 'BUTTON') return;
    element.addEventListener('keydown', (event) => {
      if (!['Enter', ' ', 'Spacebar'].includes(event.key)) return;
      event.preventDefault();
      callback();
    });
  }
  function cancelOpenFrames() {
    clearTimeout(textOpenTimer);
    cancelAnimationFrame(openFrame);
  }
  function clearTextAnimations() {
    refs.motion.getAnimations().forEach((animation) => animation.cancel());
  }
  function resetTextState() {
    clearTextAnimations();
    refs.motion.classList.remove('is-consent-text-open');
    refs.motion.style.removeProperty('opacity');
    refs.motion.style.removeProperty('transform');
  }
  function animateTextOut() {
    const { motion } = refs,
      computed = getComputedStyle(motion),
      opacity = computed.opacity || '1',
      transform = computed.transform || 'none',
      easing = 'cubic-bezier(0,0,.2,1)';
    motion.classList.remove('is-consent-text-open');
    clearTextAnimations();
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
  function isEditable(target) {
    return (
      target instanceof Element &&
      (target.isContentEditable ||
        Boolean(
          target.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""]'),
        ))
    );
  }
  function blockScrollKeys(event) {
    if (event.key === 'Escape') api.vipIntent?.(false);
    if (!open) return;
    if (event.metaKey || event.ctrlKey || event.altKey || isEditable(event.target)) return;
    if (
      event.key === ' ' &&
      event.target instanceof Element &&
      event.target.closest('button,a,[role="button"],input')
    )
      return;
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key))
      event.preventDefault();
  }
  function mount() {
    if (refs) return refs;
    const byId = (id) => document.getElementById(id);
    const root = byId(ROOT_ID);
    if (!root) return null;
    const part = (name) => root.querySelector('.tdb-consent-' + name);
    const dialog = byId('tdb-consent-dialog'),
      motion = part('motion'),
      accept = byId('cookiescript_accept'),
      reject = byId('cookiescript_reject');
    const backdrop = part('backdrop'),
      surface = part('surface'),
      scroll = part('scroll');
    if (!dialog || !motion || !accept || !reject || !backdrop || !surface || !scroll) return null;
    const join =
      document.body.hasAttribute('data-tdb-vip-campaign') &&
      dialog.querySelector('button[data-tdb-consent-join-vip]');
    refs = { root, dialog, motion, backdrop, surface, scroll, join };
    activateWithKeyboard(accept, api.acceptAllAction);
    activateWithKeyboard(reject, api.rejectAllAction);
    if (join)
      join.addEventListener('click', () => {
        if (!open || closing || !join.isConnected || api.vipIntent) return;
        // The ticket is established synchronously. Either the runtime or the
        // deadline can consume it, even if the campaign enhancement is delayed.
        const timer = setTimeout(() => finish(), 2500);
        function finish(reveal) {
          if (api.vipIntent !== finish) return;
          delete api.vipIntent;
          clearTimeout(timer);
          window.TDBVIPConsent?.stop();
          if (reveal === false || open || document.activeElement?.closest('#VIP-inline')) return;
          if (reveal) reveal(hero);
          else {
            const field = document.querySelector('#VIP-inline input:not([type="hidden"])');
            field?.focus({ preventScroll: true });
            field?.scrollIntoView({ block: 'center', behavior: 'instant' });
          }
        }
        api.vipIntent = finish;
        const hero = document.querySelector('[data-tdb-vip-photo-hero] a[href="#vipform"]');
        if (hero) lastFocus = hero;
        window.TDBVIPConsent?.start(join, hero);
        choose(false, true);
        window.TDBRuntime?.joinVIP?.();
      });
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
  function show(immediate = false) {
    const found = mount();
    if (!found) return;
    api.vipIntent?.(false);
    if (found.join && readDecision().action) found.join.remove();
    const {
      root: root,
      dialog: dialog,
      surface: surface,
      backdrop: backdrop,
      motion: motion,
      scroll: scroll,
    } = found;
    if (open && !closing && surface.classList.contains('is-consent-surface-open')) return;
    clearTimeout(closeTimer);
    cancelOpenFrames();
    // The shared lock reads page geometry; acquire before any banner writes.
    if (!releaseLock)
      releaseLock = window.TDBScrollLock.acquire({
        allow: [scroll],
      });
    if (closing) resetTextState();
    if (!open) lastFocus = document.activeElement;
    open = true;
    closing = false;
    if (immediate && !document.querySelector('style[data-tdb-consent-instant-css]')) {
      const style = document.createElement('style');
      style.setAttribute('data-tdb-consent-instant-css', '');
      style.textContent = __TDB_CONSENT_INSTANT_CSS__;
      document.head.append(style);
    }
    root.toggleAttribute('data-tdb-consent-instant', immediate === true);
    root.setAttribute('aria-hidden', 'false');
    root.classList.add('is-consent-active');
    root.inert = false;
    dialog.style.removeProperty('pointer-events');
    chrome(false);
    function reveal() {
      if (!open || closing) return;
      chrome(true);
      dialog.focus({ preventScroll: true });
      const text = () => motion.classList.add('is-consent-text-open');
      if (immediate === true) text();
      else textOpenTimer = setTimeout(text, TEXT_OPEN_DELAY_MS);
    }
    if (immediate === true) reveal();
    else
      openFrame = requestAnimationFrame(() => {
        openFrame = requestAnimationFrame(reveal);
      });
  }
  function finishHide(afterClose) {
    const { root } = refs;
    resetTextState();
    root.classList.remove('is-consent-active');
    root.removeAttribute('data-tdb-consent-instant');
    chrome(false);
    if (lastFocus?.isConnected) lastFocus.focus?.({ preventScroll: true });
    root.inert = true;
    root.setAttribute('aria-hidden', 'true');
    if (releaseLock) {
      releaseLock();
      releaseLock = null;
    }
    open = false;
    closing = false;
    afterClose();
    // hide() has no CookieScriptClose event in the compatibility contract.
    // Still settle a pending video request when settings were simply closed.
    window.TDBConsent?.settle?.();
  }
  function hide(afterClose, immediate = false) {
    const found = mount();
    if (!found) {
      afterClose();
      return;
    }
    const { root } = found;
    if (closing) return;
    cancelOpenFrames();
    clearTimeout(closeTimer);
    if (immediate || !root.classList.contains('is-consent-active')) {
      finishHide(afterClose);
      return;
    }
    closing = true;
    // Restore the existing close transition before changing its visual state.
    root.removeAttribute('data-tdb-consent-instant');
    animateTextOut();
    refs.dialog.style.pointerEvents = 'none';
    chrome(false);
    closeTimer = setTimeout(() => finishHide(afterClose), CLOSE_TOTAL_MS);
  }
  function choose(all, immediate) {
    if (closing) return;
    const categories = all ? ALL_CATEGORIES : STRICT_ONLY;
    writeDecision(all ? 'accept' : 'reject', categories);
    hide(() => {
      if (all) api.onAcceptAll();
      else api.onReject();
      dispatch(all ? 'CookieScriptAcceptAll' : 'CookieScriptReject');
      dispatchState();
      categories.forEach((category) => dispatch(`CookieScriptCategory-${category}`));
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
      choose(Array.isArray(categories) && categories.includes('performance'));
    },
    applyCurrentCookiesState: dispatchState,
    forceDispatchCSLoadEvent() {
      dispatch('CookieScriptLoaded');
    },
    getCookieValueForQueryArg() {
      try {
        const raw = window.TDBConsentDecision.raw();
        return raw == null ? '' : `${COOKIE_NAME}=${encodeURIComponent(raw)}`;
      } catch {
        return '';
      }
    },
  };
  window.CookieScript = window.CookieScript || function CookieScript() {};
  window.CookieScript.instance = api;
  window.CookieScript.init = () => api;
  window.CookieScript.autoDisable = window.CookieScript.autoDisableStop = () => {};
  function boot() {
    const state = readDecision();
    if (!state.action) show(true);
    else if (!open) {
      // Saved choices need state/events now; bind controls only on show().
      const root = document.getElementById(ROOT_ID);
      if (root) root.inert = true;
    }
    dispatch('CookieScriptLoaded');
    dispatch('CookieScriptCurrentState', state);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', boot, {
      once: true,
    });
  else boot();
})();
