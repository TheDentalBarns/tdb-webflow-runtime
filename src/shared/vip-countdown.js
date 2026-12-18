/* The photo hero owns its layout and conditional visibility in Designer.
 * A zoned ISO instant or a UK wall clock is independent of the visitor's zone. */
(() => {
  'use strict';
  const root = document.querySelector('[data-vip-countdown]');
  if (!root || root.hasAttribute('data-running')) return;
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
  if (root.closest('.w-condition-invisible') || !Number.isFinite(deadline) || slots.length !== 4) {
    root.hidden = true;
    return;
  }
  const hero = root.closest('.section_hero-vimeo');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer, tickers, previous;
  const stagger = [];
  function resume(event) {
    if (event.persisted) render();
  }
  root.setAttribute('data-running', '');
  function pause() {
    clearTimeout(timer);
    stagger.splice(0).forEach((id) => clearTimeout(id));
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
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('pagehide', pause);
    tickers?.forEach((t) => t.destroy());
  }
  function render(enter = false) {
    pause();
    if (document.hidden) return;
    const ms = deadline - Date.now();
    if (ms <= 0) return complete();
    // Aim the entrance at the second that will be showing when it settles.
    const intro = enter === true && !reduce.matches && ms > 2000;
    const gap = 80;
    const elapsed = intro ? (window.TDBMotion.defaults?.ticker || 400) + 3 * gap : 0;
    const s = Math.ceil((ms - elapsed) / 1000);
    const values = [
      Math.floor(s / 86400),
      Math.floor(s / 3600) % 24,
      Math.floor(s / 60) % 60,
      s % 60,
    ];
    slots.forEach((node, i) => {
      const value = String(values[i]).padStart(2, '0');
      if (intro) {
        const roll = () => tickers[i].update(value, 1, !reduce.matches);
        if (i) stagger.push(setTimeout(roll, gap * i));
        else roll();
      } else if (tickers) tickers[i].update(value, -1, previous === s + 1 && !reduce.matches);
      else if (node.textContent !== value) node.textContent = value;
    });
    root.hidden = false;
    previous = s;
    timer = setTimeout(render, ms - (s - 1) * 1000);
  }
  document.addEventListener('visibilitychange', render);
  window.addEventListener('pageshow', resume);
  window.addEventListener('pagehide', pause);
  if (deadline - Date.now() <= 2000 || reduce.matches || !window.TDBModules || !window.TDBRelease) {
    render();
    if (deadline <= Date.now() || reduce.matches || !window.TDBModules || !window.TDBRelease)
      return;
  } else {
    // Slow or unavailable animation assets must never strand the placeholders.
    timer = setTimeout(render, 650);
  }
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
      if (previous === undefined) render(true);
    })
    .catch(() => {
      render();
    });
})();
