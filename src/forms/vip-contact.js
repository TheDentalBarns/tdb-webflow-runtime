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
