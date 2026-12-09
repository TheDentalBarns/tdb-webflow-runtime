/* Webflow owns validation, transport and success UI. Observe the native VIP POST
 * from the existing startup entry, including before a consent decision or drawer load. */
(() => {
  'use strict';
  if (window.__tdbVIPAppointments) return;
  window.__tdbVIPAppointments = true;
  const name = 'Appointment_Request';
  const pixel = '1326762815429148';
  const endpoint = 'https://webflow.com/api/v1/form/' + document.documentElement.dataset.wfSite;
  const entry = document.currentScript;
  const pages = entry?.getAttribute('data-tdb-appointment-pages')?.split(/\s+/);
  // Existing component ownership covers both native forms and a newly mounted drawer.
  const vip = '[data-tdb-vip-form],[data-tdb-vip-native]';
  const started = new WeakSet();
  // One first-party notification per attempt. Never inspect a field value or forward the start.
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
    window.dispatchEvent(new Event('Appointment_Request_In_Progress'));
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
  // Approvals concern transmission only. The action is identical on all pages.
  // Exact full URLs avoid transmitting a clinical path, search string or fragment.
  function approved(raw) {
    if (!pages?.includes(raw)) return false;
    const u = new URL(raw);
    return (
      ['https://www.thedentalbarns.co.uk', 'https://dentalbarns.webflow.io'].includes(u.origin) &&
      u.href === u.origin + u.pathname &&
      /^\/(?:contact\/?|vip\/(?:become-a-patient|instagram|facebook|google|youtube|pinterest|tiktok|x)\/?)?$/.test(
        u.pathname,
      )
    );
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
        if (
          !form.closest?.(vip) ||
          !form.closest('.w-form') ||
          form.getAttribute('action') ||
          !$?.fn?.on
        )
          return;
        const doc = $(document),
          page = location.href,
          visit = navigation;
        let ticket = 0;
        try {
          if (
            approved(page) &&
            window.top === window &&
            (!document.referrer || approved(document.referrer)) &&
            window.TDBFormsLoader?.permitsReplay?.(form) !== false
          )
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
              started.delete(form);
              // No detail, form reference, storage, cookie or network request.
              window.dispatchEvent(new Event(name));
              if (!ticket || page !== location.href || ticket !== permission()) return;
              const fbq = window.fbq;
              if (
                typeof fbq?.callMethod === 'function' &&
                fbq.getState?.().pixels?.some((p) => p.id === pixel)
              )
                fbq('trackSingleCustom', pixel, name);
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
