/* TDB native value tickers v1.5.0. Optional artwork renderer shares the same motion. */
(() => {
  'use strict';
  if (window.TDBNativeTicker) return;
  const instances = new WeakMap();
  // iPadOS 14 supports append but not replaceChildren.
  function setChildren(parent, ...nodes) {
    parent.textContent = '';
    parent.append(...nodes);
  }
  function mount(slot, options = {}) {
    if (instances.has(slot)) return instances.get(slot);
    const motion = window.TDBMotion.reduced;
    const originalNodes = [...slot.childNodes];
    let disposed = false,
      pending = null;
    const template = options.template;
    const valueClass = options.valueClass || 'review-number_value';
    const incomingClass = options.incomingClass || 'review-number_incoming';
    const normalize = options.normalize || ((value) => value);
    const local = (className) =>
      [...slot.children].find((node) => node.classList.contains(className));
    const authoredValue = local(valueClass);
    // Gallery slots can use the same class for both values; never animate one node twice.
    const authoredIncoming = [...slot.children].find(
      (node) => node !== authoredValue && node.classList.contains(incomingClass),
    );
    let text = (authoredValue || slot).textContent.trim();
    const paint = (node, value) => {
      if (options.render) options.render(node, value);
      else node.textContent = value;
    };
    const make = (className) => {
      const node =
        template?.querySelector('.' + className)?.cloneNode(true) || document.createElement('span');
      node.className = className;
      return node;
    };
    const value = authoredValue || make(valueClass);
    paint(value, text);
    if (!authoredValue) setChildren(slot, value);
    if (authoredIncoming) authoredIncoming.setAttribute('aria-hidden', 'true');

    function settle() {
      if (!pending) return;
      const previous = pending;
      pending = null;
      previous.animations.forEach((animation) => {
        animation.onfinish = null;
        animation.oncancel = null;
        animation.cancel();
      });
      paint(value, text);
      if (previous.incoming !== authoredIncoming) previous.incoming.remove();
    }
    function watch(transition) {
      const finish = () => {
        if (pending === transition) settle();
      };
      transition.animations[1].onfinish = finish;
      // An interrupted browser animation must leave the latest real value in
      // its reserved slot, never a filled outgoing transform outside the clip.
      transition.animations.forEach((animation) => (animation.oncancel = finish));
    }
    function update(next, direction = 1, animate = true) {
      if (disposed) return;
      next = String(next);
      if (normalize(next) === normalize(text)) return;
      settle();
      const old = text;
      text = next;
      if (!animate || motion.matches || !value.animate || !slot.isConnected) {
        paint(value, next);
        return;
      }
      const incoming = authoredIncoming || make(incomingClass);
      paint(incoming, next);
      incoming.setAttribute('aria-hidden', 'true');
      if (incoming.parentElement !== slot) slot.append(incoming);
      const sign = direction < 0 ? -1 : 1;
      const timing = {
        duration:
          window.TDBMotion?.defaults[options.durationKey || 'ticker'] ||
          window.TDBMotion?.defaults.ticker ||
          (window.TDBMotionProfile?.time(400) ?? 400),
        easing: window.TDBMotionProfile?.easing('control', 'ease-in-out') || 'ease-in-out',
        fill: 'both',
      };
      paint(value, old);
      const transition = { incoming, animations: [] };
      pending = transition;
      try {
        transition.animations.push(
          value.animate(
            [{ transform: 'translateY(0)' }, { transform: `translateY(${-sign * 100}%)` }],
            timing,
          ),
        );
        transition.animations.push(
          incoming.animate(
            [{ transform: `translateY(${sign * 100}%)` }, { transform: 'translateY(0)' }],
            timing,
          ),
        );
        watch(transition);
      } catch (_) {
        settle();
      }
    }
    function onMotion() {
      if (motion.matches) settle();
    }
    function sequence(values, direction = -1, animate = true) {
      if (disposed || !Array.isArray(values) || !values.length) return;
      settle();
      const rows = [text];
      for (const next of values.map(String))
        if (normalize(next) !== normalize(rows[rows.length - 1])) rows.push(next);
      if (rows.length === 1) return;
      text = rows[rows.length - 1];
      if (!animate || motion.matches || !value.animate || !slot.isConnected || rows.length > 32) {
        paint(value, text);
        return;
      }
      // One bounded strip, one uninterrupted travel curve. No per-value timers
      // or repeated easing; the authored value still reserves the slot geometry.
      const track = make(incomingClass);
      track.setAttribute('aria-hidden', 'true');
      track.style.height = '100%';
      const down = direction < 0;
      setChildren(
        track,
        ...(down ? [...rows].reverse() : rows).map((label) => {
          const row = make(valueClass);
          paint(row, label);
          row.style.height = '100%';
          return row;
        }),
      );
      slot.append(track);
      const travel = -(rows.length - 1) * 100;
      const timing = {
        duration:
          window.TDBMotion.defaults.tickerFlow || (window.TDBMotionProfile?.time(1400) ?? 1400),
        easing: window.TDBMotion.easing('travel', 'cubic-bezier(.3,0,.2,1)'),
        fill: 'both',
      };
      const transition = { incoming: track, animations: [] };
      pending = transition;
      try {
        transition.animations.push(value.animate([{ opacity: 0 }, { opacity: 0 }], timing));
        transition.animations.push(
          track.animate(
            [
              { transform: `translateY(${down ? travel : 0}%)` },
              { transform: `translateY(${down ? 0 : travel}%)` },
            ],
            timing,
          ),
        );
        watch(transition);
      } catch (_) {
        settle();
      }
    }
    motion.addEventListener('change', onMotion);
    const api = Object.freeze({
      update,
      sequence,
      settle,
      destroy() {
        if (disposed) return;
        settle();
        disposed = true;
        motion.removeEventListener('change', onMotion);
        // Keep the settled number; never rewind to the understated initial value.
        setChildren(slot, ...originalNodes);
        if (authoredValue) paint(authoredValue, text);
        else if (slot.children.length === 1) paint(slot.firstElementChild, text);
        else paint(slot, text);
        instances.delete(slot);
      },
    });
    instances.set(slot, api);
    return api;
  }
  window.TDBNativeTicker = Object.freeze({ version: '1.5.0', mount });
})();
