/* Deferred VIP contact rules. Only the existing Webflow handler sends data. */
(() => {
  'use strict';
  if (window.TDBVIPContact) return;
  const ready = (value, extra = {}) => ({ kind: 'ready', value, ...extra });
  const issue = (kind, reason) => ({ kind, reason });
  function mobile(raw) {
    if (typeof raw !== 'string' || raw.length > 256) return issue('review', 'not-a-short-string');
    if (/[\n\r]/.test(raw)) return issue('fix', 'one-number');
    let s = raw.replace(/[\u200b\u200e\u200f\u2066-\u2069\ufeff]/g, '').trim();
    if (!s) return issue('fix', 'missing');
    s = s
      .replace(/[\uff10-\uff19\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15))
      .replace(/\uff0b/g, '+')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/\s+/g, '');
    if (/^\+\+/.test(s)) return issue('fix', 'check-digits');
    if (/^\+(?!44)|^00(?!44)/.test(s)) return issue('alternative', 'international');
    if (/^(?:\+44|0044|44)?(?:\(0\)|0)?[12]/.test(s)) return issue('alternative', 'non-mobile');
    if (!/^[+\d().-]+$/.test(s) || /(?:^[-.]|[-.]$|[.-]{2}|[+][.-])/.test(s))
      return issue('fix', 'check-digits');
    s = s.replace(/[.-]/g, '').replace(/^\((\+44|0044|44)\)/, '$1');
    const international = /^(?:\+44|0044|44)/.test(s);
    if (international) s = s.replace(/^(?:\+44|0044|44)/, '').replace(/^\(0\)/, '0');
    s = s.replace(/^\((0?7\d{2,4})\)(\d+)$/, '$1$2');
    if (!/^0?7\d{9}$/.test(s)) return issue('fix', 'uk-mobile-shape');
    const national = s.replace(/^0/, '');
    if (/^70|^76(?!24)/.test(national)) return issue('alternative', 'personal-or-paging');
    return ready('+44' + national, { display: (international ? '+44' : '0') + national });
  }
  // Keep the exact local part. Never guess a mailbox or rewrite a domain typo.
  const hints = new Map([
    ['gmial.com', 'gmail.com'],
    ['gamil.com', 'gmail.com'],
    ['gmail.con', 'gmail.com'],
    ['hotmial.com', 'hotmail.com'],
    ['outlok.com', 'outlook.com'],
    ['icloud.con', 'icloud.com'],
  ]);
  function email(raw) {
    if (typeof raw !== 'string' || raw.length > 512) return issue('review', 'not-a-short-string');
    if (/[\r\n]/.test(raw)) return issue('fix', 'one-address');
    const value = raw.replace(
      /^[\s\u200b\u200e\u200f\u2066-\u2069\ufeff]+|[\s\u200b\u200e\u200f\u2066-\u2069\ufeff]+$/g,
      '',
    );
    if (!value) return issue('fix', 'missing');
    if (/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(value))
      return issue('fix', 'hidden-character-inside');
    if (/^[^@<>]*<[^<>]+>$|^mailto:/i.test(value)) return issue('fix', 'address-only');
    const parts = value.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return issue('fix', 'one-address');
    const [local, domain] = parts;
    if (/[^\x00-\x7f]/.test(value) || local.startsWith('"') || domain.startsWith('['))
      return issue('review', 'special-mailbox');
    if (/\s/.test(value)) return issue('fix', 'space-inside');
    if (local.length > 64 || value.length > 254) return issue('fix', 'length');
    if (/^\./.test(local) || /\.$/.test(local) || local.includes('..'))
      return issue('fix', 'dot-position');
    if (!/^[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/.test(local)) return issue('fix', 'mailbox');
    const labels = domain.split('.');
    if (labels.length < 2) return issue('fix', 'complete-public-domain');
    if (labels.some((d) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(d)))
      return issue('fix', 'domain');
    if (/^\d+$/.test(labels[labels.length - 1])) return issue('fix', 'check-public-domain');
    const hint = hints.get(domain.toLowerCase());
    return ready(value, hint ? { suggestDomain: hint } : {});
  }

  // Membership is defined by the authored form. The same drawer and footer
  // appear on regular pages as well as campaign URLs.
  const selector =
    'form[ms-code-submit-form]:is(#vip-inline-form,#vip-drawer-form,#email-form[data-tdb-vip-form])';
  const fields = new WeakMap();
  function messages(field) {
    const id = field.id + '-contact-help';
    let node = field.parentElement.querySelector('[data-contact-help="' + id + '"]');
    if (!node) {
      node = document.createElement('div');
      node.id = id;
      node.dataset.contactHelp = id;
      field.after(node);
      field.setAttribute(
        'aria-describedby',
        [field.getAttribute('aria-describedby'), id].filter(Boolean).join(' '),
      );
    }
    return node;
  }
  function clear(field) {
    const id = field.id + '-contact-help';
    const node = field.parentElement.querySelector('[data-contact-help="' + id + '"]');
    if (node) {
      node.hidden = true;
      node.replaceChildren();
      node.removeAttribute('role');
      field.removeAttribute('aria-invalid');
    }
  }
  function suggest(field, suggestion) {
    if (!suggestion) return;
    const node = messages(field);
    node.hidden = false;
    const change = document.createElement('button');
    change.type = 'button';
    change.textContent = 'Did you mean ' + suggestion + '?';
    change.onclick = () => {
      if (email(field.value).suggestDomain !== suggestion) return;
      field.value = field.value.slice(0, field.value.lastIndexOf('@') + 1) + suggestion;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      field.focus();
    };
    node.replaceChildren(change);
  }
  // Keep the visual state in step with the actual contact checks. The browser's
  // automatic fill colour varies with the device theme and disappears on edits.
  function classify(field) {
    const result =
      field.type === 'tel'
        ? mobile(field.value)
        : field.type === 'email'
          ? email(field.value)
          : field.value.trim()
            ? ready(field.value)
            : issue('fix', 'missing');
    const state = result.kind === 'ready' ? 'ready' : 'incomplete';
    if (field.dataset.tdbContactState !== state) field.dataset.tdbContactState = state;
    return result;
  }
  function bind(form) {
    if (!form.matches(selector)) return;
    const phone = form.querySelector('input[type=tel][name=phone]');
    const mail = form.querySelector('input[type=email][name=Email]');
    if (!phone || !mail) return;
    const previous = fields.get(form);
    if (previous?.phone === phone && previous.mail === mail) return previous;
    const names = form.querySelectorAll(
      'input[type=text]:is([autocomplete=given-name],[autocomplete=family-name])',
    );
    const pair = { phone, mail, names };
    fields.set(form, pair);
    // Keep scrolling and pinch zoom. A second tap must not zoom the submit control.
    const button = form.querySelector('[type=submit]');
    if (button && !button.style.touchAction) button.style.touchAction = 'manipulation';
    phone.inputMode = 'tel';
    // Wait until the user leaves the field so editing never moves the caret.
    // Show a complete national number for local input, keeping an explicit
    // international prefix. prepare() still canonicalises silent autofill.
    const tidy = () => {
      const result = classify(phone);
      if (result.kind === 'ready' && phone.value !== result.display) phone.value = result.display;
    };
    mail.spellcheck = false;
    for (const field of [phone, mail, ...names]) {
      const contact = field === phone || field === mail;
      if (
        contact &&
        !field.labels?.length &&
        !field.hasAttribute('aria-labelledby') &&
        !field.hasAttribute('aria-label')
      )
        field.setAttribute('aria-label', field === phone ? 'UK mobile number' : 'Email address');
      const refresh = () => classify(field);
      field.addEventListener('focus', refresh);
      field.addEventListener('change', refresh);
      field.addEventListener('blur', field === phone ? tidy : refresh);
      field.addEventListener('input', () => {
        if (contact) clear(field);
        const result = refresh();
        if (field === mail) suggest(mail, result.suggestDomain);
      });
      if (field === phone && document.activeElement !== phone) tidy();
      else refresh();
    }
    if (!previous)
      form.addEventListener('reset', (event) => {
        queueMicrotask(() => {
          if (event.defaultPrevented) return;
          const pair = fields.get(form);
          clear(pair.phone);
          clear(pair.mail);
          for (const field of [pair.phone, pair.mail, ...pair.names]) classify(field);
        });
      });
    return pair;
  }
  function show(field, text) {
    const node = messages(field);
    field.setAttribute('aria-invalid', 'true');
    node.setAttribute('role', 'alert');
    node.hidden = false;
    node.textContent = text;
  }
  // Only the form that received the response can reveal its own message.
  // Watch briefly while iOS moves its keyboard and the fixed banner settles.
  let cancelFeedback;
  function feedback(form, field) {
    cancelFeedback?.();
    const wrap = form.closest('.w-form');
    if (
      !wrap ||
      !form.isConnected ||
      form.ownerDocument !== document ||
      typeof window.requestAnimationFrame !== 'function' ||
      typeof document.elementFromPoint !== 'function' ||
      (innerWidth > 991 && !window.matchMedia?.('(pointer: coarse)').matches)
    )
      return;
    const drawer = form.id === 'vip-drawer-form';
    if (drawer && !field) return;
    const events = ['pointerdown', 'touchstart', 'wheel', 'keydown', 'input', 'pagehide'];
    let cancelled = false;
    function stop(event) {
      if (
        (event?.type === 'pointerdown' || event?.type === 'touchstart') &&
        event.target?.closest?.('[type=submit]')?.form === form
      )
        return;
      if (cancelled) return;
      cancelled = true;
      for (const type of events) window.removeEventListener(type, stop, true);
      if (cancelFeedback === stop) cancelFeedback = null;
    }
    cancelFeedback = stop;
    for (const type of events)
      window.addEventListener(type, stop, { capture: true, passive: true });
    return (target) => {
      if (!target || cancelled) return stop();
      function check() {
        const v = window.visualViewport;
        const focus = document.activeElement;
        if (
          cancelled ||
          !target.isConnected ||
          document.hidden ||
          (v?.scale ?? 1) !== 1 ||
          (field
            ? focus !== field || !field.hasAttribute('aria-invalid')
            : focus !== document.body && !wrap.contains(focus)) ||
          (!drawer &&
            (window.TDBScrollLock?.active ||
              document.querySelector('.navbar10_menu-button.w--open,dialog[open]')))
        )
          return stop();
        if (!target.getClientRects().length) return;
        // A Share button can be visible while the entire thank-you text is behind the banner.
        const text = field
          ? target
          : target.querySelector('.succes-message_container > div') || target;
        const r = text.getBoundingClientRect(),
          x = r.left + r.width / 2;
        const top = v?.offsetTop || 0,
          height = v?.height || innerHeight;
        if (
          r.height < 1 ||
          (r.top >= top + 4 &&
            r.bottom <= top + height - 4 &&
            [0.1, 0.9].every((p) =>
              text.contains(document.elementFromPoint(x, r.top + r.height * p)),
            ))
        )
          return;
        if (field) {
          // Move the pair together within the open surface, never the page behind it.
          const scroller = drawer
            ? field.closest('#tdb-vip-drawer.is-open, [data-tdb-vip-entry-surface][open]')
            : document.scrollingElement;
          if (scroller)
            scroller.scrollTop += (field.getBoundingClientRect().top + r.bottom - height) / 2 - top;
        } else target.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
      requestAnimationFrame(check);
      setTimeout(check, 380);
      setTimeout(() => {
        check();
        stop();
      }, 780);
    };
  }
  function prepare(form) {
    const pair = bind(form);
    if (!pair) return false;
    const { phone, mail } = pair;
    pair.names.forEach(classify);
    const a = classify(phone),
      b = classify(mail);
    if (a.kind !== 'ready') {
      show(phone, 'Enter a UK mobile number, for example 07700 900 123.');
    } else if (phone.hasAttribute('aria-invalid')) clear(phone);
    if (b.kind !== 'ready') {
      const reason = b.reason;
      const message =
        reason === 'dot-position'
          ? 'Check the dots before the @ sign.'
          : reason === 'space-inside' || reason === 'hidden-character-inside'
            ? 'Remove spaces or hidden characters inside the email address.'
            : reason === 'complete-public-domain' || reason === 'domain'
              ? 'Check the part after @, for example name@example.com.'
              : reason === 'length'
                ? 'Check the length of this email address.'
                : b.kind === 'review'
                  ? 'Please enter an email address supported by this form.'
                  : 'Enter one email address, for example name@example.com.';
      show(mail, message);
    } else if (mail.hasAttribute('aria-invalid')) clear(mail);
    const issue = a.kind !== 'ready' ? phone : b.kind !== 'ready' ? mail : null;
    if (issue) {
      issue.focus();
      issue.scrollIntoView?.({ block: 'center', behavior: 'instant' });
      feedback(form, issue)?.(messages(issue));
      return false;
    }
    if (phone.value !== a.value) phone.value = a.value;
    if (mail.value !== b.value) mail.value = b.value;
    return true;
  }

  // Observe only the synchronous Webflow AJAX request belonging to this dispatch.
  function watch(form) {
    const $ = window.jQuery;
    if (!$?.fn?.on) return;
    const doc = $(document),
      endpoint = '/api/v1/form/' + document.documentElement.dataset.wfSite;
    function release() {
      form.removeAttribute('data-tdb-sending');
      form.removeAttribute('aria-busy');
      window.TDBForms?.refresh(form);
    }
    function start(event, xhr, settings) {
      if (settings.type !== 'POST' || !settings.url?.split('?')[0].endsWith(endpoint)) return;
      doc.off('ajaxSend', start);
      form.setAttribute('data-tdb-sending', '');
      form.setAttribute('aria-busy', 'true');
      const reveal = feedback(form);
      xhr.always((result) =>
        setTimeout(() => {
          release();
          if (!reveal) return;
          const state = result?.code === 200 ? '.w-form-done' : '.w-form-fail';
          reveal(form.closest('.w-form')?.querySelector(state));
        }, 0),
      );
    }
    doc.on('ajaxSend', start);
    setTimeout(() => doc.off('ajaxSend', start), 0);
  }
  window.TDBVIPContact = Object.freeze({ bind, prepare, watch, mobile, email });
  window.dispatchEvent(new Event('tdb:vip-contact-ready'));
})();

(() => {
  'use strict';

  if (window.TDBForms) return;
  const VERSION = '0.2.0';
  const VALIDATED_FORM_SELECTOR = 'form[ms-code-submit-form]';
  const BOUND_ATTRIBUTE = 'data-tdb-forms-bound';
  const PLACEHOLDER_SELECT_SELECTOR = [
    '#Treatment-Of-Interest',
    'select[name="Treatment-Of-Interest"]',
    'select[name="Treatment Of Interest"]',
  ].join(',');
  const PHONE_SELECTOR = 'input[name="phone" i], input[name^="phone" i]';

  function groupHasCheckedField(form, field) {
    if (!field.name) return field.checked;

    return (
      Array.from(form.elements).some(
        (candidate) =>
          candidate !== field &&
          candidate.type === field.type &&
          candidate.name === field.name &&
          candidate.checked,
      ) || field.checked
    );
  }

  function requiredFieldsAreComplete(form, pair) {
    const requiredFields = Array.from(
      form.querySelectorAll('input[required], select[required], textarea[required]'),
    ).filter((field) => !field.disabled);

    const checkedGroups = new Set();

    for (const field of requiredFields) {
      // On the campaign, validate the two contact fields on activation. A silent
      // autofill can complete either one without an input/change event.
      if (field === pair?.phone || field === pair?.mail) continue;
      if (field.type === 'checkbox' || field.type === 'radio') {
        const groupKey = `${field.type}:${field.name || field.id || 'unnamed'}`;
        if (checkedGroups.has(groupKey)) continue;
        checkedGroups.add(groupKey);

        if (!groupHasCheckedField(form, field)) return false;
        continue;
      }

      if (String(field.value ?? '').trim() === '') return false;
    }

    return true;
  }

  function updateSubmitState(form) {
    if (!form.matches(VALIDATED_FORM_SELECTOR)) return;

    const submitButton = form.querySelector('input[type="submit"], button[type="submit"]');

    if (!submitButton) return;

    const pair = window.TDBVIPContact?.bind(form);
    const enabled = !form.hasAttribute('data-tdb-sending') && requiredFieldsAreComplete(form, pair);
    submitButton.classList.toggle('submit-enabled', enabled);
    submitButton.disabled = !enabled;
  }

  function updateSelectPlaceholder(select) {
    select.classList.toggle('placeholder', select.value === '');
  }

  function bindPlaceholderSelects(form) {
    form.querySelectorAll(PLACEHOLDER_SELECT_SELECTOR).forEach((select) => {
      updateSelectPlaceholder(select);

      if (select.dataset.tdbPlaceholderBound === 'true') return;
      select.dataset.tdbPlaceholderBound = 'true';
      select.addEventListener('change', () => updateSelectPlaceholder(select));
    });
  }

  function normaliseUkMobile(value) {
    const digits = String(value || '').replace(/[^\d]/g, '');

    if (/^00447\d{9}$/.test(digits)) return `+44${digits.slice(4)}`;
    if (/^4407\d{9}$/.test(digits)) return `+44${digits.slice(3)}`;
    if (/^07\d{9}$/.test(digits)) return `+44${digits.slice(1)}`;
    if (/^7\d{9}$/.test(digits)) return `+44${digits}`;
    if (/^447\d{9}$/.test(digits)) return `+${digits}`;

    return value;
  }

  function normalisePhoneFields(form) {
    form.querySelectorAll(PHONE_SELECTOR).forEach((phoneInput) => {
      phoneInput.value = normaliseUkMobile(phoneInput.value);
    });
  }

  function bindForm(form) {
    if (!(form instanceof HTMLFormElement)) return;

    bindPlaceholderSelects(form);
    updateSubmitState(form);

    if (form.getAttribute(BOUND_ATTRIBUTE) === 'true') return;
    form.setAttribute(BOUND_ATTRIBUTE, 'true');

    if (form.matches(VALIDATED_FORM_SELECTOR)) {
      form.addEventListener('input', () => updateSubmitState(form));
      form.addEventListener('change', (event) => {
        if (event.target?.matches?.(PLACEHOLDER_SELECT_SELECTOR)) {
          updateSelectPlaceholder(event.target);
        }
        updateSubmitState(form);
      });
    }

    form.addEventListener(
      'submit',
      () => {
        normalisePhoneFields(form);
        updateSubmitState(form);
      },
      true,
    );
    form.addEventListener('reset', (event) =>
      queueMicrotask(() => {
        if (!event.defaultPrevented) {
          bindPlaceholderSelects(form);
          updateSubmitState(form);
        }
      }),
    );
  }

  function refresh(root = document) {
    if (root instanceof Element) {
      const parentForm = root.closest('form');
      if (parentForm) bindForm(parentForm);
    }

    if (root instanceof HTMLFormElement) bindForm(root);
    root.querySelectorAll?.('form').forEach(bindForm);
  }

  function start() {
    refresh();

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) refresh(node);
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    window.TDBForms = Object.freeze({
      version: VERSION,
      refresh,
    });
    window.addEventListener('pageshow', () => refresh());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();

/* Shared VIP form behaviour v1.4.0. Designer owns markup and all visual states.
 * Reuses TDBForms for validation/phone handling and Webflow for submission.
 * Field names, option values and attribution are preserved; native instances
 * can provide unique DOM IDs through the shared form marker.
 */
(() => {
  'use strict';
  if (window.TDBVIPForm) return;
  const SELECT =
    'select[name="Treatment-Of-Interest"],select[name="Treatment of Interest"],select[name="Treatment Of Interest"]';
  const FORMS = '#email-form, #vip-drawer-form, form[data-tdb-vip-form]';
  const SHARE = '[data-tdb-vip-share]';
  const seen = new WeakSet();
  const originalFormCopy = new WeakMap();
  const path = location.pathname.toLowerCase().replace(/\/$/, '');
  // The collection template publishes the campaign's wording and service choices.
  const campaign = /^\/vip\/[^/]+$/.test(path);
  const nativeChoices = campaign && document.querySelector('#vip-inline-form select');
  const assessmentOnly =
    nativeChoices?.options?.length === 1 &&
    nativeChoices.options[0].value === 'Signature Assessment';
  const allowed = [
    'Cosmetic Dentistry',
    'Restorative Dentistry',
    'Signature Assessment',
    'Smile Design',
    'Nervous Patient Care',
    'Invisalign',
    'Composite Bonding',
    'Veneers',
    'Whitening',
    'Implants',
  ];
  const requested = new URLSearchParams(location.search).get('interest');

  function pageInterest() {
    if (['/first-visit', '/fast-track', '/signature-assessment'].includes(path))
      return 'Signature Assessment';
    if (!/^\/(services|treatments|areas|pricing)\//.test(path)) return '';
    const routes = [
      [/signature-assessment|fast-track|smile-assessment/, 'Signature Assessment'],
      [/smile-design/, 'Smile Design'],
      [/dental-implants|precision-implants/, 'Implants'],
      [/nervous/, 'Nervous Patient Care'],
      [/invisalign|clear-aligners/, 'Invisalign'],
      [/composite-bonding/, 'Composite Bonding'],
      [/veneers/, 'Veneers'],
      [/whitening/, 'Whitening'],
      [/general-dentistry|restorative/, 'Restorative Dentistry'],
      [/cosmetic/, 'Cosmetic Dentistry'],
    ];
    return routes.find(([pattern]) => pattern.test(path))?.[1] || '';
  }
  let preferred = assessmentOnly
    ? 'Signature Assessment'
    : allowed.includes(requested)
      ? requested
      : pageInterest();

  // Retain the original controls: native option editing is not exposed by MCP.
  // This is the existing compatibility mapping, including submitted values.
  function prepareOptions(select) {
    const previous = select.value;
    const assessmentValue = (value) => /^(Fast Track|Signature Assessment(?:\s*✦)?)$/.test(value);
    const assessment = [...select.options].find((o) => assessmentValue(o.value));
    if (assessment) {
      assessment.textContent = 'Signature Assessment ✦';
      assessment.value = 'Signature Assessment';
      if (select.options[1] !== assessment)
        select.insertBefore(assessment, select.options[1] || null);
    }
    let design = [...select.options].find((o) => o.value === 'Smile Design');
    if (!design) {
      design = new Option('Smile Design', 'Smile Design');
      select.append(design);
    }
    if (![...select.options].some((option) => option.value === 'Implants'))
      select.append(new Option('Implants', 'Implants'));
    const unsure = [...select.options].find((o) => /not sure|don.t know/i.test(o.textContent));
    if (unsure && select.lastElementChild !== unsure) select.append(unsure);
    select.value = assessmentValue(previous) ? 'Signature Assessment' : previous;
  }

  function updateIntro(select) {
    const wrapper =
      select.closest('.vip-form_wrapper') ||
      select.closest('.tdb-vip-drawer-body') ||
      select.closest('section');
    const intro = wrapper?.querySelector('[data-tdb-vip-intro]');
    if (!intro) return;
    const title = wrapper.querySelector('.vip-form_top .text-style-tagline');
    const buttons = [...wrapper.querySelectorAll('input[type="submit"]')];
    if (!originalFormCopy.has(wrapper))
      originalFormCopy.set(wrapper, {
        title: title?.textContent === 'Implant Waiting List' ? 'Join VIP' : title?.textContent,
        buttons: buttons.map((button) => ({
          value:
            button.value === 'Join the Implant Waiting List'
              ? 'Request an Appointment'
              : button.value,
          defaultValue:
            button.defaultValue === 'Join the Implant Waiting List'
              ? 'Request an Appointment'
              : button.defaultValue,
        })),
      });
    const originals = originalFormCopy.get(wrapper);
    const implant = select.value === 'Implants';
    if (title) {
      const text = implant ? 'Implant Waiting List' : originals.title;
      if (title.textContent !== text) title.textContent = text;
    }
    buttons.forEach((button, index) => {
      const value = implant ? 'Join the Implant Waiting List' : originals.buttons[index].value;
      const defaultValue = implant
        ? 'Join the Implant Waiting List'
        : originals.buttons[index].defaultValue;
      if (button.value !== value) button.value = value;
      if (button.defaultValue !== defaultValue) button.defaultValue = defaultValue;
    });
    if (implant) {
      const copy =
        'Dental implant treatment is coming to The Dental Barns in January 2027. Join our implant waiting list and we will contact you with details of assessments and appointment availability.';
      if (intro.textContent !== copy) intro.textContent = copy;
      return;
    }
    const value = select.value;
    const treatments = {
      Veneers: 'porcelain veneers',
      'Composite Bonding': 'composite bonding',
      Invisalign: 'Invisalign',
      Whitening: 'teeth whitening',
      'Cosmetic Dentistry': 'cosmetic dentistry',
      'Restorative Dentistry': 'restorative dental care',
    };
    const local = /sutton-coldfield/.test(path)
      ? ' near Sutton Coldfield'
      : /tamworth/.test(path)
        ? ' near Tamworth'
        : '';
    const access =
      'Join The Dental Barns VIP for private access to a Signature Assessment ✦ with Dr Keely.';
    let copy = 'Access Signature Assessment ✦ and Smile Design appointments at The Dental Barns.';
    if (value === 'Smile Design')
      copy =
        'Prefer to start with a conversation? Join the Smile Design Waitlist. Limited appointments are released from time to time, with booking links shared exclusively with our waitlist.';
    else if (treatments[value]) copy = 'Considering ' + treatments[value] + local + '? ' + access;
    else if (value === 'Nervous Patient Care')
      copy =
        'Feeling nervous about dental care? ' +
        access +
        ' We will take time to understand your concerns.';
    else if (value === 'Signature Assessment') copy = access;
    else if (/not sure|don.t know/i.test(value))
      copy = 'You do not need to know which treatment you need. ' + access;
    if (intro.textContent !== copy) intro.textContent = copy;
  }

  function render(select) {
    select.classList.toggle('is-filled', !!select.value);
    select.classList.toggle('placeholder', !select.value);
    if (!campaign) updateIntro(select);
  }

  function initialise(select) {
    if (!campaign) prepareOptions(select);
    if (
      !select.value &&
      !window.TDBFormsLoader?.wasEdited(select) &&
      preferred &&
      [...select.options].some((option) => option.value === preferred)
    )
      select.value = preferred;
    render(select);
  }

  const drawerLabel = campaign
    ? null
    : preferred === 'Implants'
      ? 'Join the Implant Waiting List'
      : /\/services\/smile-design$/.test(path)
        ? 'Join the Smile Design Waitlist'
        : /\/services\/(?:fast-track|signature-assessment)$/.test(path)
          ? 'Secure your appointment'
          : /\/(?:treatments|areas|pricing)\//.test(path) &&
              /veneers|bonding|invisalign|clear-aligners|whitening/.test(path)
            ? 'Start with a Signature Assessment ✦'
            : 'Join VIP';
  function updateDrawerLabel() {
    if (!drawerLabel) return;
    const drawer = document.getElementById('tdb-vip-drawer');
    const text = drawer?.querySelector('.tdb-vip-drawer-label');
    const handle = drawer?.querySelector('.tdb-vip-drawer-handle');
    if (text && text.textContent !== drawerLabel) text.textContent = drawerLabel;
    if (handle && handle.getAttribute('aria-label') !== drawerLabel)
      handle.setAttribute('aria-label', drawerLabel);
  }

  function fieldStates(root = document) {
    root
      .querySelectorAll(
        '#vip-drawer-form input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]),#vip-drawer-form textarea',
      )
      .forEach((field) => {
        field.classList.toggle('is-filled', Boolean(String(field.value || '').trim()));
      });
  }
  document.addEventListener('input', (event) => {
    if (event.target.closest?.('#vip-drawer-form')) fieldStates();
  });
  document.addEventListener('change', (event) => {
    if (event.target.closest?.('#vip-drawer-form')) fieldStates();
  });
  document.addEventListener('reset', (event) => {
    if (event.target.matches?.(FORMS))
      queueMicrotask(() => {
        if (event.defaultPrevented) return;
        // Native reset owns values; rendering must not reapply page suggestions.
        event.target.querySelectorAll(SELECT).forEach(render);
        fieldStates();
        window.TDBForms?.refresh(event.target);
      });
  });
  window.addEventListener('pageshow', () => {
    document.querySelectorAll(SELECT).forEach(render);
    fieldStates();
    window.TDBForms?.refresh();
  });

  function scan(root) {
    const selector = SELECT;
    const candidates = [
      ...(root.matches?.(selector) ? [root] : []),
      ...root.querySelectorAll(selector),
    ];
    const selects = candidates.filter((node) => node.matches(SELECT));
    selects.forEach((select) => {
      if (seen.has(select)) return;
      seen.add(select);
      initialise(select);
    });
  }

  async function share(trigger) {
    if (trigger.getAttribute('aria-busy') === 'true') return;
    trigger.setAttribute('aria-busy', 'true');

    let notice = trigger.parentElement.querySelector('[data-tdb-vip-share-status]');
    if (!notice) {
      notice = document.createElement('div');
      notice.setAttribute('data-tdb-vip-share-status', '');
      notice.setAttribute('role', 'status');
      notice.className = 'text-size-small';
      trigger.after(notice);
    }
    notice.textContent = '';
    trigger.parentElement.querySelector('[data-tdb-vip-share-link]')?.remove();

    const campaignPath = /^\/vip\/[a-z0-9-]+$/.test(path) ? path : '/vip/become-a-patient';
    const data = {
      title: 'The Dental Barns',
      text: 'Join The Dental Barns VIP waiting list.',
      url: 'https://www.thedentalbarns.co.uk' + campaignPath,
    };
    let dismissed = false;
    try {
      try {
        if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
          await navigator.share(data);
          return;
        }
      } catch (error) {
        // Aborting can also mean the device has no share targets. Offer the
        // link without touching the clipboard when someone dismisses a sheet.
        dismissed = error?.name === 'AbortError';
      }
      if (!dismissed) {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(data.url);
            notice.textContent = 'Link copied. Paste it into a message to your friend.';
            return;
          }
        } catch {
          // Embedded browsers can block both APIs. Keep the URL accessible.
        }
      }
      const link = document.createElement('input');
      link.type = 'text';
      link.readOnly = true;
      link.value = data.url;
      link.className = 'form_input w-input';
      link.setAttribute('data-tdb-vip-share-link', '');
      link.setAttribute('aria-label', 'VIP page link to copy');
      link.style.userSelect = 'text';
      link.style.webkitUserSelect = 'text';
      notice.textContent = 'Copy this link to share it with a friend.';
      notice.after(link);
      if (!dismissed) {
        link.focus({ preventScroll: true });
        link.select();
      }
    } finally {
      trigger.removeAttribute('aria-busy');
    }
  }

  document.addEventListener(
    'change',
    (event) => {
      const select = event.target;
      if (!select.matches?.(SELECT)) return;
      render(select);
    },
    true,
  );
  document.addEventListener('focusin', (event) => {
    if (event.target.matches?.(SELECT)) render(event.target);
  });
  // The drawer contains bubbling clicks so its backdrop stays closed.
  // Capture this explicit action while the visitor's activation is current.
  document.addEventListener(
    'click',
    (event) => {
      const trigger = event.target.closest?.(SHARE);
      if (!trigger) return;
      event.preventDefault();
      share(trigger);
    },
    true,
  );
  document.addEventListener('keydown', (event) => {
    const trigger = event.target.closest?.(SHARE);
    if (
      !trigger ||
      event.defaultPrevented ||
      ![' ', 'Enter'].includes(event.key) ||
      trigger.tagName === 'BUTTON' ||
      (trigger.matches('a[href]') && event.key === 'Enter')
    )
      return;
    event.preventDefault();
    if (!event.repeat) trigger.click();
  });

  window.TDBVIPInterest = Object.freeze({
    fromCalculator(value) {
      preferred =
        !assessmentOnly && ['Smile Design', 'Implants'].includes(value)
          ? value
          : 'Signature Assessment';
      document.querySelectorAll(SELECT).forEach((select) => {
        if ([...select.options].some((option) => option.value === preferred))
          select.value = preferred;
        render(select);
      });
      window.TDBForms?.refresh();
    },
  });
  window.TDBVIPForm = Object.freeze({
    version: '1.4.0',
    refresh: () => {
      scan(document);
      document.querySelectorAll(SELECT).forEach(render);
      fieldStates();
      updateDrawerLabel();
    },
  });
  function start() {
    scan(document);
    fieldStates();
    updateDrawerLabel();
    // Existing multiline-copy compatibility; appearance remains in native classes.
    document.querySelectorAll('p,div').forEach((el) => {
      if (
        !el.children.length &&
        /\n\s*\n/.test(el.textContent) &&
        /Signature Assessment|Smile Design/.test(el.textContent)
      )
        el.setAttribute('data-tdb-copy-paragraphs', 'true');
    });
    new MutationObserver((records) => {
      let drawerChanged = false;
      for (const record of records) {
        if (record.target.closest?.('#tdb-vip-drawer')) drawerChanged = true;
        for (const node of record.addedNodes)
          if (node.nodeType === 1) {
            scan(node);
            if (node.id === 'tdb-vip-drawer' || node.querySelector('#tdb-vip-drawer'))
              drawerChanged = true;
          }
      }
      if (drawerChanged) updateDrawerLabel();
    }).observe(document.body, { childList: true, subtree: true });
    window.TDBForms?.refresh();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
