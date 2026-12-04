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
