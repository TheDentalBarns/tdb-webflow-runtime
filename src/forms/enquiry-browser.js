// Sitewide starter. Add one optional field to a valid native VIP submission.
// Use the original footer guard so old and new owners cannot capture twice.
(() => {
  'use strict';
  const mode = document.currentScript?.getAttribute('data-tdb-brevo-browser');
  // In this release the VIP enquiry itself has a separate, required sharing choice.
  // It has no effect until a valid native form is submitted with both boxes checked.
  const submitSharing = mode === 'vip-submit';
  const stage = location.hostname === 'dentalbarns.webflow.io';
  const live = ['www.thedentalbarns.co.uk', 'thedentalbarns.co.uk'].includes(location.hostname);
  if (
    location.protocol !== 'https:' ||
    window.top !== window ||
    !(((mode === 'on' || submitSharing) && (stage || live)) || (mode === 'staging' && stage)) ||
    window.__tdbBrevoEnquiryBrowser
  )
    return;
  window.__tdbBrevoEnquiryBrowser = true;
  const observed = new WeakSet();
  const owned = new WeakMap();
  // Older page configurations retain their own field meanings. An old internal
  // field is never used as an advertising identifier by the receiver.
  const measurementField = 'tdb_client_user_agent';
  const enquiryField = 'tdb_enquiry_user_agent';
  function vip(form) {
    return (
      form instanceof HTMLFormElement &&
      !form.getAttribute('action') &&
      form.closest('.w-form') &&
      form.closest('[data-tdb-vip-form],[data-tdb-vip-native]')
    );
  }
  function include(event) {
    try {
      const f = this;
      const previous = owned.get(f);
      if (previous) {
        previous.remove();
        owned.delete(f);
      }
      if (
        !vip(f) ||
        event.defaultPrevented ||
        f.matches(':invalid') ||
        window.jQuery?.data(f, '.w-form')?.form?.[0] !== f
      )
        return;
      const fields = Array.from(f.elements);
      const choices = fields.filter((x) => x.type === 'checkbox' && x.required);
      if (
        choices.length < 2 ||
        !choices.every((x) => x.checked && !x.indeterminate && !x.matches(':disabled'))
      )
        return;
      const occurrence = f.elements.namedItem('tdb_enquiry_event_id');
      if (
        !occurrence ||
        occurrence.type !== 'hidden' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(occurrence.value) ||
        fields.some((x) =>
          [measurementField, enquiryField].some(
            (k) => x.name === k || x.getAttribute('data-name') === k,
          ),
        )
      )
        return;
      let fieldName = submitSharing ? measurementField : enquiryField;
      if (!submitSharing) {
        try {
          if (
            typeof window.TDBConsent?.subscribe === 'function' &&
            window.TDBConsent.allows('targeting') === true &&
            window.TDBFormsLoader?.permitsReplay?.(f) !== false
          )
            fieldName = measurementField;
        } catch {
          /* Legacy behaviour for older page configurations. */
        }
      }
      const ua = navigator.userAgent;
      if (typeof ua !== 'string' || !/^[\x20-\x7e]{1,512}$/.test(ua) || /@|:\/\//.test(ua)) return;
      const field = document.createElement('input');
      field.type = 'hidden';
      field.name = fieldName;
      field.setAttribute('data-name', fieldName);
      field.value = ua;
      f.appendChild(field);
      owned.set(f, field);
      setTimeout(() => {
        field.remove();
        if (owned.get(f) === field) owned.delete(f);
      }, 0);
    } catch {
      /* The native submission must continue even if context is unavailable. */
    }
  }
  // The target phase follows the existing enquiry ID owner on document capture,
  // and precedes Webflow's delegated form serializer. Works for late-mounted drawers.
  window.addEventListener(
    'submit',
    (event) => {
      const f = event.target;
      if (vip(f) && !observed.has(f)) {
        observed.add(f);
        f.addEventListener('submit', include, true);
      }
    },
    true,
  );
})();
