/* Home's form is fetched only on open. Webflow remains the submission owner. */
(() => {
  'use strict';
  if (window.TDBVIPContent) return;
  const markup =
    '<div class="vip-form_wrapper tdb-vip-surface"><div class="vip-form_btm tdb-vip-form-btm"><p data-tdb-vip-intro="true" data-tdb-copy-paragraphs="true" class="text-size-medium tdb-vip-intro tdb-flat-bottom-medium tdb-copy-paragraphs">Access Signature Assessment ✦ and Smile Design appointments at The Dental Barns.</p><div class="w-form"><form id="vip-drawer-form" name="email-form" data-name="Email Form" method="get" ms-code-submit-form="" class="form_container" data-wf-page-id="677cf86df9952f978d94d8a9" data-wf-element-id="1a81a875-96cc-14f3-2f27-56aec919cb8f"><input class="form_input tdb-vip-input w-input" autocomplete="given-name" maxlength="256" name="Name" data-name="Name" placeholder="First Name *" type="text" id="Drawer-First-Name" required=""><input class="form_input tdb-vip-input w-input" autocomplete="family-name" maxlength="256" name="Last-Name" data-name="Last Name" placeholder="Last Name *" type="text" id="Drawer-Last-Name" required=""><input class="form_input tdb-vip-input w-input" autocomplete="tel" maxlength="256" name="phone" inputmode="numeric" data-name="phone" pattern="^(?:\\+447\\d{9}|447\\d{9}|07\\d{9}|7\\d{9})$" placeholder="Mobile Number *" title="Please enter a valid UK mobile number. This is how we\'ll contact you about your VIP enquiry." type="tel" id="Drawer-Mobile" required=""><input class="form_input tdb-vip-input w-input" autocomplete="email" maxlength="256" name="Email" data-name="Email" placeholder="Email *" type="email" id="Drawer-Email" required=""><div><label for="Drawer-Treatment-Of-Interest" class="tdb-vip-treatment-label">I\'m interested in...</label><select id="Drawer-Treatment-Of-Interest" name="Treatment-Of-Interest" data-name="Treatment Of Interest" required="" class="form_select tdb-vip-select placeholder w-select"><option value="">Select Treatment or Service *</option><option value="Cosmetic Dentistry">Cosmetic Dentistry</option><option value="Restorative Dentistry">Restorative &amp; General Dentistry</option><option value="Invisalign">Invisalign®</option><option value="Composite Bonding">Composite Bonding</option><option value="Veneers">Veneers</option><option value="Whitening">Whitening</option><option value="Nervous Patient Care">Nervous Patient Care</option><option value="Fast Track">Fast Track ✦ Appointment</option><option value="I’m not sure">I\'m not sure</option></select></div><div class="form-checkboxes tdb-flat-consents"><label class="w-checkbox form_checkbox"><div class="w-checkbox-input w-checkbox-input--inputType-custom form_checkbox-icon tdb-vip-checkbox"></div><input type="checkbox" name="Marketing" id="Drawer-Marketing" data-name="Marketing" required=""><span class="text-size-tiny text-color-secondary tdb-vip-consent-label w-form-label" for="Marketing">I agree to The Dental Barns contacting me when new appointments become available.</span></label><label class="w-checkbox form_checkbox tdb-flat-consent-second"><div class="w-checkbox-input w-checkbox-input--inputType-custom form_checkbox-icon tdb-vip-checkbox"></div><input type="checkbox" name="Checkbox" id="Drawer-Consent" data-name="Checkbox" required=""><span class="text-size-tiny text-color-secondary tdb-vip-consent-label w-form-label" for="Checkbox">I agree to The Dental Barns sharing details of my enquiry with its advertising partners to help other patients find the practice.</span></label></div><div class="button-group tdb-flat-form-submit"><input type="submit" data-wait="Please wait..." data-wf-event-ids="157045962" class="button submit-button tdb-vip-submit w-button" value="Request an Appointment"></div><div class="text-size-tiny text-color-secondary tdb-vip-fine-print tdb-flat-fineprint">🔒 <strong>Your privacy is our promise.</strong> We’ll use your details to manage your VIP enquiry, tell you when appointments become available and understand how people find The Dental Barns. You can ask us to stop contacting you at any time. <a href="/privacy-policy"><strong>Read our Privacy Notice</strong></a><strong>.</strong></div></form><div class="succes-message tdb-vip-success w-form-done"><div class="succes-message_container"><div>Thank you. Your VIP enquiry has been received. We’ll be in touch with the next step for the route you selected.</div><a href="#" data-tdb-vip-share="" role="button" class="button tdb-vip-share">Share with a Friend</a></div></div><div class="tdb-vip-error w-form-fail"><div>Oops! Something went wrong while submitting the form. Please contact us for more information.</div></div></div></div><div class="tdb-vip-barns is-vip-artwork-pending"><img src="https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac9119d7e007fc273d48477_tdb-barn-window-light.min.svg" loading="lazy" alt="" class="feature-item_door-image opaque-75"><img src="https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac9119d7e007fc273d48477_tdb-barn-window-light.min.svg" loading="lazy" alt="" class="feature-item_door-image opaque-75"><img src="https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac9119d7e007fc273d48477_tdb-barn-window-light.min.svg" loading="lazy" alt="" class="feature-item_door-image opaque-75"><img src="https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac9119d7e007fc273d48477_tdb-barn-window-light.min.svg" loading="lazy" alt="" class="feature-item_door-image opaque-75"><img src="https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac9119d7e007fc273d48477_tdb-barn-window-light.min.svg" loading="lazy" alt="" class="feature-item_door-image opaque-75"></div></div>';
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
