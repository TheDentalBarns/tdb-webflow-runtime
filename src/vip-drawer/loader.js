/* Preserved VIP loading and intent; initialized by runtime. */
const TDBVIPTriggerSelector =
  '#tdb-vip-drawer .tdb-vip-drawer-handle,[href*="#vip" i],[data-vip-open]';
function tdbPreloadVIPScript(src) {
  if (
    (tdbUIIsReady() && tdbStyleIsReady('--tdb-vip-ui-ready')) ||
    document.querySelector(`link[rel="preload"][href="${src}"],script[data-tdb-vip-drawer-js]`)
  )
    return;
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'script';
  link.href = src;
  link.setAttribute('data-tdb-vip-preload', 'true');
  // Match the existing classic script's request mode: no crossorigin attribute.
  link.onerror = () => link.remove();
  document.head.appendChild(link);
}

function tdbLoadVIPScript(src) {
  const modules = window.TDBModules;
  if (!modules) return Promise.reject(Error('Shared module registry unavailable'));
  return (modules.loadWithRecovery || modules.load)(src, {
    attribute: 'data-tdb-vip-drawer-js',
    ready: () => typeof window.TDBVIPDrawer?.open === 'function',
    timeout: 15000,
  });
}

function prepareVIPDrawerLoader() {
  if (window.TDBVIPDrawerLoader) return window.TDBVIPDrawerLoader;
  const drawer = document.getElementById('tdb-vip-drawer');
  if (!drawer) return;

  const jsUrl = window.TDBModules.resolve(new URL(__TDB_VIP_ASSET_DRAWER__, TDBRuntimeModuleRoot));
  let loadingPromise = null;
  let contentPromise = null;
  let announcementFlight = null;
  const listeners = new AbortController();
  const capture = { capture: true, signal: listeners.signal };
  let preparationWatch;
  const allowed = () => !window.TDBConsent || window.TDBConsent.allows();
  const checkPermission = () => {
    if (!allowed()) throw new DOMException('Cancelled', 'AbortError');
  };
  const announcements = () => [...document.querySelectorAll('[data-tdb-announcement]')];
  const announcementReady = () => {
    const nodes = announcements();
    return !nodes.length || nodes.some((node) => node.hasAttribute('data-tdb-announcement-ready'));
  };
  function waitForAnnouncement() {
    if (!allowed()) return Promise.reject(new DOMException('Cancelled', 'AbortError'));
    if (announcementReady()) return Promise.resolve();
    if (announcementFlight) return announcementFlight;
    announcementFlight = new Promise((resolve, reject) => {
      const finish = (error) => {
        clearTimeout(timeout);
        window.removeEventListener('tdb:announcement-state', check);
        error ? reject(error) : resolve();
      };
      const check = () => {
        if (!allowed()) finish(new DOMException('Cancelled', 'AbortError'));
        else if (announcementReady()) finish();
      };
      const timeout = setTimeout(() => finish(Error('Announcement is not ready')), 30000);
      window.addEventListener('tdb:announcement-state', check);
      // Ordinary page triggers keep the existing announcement ordering.
      Promise.resolve()
        .then(() => window.TDBAnnouncementLoader.load())
        .then((api) => {
          announcements().forEach((node) => api.mount(node));
          check();
        })
        .catch(finish);
    }).finally(() => {
      announcementFlight = null;
    });
    return announcementFlight;
  }
  // Prefer the window scroll offset, including zero, without also asking the
  // root element for layout. Retain the element fallback for older engines.
  const scrollSeed = { ...window.TDBRuntimePageState.vipScrollSeed };
  const realDrawerReady = () => Boolean(window.TDBVIPDrawer);

  function cleanup() {
    preparationWatch?.destroy();
    listeners.abort();
  }

  function loadDrawer(released = false) {
    if (loadingPromise) return loadingPromise;
    if (realDrawerReady()) return Promise.resolve(window.TDBVIPDrawer);
    // Keep the shared asset flight separate from the ordinary announcement gate.
    if (!released) return waitForAnnouncement().then(() => loadDrawer(true));
    loadingPromise = Promise.resolve()
      .then(() => {
        checkPermission();
        tdbPreloadVIPScript(jsUrl);
        return Promise.all([tdbEnsureUI(), tdbEnsureVIPUI(), tdbEnsureVIPChrome()]);
      })
      .then(() => {
        checkPermission();
        return tdbLoadVIPScript(jsUrl);
      })
      .then(() => {
        const api = window.TDBVIPDrawer;
        api.resumeScroll?.(scrollSeed);
        cleanup();
        return api;
      })
      .catch((error) => {
        loadingPromise = null;
        console.error('TDB VIP Drawer failed to load');
        throw error;
      })
      .finally(() => document.querySelector('link[data-tdb-vip-preload]')?.remove());
    return loadingPromise;
  }

  function findTrigger(event) {
    const target = event.target;
    return target instanceof Element ? target.closest(TDBVIPTriggerSelector) : null;
  }
  function prepareContent(released = false) {
    if (!drawer.hasAttribute('data-tdb-vip-lazy')) return Promise.resolve();
    if (contentPromise) return contentPromise;
    if (!released) return waitForAnnouncement().then(() => prepareContent(true));
    contentPromise = Promise.resolve()
      .then(() => {
        checkPermission();
        return Promise.all([
          window.TDBModules.load(new URL(__TDB_VIP_ASSET_CONTENT_SCRIPT__, TDBRuntimeModuleRoot), {
            ready: () => !!window.TDBVIPContent,
          }),
          window.TDBModules.load(new URL(__TDB_VIP_ASSET_CONTENT_STYLE__, TDBRuntimeModuleRoot), {
            type: 'style',
          }),
          window.TDBFormsLoader.load(),
        ]);
      })
      .then(() => {
        checkPermission();
        return window.TDBVIPContent.mount(drawer);
      })
      .catch((error) => {
        contentPromise = null;
        throw error;
      });
    return contentPromise;
  }
  function fallbackToForm() {
    const section = Array.from(document.querySelectorAll('#VIP-inline, #VIP')).find(
      (node) => !drawer.contains(node),
    );
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const field = section.querySelector('input:not([type="hidden"]),button,a[href]');
      field?.focus({ preventScroll: true });
    } else location.assign('/vip/become-a-patient');
  }
  let opening = null;
  function reveal(api, source) {
    window.dispatchEvent(new CustomEvent('tdb:vip-open-intent', { detail: { source } }));
    return api.open();
  }
  function openFromTrigger(source) {
    if (opening) return opening;
    opening = loadDrawer()
      .then((api) => reveal(api, source))
      .catch(fallbackToForm)
      .finally(() => {
        opening = null;
      });
    return opening;
  }
  function openAfterLoad(event) {
    if (realDrawerReady() || (event.type === 'keydown' && !['Enter', ' '].includes(event.key)))
      return;
    const trigger = findTrigger(event);
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    openFromTrigger(trigger);
  }
  const loadSafely = () => {
    loadDrawer().catch(() => {});
  };
  const prepareBoth = (released = false) =>
    Promise.all([loadDrawer(released), prepareContent(released)]);
  function prepareForBanner() {
    if (!allowed() || !announcementReady()) return;
    prepareBoth().catch(() => {});
  }
  function onAnnouncementState(event) {
    preparationWatch?.refresh();
    if (event.detail?.ready && (event.detail.visible || scrollSeed.peek)) prepareForBanner();
  }
  function onPrepareIntent(event) {
    if (findTrigger(event)) prepareForBanner();
  }
  function onPrepareScroll() {
    // The calling handle is about to appear; arbitrary scrolling is not intent.
    if (tdbAdvanceVIPScroll(scrollSeed)) prepareForBanner();
  }
  function onPageShow(event) {
    if (
      announcements().some(
        (node) =>
          node.hasAttribute('data-tdb-announcement-ready') &&
          node.getAttribute('aria-hidden') === 'false',
      ) ||
      scrollSeed.peek
    )
      prepareForBanner();
  }
  function onHashChange() {
    if (/^#vip/i.test(location.hash || '')) loadSafely();
  }
  if (!realDrawerReady()) {
    for (const type of ['click', 'keydown'])
      document.addEventListener(type, openAfterLoad, capture);
    if (window.TDBFeatureLoading) {
      preparationWatch = window.TDBFeatureLoading.watchIntent({
        selector: TDBVIPTriggerSelector,
        enabled: announcementReady,
        prepare: () => prepareBoth(),
      });
    } else {
      for (const type of ['pointerover', 'pointerdown', 'focusin'])
        document.addEventListener(type, onPrepareIntent, capture);
    }
    const passive = { passive: true, signal: listeners.signal };
    window.addEventListener('scroll', onPrepareScroll, passive);
    window.addEventListener('pageshow', onPageShow, passive);
    window.addEventListener('hashchange', onHashChange, passive);
    window.addEventListener('tdb:announcement-state', onAnnouncementState, passive);
  }

  if (/^#vip/i.test(location.hash || '')) loadSafely();
  else onPageShow();

  return (window.TDBVIPDrawerLoader = Object.freeze({
    version: '1.6.0',
    load: () => loadDrawer(),
    open: openFromTrigger,
    prepareContent: () => prepareContent(),
    join(finish) {
      // Wait for a registered native form as well as styles. Once ready api.open()
      // reveals synchronously. The consent owner can discard this result after its deadline.
      prepareBoth(true).then(
        ([api]) => finish((source) => reveal(api, source)),
        () => finish(),
      );
    },
    fallback: fallbackToForm,
    status: () => ({
      loaded: realDrawerReady(),
      loading: Boolean(loadingPromise) && !realDrawerReady(),
      uiReady: tdbUIIsReady(),
      demand: true,
    }),
  }));
}

// The initial runtime and the drawer use the same scroll thresholds before handoff.
function tdbAdvanceVIPScroll(seed) {
  const y = Math.max(window.scrollY ?? document.documentElement.scrollTop ?? 0, 0);
  const delta = y - seed.lastY;
  if (!delta) return false;
  if (delta > 0) {
    seed.up = 0;
    seed.down += delta;
    if (seed.down > 140) seed.peek = false;
  } else {
    seed.down = 0;
    seed.up -= delta;
    if (seed.up > 120 && y > innerHeight * 0.5) seed.peek = true;
  }
  if (y <= innerHeight * 0.5) seed.peek = false;
  seed.lastY = y;
  return seed.peek;
}
