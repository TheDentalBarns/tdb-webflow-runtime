/* Home's form is fetched only on open. Webflow remains the submission owner. */
(() => {
  'use strict';
  if (window.TDBVIPContent) return;
  const markup = __TDB_VIP_CONTENT__;
  const mounts = new WeakMap();

  function nativeForms() {
    return new Promise((resolve, reject) => {
      const deadline = Date.now() + 15000;
      function check() {
        const forms = window.Webflow?.require?.('forms');
        if (forms?.ready && window.jQuery) return resolve(forms);
        if (Date.now() >= deadline) return reject(new Error('Webflow forms unavailable'));
        setTimeout(check, 100);
      }
      check();
    });
  }

  // Reuse the published Webflow controls before the campaign drawer is mounted.
  // Field names, form registration and the unique drawer IDs stay intact.
  function campaignContent(fragment) {
    if (!/^\/vip\/[^/]+\/?$/i.test(location.pathname)) return;
    const source = document.getElementById('vip-inline-form')?.closest('.vip-form_wrapper');
    if (!source) throw new Error('Native VIP campaign form missing');
    for (const selector of ['[data-tdb-vip-intro]', 'select', 'input[type="submit"]']) {
      const original = source.querySelector(selector);
      const slot = fragment.querySelector(selector);
      if (!original || !slot) throw new Error('Native VIP form control missing');
      const node = original.cloneNode(true);
      node.classList.add(...slot.classList);
      if (slot.id) node.id = slot.id;
      if (node.matches('select')) {
        const selected = [...node.options].findIndex((option) => option.defaultSelected);
        node.selectedIndex = selected >= 0 ? selected : 0;
      } else if (node.matches('input')) {
        node.disabled = false;
        node.classList.remove('w-form-loading');
        // Webflow retains its original button label while an enquiry is pending.
        const pending = window.jQuery?.data(original.form, '.w-form');
        if (pending?.label != null && original.value === original.dataset.wait)
          node.value = pending.label;
      }
      slot.replaceWith(node);
    }
  }

  async function prepare(drawer) {
    const body = drawer.querySelector('.tdb-vip-drawer-body');
    if (!body) throw new Error('VIP content mount missing');
    let form = body.querySelector('#vip-drawer-form');
    if (!form) {
      const template = document.createElement('template');
      template.innerHTML = markup;
      campaignContent(template.content);
      body.append(template.content);
      body.setAttribute('data-tdb-vip-content', '');
      form = body.querySelector('#vip-drawer-form');
      form.setAttribute('data-wf-page-id', document.documentElement.dataset.wfPage || '');
    }
    const forms = await nativeForms();
    const $ = window.jQuery;
    if (!$.data(form, '.w-form')?.handler) {
      // Webflow's ready() discovers inserted forms but also resets existing
      // submit buttons. Preserve the footer's pending/success state and values.
      const previous = [...document.querySelectorAll('.w-form form')]
        .filter((node) => node !== form)
        .map((node) => ({
          state: $.data(node, '.w-form'),
          success: $.data(node, '.w-form')?.success,
          buttons: [...node.querySelectorAll('[type="submit"]')].map((button) => ({
            button,
            disabled: button.disabled,
            value: button.value,
            loading: button.classList.contains('w-form-loading'),
          })),
        }));
      try {
        forms.ready();
      } finally {
        previous.forEach(({ state, success, buttons }) => {
          if (state) state.success = success;
          buttons.forEach(({ button, disabled, value, loading }) => {
            button.disabled = disabled;
            button.value = value;
            button.classList.toggle('w-form-loading', loading);
          });
        });
      }
      if (!$.data(form, '.w-form')?.handler) throw new Error('VIP form registration failed');
    }
    window.TDBVIPForm?.refresh();
    window.TDBForms?.refresh(body);
    drawer.setAttribute('data-tdb-vip-content-ready', '');
    if (window.TDBVIPGuard) window.dispatchEvent(new Event('tdb:vip-contact-ready'));
    return body;
  }

  function mount(drawer) {
    if (!mounts.has(drawer)) {
      const flight = prepare(drawer).catch((error) => {
        mounts.delete(drawer);
        throw error;
      });
      mounts.set(drawer, flight);
    }
    return mounts.get(drawer);
  }
  window.TDBVIPContent = Object.freeze({ mount });
})();
