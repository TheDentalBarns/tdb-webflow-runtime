/* Capture interactions only after consent releases runtime, while feature loaders start. */
(() => {
  if (window.TDBRuntimePageState) return;
  const y = Math.max(window.scrollY ?? document.documentElement.scrollTop ?? 0, 0);
  const state = {
    initialY: y,
    hadInteraction: false,
    vipScrollSeed: { lastY: y, up: 0, down: 0, peek: false },
    vipIntent: null,
  };
  window.TDBRuntimePageState = state;
  const events = new AbortController();
  const options = { capture: true, passive: true, signal: events.signal };
  const remember = () => {
    state.hadInteraction = true;
  };
  for (const type of ['pointerdown', 'keydown', 'touchstart'])
    document.addEventListener(type, remember, options);
  window.addEventListener(
    'scroll',
    () => {
      state.hadInteraction = true;
      tdbAdvanceVIPScroll(state.vipScrollSeed);
    },
    { passive: true, signal: events.signal },
  );
  function intent(event) {
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    function openEarly(trigger, name, prepare) {
      if (!trigger || window[name]) return false;
      event.preventDefault();
      event.stopImmediatePropagation();
      prepare();
      if (!event.repeat) window[name].open(trigger);
      return true;
    }
    const guideTrigger = event.target.closest?.('[data-tdb-guide] [data-tdb-guide-open]');
    if (
      guideTrigger &&
      openEarly(guideTrigger, 'TDBTreatmentGuideLoader', prepareTreatmentGuideLoader)
    )
      return;
    const uspZone = event.target.closest?.('[data-tdb-usp-trigger-zone]');
    const uspTrigger =
      uspZone?.closest('[data-tdb-usp]') && uspZone.querySelector('[data-tdb-usp-launch]');
    if (uspTrigger && openEarly(uspTrigger, 'TDBUSPDrawerLoader', prepareUSPDrawerLoader)) return;
    if (window.TDBVIPDrawerLoader || window.TDBVIPDrawer) return;
    const target = event.target.closest?.(TDBVIPTriggerSelector);
    if (!target || !document.getElementById('tdb-vip-drawer')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    state.vipIntent = target;
  }
  document.addEventListener('click', intent, { capture: true, signal: events.signal });
  document.addEventListener('keydown', intent, { capture: true, signal: events.signal });
  window.addEventListener(
    'tdb:features-ready',
    () => {
      events.abort();
      const trigger = state.vipIntent;
      state.vipIntent = null;
      if (trigger) window.TDBVIPDrawerLoader?.open(trigger);
    },
    { once: true },
  );
})();
