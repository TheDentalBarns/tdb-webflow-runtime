/* TDB native Instagram v2.2.0. Webflow renders the visible CMS Collection List;
 * CMS owns posts; shared Gallery, Swiper, Motion and NativeTicker own behaviour. */
(() => {
  'use strict';
  if (window.TDBInstagramNative) return;
  const VERSION = '2.2.0';
  const IMAGE_WINDOW = Object.freeze({ desktop: 5, mobile: 3, desktopQuery: '(min-width:992px)' });
  const BASE = document.currentScript?.src
    ? new URL('./', document.currentScript.src).href
    : window.TDBRelease?.base || new URL('./', location.href).href;
  const instances = new Map(),
    pending = new Map();
  const numberFormat = new Intl.NumberFormat('en-GB');
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const months = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ];
  function postDate(value) {
    // Webflow prints a calendar date, not a timestamp. Parsing that as local
    // midnight and then formatting in UTC would shift dates in eastern zones.
    const calendar = /^([a-z]+)\s+(\d{1,2}),\s*(\d{4})$/i.exec(value);
    if (calendar) {
      const month = months.indexOf(calendar[1].toLowerCase());
      if (month !== -1) return Date.UTC(Number(calendar[3]), month, Number(calendar[2]));
    }
    return Date.parse(value);
  }
  const hasMetric = (value) => Number.isSafeInteger(value) && value >= 0;
  const pad = (value) => String(value).padStart(2, '0');
  let dependencies,
    disposed = false,
    unsubscribe;
  const lifecycle = new AbortController();
  const allowed = () => !disposed && Boolean(window.TDBConsent?.allows());
  function ready() {
    if (dependencies) return dependencies;
    dependencies = (async () => {
      if (!allowed()) throw new DOMException('Cancelled', 'AbortError');
      if (!window.TDBModules) throw Error('Instagram requires the shared module registry');
      const load = (name, check) => {
        if (!allowed()) throw new DOMException('Cancelled', 'AbortError');
        return window.TDBModules.load(BASE + name, { ready: check });
      };
      await load('tdb-motion.js', () => !!window.TDBMotion);
      await Promise.all([
        load('tdb-swiper-8.4.7.min.js', () => !!window.TDBSwiper?.create),
        load('tdb-ticker.js', () => !!window.TDBNativeTicker),
      ]);
      await load('tdb-gallery.js', () => !!window.TDBGallery);
    })().catch((error) => {
      dependencies = null;
      throw error;
    });
    return dependencies;
  }
  function readPosts(root) {
    const collection = root.querySelector('[data-ig-cms]');
    if (!collection) return null;
    const track = collection.querySelector('[data-ig-track]');
    // Webflow omits the item list when only its native Empty State renders.
    if (!track) return collection.querySelector('.w-dyn-empty') ? [] : null;
    const seen = new Set();
    return [...track.children]
      .filter((node) => node.matches('[data-ig-slide]:not(.swiper-slide-duplicate)'))
      .map((slide) => {
        const record = slide;
        const field = (name) => record.querySelector('[data-ig-field="' + name + '"]');
        // Native CMS attributes avoid hidden metadata nodes. Keep descendant
        // fields as a fallback while other pages migrate; an empty attribute is
        // an intentional blank, not permission to use stale fallback content.
        const value = (name) =>
          (record.getAttribute('data-ig-record-' + name) ?? field(name)?.textContent ?? '').trim();
        const image = record.querySelector('.ig-native_photo');
        const source = image?.getAttribute('data-ig-src') || image?.getAttribute('src');
        const url = (
          record.getAttribute('data-ig-record-url') ??
          field('url')?.getAttribute('href') ??
          ''
        ).trim();
        let parsed;
        try {
          parsed = new URL(url, location.href);
        } catch (_) {
          throw Error('Instagram CMS item has an invalid post link');
        }
        // Keep the authored list intact if a CMS item is incomplete. Silently
        // dropping it would make the card order and stationary details disagree.
        const path = parsed.pathname.replace(/\/+$/, '') || '/';
        const patientGallery = root.getAttribute('data-tdb-ig-native') === 'happy-patients';
        const profile =
          patientGallery &&
          path === '/thedentalbarns' &&
          parsed.protocol === 'https:' &&
          !parsed.port;
        const identity = profile && source ? new URL(source, location.href).pathname : path;
        if (
          !['www.instagram.com', 'instagram.com'].includes(parsed.hostname) ||
          !/^https?:$/.test(parsed.protocol) ||
          parsed.username ||
          parsed.password ||
          (patientGallery && !profile && !/^\/(p|reel|tv)\/[\w-]+$/.test(path)) ||
          seen.has(identity) ||
          !source
        )
          throw Error('Instagram CMS item needs a unique post link and image');
        seen.add(identity);
        const metric = (name) => {
          const raw = value(name);
          const n = raw ? Number(raw.replace(/,/g, '')) : NaN;
          return hasMetric(n) ? n : null;
        };
        return {
          slide,
          url: profile ? 'https://www.instagram.com/thedentalbarns/' : url,
          profile,
          date: value('date'),
          mediaType: value('media-type'),
          likes: metric('likes'),
          comments: metric('comments'),
          shares: metric('shares'),
        };
      });
  }
  function fallback(root, posts) {
    const text = (selector, value) => {
      const slot = root.querySelector(selector);
      const node = slot?.querySelector('.ig-native_tick') || slot;
      if (node) node.textContent = value;
    };
    root.querySelector('.ig-native_empty')?.classList.toggle('is-message-empty', !posts.length);
    root.querySelector('.ig-native_frame')?.classList.toggle('is-frame-empty', !posts.length);
    root.querySelector('.ig-native_controls')?.classList.toggle('is-single', posts.length < 2);
    posts.forEach((post, index) => post.slide.classList.toggle('is-current', index === 0));
    text('[data-ig-total]', pad(posts.length));
    text('[data-ig-current]', posts.length ? '01' : '');
    text('[data-ig-label]', posts.length ? 'Post 1 of ' + posts.length : '');
    if (!posts.length) return;
    const post = posts[0],
      timestamp = postDate(post.date);
    text('[data-ig-date]', Number.isFinite(timestamp) ? dateFormat.format(timestamp) : '');
    root
      .querySelectorAll('[data-ig-post-link],[data-ig-action="likes"],[data-ig-action="comments"]')
      .forEach((link) => {
        link.href = post.url;
        if (post.profile) link.setAttribute('aria-label', 'Visit The Dental Barns on Instagram');
      });
    ['likes', 'comments', 'shares'].forEach((key) =>
      text(
        '[data-ig-metric="' + key + '"]',
        hasMetric(post[key]) ? numberFormat.format(post[key]) : '',
      ),
    );
    const isVideo = /^video(?:\s|$)/i.test(post.mediaType);
    root.querySelector('.ig-native_video-symbol')?.classList.toggle('is-visible', isVideo);
    root.querySelector('.ig-native_video')?.setAttribute('aria-hidden', String(!isVideo));
  }
  function restoreImage(image) {
    // These runtime attributes are copied with Swiper loop slides. Designer's
    // original CMS binding remains the source of truth on every page render.
    for (const name of ['srcset', 'src']) {
      const value = image.getAttribute('data-ig-' + name);
      if (value !== null) {
        image.setAttribute(name, value);
        image.removeAttribute('data-ig-' + name);
      }
    }
  }
  function releaseImages(root) {
    root.setAttribute('data-ig-loading-fallback', '');
    root.querySelectorAll('.ig-native_photo,.ig-native_reflection-photo').forEach(restoreImage);
  }
  function imageWindow(root, posts) {
    const desktop = matchMedia(IMAGE_WINDOW.desktopQuery),
      loaded = new Set(),
      selected = new Set();
    let current = 0,
      previousCount = 0,
      owner = null,
      frame = 0,
      disposed = false;
    // Loaded images stay cached. Painting follows a separate, bounded window:
    // two batched geometry reads locate the rendered track; cached Swiper
    // offsets locate its cards. Keep one feed width of buffer on either side
    // plus selected destinations/copies. Target indices or asynchronous
    // intersections alone can miss cards during rapid loop interruptions.
    function paint() {
      if (disposed) return;
      const slides = [...root.querySelectorAll('[data-ig-slide]')];
      const first = owner?.slides[0];
      const bounds = first && root.getBoundingClientRect();
      const origin = first && first.getBoundingClientRect().left - first.swiperSlideOffset;
      const geometry = bounds?.width > 0 && Number.isFinite(origin);
      for (const [index, slide] of slides.entries()) {
        const left = origin + slide.swiperSlideOffset;
        const near =
          geometry &&
          left < bounds.right + bounds.width &&
          left + owner.slidesSizesGrid[index] > bounds.left - bounds.width;
        const hidden = !near && !selected.has(Number(slide.dataset.igIndex));
        if (slide.hasAttribute('data-ig-paint-hidden') !== hidden)
          slide.toggleAttribute('data-ig-paint-hidden', hidden);
      }
    }
    function schedule() {
      if (frame || disposed || document.hidden) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (disposed || document.hidden) return;
        paint();
        const moving = owner?.wrapperEl?.getAnimations
          ? owner.wrapperEl
              .getAnimations()
              .some((animation) => animation.playState === 'running' || animation.pending)
          : owner?.animating;
        if (moving) schedule();
      });
    }
    root.removeAttribute('data-ig-loading-fallback');
    const loading = new Map();
    posts.forEach((post) => post.slide.removeAttribute('data-ig-image-ready'));
    // Loop cloning can start requests even for display:none lazy images. Park
    // unfetched sources before Swiper clones them; restore only selected posts.
    posts.forEach((post) =>
      post.slide
        .querySelectorAll('.ig-native_photo,.ig-native_reflection-photo')
        .forEach((image) => {
          loading.set(image, image.getAttribute('loading'));
          for (const name of ['srcset', 'src'])
            if (image.hasAttribute(name)) {
              image.setAttribute('data-ig-' + name, image.getAttribute(name));
              image.removeAttribute(name);
            }
        }),
    );
    function update(index = current, force = false) {
      const count = desktop.matches ? IMAGE_WINDOW.desktop : IMAGE_WINDOW.mobile;
      if (!force && index === current && count === previousCount) return;
      current = index;
      previousCount = count;
      // Desktop focuses the left card: current + two visible cards + next/prev
      // buffers. Mobile shows one card with one neighbour in either direction.
      selected.clear();
      for (let offset = -1; offset < count - 1; offset++) {
        const selectedIndex = (index + offset + posts.length) % posts.length;
        selected.add(selectedIndex);
        loaded.add(selectedIndex);
      }
      // Include Swiper loop copies, using the same CMS URL for photo/reflections.
      root.querySelectorAll('[data-ig-slide]:not([data-ig-image-ready])').forEach((slide) => {
        if (!loaded.has(Number(slide.dataset.igIndex))) return;
        slide.setAttribute('data-ig-image-ready', '');
        slide.querySelectorAll('.ig-native_photo,.ig-native_reflection-photo').forEach((image) => {
          // Selected neighbours should fetch now, even beyond native lazy distance.
          if (image.loading !== 'eager') image.loading = 'eager';
          restoreImage(image);
        });
      });
      paint();
    }
    const resize = () => update();
    desktop.addEventListener('change', resize);
    update();
    return {
      update,
      schedule,
      follow(swiper) {
        owner = swiper;
        document.addEventListener('visibilitychange', schedule);
        schedule();
      },
      destroy() {
        disposed = true;
        cancelAnimationFrame(frame);
        document.removeEventListener('visibilitychange', schedule);
        root
          .querySelectorAll('[data-ig-paint-hidden]')
          .forEach((slide) => slide.removeAttribute('data-ig-paint-hidden'));
        desktop.removeEventListener('change', resize);
        loading.forEach((value, image) => {
          if (value === null) image.removeAttribute('loading');
          else image.setAttribute('loading', value);
        });
        posts.forEach((post) => post.slide.removeAttribute('data-ig-image-ready'));
      },
    };
  }
  function prepare(root, posts) {
    const track = root.querySelector('[data-ig-track]');
    if (!track && posts.length) throw Error('Instagram CMS Collection List missing');
    const first = root.hasAttribute('data-tdb-slider-first-view')
      ? 0
      : Math.max(0, posts.length - 1);
    posts.forEach((post, index) => {
      const slide = post.slide;
      slide.classList.remove('is-current');
      slide.classList.add('swiper-slide');
      slide.dataset.igIndex = String(index);
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'slide');
      slide.setAttribute('aria-label', index + 1 + ' of ' + posts.length);
    });
    // Move the existing last CMS item ahead of the first for the shared
    // one-entry advance. No card/image construction or CMS source duplication.
    if (first > 0) track.prepend(posts[first].slide);
    root.querySelector('.ig-native_empty')?.classList.toggle('is-message-empty', !posts.length);
    root.querySelector('.ig-native_frame')?.classList.toggle('is-frame-empty', !posts.length);
    root.querySelector('.ig-native_controls')?.classList.toggle('is-single', posts.length < 2);
    if (!posts.length) return null;
    track.setAttribute('role', 'presentation');
    track.classList.add('swiper-wrapper');
    root.querySelector('[data-ig-viewport]').classList.add('swiper');
    root.querySelector('[data-ig-prev]')?.classList.add('swiper-btn-prev');
    root.querySelector('[data-ig-next]')?.classList.add('swiper-btn-next');
    // Do not claim the shared gallery selector until CMS cards are ready.
    root.classList.add('highlight-swiper_component');
    return { first, track };
  }
  // Restore the same native nodes, rather than replacing CMS cards with clones.
  // This component exclusively owns the carousel subtree while mounted.
  function rememberNative(root) {
    const attributes = [root, ...root.querySelectorAll('*')].map((node) => [
      node,
      [...node.attributes].map((a) => [a.name, a.value]),
    ]);
    const track = root.querySelector('[data-ig-track]'),
      order = track ? [...track.childNodes] : [];
    const contents = [
      ...root.querySelectorAll(
        '[data-ig-date],[data-ig-current],[data-ig-total],[data-ig-label],[data-ig-metric],.ig-native_notice',
      ),
    ].map((node) => [node, [...node.childNodes]]);
    return () => {
      if (track) track.replaceChildren(...order);
      contents.forEach(([node, children]) => node.replaceChildren(...children));
      attributes.forEach(([node, attrs]) => {
        const names = new Set(attrs.map(([name]) => name));
        [...node.attributes].forEach((a) => {
          if (!names.has(a.name)) node.removeAttribute(a.name);
        });
        attrs.forEach(([name, value]) => node.setAttribute(name, value));
      });
    };
  }
  function mount(root, posts = readPosts(root)) {
    if (!allowed()) return null;
    if (instances.has(root)) return instances.get(root);
    if (posts === null) return null;
    if (!posts.length) {
      fallback(root, posts);
      root.dataset.tdbIgReady = VERSION;
      return null;
    }
    const track = root.querySelector('[data-ig-track]');
    const viewport = root.querySelector('[data-ig-viewport]');
    if (!track || !viewport || !viewport.contains(track))
      throw Error('Instagram requires a viewport and CMS track');
    if (
      !window.TDBNativeTicker?.mount ||
      !window.TDBGallery?.beforeObserve ||
      !window.TDBSwiper?.mount ||
      !window.TDBSwiper?.onSettled ||
      !window.TDBMotion?.defaults
    )
      throw Error('Instagram shared dependencies unavailable');
    const restore = rememberNative(root),
      tickers = [];
    let prepared, images, swiper, observer, stopSettled;
    let shown = false,
      previousDate = null,
      dragging = false,
      timer = 0,
      noticeTimer = 0,
      disposed = false,
      sharing = false;
    let activePost,
      previousPostIndex = -1,
      handlers = {},
      removeControls;

    function destroy(destroySwiper = true) {
      if (disposed) return;
      disposed = true;
      clearTimeout(timer);
      clearTimeout(noticeTimer);
      observer?.disconnect();
      stopSettled?.();
      images?.destroy();
      removeControls?.();
      if (swiper) Object.entries(handlers).forEach(([name, handler]) => swiper.off(name, handler));
      // A constructor may have attached its instance before throwing.
      const owner = swiper || viewport.swiper;
      if (destroySwiper && owner && !owner.destroyed) owner.destroy(true, true);
      tickers.forEach((ticker) => ticker.destroy());
      window.TDBGallery.resetFirstView?.(root);
      instances.delete(root);
      pending.get(root)?.cancel();
      restore();
      fallback(root, posts);
      releaseImages(root);
    }
    try {
      prepared = prepare(root, posts);
      images = imageWindow(root, posts);
      activePost = posts[prepared.first];
      const date = root.querySelector('[data-ig-date]');
      const counter = root.querySelector('[data-ig-current]');
      const total = root.querySelector('[data-ig-total]');
      const label = root.querySelector('[data-ig-label]');
      const video = root.querySelector('.ig-native_video');
      const symbol = root.querySelector('.ig-native_video-symbol');
      const tick = (slot) => {
        if (!slot) return null;
        const ticker = window.TDBNativeTicker.mount(slot, {
          template: root,
          valueClass: 'ig-native_tick',
          incomingClass: 'ig-native_tick',
        });
        if (ticker) tickers.push(ticker);
        return ticker;
      };
      const dateTicker = tick(date),
        countTicker = tick(counter);
      const metrics = ['likes', 'comments', 'shares'].map((key) => {
        const slot = root.querySelector('[data-ig-metric="' + key + '"]');
        const node = root.querySelector('[data-ig-action="' + key + '"]');
        const known = posts.map((post) => post[key]).filter(hasMetric);
        slot?.classList.toggle('is-unavailable', !known.length);
        node?.classList.toggle('has-count', !!known.length);
        if (known.length && slot)
          slot.style.setProperty(
            '--ig-metric-width',
            Math.max(2, ...known.map((n) => numberFormat.format(n).length)) + 'ch',
          );
        return {
          key,
          slot,
          node,
          roll: slot && known.length ? tick(slot) : null,
          previous: null,
          label:
            key === 'likes'
              ? 'View likes on Instagram'
              : key === 'comments'
                ? 'Comment on this post on Instagram'
                : 'Share this Instagram post',
        };
      });
      if (total) total.textContent = pad(posts.length);
      function videoState(visible) {
        if (symbol?.classList.contains('is-visible') !== visible)
          symbol?.classList.toggle('is-visible', visible);
        const hidden = String(!visible);
        if (video && video.getAttribute('aria-hidden') !== hidden)
          video.setAttribute('aria-hidden', hidden);
      }
      function hideVideo() {
        clearTimeout(timer);
        timer = 0;
        videoState(false);
      }
      function sync(forceImages = false) {
        if (disposed) return;
        const index = ((swiper?.realIndex || 0) + prepared.first) % posts.length;
        // The entrance starts on the last item and advances to post 1. Its image
        // is already the previous neighbour; do not fetch a second window for it.
        images.update(
          !swiper || root.getAttribute('data-tdb-slider-first-view') === 'pending' ? 0 : index,
          forceImages,
        );
        if (index === previousPostIndex && !forceImages) return;
        const changed = index !== previousPostIndex;
        previousPostIndex = index;
        swiper?.slides.forEach((slide) => {
          const logical = Number(slide.dataset.igIndex);
          slide.classList.toggle('is-current', logical === index);
          const text = logical + 1 + ' of ' + posts.length;
          if (slide.getAttribute('aria-label') !== text) slide.setAttribute('aria-label', text);
        });
        if (!changed) return;
        const direction = swiper && swiper.activeIndex < swiper.previousIndex ? -1 : 1;
        activePost = posts[index];
        root.querySelectorAll('[data-ig-post-link]').forEach((link) => {
          link.href = activePost.url;
          link.setAttribute(
            'aria-label',
            activePost.profile
              ? 'Visit The Dental Barns on Instagram'
              : 'View this post on Instagram',
          );
        });
        metrics.forEach((metric) => {
          const n = activePost[metric.key],
            known = hasMetric(n);
          const sign =
            known && hasMetric(metric.previous) ? (n < metric.previous ? -1 : 1) : direction;
          metric.roll?.update(known ? numberFormat.format(n) : '', sign, shown);
          metric.previous = n;
          const actionLabel = activePost.profile
            ? metric.key === 'shares'
              ? 'Share The Dental Barns Instagram profile'
              : 'Visit The Dental Barns on Instagram'
            : metric.label;
          metric.node?.setAttribute(
            'aria-label',
            (known ? n + ' ' + metric.key + '. ' : '') + actionLabel,
          );
          if (metric.node && metric.key !== 'shares') metric.node.href = activePost.url;
        });
        const timestamp = postDate(activePost.date),
          known = Number.isFinite(timestamp);
        const text = known ? dateFormat.format(timestamp) : '';
        dateTicker?.update(
          text,
          known && previousDate !== null ? (timestamp < previousDate ? -1 : 1) : direction,
          shown,
        );
        date?.setAttribute('aria-label', text);
        previousDate = known ? timestamp : null;
        countTicker?.update(pad(index + 1), direction, !!swiper);
        if (label) label.textContent = 'Post ' + (index + 1) + ' of ' + posts.length;
      }
      function reveal() {
        if (
          timer ||
          disposed ||
          !swiper ||
          swiper.destroyed ||
          swiper.animating ||
          dragging ||
          root.getAttribute('data-tdb-slider-first-view') === 'pending'
        )
          return;
        timer = setTimeout(() => {
          timer = 0;
          if (disposed || swiper.animating || dragging || !root.isConnected) return;
          sync();
          shown = true;
          date?.classList.add('is-ready');
          metrics.forEach((metric) => metric.slot?.classList.add('is-metric-ready'));
          const isVideo = /^video(?:\s|$)/i.test(activePost.mediaType);
          videoState(isVideo);
        }, window.TDBMotion.defaults.entryDelay);
      }
      async function share(event) {
        const button = event.target.closest('[data-ig-action="shares"]');
        if (!button || !root.contains(button)) return;
        event.preventDefault();
        if (sharing || disposed) return;
        sharing = true;
        const notice = root.querySelector('.ig-native_notice');
        try {
          if (navigator.share && matchMedia('(pointer:coarse)').matches)
            await navigator.share({ title: 'The Dental Barns on Instagram', url: activePost.url });
          else if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(activePost.url);
            if (notice && !disposed) {
              notice.textContent = activePost.profile ? 'Profile link copied' : 'Post link copied';
              clearTimeout(noticeTimer);
              noticeTimer = setTimeout(() => (notice.textContent = ''), 2500);
            }
          } else window.open(activePost.url, '_blank', 'noopener,noreferrer');
        } catch (error) {
          if (error.name !== 'AbortError' && notice && !disposed)
            notice.textContent = activePost.profile
              ? 'Use the Instagram icon to open and share the profile.'
              : 'Use the Instagram icon to open and share this post.';
        } finally {
          sharing = false;
        }
      }
      // Webflow Link nodes used as buttons retain native icon children and keyboard access.
      const buttons = [
        ...root.querySelectorAll('[data-ig-prev],[data-ig-next],[data-ig-action="shares"]'),
      ];
      function key(event) {
        const button = event.target.closest?.(
          '[data-ig-prev],[data-ig-next],[data-ig-action="shares"]',
        );
        if (!button || !buttons.includes(button) || ![' ', 'Enter'].includes(event.key)) return;
        // Prevent Swiper's key handler from also advancing the same control.
        event.stopPropagation();
        if (button.tagName === 'BUTTON') {
          if (event.repeat) event.preventDefault();
          return;
        }
        event.preventDefault();
        if (!event.repeat && !button.matches(':disabled,[aria-disabled="true"]')) button.click();
      }
      buttons.forEach((button) => {
        button.setAttribute('role', 'button');
        button.tabIndex = 0;
        button.removeAttribute('href');
      });
      root.querySelectorAll('a[href]').forEach((link) => {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      });
      // Capture button activation before Swiper's own a11y handler, otherwise
      // Enter/Space would both click the link and advance through its key handler.
      root.addEventListener('click', share);
      root.addEventListener('keydown', key, true);
      removeControls = () => {
        root.removeEventListener('click', share);
        root.removeEventListener('keydown', key, true);
      };
      sync();
      window.TDBGallery.beforeObserve(root);
      swiper = window.TDBSwiper.mount('gallery', root);
      if (!swiper) throw Error('Shared gallery unavailable');
      images.follow(swiper);
      handlers = {
        slideChange: () => {
          hideVideo();
          sync();
        },
        transitionStart: () => {
          hideVideo();
          images.schedule();
        },
        setTranslate: images.schedule,
        resize: images.schedule,
        loopFix: images.schedule,
        touchStart: () => {
          dragging = true;
          clearTimeout(timer);
          timer = 0;
        },
        sliderMove: hideVideo,
        touchEnd: () => {
          dragging = false;
          reveal();
        },
        slidesLengthChange: () => sync(true),
        beforeDestroy: () => queueMicrotask(() => destroy(false)),
      };
      Object.entries(handlers).forEach(([name, handler]) => swiper.on(name, handler));
      stopSettled = window.TDBSwiper.onSettled(swiper, () => {
        sync();
        reveal();
      });
      observer = new MutationObserver(reveal);
      observer.observe(root, { attributes: true, attributeFilter: ['data-tdb-slider-first-view'] });
      const api = Object.freeze({ swiper, posts: posts.length, destroy });
      instances.set(root, api);
      sync(true);
      reveal();
      root.dataset.tdbIgReady = VERSION;
      root.removeAttribute('aria-busy');
      return api;
    } catch (error) {
      destroy();
      throw error;
    }
  }
  function refresh(scope = document, { prepared = false } = {}) {
    if (!allowed()) return;
    const roots = [
      ...(scope instanceof Element && scope.matches('[data-tdb-ig-native]') ? [scope] : []),
      ...scope.querySelectorAll('[data-tdb-ig-native]'),
    ];
    roots.forEach((root) => {
      if (instances.has(root) || root.dataset.tdbIgReady) return;
      if (pending.has(root)) {
        if (prepared) pending.get(root).start();
        return;
      }
      let posts;
      try {
        posts = readPosts(root);
      } catch (error) {
        root.dataset.tdbIgError = error.message;
        releaseImages(root);
        return;
      }
      if (posts === null) return;
      fallback(root, posts);
      if (!posts.length) {
        root.dataset.tdbIgReady = VERSION;
        return;
      }
      let observer,
        recovery = 0,
        cancelled = false,
        started = false;
      const state = {
        cancel() {
          cancelled = true;
          observer?.disconnect();
          clearTimeout(recovery);
          if (pending.get(root) === state) pending.delete(root);
        },
      };
      pending.set(root, state);
      const start = () => {
        if (cancelled || started || !allowed()) return;
        started = true;
        observer?.disconnect();
        recovery = setTimeout(() => {
          if (!cancelled) releaseImages(root);
        }, 15000);
        return ready()
          .then(() => {
            if (!cancelled && allowed() && root.isConnected) {
              mount(root, posts);
              delete root.dataset.tdbIgError;
            }
          })
          .catch((error) => {
            if (!cancelled) {
              root.dataset.tdbIgError = error.message;
              releaseImages(root);
            }
          })
          .finally(() => state.cancel());
      };
      state.start = start;
      // A deferred feed already passed the shared preparation boundary.
      // Mount it now; the carousel's first-view gate still owns entrance motion.
      if (!prepared && 'IntersectionObserver' in window) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer.disconnect();
              start();
            }
          },
          { rootMargin: window.TDBFeatureLoading?.embedMargin || '1200px 0px' },
        );
        observer.observe(root);
      } else start();
    });
    pending.forEach((state, root) => {
      if (!root.isConnected) state.cancel();
    });
    instances.forEach((instance, root) => {
      if (!root.isConnected) instance.destroy();
    });
  }
  function reconcile() {
    if (allowed()) refresh();
    else {
      pending.forEach((state) => state.cancel());
      instances.forEach((instance) => instance.destroy());
    }
  }
  window.TDBInstagramNative = Object.freeze({
    version: VERSION,
    refresh,
    mount,
    prepare: ready,
    readPosts,
    imageWindow: IMAGE_WINDOW,
    source: 'visible-webflow-cms',
    destroy() {
      if (disposed) return;
      disposed = true;
      lifecycle.abort();
      unsubscribe?.();
      reconcile();
    },
  });
  for (const event of ['online', 'pageshow'])
    window.addEventListener(event, reconcile, { signal: lifecycle.signal });
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', reconcile, {
      once: true,
      signal: lifecycle.signal,
    });
  unsubscribe = window.TDBConsent?.subscribe(reconcile);
  if (!unsubscribe && document.readyState !== 'loading') reconcile();
})();
