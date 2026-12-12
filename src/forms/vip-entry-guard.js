/* Generated into the VIP template only. No network request on installation.
 * Listen ahead of the quick drawer so native validation sees the prepared value.
 */
(() => {
  'use strict';
  if (!/^\/vip\/[^/]+\/?$/i.test(location.pathname) || window.TDBVIPGuard) return;
  window.TDBVIPGuard = true;
  const active = new Map();
  const registered = (f) =>
    window.TDBVIPContact && window.TDBVIPForm && window.jQuery?.data(f, '.w-form')?.handler;
  const ready = (f) =>
    registered(f) && (!window.TDBFormsLoader || window.TDBFormsLoader.status().loaded);
  function cancel(f) {
    const task = active.get(f);
    if (!task) return;
    clearTimeout(task.timer);
    active.delete(f);
    f.removeAttribute('aria-busy');
  }
  function wait(f, button) {
    const task = {};
    active.set(f, task);
    f.setAttribute('aria-busy', 'true');
    function wake() {
      if (active.get(f) !== task || !ready(f)) return;
      cancel(f);
      if (
        button?.isConnected &&
        button.form === f &&
        !button.disabled &&
        f.getClientRects().length &&
        !f.closest('[inert]')
      )
        button.click();
    }
    function retry() {
      if (active.get(f) !== task) return;
      cancel(f);
      const hint = document.createElement('p');
      hint.dataset.vipRetry = '';
      hint.setAttribute('role', 'alert');
      hint.textContent = 'Your details are still here. Please try again.';
      const practice = document.querySelector('a[href^="tel:"]')?.getAttribute('href');
      if (/^tel:\+?\d{7,15}$/.test(practice)) {
        const link = document.createElement('a');
        link.href = practice;
        link.textContent = 'Call the practice';
        link.style.cssText = 'color:inherit;text-decoration:underline';
        hint.append(' ', link);
      }
      f.append(hint);
    }
    task.wake = wake;
    task.timer = setTimeout(retry, 8000);
    if (window.TDBFormsLoader) window.TDBFormsLoader.load().then(wake, retry);
    window.Webflow?.push?.(() => setTimeout(wake, 0));
  }
  function guard(e) {
    const submit = e.type === 'submit';
    const b = submit ? e.submitter : e.target.closest?.('input[type=submit],button[type=submit]');
    const f = submit ? e.target : b?.form;
    if (
      !f?.matches('#vip-inline-form,#vip-drawer-form,#email-form') ||
      !f.matches('form[ms-code-submit-form]') ||
      e.defaultPrevented
    )
      return;
    if (!f.hasAttribute('data-tdb-sending') && !active.has(f)) {
      f.querySelector('[data-vip-retry]')?.remove();
      if (ready(f)) {
        if (window.TDBVIPContact.prepare(f)) {
          if (submit) window.TDBVIPContact.watch(f);
          return;
        }
      } else wait(f, b || f.querySelector('[type=submit]'));
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  for (const type of ['click', 'submit']) addEventListener(type, guard, true);
  for (const type of ['input', 'change', 'reset'])
    addEventListener(type, (e) => cancel(e.target.form || e.target), true);
  const stop = () => active.forEach((_, f) => cancel(f));
  addEventListener('pagehide', stop);
  addEventListener('close', stop, true);
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') stop();
    },
    true,
  );
  addEventListener(
    'pointerdown',
    (e) => {
      if (active.size && !e.target.closest?.('[type=submit]')) stop();
    },
    true,
  );
  addEventListener('tdb:vip-contact-ready', () =>
    queueMicrotask(() => active.forEach((task) => task.wake())),
  );
})();
