/* Webflow owns validation, transport and success UI. Observe the native VIP POST
 * from the existing startup entry, including before a consent decision or drawer load. */
(() => {
  'use strict';
  if (window.__tdbVIPAppointments) return;
  window.__tdbVIPAppointments = true;
  const name = 'Appointment_Request';
  const startName = 'Appointment_Request_In_Progress';
  const pixel = '1326762815429148';
  const endpoint = 'https://webflow.com/api/v1/form/' + document.documentElement.dataset.wfSite;
  const entry = document.currentScript;
  const share = entry?.getAttribute('data-tdb-meta-appointments') === 'on';
  // Webflow/Brevo keep the enquiry identifier even when advertising is declined.
  const identify = entry?.getAttribute('data-tdb-enquiry-id') === 'internal';
  const shareId = entry?.getAttribute('data-tdb-meta-event-id') === 'enquiry';
  const attempts = new WeakMap();
  function occurrence(form) {
    if (!identify || typeof window.crypto?.randomUUID !== 'function') return;
    const key = 'tdb_enquiry_event_id';
    const fields = Array.from(form.elements).filter(
      (f) => f.name === key || f.getAttribute('data-name') === key,
    );
    if (fields.length && (fields.length !== 1 || fields[0] !== attempts.get(form)?.field)) return;
    const previous = attempts.get(form);
    if (previous && !previous.done && fields[0] === previous.field) {
      previous.field.value = previous.id;
      return previous;
    }
    const field = fields[0] || document.createElement('input');
    const id = window.crypto.randomUUID();
    field.type = 'hidden';
    field.name = key;
    field.setAttribute('data-name', key);
    field.value = id;
    if (!fields.length) form.appendChild(field);
    const attempt = { id, field, done: false };
    attempts.set(form, attempt);
    return attempt;
  }
  // Existing component ownership covers both native forms and a newly mounted drawer.
  const vip = '[data-tdb-vip-form],[data-tdb-vip-native]';
  const started = new WeakSet();
  // One first-party notification per attempt. Never inspect a field value.
  function firstEdit(event) {
    if (!event.isTrusted) return;
    const field = event.target,
      form = field?.form;
    if (
      !form?.closest(vip) ||
      !form.closest('.w-form') ||
      form.getAttribute('action') ||
      started.has(form) ||
      !field.matches('input, textarea, select') ||
      field.matches(':disabled, [readonly]') ||
      /^(hidden|button|submit|reset|image|password|file)$/i.test(field.type)
    )
      return;
    started.add(form);
    let ticket = 0;
    try {
      if (share) ticket = permission();
    } catch {
      /* The first-party event is independent of consent tooling. */
    }
    window.dispatchEvent(new Event(startName));
    try {
      forward(startName, ticket);
    } catch {
      /* Optional analytics cannot interrupt the field edit. */
    }
  }
  document.addEventListener('input', firstEdit, true);
  document.addEventListener('change', firstEdit, true);
  const claimed = new WeakSet();
  let owner,
    grant = 0,
    navigation = 0;
  window.addEventListener('pagehide', () => {
    navigation++;
  });
  // Core setup removes paths and queries. An unknown referring domain can itself
  // disclose sensitive information. Only neutral or practice-owned origins qualify.
  const hosts = ['www.thedentalbarns.co.uk', 'thedentalbarns.co.uk', 'dentalbarns.webflow.io'];
  const refHosts = [
    ...hosts,
    'facebook.com',
    'instagram.com',
    'messenger.com',
    'google.com',
    'google.co.uk',
    'bing.com',
    'youtube.com',
    'pinterest.com',
    'tiktok.com',
    'x.com',
    't.co',
    'linktr.ee',
  ];
  function shareableContext() {
    if (window.top !== window || location.protocol !== 'https:' || !hosts.includes(location.host))
      return false;
    const policy =
      document.referrerPolicy || document.querySelector('meta[name="referrer" i]')?.content || '';
    if (
      policy &&
      ![
        'origin',
        'same-origin',
        'no-referrer',
        'strict-origin',
        'origin-when-cross-origin',
        'strict-origin-when-cross-origin',
      ].includes(policy.toLowerCase())
    )
      return false;
    if (!document.referrer) return true;
    const r = new URL(document.referrer);
    return (
      r.protocol === 'https:' &&
      refHosts.some(
        (h) =>
          r.hostname === h ||
          (!hosts.includes(h) && h !== 'linktr.ee' && r.hostname.endsWith('.' + h)),
      )
    );
  }
  function forward(kind, ticket, eventID) {
    if (!share || !ticket || ticket !== permission() || !shareableContext()) return;
    const fbq = window.fbq;
    if (typeof fbq?.callMethod !== 'function') return;
    const configured = fbq.getState?.().pixels?.find((p) => p.id === pixel);
    const instance = fbq.instance;
    // Read only. If the SDK changes, protections are unavailable, or matching
    // becomes enabled, leave the website event local. Never override Meta rules.
    if (
      !configured ||
      instance?.optIns?.isOptedIn?.(pixel, 'ProtectedDataMode') !== true ||
      instance.optIns.isOptedIn(pixel, 'AutomaticMatching') ||
      instance.optIns.isOptedIn(pixel, 'InferredEvents') ||
      !instance.pluginConfig?.get?.(pixel, 'protectedDataMode')
    )
      return;
    if (
      Object.keys(configured).some(
        (k) =>
          /^(?:alternateUserData|userData|censoredUserData)/.test(k) &&
          Object.keys(configured[k] || {}).length,
      )
    )
      return;
    if (shareId && eventID && kind === name) fbq('trackSingleCustom', pixel, kind, {}, { eventID });
    else fbq('trackSingleCustom', pixel, kind);
  }
  function permission() {
    const c = window.TDBConsent;
    if (!c || typeof c.subscribe !== 'function') return 0;
    if (owner !== c) {
      grant++;
      c.subscribe(() => {
        if (!c.allows('targeting')) grant++;
      });
      owner = c;
    }
    return c.allows('targeting') === true ? grant : 0;
  }
  // Bind only for the duration of the specific submit dispatch. Webflow invokes
  // jQuery AJAX synchronously. A later AJAX request or a visible panel cannot count.
  document.addEventListener(
    'submit',
    (event) => {
      try {
        const form = event.target,
          $ = window.jQuery;
        if (!form.closest?.(vip) || !form.closest('.w-form') || form.getAttribute('action')) return;
        let attempt;
        try {
          attempt = occurrence(form);
        } catch {
          /* A failed identifier must never block the form. */
        }
        if (!$?.fn?.on) return;
        const doc = $(document),
          page = location.href,
          visit = navigation;
        let ticket = 0;
        try {
          if (share && window.TDBFormsLoader?.permitsReplay?.(form) !== false)
            ticket = permission();
        } catch {
          /* Optional advertising cannot affect the local confirmation. */
        }
        let bound = true;
        const unbind = () => {
          if (bound) {
            bound = false;
            doc.off('ajaxSend.tdbVIP', onRequest);
          }
        };
        function onRequest(_event, xhr, settings) {
          try {
            observe(xhr, settings);
          } catch {
            /* Never interrupt jQuery's POST. */
          }
        }
        function observe(xhr, settings) {
          if (
            !bound ||
            event.currentTarget !== document ||
            !event.defaultPrevented ||
            settings.type !== 'POST' ||
            settings.url !== endpoint ||
            $.data(form, '.w-form')?.form?.[0] !== form ||
            claimed.has(xhr)
          )
            return;
          claimed.add(xhr);
          unbind();
          let consumed = false;
          xhr.done((result) => {
            if (consumed) return;
            consumed = true;
            try {
              if (result?.code !== 200 || visit !== navigation) return;
              if (attempt?.done) return;
              if (attempt) attempt.done = true;
              started.delete(form);
              // No detail, form reference, storage, cookie or network request.
              window.dispatchEvent(new Event(name));
              if (page === location.href) forward(name, ticket, attempt?.id);
            } catch {
              /* Let Webflow and its other completion callbacks continue. */
            }
          });
        }
        doc.on('ajaxSend.tdbVIP', onRequest);
        setTimeout(unbind, 0);
      } catch {
        /* Observation must never interrupt the native submit. */
      }
    },
    true,
  );
})();
