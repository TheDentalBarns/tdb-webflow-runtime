/* The entry and native banner share the same saved-choice parser. No writes. */
(() => {
  'use strict';
  if (window.TDBConsentDecision) return;
  const ALL_CATEGORIES = ['performance', 'strict', 'targeting', 'functionality'];
  const raw = () => document.cookie.match(/(?:^|;\s*)CookieScriptConsent=([^;]*)/)?.[1];
  function normaliseCategories(value, action) {
    let categories = value;
    if (typeof categories === 'string') {
      try {
        categories = JSON.parse(categories);
      } catch {
        categories = categories.split(',');
      }
    }
    const selected = new Set(
      Array.isArray(categories) ? categories.map(String).filter(Boolean) : [],
    );
    if (action === 'accept' && !selected.size) return ALL_CATEGORIES.slice();
    return [...selected.add('strict')];
  }
  function read() {
    const undecided = { action: undefined, categories: ['strict'] };
    let data;
    try {
      const cookie = raw();
      if (!cookie) return undecided;
      try {
        data = JSON.parse(cookie);
      } catch {
        data = JSON.parse(decodeURIComponent(cookie));
      }
    } catch {
      // Restricted webviews can deny cookie access entirely. Start undecided,
      // without aborting the banner or the rest of the essential foundation.
      return undecided;
    }
    if (!data || typeof data !== 'object') return undecided;
    let action = data.action ?? data.a;
    if (action === 'acceptall') action = 'accept';
    if (!['accept', 'reject'].includes(action)) action = undefined;
    const state = {
      action,
      categories: normaliseCategories(data.categories ?? data.c, action),
    };
    if (data.key) state.key = data.key;
    return state;
  }
  window.TDBConsentDecision = Object.freeze({ read, raw });
})();
