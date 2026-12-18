/* The photo hero owns its layout and conditional visibility in Designer.
 * A zoned ISO instant or a UK wall clock is independent of the visitor's zone. */
(() => {
  'use strict';
  const root = document.querySelector('[data-vip-countdown]');
  if (!root || root.closest('.w-condition-invisible') || root.hasAttribute('data-running')) return;
  const read = (name) => root.querySelector('[data-vip-' + name + ']')?.textContent.trim();
  function instant(value) {
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value))
      return Date.parse(value);
    if (!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d$/.test(value)) return NaN;
    const uk = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const local = value.replace(' ', 'T');
    const base = Date.parse(local + ':00Z');
    if (!Number.isFinite(base)) return NaN;
    return [base, base - 3600000].find((ms) => {
      const p = Object.fromEntries(uk.formatToParts(ms).map(({ type, value }) => [type, value]));
      return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute === local;
    });
  }
  const deadline = instant(read('target'));
  const slots = [...root.querySelectorAll('[data-vip-unit]')];
  if (!Number.isFinite(deadline) || slots.length !== 4) return;
  const hero = root.closest('.section_hero-vimeo');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer, tickers, previous;
  root.setAttribute('data-running', '');
  function pause() {
    clearTimeout(timer);
    tickers?.forEach((t) => t.settle());
  }
  function complete() {
    root.hidden = true;
    const heading = read('complete-heading');
    const message = read('complete-message');
    const title = hero?.querySelector('h1:not(.w-condition-invisible)');
    const subtitle = hero?.querySelector('.text-size-tag');
    if (title && heading) title.textContent = heading;
    if (subtitle && message) subtitle.textContent = message;
    document.removeEventListener('visibilitychange', render);
    window.removeEventListener('pageshow', render);
    window.removeEventListener('pagehide', pause);
    tickers?.forEach((t) => t.destroy());
  }
  function render() {
    pause();
    if (document.hidden) return;
    const ms = deadline - Date.now();
    if (ms <= 0) return complete();
    const s = Math.ceil(ms / 1000);
    const values = [
      Math.floor(s / 86400),
      Math.floor(s / 3600) % 24,
      Math.floor(s / 60) % 60,
      s % 60,
    ];
    slots.forEach((node, i) => {
      const value = String(values[i]).padStart(2, '0');
      if (tickers) tickers[i].update(value, -1, previous === s + 1 && !reduce.matches);
      else if (node.textContent !== value) node.textContent = value;
    });
    root.hidden = false;
    previous = s;
    timer = setTimeout(render, ((ms - 1) % 1000) + 1);
  }
  document.addEventListener('visibilitychange', render);
  window.addEventListener('pageshow', render);
  window.addEventListener('pagehide', pause);
  render();
  if (deadline <= Date.now() || reduce.matches || !window.TDBModules || !window.TDBRelease) return;
  const load = (file, ready) => window.TDBModules.load(window.TDBRelease.asset(file), { ready });
  Promise.all([
    load('tdb-motion.js', () => !!window.TDBMotion),
    load('tdb-ticker.js', () => !!window.TDBNativeTicker),
  ])
    .then(() => {
      if (deadline <= Date.now() || !root.isConnected) return;
      const template = root.querySelector('[data-vip-ticker-template]');
      tickers = slots.map((slot) =>
        window.TDBNativeTicker.mount(slot, {
          template,
          valueClass: 'vip-countdown_current',
          incomingClass: 'vip-countdown_next',
        }),
      );
    })
    .catch(() => {
      /* Keep the static, once-per-second text updates. */
    });
})();
