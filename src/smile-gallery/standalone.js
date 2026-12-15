/* Smile Gallery v2.2.1. Native CMS grid, review-style filters, comparisons and shared motion. */
(() => {
  'use strict';
  if (window.TDBSmilePage) return;
  const base = new URL('./', document.currentScript.src);
  let instance, flight;
  const key = 'tdb-smile-gallery-view';
  const savedKey = 'tdb-saved-smiles-v1';
  const slug = (text) =>
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[®™]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const getSaved = () => {
    try {
      return JSON.parse(sessionStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  };
  function nativeCases() {
    const source = document.querySelector('[data-smile-page-source]');
    if (!source) throw Error('Gallery CMS source missing');
    const cases = [...source.querySelectorAll('[data-tdb-sg-case]')].map((node) => {
      const text = (field) =>
        (node.querySelector(`[data-tdb-sg-${field}]`)?.textContent || '')
          .trim()
          .replace(/\s+/g, ' ');
      const image = node.querySelector('[data-tdb-sg-image]');
      if (!image?.src || !text('title')) throw Error('Incomplete gallery case');
      return {
        node,
        item: node.closest('.w-dyn-item') || node,
        id: image.getAttribute('src'),
        // The CMS slug ends in the permanent public case number (including leading zeroes).
        code: node.dataset.smileSlug?.match(/-(\d{3,8})$/)?.[1],
        title: text('title'),
        description: text('description'),
        image: { src: image.src, alt: image.alt, srcset: image.srcset, sizes: image.sizes },
        price: text('price-value'),
        duration: text('duration-value'),
        clinician: text('clinician-value'),
        gender: ['male', 'female'].includes(text('gender-value').toLowerCase())
          ? text('gender-value').toLowerCase()
          : '',
        treatments: [
          ...new Set(
            [...node.querySelectorAll('[data-tdb-sg-treatment-name]')].map((n) =>
              n.textContent.trim(),
            ),
          ),
        ],
      };
    });
    const price = (item) =>
      Number(item.price.replace(/,/g, '').match(/\d+(?:\.\d+)?/)?.[0] || Infinity);
    cases.sort((a, b) => price(a) - price(b));
    if (!cases.length) throw Error('Gallery has no published cases');
    return { version: 1, feed: 'smiles', total: cases.length, cases };
  }
  function savedSmiles(items) {
    const byCode = new Map();
    for (const item of items) {
      if (!item.code) continue;
      // Never link to an arbitrary photo if a duplicate number is published.
      byCode.set(item.code, byCode.has(item.code) ? null : item);
    }
    for (const item of items) if (!byCode.get(item.code)) item.code = null;
    const valid = (values) => new Set(values.filter((v) => byCode.get(v)));
    const read = () => {
      try {
        const values = JSON.parse(localStorage.getItem(savedKey));
        return valid(Array.isArray(values) ? values : []);
      } catch {
        return new Set();
      }
    };
    let codes = read();
    let temporary = false;
    return {
      byCode,
      valid,
      get codes() {
        return codes;
      },
      get temporary() {
        return temporary;
      },
      refresh() {
        if (!temporary) codes = read();
      },
      toggle(code) {
        if (!byCode.get(code)) return;
        this.refresh();
        if (!codes.delete(code)) codes.add(code);
        this.save();
      },
      clear() {
        codes.clear();
        this.save();
      },
      save() {
        try {
          if (codes.size) localStorage.setItem(savedKey, JSON.stringify([...codes]));
          else localStorage.removeItem(savedKey);
          temporary = false;
        } catch {
          temporary = true;
        }
      },
    };
  }

  const getAction = (root, name) => root.querySelector('[data-smile-action="' + name + '"]');
  const setLabel = (button, text) => {
    button.querySelector('span').textContent = text;
  };

  function veneerLabel(name, description) {
    // The gallery has no count field. Only use explicit porcelain veneer
    // quantities in the published copy, never fees, tooth numbers or durations.
    const words =
      'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(
        ' ',
      );
    const number = (value) => (/^[1-9]\d?$/.test(value) ? Number(value) : words.indexOf(value) + 1);
    const copy = description
      .toLowerCase()
      .replace(/\breplacement of (\w+) existing porcelain (veneers?)\b/g, '$1 porcelain $2')
      .replace(/\bexisting (porcelain veneers?) (?:were|was) (?:then )?replaced\b/g, '$1');
    const pattern =
      /\b(\w+)(?: upper and (\w+) lower)?(?: upper)?(?: teeth were (?:then )?restored with)? (?:individually crafted )?(?:e\.max® )?porcelain veneers?\b/g;
    const matches = [...copy.matchAll(pattern)].filter((match) => number(match[1]));
    if (matches.length !== 1) return name;
    const [match] = matches;
    const [, first, second] = match;
    if (/(?:[-–—]|\bto|\bor)\s*$/.test(copy.slice(0, match.index)) || (second && !number(second)))
      return name;
    const count = number(first) + (second ? number(second) : 0);
    if (count === 1) return 'e.max® Porcelain Veneer';
    return count <= 32 ? name + ' (x' + count + ')' : name;
  }

  // These two origins serve the server-rendered gallery preview routes.
  const hasSmilePreviews =
    location.origin === 'https://www.thedentalbarns.co.uk' ||
    location.origin === 'https://dentalbarns.webflow.io';

  function whatsAppSmile(item, direct) {
    const timing = [
      item.duration && '🕒 ' + item.duration.toLowerCase(),
      item.price && '🏷️ ' + item.price,
    ]
      .filter(Boolean)
      .join(' | ');
    const treatments = item.treatments.map((name) => {
      if (name === 'Enlighten® Teeth Whitening') return 'Enlighten® Whitening';
      if (name === 'Composite Bonding') return 'Composite bonding';
      if (name === 'e.max® Porcelain Veneers') return veneerLabel(name, item.description);
      return name;
    });
    const profile =
      item.clinician === 'Dr Keely Thorne'
        ? 'https://www.thedentalbarns.co.uk/team-members/dr-keely-thorne'
        : '';
    // The gallery must be the first URL for a smile preview. WhatsApp sends
    // plain text, so keep the profile URL alongside the clinician below it.
    const link = hasSmilePreviews
      ? new URL('/tdb-content/share/' + item.code, location.origin).href
      : direct.href;
    return [
      timing,
      treatments.length && ['*Treatment*', ...treatments.map((name) => '💎 ' + name)].join('\n'),
      'Explore this smile and find inspiration for yours at The Dental Barns.',
      link,
      item.clinician &&
        ['*Cosmetic Lead*', '💫 ' + item.clinician, profile].filter(Boolean).join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  function shareSmiles(host, sheet, item, codes) {
    // A link only includes the selected public references. Never inherit campaign
    // query strings, a visitor's filters or their other favourites.
    const group = item ? 'smile' : 'smiles';
    const ids = item ? item.code : codes.join('.');
    const direct = new URL('/smile-gallery', location.origin);
    direct.hash = group + '=' + ids;
    // Keep direct links for email, other hosts and oversize collections.
    // Preview crawlers need the public case numbers in the request path.
    const url =
      hasSmilePreviews && (!codes || codes.length <= 100)
        ? new URL('/tdb-content/' + group + '/' + ids, location.origin)
        : direct;
    const title = item ? item.title : 'My saved smiles';
    const facts = item
      ? [item.clinician, item.price, item.duration].filter(Boolean).join(' · ')
      : '';
    const summary = item
      ? item.treatments.join(' · ')
      : codes.length + (codes.length === 1 ? ' smile' : ' smiles') + ' from The Dental Barns';
    const text = [title, summary, facts, item ? 'The Dental Barns' : ''].filter(Boolean).join('\n');
    const image = sheet.querySelector('.smile-share_preview img');
    if (item) {
      image.alt = item.image.alt || 'Before and after';
      image.src = item.image.src;
    } else image.remove();
    sheet.querySelector('.smile-share_top span').textContent = item
      ? 'Share this smile'
      : 'Share collection';
    sheet.querySelector('h3').textContent = title;
    const [treatment, details] = sheet.querySelectorAll('p');
    treatment.textContent = summary;
    details.textContent = item
      ? facts
      : 'Anyone with the link can view this selection without signing in. Later changes stay private.';
    const caption = item ? whatsAppSmile(item, direct) : text + '\n' + url.href;
    sheet.querySelector('a').href = 'https://wa.me/?text=' + encodeURIComponent(caption);
    const greeting = item
      ? 'I’d like to discuss this smile.'
      : 'I’d like to discuss these saved smiles.';
    sheet.querySelector('.smile-share_email').href =
      'mailto:smiles@thedentalbarns.com?subject=' +
      encodeURIComponent('Smile Gallery — ' + title) +
      '&body=' +
      encodeURIComponent(
        ['Hello The Dental Barns,', '', greeting, '', text, direct.href]
          .join('\n')
          .replace(/\n/g, '\r\n'),
      );
    const feedback = sheet.querySelector('[role="status"]');
    const manualCopy = () => {
      if (!sheet.open) return;
      const field = feedback.querySelector('input');
      field.value = url.href;
      feedback.hidden = false;
      field.focus();
      field.select();
    };
    const copy = getAction(sheet, 'copy');
    const copyLabel = copy.textContent.trim();
    let resetCopy;
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        if (!sheet.open) return;
        clearTimeout(resetCopy);
        feedback.hidden = true;
        setLabel(copy, 'Copied');
        copy.classList.add('is-copied');
        resetCopy = setTimeout(() => {
          copy.classList.remove('is-copied');
          setLabel(copy, copyLabel);
        }, 2200);
      } catch {
        manualCopy();
      }
    };
    let closing = false;
    const closeShare = async () => {
      if (closing || !sheet.open) return;
      closing = true;
      // Take over from the displayed frame, even during a fast dismissal.
      if (sheet.getAnimations && document.documentElement.dataset.tdbMotion === 'full') {
        const panel = getComputedStyle(sheet);
        const from = panel.transform;
        const alpha = panel.opacity;
        // Safari does not consistently expose computed ::backdrop opacity.
        sheet.style.setProperty('--exit-from', from);
        sheet.style.setProperty('--exit-alpha', alpha);
        sheet.dataset.exiting = '';
        const exit = sheet
          .getAnimations()
          .find((track) => track.animationName === 'tdb-share-exit');
        if (exit) await exit.finished.catch(() => {});
      }
      if (sheet.open) sheet.close();
    };
    if (navigator.share) {
      const more = getAction(sheet, 'more');
      more.hidden = false;
      more.onclick = async () => {
        try {
          await navigator.share({ title, text, url: url.href });
          closeShare();
        } catch (error) {
          if (error.name !== 'AbortError') manualCopy();
        }
      };
    }
    sheet.querySelector('.tdb-drawer_close').onclick = closeShare;
    sheet.onclick = (event) => {
      if (event.target === sheet) closeShare();
    };
    sheet.oncancel = (event) => {
      event.preventDefault();
      closeShare();
    };
    sheet.onkeydown = (event) => event.stopPropagation();
    sheet.onclose = () => {
      clearTimeout(resetCopy);
      sheet.remove();
    };
    host.append(sheet);
    sheet.showModal();
  }
  async function mount() {
    if (instance || flight) return flight;
    const page = document.querySelector('[data-tdb-smile-page]');
    if (!page || !window.TDBConsent?.allows()) return;
    flight = initialize(page).finally(() => {
      flight = null;
    });
    return flight;
  }
  function comparison(photo, original, listen) {
    const registrations = [];
    const register = listen;
    listen = (node, type, handler, options) => {
      register(node, type, handler, options);
      registrations.push(() => node.removeEventListener(type, handler, options));
    };
    const nativeBefore = photo.querySelector('[data-smile-before-image]');
    const before = nativeBefore ? null : document.createElement('div');
    const after = nativeBefore ? null : document.createElement('div');
    if (before) before.className = 'smile-comparison_before';
    if (after) after.className = 'smile-comparison_after';
    const images = nativeBefore
      ? [nativeBefore, original]
      : [before, after].map((layer) => {
          const image = document.createElement('img');
          image.alt = '';
          image.draggable = false;
          image.loading = 'lazy';
          image.decoding = 'async';
          layer.append(image);
          return image;
        });
    // A native range covering the photo steals Android taps and changes value
    // before a vertical pan is recognised. Only the divider is a drag target.
    const range = document.createElement('div');
    range.className = 'smile-comparison_control';
    range.tabIndex = 0;
    range.setAttribute('role', 'slider');
    range.setAttribute('aria-valuemin', '0');
    range.setAttribute('aria-valuemax', '100');
    range.setAttribute('aria-orientation', 'horizontal');
    range.setAttribute('aria-label', 'Reveal before and after smile');
    const attributes = ['role', 'tabindex'].map((name) => [name, photo.getAttribute(name)]);
    let opener;
    if (photo.matches('[data-smile-grid-photo]')) {
      opener = document.createElement('button');
      opener.type = 'button';
      opener.className = 'smile-comparison_open';
      for (const name of ['aria-label', 'aria-haspopup', 'aria-controls'])
        if (photo.hasAttribute(name)) opener.setAttribute(name, photo.getAttribute(name));
      photo.setAttribute('role', 'group');
      photo.removeAttribute('tabindex');
      photo.append(opener);
    }
    const nativeHandle = photo.querySelector('[data-smile-divider]');
    const handle = nativeHandle || document.createElement('span');
    handle.classList.add('smile-comparison_handle');
    handle.setAttribute('aria-hidden', 'true');
    photo.dataset.smileComparison = 'true';
    original.hidden = !nativeBefore;
    original.draggable = false;
    if (!nativeBefore) photo.append(after, before);
    if (!nativeHandle) photo.append(handle);
    photo.append(range);
    let active = false,
      dragging = false,
      moved = false,
      value = 50,
      originValue = 50,
      originX = 0,
      originY = 0,
      axis = null,
      pointerId;
    const update = (next) => {
      value = Math.round(Math.max(0, Math.min(100, next)));
      photo.style.setProperty('--smile-reveal', value + '%');
      range.setAttribute('aria-valuenow', String(value));
      range.setAttribute('aria-valuetext', value + '% before, ' + (100 - value) + '% after');
    };
    listen(photo, 'pointerdown', (event) => {
      if (event.button !== 0 || event.isPrimary === false) return;
      // Do not cancel touchstart: native vertical scrolling and button clicks
      // remain available. Horizontal dragging starts only after axis detection.
      originX = event.clientX;
      originY = event.clientY;
      originValue = value;
      pointerId = event.pointerId;
      axis = null;
      active = true;
      dragging = range.contains(event.target);
      moved = false;
    });
    listen(photo, 'pointermove', (event) => {
      if (!active || event.pointerId !== pointerId) return;
      if (!axis) {
        const x = Math.abs(event.clientX - originX),
          y = Math.abs(event.clientY - originY);
        if (Math.max(x, y) < 8) return;
        moved = true;
        axis = x > y * 1.2 ? 'horizontal' : 'vertical';
        if (axis === 'horizontal' && dragging) {
          range.focus({ preventScroll: true });
          range.setPointerCapture?.(event.pointerId);
        }
      }
      if (axis !== 'horizontal' || !dragging) return;
      event.preventDefault();
      const width = photo.getBoundingClientRect().width;
      if (width) update(originValue + ((event.clientX - originX) / width) * 100);
    });
    const finish = (event) => {
      if (event.pointerId !== pointerId) return;
      active = dragging = false;
      if (event.type === 'pointercancel') moved = true;
      if (range.hasPointerCapture?.(event.pointerId)) range.releasePointerCapture(event.pointerId);
    };
    listen(photo, 'pointerup', finish);
    listen(photo, 'pointercancel', finish);
    listen(range, 'keydown', (event) => {
      event.stopPropagation();
      const next = {
        ArrowLeft: value - 1,
        ArrowDown: value - 1,
        ArrowRight: value + 1,
        ArrowUp: value + 1,
        PageDown: value - 10,
        PageUp: value + 10,
        Home: 0,
        End: 100,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      update(next);
    });
    listen(photo, 'dragstart', (event) => event.preventDefault());
    const refresh = () => {
      for (const image of images) {
        const src = original.getAttribute('src');
        // Resetting an unchanged responsive source can fire load again while a
        // cached CMS photo is already decoding.
        if (image.sizes !== original.sizes) image.sizes = original.sizes;
        if (image.srcset !== original.srcset) image.srcset = original.srcset;
        if (src && image.getAttribute('src') !== src) image.src = src;
      }
      moved = false;
      update(50);
    };
    refresh();
    return {
      refresh,
      ignoreClick(event) {
        const ignore =
          moved && (range.contains(event.target) || event.detail > 0 || !!event.pointerType);
        moved = false;
        return ignore;
      },
      destroy() {
        for (const remove of registrations) remove();
        for (const element of [before, after, nativeHandle ? null : handle, range, opener])
          element?.remove();
        nativeHandle?.classList.remove('smile-comparison_handle');
        for (const [name, value] of attributes)
          if (value === null) photo.removeAttribute(name);
          else photo.setAttribute(name, value);
        original.hidden = false;
        delete photo.dataset.smileComparison;
        photo.style.removeProperty('--smile-reveal');
      },
    };
  }
  async function initialize(page) {
    // Webflow exports its native controls as links/blocks. Keep their authored
    // content and styles, but give interactive controls native button behavior.
    for (const scope of [page, document.querySelector('[data-smile-case-drawer]')])
      for (const control of scope.querySelectorAll('[type="button"]:not(button)')) {
        const button = document.createElement('button');
        for (const { name, value } of control.attributes)
          if (name !== 'href') button.setAttribute(name, value);
        button.append(...control.childNodes);
        control.replaceWith(button);
      }
    const lifecycle = new AbortController(),
      { signal } = lifecycle;
    const load = (name, ready, type) =>
      window.TDBModules.load(new URL(name, base), { ready, type });
    const stage = page.querySelector('[data-smile-page-stage]');
    stage.id ||= 'smile-gallery-results';
    const status = page.querySelector('[data-smile-page-status]');

    const cleanup = [];
    const dispose = () => {
      lifecycle.abort();
      for (const release of cleanup.reverse()) release();

      page.removeAttribute('data-smile-page-ready');
      delete stage.dataset.smileContentReady;
      delete stage.dataset.smilePending;
      for (const photo of stage.querySelectorAll('[data-smile-grid-photo]')) {
        photo.tabIndex = -1;
        photo.setAttribute('aria-disabled', 'true');
      }
      instance = null;
    };
    delete stage.dataset.smileContentReady;
    page.setAttribute('aria-busy', 'true');
    page.querySelector('[data-smile-page-retry]').hidden = true;
    try {
      const payload = nativeCases();
      const saved = getSaved(),
        url = new URL(location.href);
      const favourites = savedSmiles(payload.cases);
      const readLink = () => {
        const params = new URLSearchParams(location.hash.slice(1));
        return {
          hasLink: params.has('smile') || params.has('smiles'),
          initialCase: favourites.byCode.get(params.get('smile')),
          shared: favourites.valid((params.get('smiles') || '').split('.')),
        };
      };
      const drawerRoot = document.querySelector('[data-smile-case-drawer]');
      const reading = drawerRoot.querySelector('[data-smile-case-reading]');
      const drawerPhoto = reading.querySelector('.smile-page_drawer-photo'),
        drawerImage = drawerPhoto.querySelector('img');
      const setCaseImage = (item, priority = false) => {
        drawerImage.loading = priority ? 'eager' : 'lazy';
        drawerImage.fetchPriority = priority ? 'high' : 'auto';
        drawerImage.decoding = 'async';
        drawerImage.sizes =
          '(max-width: 767px) calc(100vw - 2.5rem), (max-width: 1200px) calc(100vw - 5rem), 75rem';
        drawerImage.srcset = item.image.srcset;
        drawerImage.src = item.image.src;
        drawerImage.alt = item.image.alt;
      };
      // Start only a valid linked smile while the drawer dependencies load.
      // Keep the same responsive source for the comparison and both photo layers.
      const linked = readLink().initialCase;
      if (linked) setCaseImage(linked, true);
      await Promise.all([
        // A direct case can arrive before the page reveals request shared motion.
        linked && load('tdb-motion.js', () => Boolean(window.TDBMotion?.reduced)),
        load('tdb-smile-page.css', undefined, 'style'),
        load('tdb-drawer.js', () => !!window.TDBDrawer),
        load('tdb-drawer.css', undefined, 'style'),
        load('tdb-filters.js', () => !!window.TDBFilters),
        load('tdb-ticker.js', () => !!window.TDBNativeTicker),
      ]);
      if (!window.TDBConsent?.allows()) throw new DOMException('Cancelled', 'AbortError');
      let { hasLink, initialCase, shared } = readLink();
      let scope = !initialCase && hasLink ? 'shared' : 'all';
      let mode =
        (url.searchParams.get('display') || saved.display) === 'before-after'
          ? 'before-after'
          : 'slider';
      const treatments = [...new Set(payload.cases.flatMap((item) => item.treatments))].sort();
      const clinicians = [
        ...new Set(payload.cases.map((item) => item.clinician).filter(Boolean)),
      ].sort();
      let chosen = new Set(
        (url.searchParams.has('treatments')
          ? url.searchParams.get('treatments').split(',')
          : saved.treatments || []
        ).filter((value) => treatments.some((t) => slug(t) === value)),
      );
      let clinician = url.searchParams.get('clinician') || saved.clinician || '';
      if (!clinicians.includes(clinician)) clinician = '';
      if (hasLink) {
        // A saved filter in the recipient's browser must not hide a linked smile.
        chosen.clear();
        clinician = '';
      }
      const orders = {
        'price-asc': 'Price: low to high',
        'price-desc': 'Price: high to low',
        'duration-asc': 'Duration: low to high',
        'duration-desc': 'Duration: high to low',
      };
      let order = url.searchParams.get('order') || saved.order || 'price-asc';
      if (!orders[order]) order = 'price-asc';
      // Patient filtering is deferred; stale saved links must still show every smile.
      let gender = '';
      if (url.searchParams.has('gender')) {
        url.searchParams.delete('gender');
        history.replaceState(history.state, '', url.href);
      }
      const numericPrice = (item) =>
        Number(item.price.replace(/,/g, '').match(/\d+(?:\.\d+)?/)?.[0] || Infinity);
      // Compare the starting estimate of ranges; normalize mixed CMS units to minutes.
      const durationMinutes = (item) => {
        const match = item.duration
          .toLowerCase()
          .match(
            /(\d+(?:\.\d+)?)\s*(?:[-–]\s*\d+(?:\.\d+)?\s*)?(minute|min|hour|hr|day|week|month|year)/,
          );
        if (!match) return Infinity;
        return (
          Number(match[1]) *
          {
            minute: 1,
            min: 1,
            hour: 60,
            hr: 60,
            day: 1440,
            week: 10080,
            month: 43830,
            year: 525960,
          }[match[2]]
        );
      };
      let cases = [],
        currentId = initialCase?.id || saved.currentId,
        drawerIndex = 0,
        filteringFromPage = false;
      const filterHome = page.querySelector('[data-smile-filter-home]');
      const embedded = page.querySelector('[data-smile-embedded-filter]');
      const dock = page.querySelector('[data-smile-filter-dock]');
      const landing = page.querySelector('[data-smile-filter-landing]');
      const panel = dock.querySelector('[data-smile-filter-panel]');
      const toggle = dock.querySelector('[data-smile-filter-toggle]');
      const apply = panel.querySelector('[data-smile-filter-apply]');
      const drawerPanel = drawerRoot.querySelector('[data-tdb-drawer-panel]');
      const close = drawerRoot.querySelector('[data-tdb-drawer-close]');
      const previous = drawerRoot.querySelector('[data-smile-case-previous]');
      const next = drawerRoot.querySelector('[data-smile-case-next]');
      const motion = window.TDBMotion;
      const animations = new Set(),
        nodeAnimations = new WeakMap();
      const animate = async (node, frames, duration, family = 'fade', options = {}) => {
        if (!node?.animate || motion.reduced.matches || signal.aborted) return;
        nodeAnimations.get(node)?.cancel();
        const animation = node.animate(frames, {
          duration,
          easing:
            options.easing ||
            motion.easing?.(family, family === 'travel' ? 'cubic-bezier(.3,0,.2,1)' : 'ease') ||
            'ease',
          delay: options.delay || 0,
          fill: 'both',
        });
        nodeAnimations.set(node, animation);
        animations.add(animation);
        try {
          await animation.finished;
        } catch {
        } finally {
          animation.cancel();
          animations.delete(animation);
          if (nodeAnimations.get(node) === animation) nodeAnimations.delete(node);
        }
      };
      cleanup.push(() => {
        for (const a of animations) a.cancel();
      });
      const fadeOut = motion.defaults?.fadeOut || 120,
        fadeIn = motion.defaults?.fadeIn || 350;
      const listen = (node, type, fn, options = {}) =>
        node.addEventListener(type, fn, { signal, ...options });
      // Webflow owns every control and its reserved space, including the CMS row.
      // Keep one inert dialog master out of the focus order and clone it on demand.
      const templates = drawerRoot.querySelector('.smile-page_templates');
      const sheet = templates.querySelector('dialog.smile-share');
      const notice = templates.querySelector('.smile-tools_notice');
      const drawerActions = reading.querySelector('.smile-tools_row');
      const collection = stage.querySelector('.smile-saved');
      const viewSaved = getAction(collection, 'saved');
      const viewAll = getAction(collection, 'all');
      const shareList = getAction(collection, 'collection');
      const clearList = getAction(collection, 'clear');
      const cancelClear = getAction(collection, 'cancel-clear');
      const rows = new Map(
        payload.cases.map((item) => [item, item.node.querySelector('.smile-tools_row')]),
      );
      const openShare = (host, item, codes) =>
        shareSmiles(host, sheet.cloneNode(true), item, codes);
      let confirming = false;
      sheet.remove();
      cleanup.push(() => {
        for (const node of [page, drawerPanel]) node.querySelector('dialog.smile-share')?.remove();
        templates.append(notice, sheet);
      });
      const imageParts =
        '.smile-grid_image,.smile-grid_before-image,.smile-grid_divider,.smile-comparison_before,.smile-comparison_after,.smile-comparison_handle';
      const contentParts =
        imageParts +
        ',[data-tdb-sg-title],[data-smile-grid-treatments],[data-tdb-sg-price-value],[data-tdb-sg-duration-value],[data-tdb-sg-clinician-value],.smile-tools_row,.smile-saved';
      const fadeContents = (from, to, duration, scope = stage, selector = contentParts) =>
        Promise.all(
          [...scope.querySelectorAll(selector)]
            .filter((node) => {
              if (node.closest('[hidden]')) return false;
              if (node.matches(imageParts) && node.closest('[data-smile-image-ready="false"]'))
                return false;
              const bounds = node.getBoundingClientRect();
              return bounds.bottom >= 0 && bounds.top <= innerHeight;
            })
            .map((node) => animate(node, [{ opacity: from }, { opacity: to }], duration)),
        );
      const revealContents = () => {
        stage.dataset.smileContentReady = 'true';
        delete stage.dataset.smilePending;
        return fadeContents(0, 1, fadeIn);
      };
      // Photos keep their native cream frame until the shared source has decoded.
      // Lazy images are not requested early merely to prepare the comparison.
      for (const item of payload.cases) {
        const photo = item.node.querySelector('[data-smile-grid-photo]');
        const image = photo.querySelector('[data-tdb-sg-image]');
        photo.dataset.smileImageReady = 'false';
        const ready = async () => {
          if (photo.dataset.smileImageReady === 'true') return;
          try {
            await image.decode?.();
          } catch {}
          // A cached image and its load event can finish in different frames.
          // Only the first completion owns the reveal.
          if (signal.aborted || photo.dataset.smileImageReady === 'true') return;
          photo.dataset.smileImageReady = 'true';
          if (page.dataset.smilePageReady && !stage.dataset.smilePending)
            fadeContents(0, 1, fadeIn, photo, imageParts);
        };
        listen(image, 'load', ready);
        if (image.complete && image.naturalWidth) ready();
        cleanup.push(() => delete photo.dataset.smileImageReady);
      }
      const matches = (
        item,
        selection = chosen,
        doctor = clinician,
        patient = gender,
        group = scope,
      ) =>
        (group === 'all' || (group === 'saved' ? favourites.codes : shared).has(item.code)) &&
        (!doctor || item.clinician === doctor) &&
        (!patient || item.gender === patient) &&
        [...selection].every((value) => item.treatments.some((t) => slug(t) === value));
      const persist = () => {
        try {
          sessionStorage.setItem(
            key,
            JSON.stringify({
              display: mode,
              treatments: [...chosen],
              clinician,
              gender,
              order,
              currentId,
            }),
          );
        } catch {}
      };
      const forms = [panel, embedded];
      const scopes = new Map();
      const setGroup = (form, group) => {
        const bar = scopes.get(form);
        bar.dataset.scope = group;
        for (const button of bar.children) {
          button.setAttribute('aria-pressed', String(button.dataset.smileAction === group));
        }
      };
      const clearFilters = (form) => {
        for (const input of form.querySelectorAll('[data-smile-option="treatment"]'))
          input.checked = false;
        form.querySelector('[data-smile-option="clinician"][value=""]').checked = true;
      };
      const switchGroup = (form, group) => {
        clearFilters(form);
        setGroup(form, group);
        updateCount(form);
        if (form === embedded) return select(form);
      };
      const option = (label, value, group, checked, type, prefix) => {
        const row = document.createElement('label');
        row.className = 'smile-page-filter_option';
        const input = document.createElement('input');
        Object.assign(input, { type, name: prefix + 'smile-' + group, value, checked });
        input.dataset.smileOption = group;
        const text = document.createElement('span');
        text.textContent = label;
        row.append(input, text);
        return row;
      };
      for (const [index, form] of forms.entries()) {
        const prefix = index ? 'embedded-' : '';
        const bar = form.querySelector('.smile-tools_views');
        scopes.set(form, bar);
        setGroup(form, scope);
        listen(bar, 'click', (event) => {
          const group = event.target.closest('button')?.dataset.smileAction;
          if (group && bar.dataset.scope !== group) switchGroup(form, group);
        });
        form.querySelector('[data-smile-filter-group="gender"]').hidden = true;
        form
          .querySelector('[data-smile-options="order"]')
          .replaceChildren(
            ...Object.entries(orders).map(([value, label]) =>
              option(label, value, 'order', order === value, 'radio', prefix),
            ),
          );
        form.querySelector('[data-smile-options="gender"]').replaceChildren(
          ...[
            ['All patients', ''],
            ['Male', 'male'],
            ['Female', 'female'],
          ].map(([label, value]) => {
            const row = option(label, value, 'gender', gender === value, 'radio', prefix);
            if (value && !payload.cases.some((item) => item.gender === value)) {
              row.querySelector('input').disabled = true;
              row.title = 'No matching smiles';
            }
            return row;
          }),
        );
        form
          .querySelector('[data-smile-options="treatment"]')
          .replaceChildren(
            ...treatments.map((t) =>
              option(t, slug(t), 'treatment', chosen.has(slug(t)), 'checkbox', prefix),
            ),
          );
        form
          .querySelector('[data-smile-options="clinician"]')
          .replaceChildren(
            ...['', ...clinicians].map((t) =>
              option(t || 'All clinicians', t, 'clinician', clinician === t, 'radio', prefix),
            ),
          );
        form.querySelector('[data-smile-options="display"]').replaceChildren(
          ...[
            ['Before / after', 'before-after'],
            ['Slider', 'slider'],
          ].map(([label, value]) =>
            option(label, value, 'display', mode === value, 'radio', prefix),
          ),
        );
      }
      const draft = (form) => ({
        scope: scopes.get(form).dataset.scope,
        treatments: new Set(
          [...form.querySelectorAll('[data-smile-option="treatment"]:checked')].map(
            (input) => input.value,
          ),
        ),
        clinician: form.querySelector('[data-smile-option="clinician"]:checked')?.value || '',
        display: form.querySelector('[data-smile-option="display"]:checked')?.value || mode,
        order: form.querySelector('[data-smile-option="order"]:checked')?.value || order,
        gender: '',
      });
      const actionCounts = new Map(
        forms.map((form) => {
          const button =
            form === embedded ? embedded.querySelector('[data-smile-view-results]') : apply;
          const ticker = window.TDBNativeTicker.mount(
            button.querySelector('[data-smile-action-count]'),
          );
          const savedButton = getAction(scopes.get(form), 'saved');
          const slot = savedButton.querySelector('[data-smile-saved-count]');
          // The gallery capacity fixes the width, even when the saved list shrinks.
          if (slot && payload.total >= 100) slot.style.width = String(payload.total).length + 'ch';
          // The outer slot holds the brackets apart. The inner filter count stacks both digits.
          const number = slot?.querySelector('.smile-filter_count');
          const savedTicker = number && window.TDBNativeTicker.mount(number);
          button.querySelector('[data-smile-count-reserve]').textContent = String(payload.total);
          cleanup.push(() => {
            ticker.destroy();
            savedTicker?.destroy();
            button.removeAttribute('data-empty-saved');
          });
          return [
            form,
            {
              button,
              ticker,
              shown: null,
              savedButton,
              savedTicker,
              savedShown: Number(slot?.textContent) || 0,
            },
          ];
        }),
      );
      const showSavedCount = (form) => {
        const bar = scopes.get(form);
        getAction(bar, 'shared').hidden = !shared.size;
        const action = actionCounts.get(form);
        const { savedButton, savedTicker, savedShown } = action;
        const count = favourites.codes.size;
        const label = shared.size ? 'Saved' : 'Saved smiles';
        const accessible = label + ' (' + count + ')';
        if (!savedTicker) return setLabel(savedButton, accessible);
        // Keep the Designer brackets and ticker mounted when Shared shortens the label.
        const prefix = savedButton.querySelector('span').firstChild;
        if (prefix.data !== label) prefix.data = label;
        savedButton.setAttribute('aria-label', accessible);
        if (count === savedShown) return;
        savedTicker.update(String(count), count < savedShown ? -1 : 1);
        action.savedShown = count;
      };
      // Match the Reviews introduction once, only for an unseen View button.
      // A new filter count must always win over the pending introduction.
      let cancelIntro;
      cleanup.push(() => cancelIntro?.());
      const introduceTotal = ({ button, ticker }, total) => {
        if (
          hasLink ||
          total < 2 ||
          motion.reduced.matches ||
          !motion.reviews?.summaryHold ||
          !window.IntersectionObserver ||
          button.getBoundingClientRect().top < innerHeight
        )
          return false;
        const intro = new AbortController();
        let hold,
          visible = false;
        const stop = () => {
          clearTimeout(hold);
          observer.disconnect();
          intro.abort();
          cancelIntro = null;
        };
        const finish = (animate) => {
          if (intro.signal.aborted) return;
          stop();
          ticker.update(String(total), 1, animate);
        };
        const schedule = () => {
          clearTimeout(hold);
          if (visible && !document.hidden && !intro.signal.aborted)
            hold = setTimeout(() => finish(true), motion.reviews.summaryHold);
        };
        const observer = new IntersectionObserver(
          ([entry]) => {
            visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
            schedule();
          },
          { threshold: 0.5 },
        );
        cancelIntro = stop;
        ticker.update(String(total - 1), 1, false);
        observer.observe(button);
        const options = { signal: intro.signal };
        document.addEventListener('visibilitychange', schedule, options);
        motion.reduced.addEventListener('change', () => finish(false), options);
        button.addEventListener('focus', () => finish(false), options);
        button.addEventListener('click', () => finish(false), options);
        return true;
      };
      const updateCount = (form) => {
        const selection = draft(form),
          total = payload.cases.filter((item) =>
            matches(
              item,
              selection.treatments,
              selection.clinician,
              selection.gender,
              selection.scope,
            ),
          ).length;
        showSavedCount(form);
        // Keep selected treatments available to remove; disable only impossible additions.
        for (const input of form.querySelectorAll('[data-smile-option="treatment"]')) {
          const next = new Set(selection.treatments).add(input.value);
          input.disabled =
            !input.checked &&
            !payload.cases.some((item) =>
              matches(item, next, selection.clinician, '', selection.scope),
            );
        }
        for (const input of form.querySelectorAll('[data-smile-option="clinician"]'))
          input.disabled =
            !input.checked &&
            !payload.cases.some((item) =>
              matches(item, selection.treatments, input.value, '', selection.scope),
            );
        const action = actionCounts.get(form);
        if (total !== action.shown) {
          const first = action.shown === null;
          if (form === embedded) cancelIntro?.();
          if (!(first && form === embedded && introduceTotal(action, total)))
            action.ticker.update(
              String(total),
              total < action.shown ? -1 : 1,
              !first || (form === embedded && !hasLink),
            );
          action.shown = total;
        }
        const isEmpty = selection.scope === 'saved' && !favourites.codes.size;
        action.button.toggleAttribute('data-empty-saved', isEmpty);
        action.button.setAttribute(
          'aria-label',
          isEmpty ? 'View saved' : 'View ' + total + (total === 1 ? ' smile' : ' smiles'),
        );
        action.button
          .querySelector('[data-smile-count-plural]')
          .classList.toggle('is-singular', total === 1);
        const reset = form.querySelector('[data-smile-filter-reset]');
        const unchanged =
          selection.scope === 'all' &&
          !selection.treatments.size &&
          !selection.clinician &&
          selection.order === 'price-asc' &&
          selection.display === 'slider';
        reset.disabled = unchanged;
        reset.setAttribute('aria-disabled', String(unchanged));
        reset.classList.toggle('is-disabled', unchanged);
        const selectedNames = treatments.filter((t) => selection.treatments.has(slug(t)));
        for (const [name, text] of Object.entries({
          treatment: selectedNames.join(', ') || 'All treatments',
          clinician: selection.clinician || 'All clinicians',
          display: selection.display === 'slider' ? 'Slider' : 'Before / after',
          order: orders[selection.order],
          gender: selection.gender
            ? selection.gender[0].toUpperCase() + selection.gender.slice(1)
            : 'All patients',
        }))
          form.querySelector('[data-smile-summary="' + name + '"]').textContent = text;
      };
      const syncForms = () => {
        for (const form of forms) {
          setGroup(form, scope);
          for (const input of form.querySelectorAll('[data-smile-option]'))
            input.checked =
              input.dataset.smileOption === 'treatment'
                ? chosen.has(input.value)
                : input.value ===
                  { display: mode, clinician, gender, order }[input.dataset.smileOption];
          updateCount(form);
        }
      };
      const disclosures = (form) =>
        [...form.querySelectorAll('[data-smile-filter-group]')]
          .filter(
            (group) =>
              !group.hidden &&
              group.closest('[data-smile-filter-panel], [data-smile-embedded-filter]') === form,
          )
          .map((group) => ({
            key: group.dataset.smileFilterGroup,
            group,
            button: group.querySelector('[data-smile-group-toggle]'),
            body: group.querySelector('[data-smile-options]'),
            chevron: group.querySelector('.smile-filter_chevron'),
          }));
      const embeddedAccordion = window.TDBFilters.mountDisclosures(embedded, {
        disclosures: disclosures(embedded),
      });
      cleanup.push(() => embeddedAccordion.destroy());
      const counter = window.TDBNativeTicker.mount(
        drawerRoot.querySelector('[data-smile-case-count]'),
        {
          template: drawerRoot,
          valueClass: 'smile-page-count_value',
          incomingClass: 'smile-page-count_value',
        },
      );
      const tickers = Object.fromEntries(
        ['price', 'duration', 'clinician'].map((field) => [
          field,
          window.TDBNativeTicker.mount(reading.querySelector('[data-smile-case-' + field + ']'), {
            valueClass: 'smile-page-fact_value',
            incomingClass: 'smile-page-fact_value',
          }),
        ]),
      );
      cleanup.push(() => {
        counter.destroy();
        Object.values(tickers).forEach((t) => t.destroy());
      });
      const comparisons = new Map();
      let drawerComparison;
      const applyDisplay = () => {
        document.documentElement.dataset.smileDisplay = mode;
        for (const control of comparisons.values()) control.destroy();
        comparisons.clear();
        drawerComparison?.destroy();
        drawerComparison = null;
        if (mode === 'slider') {
          for (const item of payload.cases) {
            const photo = item.node.querySelector('[data-smile-grid-photo]');
            comparisons.set(photo, comparison(photo, photo.querySelector('img'), listen));
          }
          drawerComparison = comparison(drawerPhoto, drawerImage, listen);
        }
      };
      // Card geometry belongs to the native Designer styles at every breakpoint.
      let reservedWidth = 0;
      const reserveCase = () => {
        const copy = reading.querySelector('.smile-page_drawer-copy');
        const width = copy.getBoundingClientRect().width;
        if (!width || width === reservedWidth) return;
        reservedWidth = width;
        const measure = document.createElement('div');
        Object.assign(measure.style, {
          position: 'absolute',
          visibility: 'hidden',
          pointerEvents: 'none',
          display: 'grid',
        });
        measure.setAttribute('aria-hidden', 'true');
        reading.append(measure);
        // Stack samples in one grid cell. The track takes its largest content
        // size in one layout pass per field, even as the CMS grows.
        const reserve = (sample, values, axis) => {
          sample.style.gridArea = '1 / 1';
          const samples = values.map((value) => {
            const node = sample.cloneNode(false);
            if (Array.isArray(value)) {
              for (const name of value) {
                const li = document.createElement('li');
                li.textContent = name;
                node.append(li);
              }
            } else node.textContent = value;
            return node;
          });
          measure.replaceChildren(...samples);
          return Math.ceil(measure.getBoundingClientRect()[axis]) + 'px';
        };
        for (const field of ['title', 'treatments']) {
          const target = reading.querySelector('[data-smile-case-' + field + ']');
          const sample = target.cloneNode(false);
          sample.removeAttribute('data-smile-case-' + field);
          sample.style.minHeight = '0';
          sample.style.margin = '0';
          sample.style.width = target.getBoundingClientRect().width + 'px';
          target.style.minHeight = reserve(
            sample,
            payload.cases.map((item) => item[field]),
            'height',
          );
        }
        // Reserve each value's widest label so its neighbouring icon stays still.
        measure.style.width = 'max-content';
        for (const field of ['price', 'duration', 'clinician']) {
          const slot = reading.querySelector('[data-smile-case-' + field + ']');
          const sample = document.createElement('span');
          sample.className = 'smile-page-fact_value';
          const style = getComputedStyle(slot);
          sample.style.font = style.font;
          sample.style.letterSpacing = style.letterSpacing;
          const labels = new Set(payload.cases.map((item) => item[field]));
          slot.style.width = reserve(sample, [...labels], 'width');
        }
        measure.remove();
      };
      const outgoingCaseNodes = new Set();
      const paintButtons = (row, item) => {
        row.hidden = !item?.code;
        if (row.hidden) return;
        const button = getAction(row, 'save');
        const liked = favourites.codes.has(item.code);
        button.setAttribute('aria-pressed', String(liked));
        button.setAttribute('aria-label', 'Save smile ' + item.code + ' — ' + item.title);
        setLabel(button, liked ? 'Saved' : 'Save');
        getAction(row, 'share').setAttribute(
          'aria-label',
          'Share smile ' + item.code + ' — ' + item.title,
        );
      };
      const paintCollection = (confirmClear = false) => {
        const all = scope === 'all';
        const personal = scope === 'saved';
        const count = personal ? favourites.codes.size : shared.size;
        confirming = confirmClear && personal && count > 0;
        const title = collection.querySelector('h3');
        const hint = collection.querySelector('p');
        if (all) {
          const label = chosen.size || clinician || gender ? 'Matching smiles' : 'All smiles';
          title.textContent = label + ' (' + cases.length + ')';
          hint.textContent = 'Tap a heart to save smiles for your consultation.';
        } else if (!count) {
          title.textContent = personal ? 'No saved smiles yet' : 'Smiles unavailable';
          hint.textContent = personal
            ? 'Tap a heart in the gallery to save a smile here.'
            : 'Explore the gallery to see our current smiles.';
        } else {
          title.textContent = (personal ? 'My saved smiles' : 'Shared smiles') + ' (' + count + ')';
          if (confirming) hint.textContent = 'Remove all saved smiles from this browser?';
          else if (!cases.length) hint.textContent = 'No smiles here match your filters.';
          else if (!personal)
            hint.textContent = 'Tap a heart to keep a smile in your own collection.';
          else
            hint.textContent = favourites.temporary
              ? 'Saved only while this page is open. Copy a link to keep them.'
              : 'Saved in this browser. Share to open on another device.';
        }
        viewSaved.hidden = !all;
        setLabel(viewSaved, 'Saved smiles (' + favourites.codes.size + ')');
        shareList.hidden = !personal || !count || confirming;
        clearList.hidden = all || !count;
        setLabel(
          clearList,
          confirming ? 'Yes, clear all' : personal ? 'Clear saved' : 'Clear shared',
        );
        cancelClear.hidden = !confirming;
        viewAll.hidden = all || confirming;
        viewAll.dataset.resetSelection = String(Boolean(!all && count && !cases.length));
        setLabel(
          viewAll,
          viewAll.dataset.resetSelection === 'true' ? 'Clear filters' : 'All smiles',
        );
      };
      cleanup.push(() => outgoingCaseNodes.forEach((node) => node.remove()));
      // Keep the same cream gutter between images as at the sides of the drawer.
      const slidePosition = (node, direction) =>
        'translateX(' +
        (node === drawerPhoto
          ? `calc(${direction * 100}% ${direction > 0 ? '+' : '-'} var(--smile-case-gutter))`
          : direction * 100 + '%') +
        ')';
      const paintCase = (index, direction = 1, transition = true) => {
        if (!cases.length) return;
        for (const node of outgoingCaseNodes) {
          nodeAnimations.get(node)?.cancel();
          node.remove();
        }
        outgoingCaseNodes.clear();
        const slideNodes = [drawerPhoto, reading.querySelector('[data-smile-case-title]')];
        const fadeNodes = [
          reading.querySelector('[data-smile-case-treatments]'),
          reading.querySelector('[data-smile-case-description]'),
        ];
        const travelTime = motion.duration?.(reading.clientWidth) || 650;
        const outgoing = transition
          ? [...slideNodes, ...fadeNodes].map((node) => {
              const copy = node.cloneNode(true);
              copy.classList.add('smile-page_case-outgoing');
              copy.setAttribute('aria-hidden', 'true');
              copy.inert = true;
              for (const field of ['title', 'treatments', 'description'])
                copy.removeAttribute('data-smile-case-' + field);
              for (const child of [copy, ...copy.querySelectorAll('[id],input')]) {
                child.removeAttribute('id');
                if (child.matches('input')) child.remove();
              }
              Object.assign(copy.style, {
                left: node.offsetLeft + 'px',
                top: node.offsetTop + 'px',
                width: node.getBoundingClientRect().width + 'px',
                height: node.getBoundingClientRect().height + 'px',
                opacity: getComputedStyle(node).opacity,
              });
              return [node, copy];
            })
          : [];
        for (const node of [...slideNodes, ...fadeNodes]) nodeAnimations.get(node)?.cancel();
        drawerIndex = (index + cases.length) % cases.length;
        const item = cases[drawerIndex];
        currentId = item.id;
        paintButtons(drawerActions, item);
        persist();
        if (drawerImage.src !== item.image.src || drawerImage.srcset !== item.image.srcset)
          setCaseImage(item);
        drawerComparison?.refresh();
        for (const field of ['title', 'description'])
          reading.querySelector('[data-smile-case-' + field + ']').textContent = item[field];
        for (const [field, ticker] of Object.entries(tickers))
          ticker.update(item[field], direction, transition);
        reading.querySelector('[data-smile-case-treatments]').replaceChildren(
          ...item.treatments.map((t) => {
            const li = document.createElement('li');
            li.textContent = t;
            return li;
          }),
        );
        counter.update(String(drawerIndex + 1).padStart(2, '0'), direction, transition);
        drawerRoot.querySelector('[data-smile-case-total]').textContent = String(
          cases.length,
        ).padStart(2, '0');
        drawerRoot.querySelector('[data-smile-case-announcement]').textContent =
          'Smile ' + (drawerIndex + 1) + ' of ' + cases.length + ': ' + item.title;
        previous.disabled = next.disabled = cases.length < 2;
        reading.scrollTop = 0;
        if (transition) {
          for (const [node, copy] of outgoing) {
            node.parentElement.append(copy);
            outgoingCaseNodes.add(copy);
            const leaving = slideNodes.includes(node)
              ? animate(
                  copy,
                  [{ transform: 'translateX(0)' }, { transform: slidePosition(node, -direction) }],
                  travelTime,
                  'travel',
                )
              : animate(
                  copy,
                  [{ opacity: copy.style.opacity }, { opacity: 0 }],
                  motion.carousel.copyOut,
                  'fade',
                  { easing: motion.carousel.copyEaseOut },
                );
            leaving.finally(() => {
              copy.remove();
              outgoingCaseNodes.delete(copy);
            });
          }
          for (const node of slideNodes)
            animate(
              node,
              [{ transform: slidePosition(node, direction) }, { transform: 'translateX(0)' }],
              travelTime,
              'travel',
            );
          for (const node of fadeNodes)
            animate(node, [{ opacity: 0 }, { opacity: 1 }], motion.carousel.copyIn, 'fade', {
              easing: motion.carousel.copyEaseIn,
              delay:
                travelTime +
                (direction < 0 ? motion.carousel.previousDelay : motion.carousel.nextDelay),
            });
        }
      };
      const stickyDock = window.TDBFilters.mountDock({
        root: page,
        start: stage,
        home: filterHome,
        landing,
        dock,
      });
      cleanup.push(() => stickyDock.destroy());
      const updateDock = () => stickyDock.refresh();
      let toggleOrigin;
      const moveToggle = (from) => {
        if (!from) return;
        nodeAnimations.get(toggle)?.cancel();
        const to = toggle.getBoundingClientRect();
        animate(
          toggle,
          [
            { translate: `${from.left - to.left}px ${from.top - to.top}px` },
            { translate: '0px 0px' },
          ],
          motion.duration?.(innerWidth) || 650,
          'travel',
        );
      };
      const drawer = window.TDBDrawer.mount(drawerRoot, {
        hideChrome: true,
        onOpen() {
          const from = toggleOrigin || toggle.getBoundingClientRect();
          toggleOrigin = null;
          drawerPanel.append(dock);
          dock.classList.add('is-in-drawer');
          dock.classList.remove('is-offscreen', 'is-floating');
          reserveCase();
          if (filteringFromPage) moveToggle(from);
        },
        onClose() {
          if (filteringFromPage) {
            filters.set(false);
            // Move to the page resting position while the filter slides down.
            const from = toggle.getBoundingClientRect();
            nodeAnimations.get(toggle)?.cancel();
            const resting = toggle.getBoundingClientRect();
            const bottom = stickyDock.anchor.getBoundingClientRect().bottom;
            animate(
              toggle,
              [
                { translate: `0px ${from.bottom - resting.bottom}px` },
                { translate: `0px ${bottom - resting.bottom}px` },
              ],
              motion.duration?.(innerWidth) || 650,
              'travel',
            );
          } else filters.reset();
        },
        onClosed() {
          filteringFromPage = false;
          filters.reset();
          stickyDock.restore();
          dock.classList.remove('is-in-drawer');
          drawerRoot.classList.remove('is-filter-only');
          updateDock();
        },
        returnFocus: (source) =>
          source === toggle
            ? toggle
            : cases[drawerIndex]?.node.querySelector(
                '.smile-comparison_open, [data-smile-grid-photo]:not([data-smile-comparison])',
              ) || toggle,
      });
      cleanup.push(() => {
        drawer.destroy();
        filterHome.append(dock);
        dock.classList.remove('is-in-drawer', 'is-expanded', 'is-offscreen', 'is-floating');
      });
      const filters = window.TDBFilters.mount(panel, {
        toggle,
        backdrop: dock.querySelector('[data-smile-filter-shade]'),
        heading: panel.querySelector('h3'),
        badge: dock.querySelector('[data-smile-filter-badge]'),
        blockedControls: [close, previous, next],
        inertTargets: [reading],
        escapeRoot: document,
        disclosures: disclosures(panel),
        labels: { open: 'Open smile filters', close: 'Close smile filters' },
        onChange(open) {
          dock.classList.toggle('is-expanded', open);
          if (open) {
            syncForms();
            if (drawerRoot.hidden) {
              filteringFromPage = true;
              toggleOrigin = toggle.getBoundingClientRect();
              drawerRoot.classList.add('is-filter-only');
              drawer.open(toggle, { animatePanel: false, reversibleFilter: true });
              panel.querySelector('h3').focus({ preventScroll: true });
            } else if (filteringFromPage && drawer.state === 'closing') {
              const from = toggle.getBoundingClientRect();
              drawer.open(toggle, { animatePanel: false, reversibleFilter: true });
              moveToggle(from);
            }
          } else if (filteringFromPage) {
            drawer.close();
          }
        },
      });
      cleanup.push(() => filters.destroy());
      const updateBadge = () =>
        filters.setCount(chosen.size + Number(!!clinician) + Number(scope !== 'all'));
      updateBadge();
      for (const item of payload.cases) {
        item.item.parentElement.append(item.item);
        const photo = item.node.querySelector('[data-smile-grid-photo]');
        photo.tabIndex = 0;
        photo.removeAttribute('aria-disabled');
        photo.setAttribute('aria-label', 'View case: ' + item.title);
        photo.setAttribute('aria-haspopup', 'dialog');
        photo.setAttribute('aria-controls', drawerPanel.id);
        photo.querySelector('img').draggable = false;
      }
      applyDisplay();
      window.TDBLazyIconMasks?.refresh();
      cleanup.push(() => {
        for (const item of payload.cases) item.item.hidden = false;
        for (const control of comparisons.values()) control.destroy();
        drawerComparison?.destroy();
      });
      async function render() {
        cases = payload.cases.filter((item) => matches(item));
        const value = order.startsWith('duration') ? durationMinutes : numericPrice;
        const direction = order.endsWith('desc') ? -1 : 1;
        cases.sort((a, b) => {
          const first = value(a),
            second = value(b);
          if (first === second) return 0;
          if (!Number.isFinite(first)) return 1;
          if (!Number.isFinite(second)) return -1;
          return (first - second) * direction;
        });
        for (const item of cases) item.item.parentElement.append(item.item);
        for (const item of payload.cases) item.item.hidden = !cases.includes(item);
        const count = cases.length + (cases.length === 1 ? ' smile' : ' smiles');
        status.textContent = !cases.length && scope !== 'all' ? '' : count;
        page.querySelector('[data-smile-empty]').hidden = !!cases.length || scope !== 'all';
        paintCollection();
        if (!cases.length) {
          await drawer.close(true);
          persist();
          return;
        }
        const current = cases.findIndex((item) => item.id === currentId);
        const index = current >= 0 ? current : Math.min(drawerIndex, cases.length - 1);
        currentId = cases[index].id;
        if (!drawerRoot.hidden) paintCase(index);
        persist();
      }
      let renderRevision = 0;
      let selecting = false;
      let heightChange;
      cleanup.push(() => heightChange?.abort());
      async function select(form, closeFilter = false) {
        const selection = draft(form),
          token = ++renderRevision,
          switching = selection.scope !== scope,
          changed = selection.display !== mode,
          fromHeight = stage.getBoundingClientRect().height;
        heightChange?.abort();
        const transition = new AbortController();
        heightChange = transition;
        selecting = true;
        const fromPage = closeFilter && filteringFromPage && switching;
        if (closeFilter && !fromPage) filters.set(false);
        await Promise.all([
          fromPage ? drawer.close() : null,
          fadeContents(1, 0, fadeOut),
          !drawerRoot.hidden && !filteringFromPage
            ? animate(drawerPhoto, [{ opacity: 1 }, { opacity: 0 }], fadeOut)
            : null,
        ]);
        if (signal.aborted || token !== renderRevision) return;
        stage.dataset.smilePending = 'true';
        if (fromPage) ensureResultsVisible();
        chosen = selection.treatments;
        scope = selection.scope;
        clinician = selection.clinician;
        mode = selection.display;
        order = selection.order;
        gender = selection.gender;
        if (changed) applyDisplay();
        updateBadge();
        await render();
        if (signal.aborted || token !== renderRevision) return;
        syncForms();
        const destination = new URL(location.href);
        destination.searchParams.set('display', mode);
        if (chosen.size) destination.searchParams.set('treatments', [...chosen].join(','));
        else destination.searchParams.delete('treatments');
        if (clinician) destination.searchParams.set('clinician', clinician);
        else destination.searchParams.delete('clinician');
        destination.searchParams.set('order', order);
        if (gender) destination.searchParams.set('gender', gender);
        else destination.searchParams.delete('gender');
        history.replaceState(history.state, '', destination.href);
        // Switching collections can remove dozens of screens of cards. Keep the
        // header in place and fade the content without animating the whole page.
        const settled =
          switching ||
          (await motion.resizeHeight(stage, fromHeight, { signal: transition.signal }));
        if (signal.aborted || token !== renderRevision) return;
        selecting = false;
        if (!settled) return;
        await revealContents();
        updateDock();
      }
      for (const form of forms) {
        listen(form, 'submit', (event) => event.preventDefault());
        listen(form, 'change', () => {
          updateCount(form);
          if (form === embedded) select(form);
        });
        listen(form.querySelector('[data-smile-filter-reset]'), 'click', () => {
          clearFilters(form);
          setGroup(form, 'all');
          form.querySelector('[data-smile-option="gender"][value=""]').checked = true;
          form.querySelector('[data-smile-option="order"][value="price-asc"]').checked = true;
          form.querySelector('[data-smile-option="display"][value="slider"]').checked = true;
          (form === embedded ? embeddedAccordion : filters).collapseAll();
          updateCount(form);
          if (form === embedded) select(form);
        });
      }
      listen(apply, 'click', () => select(panel, true));
      listen(embedded.querySelector('[data-smile-view-results]'), 'click', (event) => {
        event.preventDefault();
        // Do not let Webflow's delegated anchor handler scroll again without
        // the header clearance authored on the native results container.
        event.stopPropagation();
        if (window.lenis?.scrollTo)
          window.lenis.scrollTo(stage, {
            offset: -(parseFloat(getComputedStyle(stage).scrollMarginTop) || 0),
            immediate: motion.reduced.matches,
          });
        else
          stage.scrollIntoView({
            behavior: motion.reduced.matches ? 'instant' : 'smooth',
            block: 'start',
          });
      });
      const openCase = (index, source) => {
        if (!cases.length) return;
        filteringFromPage = false;
        paintCase(index, 1, false);
        drawer.open(source);
      };
      const scrollToResults = () => stage.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      const ensureResultsVisible = () => {
        const bounds = collection.getBoundingClientRect();
        const clearance = parseFloat(getComputedStyle(stage).scrollMarginTop) || 0;
        if (bounds.top < clearance - 1 || bounds.bottom > innerHeight) scrollToResults();
      };
      const showCollection = async (group) => {
        dismiss();
        await switchGroup(embedded, group);
        if (!signal.aborted && !selecting)
          collection.querySelector('h3').focus({ preventScroll: true });
      };
      listen(viewAll, 'click', () =>
        showCollection(viewAll.dataset.resetSelection === 'true' ? scope : 'all'),
      );
      listen(viewSaved, 'click', () => showCollection('saved'));
      listen(cancelClear, 'click', () => {
        paintCollection();
        clearList.focus({ preventScroll: true });
      });
      listen(clearList, 'click', async () => {
        if (selecting) return;
        dismiss();
        if (scope === 'shared') {
          shared.clear();
          return showCollection('all');
        }
        if (scope !== 'saved') return;
        if (!confirming) {
          paintCollection(true);
          cancelClear.focus({ preventScroll: true });
          return;
        }
        favourites.clear();
        await refreshSaved();
        if (!signal.aborted) viewAll.focus({ preventScroll: true });
      });
      listen(shareList, 'click', () => openShare(page, null, [...favourites.codes]));
      const refreshSaved = async (changed) => {
        if (changed) paintButtons(rows.get(changed), changed);
        else for (const [item, row] of rows) paintButtons(row, item);
        if (!drawerRoot.hidden) paintButtons(drawerActions, cases[drawerIndex]);
        for (const form of forms) {
          if (scopes.get(form).dataset.scope === 'saved') updateCount(form);
          else showSavedCount(form);
        }
        if (selecting) return;
        if (scope !== 'saved') return paintCollection();
        const leaving = changed && !favourites.codes.has(changed.code);
        const fromGrid = drawerRoot.hidden;
        const oldIndex = cases.indexOf(changed);
        const fromHeight = stage.getBoundingClientRect().height;
        heightChange?.abort();
        const transition = new AbortController();
        heightChange = transition;
        await render();
        if (signal.aborted || transition.signal.aborted) return;
        if (leaving && (fromGrid || !cases.length)) {
          const row = rows.get(cases[Math.min(oldIndex, cases.length - 1)]);
          (row?.firstElementChild || viewAll).focus({ preventScroll: true });
        }
        if (cases.length)
          await motion.resizeHeight(stage, fromHeight, { signal: transition.signal });
        if (leaving && !cases.length && !signal.aborted) ensureResultsVisible();
        if (!signal.aborted) updateDock();
      };
      const noticeMessage = notice.querySelector('span');
      const noticeButton = getAction(notice, 'show-saved');
      let noticeTimer,
        noticeRevision = 0;
      const dismiss = async (fade = false) => {
        const revision = ++noticeRevision;
        clearTimeout(noticeTimer);
        if (fade && !notice.hidden)
          await animate(
            notice,
            [
              { opacity: 1, translate: '0 0' },
              { opacity: 0, translate: '0 .5rem' },
            ],
            fadeOut,
          );
        if (revision === noticeRevision) notice.hidden = true;
      };
      cleanup.push(() => dismiss());
      const act = (event) => {
        const button = event.target.closest('.smile-tools_row button');
        if (!button || selecting) return;
        const inDrawer = drawerActions.contains(button);
        const item = inDrawer
          ? cases[drawerIndex]
          : payload.cases.find((entry) => entry.node.contains(button));
        if (!item?.code) return;
        dismiss();
        const host = inDrawer ? drawerPanel : page;
        if (button.dataset.smileAction === 'share') {
          openShare(host, item);
          return;
        }
        favourites.toggle(item.code);
        refreshSaved(item);
        const added = favourites.codes.has(item.code);
        if (added)
          animate(
            button.querySelector('svg'),
            [{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }],
            fadeIn,
          );
        if (scope === 'saved') return;
        noticeMessage.textContent = added
          ? favourites.temporary
            ? 'Saved for this visit only'
            : 'Saved in this browser'
          : 'Removed from saved smiles';
        noticeButton.hidden = !added;
        host.append(notice);
        notice.hidden = false;
        animate(
          notice,
          [
            { opacity: 0, translate: '0 .65rem' },
            { opacity: 1, translate: '0 0' },
          ],
          fadeIn,
        );
        noticeTimer = setTimeout(() => dismiss(true), 3800);
      };
      listen(notice, 'click', async (event) => {
        if (!event.target.closest('button')) return;
        dismiss();
        if (!drawerRoot.hidden) await drawer.close();
        if (signal.aborted) return;
        ensureResultsVisible();
        await showCollection('saved');
      });
      listen(notice, 'focusin', () => clearTimeout(noticeTimer));
      listen(notice, 'focusout', () => dismiss());
      listen(drawerActions, 'click', act);
      listen(window, 'storage', (event) => {
        if (event.key !== savedKey && event.key !== null) return;
        favourites.refresh();
        refreshSaved();
      });
      for (const [item, row] of rows) paintButtons(row, item);
      listen(stage, 'click', (event) => {
        if (event.target.closest('.smile-tools_row')) return act(event);
        const photo = event.target.closest('[data-smile-grid-photo]');
        if (!photo) return;
        event.preventDefault();
        if (comparisons.get(photo)?.ignoreClick(event)) return;
        const index = cases.findIndex((item) => item.node.contains(photo));
        if (index >= 0) openCase(index, photo.querySelector('.smile-comparison_open') || photo);
      });
      listen(stage, 'keydown', (event) => {
        if (event.target.matches('input,button,[role="slider"]')) return;
        const photo = event.target.closest('[data-smile-grid-photo]');
        if (photo && ['Enter', ' '].includes(event.key)) {
          event.preventDefault();
          openCase(
            cases.findIndex((item) => item.node.contains(photo)),
            photo,
          );
        }
      });
      listen(previous, 'click', () => paintCase(drawerIndex - 1, -1));
      listen(next, 'click', () => paintCase(drawerIndex + 1));
      listen(drawerPanel, 'keydown', (event) => {
        if (filters.isOpen || event.target.matches('input,select,textarea')) return;
        if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault();
          const direction = event.key === 'ArrowLeft' ? -1 : 1;
          paintCase(drawerIndex + direction, direction);
        }
      });
      let layoutWidth = innerWidth,
        resizeTimer;
      cleanup.push(() => clearTimeout(resizeTimer));
      listen(
        window,
        'resize',
        () => {
          updateDock();
          // Browser toolbar height changes must not blank the gallery on Android.
          if (innerWidth === layoutWidth) return;
          layoutWidth = innerWidth;
          heightChange?.abort();
          stage.dataset.smilePending = 'true';
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            if (signal.aborted) return;
            reserveCase();
            if (!selecting) revealContents();
          }, 160);
        },
        { passive: true },
      );
      await render();
      syncForms();
      updateDock();
      const controls = [collection, drawerActions, ...scopes.values(), ...rows.values()];
      for (const node of controls) node.removeAttribute('inert');
      cleanup.push(() => {
        for (const node of controls) node.setAttribute('inert', '');
      });
      page.dataset.smilePageReady = 'true';
      page.removeAttribute('aria-busy');
      const unsubscribe = window.TDBConsent.subscribe(() => {
        if (!window.TDBConsent.allows()) instance?.destroy();
      });
      cleanup.push(() => unsubscribe?.());
      instance = { destroy: dispose };
      const showLink = () => {
        const destination = new URL(location.href);
        destination.hash = '';
        for (const key of ['treatments', 'clinician']) destination.searchParams.delete(key);
        history.replaceState(history.state, '', destination.href);
        if (initialCase) {
          const photo = initialCase.node.querySelector('[data-smile-grid-photo]');
          photo.scrollIntoView?.({ block: 'center', behavior: 'instant' });
          openCase(
            cases.indexOf(initialCase),
            photo.querySelector('.smile-comparison_open') || photo,
          );
        } else scrollToResults();
      };
      // Open a shared case immediately, without waiting for the grid fade behind it.
      if (hasLink && !signal.aborted) showLink();
      if (document.fonts?.status === 'loading') {
        document.fonts?.ready.then(() => {
          if (!signal.aborted) {
            reservedWidth = 0;
            reserveCase();
          }
        });
      }
      await revealContents();
      listen(window, 'hashchange', async () => {
        if (!/^#smiles?=/.test(location.hash)) return;
        dismiss();
        document.querySelector('dialog.smile-share')?.close();
        if (!drawerRoot.hidden) await drawer.close(true);
        if (signal.aborted) return;
        ({ initialCase, shared } = readLink());
        await switchGroup(embedded, initialCase ? 'all' : 'shared');
        if (!signal.aborted && !selecting) showLink();
      });
    } catch (error) {
      dispose();
      stage.dataset.smileContentReady = 'true';
      page.removeAttribute('aria-busy');
      status.textContent = 'The gallery could not load. Please try again.';
      page.querySelector('[data-smile-page-retry]').hidden = false;
      throw error;
    }
  }
  window.TDBSmilePage = Object.freeze({
    version: '2.2.1',
    mount,
    destroy() {
      instance?.destroy();
    },
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-smile-page-retry]')) mount().catch(() => {});
  });
})();
