/* Google owns map tiles and routing; Webflow owns the form and reserved geometry. */
(() => {
  'use strict';
  if (window.TDBJourney) return;
  const destination = { lat: 52.6300414, lng: -1.8014216 };
  const destinationAddress = 'The Dental Barns, Blackbrook Barns, Lichfield WS14 0PS, UK';
  const owners = new Map();
  const lifecycle = new AbortController();
  let sdkFlight,
    authFailed = false,
    disposed = false,
    unsubscribe;
  // Essential-only includes the visit planner; optional media and analytics
  // continue to use their own category permissions.
  const permitted = () => !disposed && Boolean(window.TDBConsent?.allows());
  const colour = (root, token) => getComputedStyle(root).getPropertyValue(token).trim();
  const nearby = (node) => {
    const r = node.getBoundingClientRect();
    return r.bottom > -400 && r.top < window.innerHeight + 400;
  };
  const visible = (node) => {
    const r = node.getBoundingClientRect();
    return !document.hidden && r.bottom > 0 && r.top < innerHeight;
  };
  const ukFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const ukTime = (date) => ukFormat.format(date).replace(' ', 'T');
  function syncClock(owner) {
    clearTimeout(owner.clockTimer);
    if (!owner.when || owner.laterMode) return;
    owner.when.value = ukTime(new Date()).slice(11);
    // One minute-boundary wake-up only while the existing observer sees this
    // control nearby. No second observer or frame loop for a local clock.
    if (permitted() && owner.clockNear && !document.hidden && owner.root.isConnected)
      owner.clockTimer = setTimeout(() => syncClock(owner), 60000 - (Date.now() % 60000));
  }
  function departure(value) {
    // Resolve UK wall time independently of the visitor's device timezone.
    // Reject the missing/repeated hour at the clock change rather than guess.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
    const utc = Date.parse(value + ':00Z');
    if (!Number.isFinite(utc)) return null;
    const matches = [utc, utc - 3600000].filter((ms) => ukTime(new Date(ms)) === value);
    return matches.length === 1 ? new Date(matches[0]) : null;
  }
  const choices = (root) => ({
    later: root.querySelector('[data-tdb-journey-departure]')?.value === 'later',
    appointment: root.querySelector('[data-tdb-journey-departure]')?.value === 'appointment',
    when: root.querySelector('[data-tdb-journey-when]')?.value || '',
    avoid: Boolean(root.querySelector('[data-tdb-journey-avoid]')?.checked),
  });
  function requestBusy(owner, value) {
    busy(owner.button, value);
    busy(owner.update, value);
    if (owner.arrive) owner.arrive.disabled = value || !owner.map;
  }
  function busy(node, active) {
    if (!node) return;
    if (active) {
      node.dataset.tdbLoading = 'true';
      node.setAttribute('aria-busy', 'true');
    } else {
      delete node.dataset.tdbLoading;
      node.removeAttribute('aria-busy');
    }
  }
  function clearTickers(owner) {
    owner.finish = null;
    owner.tickers.forEach((ticker) => ticker.destroy());
    owner.tickers = [];
  }
  function message(owner, note, title = '00', detail = '00.0') {
    clearTickers(owner);
    owner.output.removeAttribute('aria-label');
    if (owner.time && owner.detail && owner.note) {
      owner.time.removeAttribute('aria-hidden');
      owner.detail.removeAttribute('aria-hidden');
      owner.time.textContent = title;
      owner.detail.textContent = detail;
      owner.note.textContent = note;
    } else owner.output.textContent = note;
  }
  function appointmentNote(plan, fallback) {
    const day = (date) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        day: 'numeric',
        month: 'short',
      }).format(date);
    const stamp = (date) =>
      ukTime(date).slice(11) +
      (ukTime(date).slice(0, 10) === ukTime(plan.appointment).slice(0, 10)
        ? ''
        : ' on ' + day(date));
    const timing =
      plan.leaveBy.getTime() <= Date.now()
        ? 'Leave now · the 15-minute buffer may not be possible.'
        : 'Leave by ' + stamp(plan.leaveBy) + ' · Arrive ' + stamp(plan.arriveBy);
    return (
      timing +
      '\n15 min before your ' +
      ukTime(plan.appointment).slice(11) +
      ' appointment · ' +
      day(plan.appointment) +
      '.\nUK time · ' +
      (fallback ? 'traffic unavailable.' : 'estimated traffic.')
    );
  }
  function showResult(owner, minutes, miles, origin, options, fallback, plan) {
    const timeText = (n) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;
    const mileText = (n) => `${n.toLocaleString('en-GB', { maximumFractionDigits: 1 })} miles`;
    const note = plan
      ? appointmentNote(plan, fallback)
      : fallback
        ? 'Traffic estimate unavailable; approximate drive time shown.'
        : options.later
          ? 'Estimated traffic for ' + options.when.replace('T', ' · ') + ' UK time.'
          : 'Estimated drive time with current traffic.';
    if (!owner.time || !owner.detail || !owner.note) {
      message(
        owner,
        `Around ${timeText(minutes)} by car · ${mileText(miles)} from ${origin}. ${note}`,
      );
      return;
    }
    const timeNumber = (n) => String(n).padStart(2, '0');
    const distanceNumber = (n) => (n / 10).toFixed(1).padStart(4, '0');
    const distance = Math.round(miles * 10);
    message(owner, note);
    owner.output.setAttribute(
      'aria-label',
      `Around ${timeText(minutes)} by car, ${mileText(miles)} from ${origin}. ${note}`,
    );
    owner.time.setAttribute('aria-hidden', 'true');
    owner.detail.setAttribute('aria-hidden', 'true');
    if (
      !window.TDBNativeTicker ||
      !window.TDBMotion ||
      window.TDBMotion.reduced.matches ||
      !visible(owner.output)
    ) {
      owner.time.textContent = timeNumber(minutes);
      owner.detail.textContent = distanceNumber(distance);
      return;
    }
    const values = [
      {
        slot: owner.time,
        final: minutes,
        current: minutes + Math.min(8, Math.max(1, Math.ceil(minutes * 0.1))),
        format: timeNumber,
      },
      {
        slot: owner.detail,
        final: distance,
        current: distance + Math.min(8, Math.max(1, Math.ceil(distance * 0.1))),
        format: distanceNumber,
      },
    ];
    for (const value of values) {
      const ticker = window.TDBNativeTicker.mount(value.slot, {
        valueClass: 'tdb-journey-ticker-value',
        incomingClass: 'tdb-journey-ticker-incoming',
      });
      ticker.sequence(
        Array.from({ length: value.current - value.final + 1 }, (_, index) =>
          value.format(value.current - index),
        ),
        -1,
      );
      owner.tickers.push(ticker);
    }
    owner.finish = () => {
      owner.tickers.forEach((ticker) => ticker.settle());
      owner.finish = null;
    };
  }
  function sdk(root) {
    if (!permitted()) return Promise.reject(Error('permission'));
    if (authFailed) return Promise.reject(Error('map-unavailable'));
    if (window.google?.maps?.importLibrary) return Promise.resolve();
    if (sdkFlight) return sdkFlight;
    const key = root.dataset.tdbMapsKey;
    if (!key || !root.dataset.tdbMapId) return Promise.reject(Error('configuration'));
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.search = new URLSearchParams({
      key,
      v: 'quarterly',
      loading: 'async',
      language: 'en-GB',
      region: 'GB',
      callback: 'TDBJourneyGoogleReady',
    });
    let timeout;
    const initialized = new Promise((resolve, reject) => {
      window.TDBJourneyGoogleReady = resolve;
      const previous = window.gm_authFailure;
      window.gm_authFailure = () => {
        authFailed = true;
        reject(Error('map-unavailable'));
        for (const owner of owners.values()) {
          suspend(owner);
          message(owner, 'The map is unavailable. Please open directions in Google Maps.');
        }
        previous?.();
      };
      timeout = setTimeout(() => reject(Error('map-timeout')), 20000);
    });
    // With loading=async, script load precedes Google's initialization callback.
    // Transport readiness and API readiness are deliberately separate.
    sdkFlight = Promise.all([
      window.TDBModules.load(url, { attribute: 'data-tdb-google-maps' }),
      initialized,
    ])
      .catch(() => {
        sdkFlight = null;
        throw Error('map-unavailable');
      })
      .finally(() => clearTimeout(timeout));
    return sdkFlight;
  }
  function directions(origin) {
    const url = new URL('https://www.google.com/maps/dir/');
    url.search = new URLSearchParams({
      api: '1',
      destination: destinationAddress,
      travelmode: 'driving',
    });
    if (origin) url.searchParams.set('origin', origin);
    return url.href;
  }
  function mount(root) {
    if (owners.has(root)) return owners.get(root);
    const form = root.querySelector('form');
    const canvas = root.querySelector('[data-tdb-journey-map]');
    const output = root.querySelector('[data-tdb-journey-status]');
    const link = root.querySelector('[data-tdb-journey-directions],.tdb-journey-directions');
    if (!form || !canvas || !output || !link) return null;
    const time = output.querySelector('[data-tdb-journey-time-value]');
    const detail = output.querySelector('[data-tdb-journey-distance-value]');
    const note = output.querySelector('[data-tdb-journey-note]');
    const initial = note?.textContent || output.textContent;
    const placeholder = [...canvas.childNodes];
    const controller = new AbortController();
    const owner = {
      root,
      form,
      canvas,
      output,
      link,
      initial,
      time,
      detail,
      note,
      update: root.querySelector('[data-tdb-journey-update]'),
      arrive: root.querySelector('[data-tdb-journey-arrive]'),
      departure: root.querySelector('[data-tdb-journey-departure]'),
      when: root.querySelector('[data-tdb-journey-when]'),
      arrivalMarkers: [],
      arrivalLines: [],
      arrivalView: false,
      routeBounds: null,
      tickers: [],
      finish: null,
      button: form.querySelector('button[type="submit"],button'),
      tiles: null,
      tileWait: null,
      placeholder,
      controller,
      map: null,
      marker: null,
      info: null,
      pinClick: null,
      placeFlight: null,
      camera: null,
      lines: [],
      pending: '',
      request: 0,
      generation: 0,
      running: '',
      loading: null,
      last: '',
      lastAt: 0,
      seen: false,
    };
    owners.set(root, owner);
    for (const selector of [
      '[data-tdb-journey-departure]',
      '[data-tdb-journey-avoid]',
      '[data-tdb-journey-update]',
    ]) {
      const control = root.querySelector(selector);
      if (control) control.disabled = false;
    }
    const syncDeparture = () => {
      if (!owner.when) return;
      const mode = owner.departure?.value || 'now';
      const later = mode !== 'now';
      if (mode === owner.departureMode) return;
      owner.savedTimes ||= {};
      if (owner.laterMode) owner.savedTimes[owner.departureMode] = owner.when.value;
      owner.departureMode = mode;
      owner.laterMode = later;
      owner.when.disabled = !later;
      owner.when.required = later;
      owner.when.type = later ? 'datetime-local' : 'text';
      owner.when.setAttribute(
        'aria-label',
        mode === 'appointment'
          ? 'Appointment date and time (UK time)'
          : later
            ? 'Departure date and time (UK time)'
            : 'Current UK time',
      );
      if (later) {
        owner.when.min = ukTime(new Date(Math.ceil((Date.now() + 60000) / 300000) * 300000));
        owner.when.value =
          owner.savedTimes[mode] ||
          (mode === 'appointment'
            ? ''
            : ukTime(new Date(Math.ceil((Date.now() + 3600000) / 300000) * 300000)));
      } else {
        owner.when.removeAttribute('min');
      }
      syncClock(owner);
      const help = root.querySelector('[data-tdb-journey-time-help]');
      if (help)
        help.textContent =
          mode === 'appointment'
            ? 'Enter your appointment date and time. We plan for arrival 15 minutes early, in UK time.'
            : 'UK local time: GMT in winter, BST in summer.';
      owner.when.setCustomValidity('');
    };
    syncDeparture();
    owner.arrive?.addEventListener('click', () => arrival(owner), { signal: controller.signal });
    form.addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        submit(root, form.elements.namedItem('origin')?.value || '', {
          ...choices(root),
          center: event.submitter === owner.update,
        });
      },
      { signal: controller.signal },
    );
    const edited = (event) => {
      if (event.target === owner.departure) syncDeparture();
      else if (event.target === owner.when) owner.when.setCustomValidity('');
      // Preferences are a draft until Update journey is submitted. Keep the
      // last requested route, figures and arrival view while they are edited.
      if (
        event.target.matches(
          '[data-tdb-journey-departure],[data-tdb-journey-when],[data-tdb-journey-avoid]',
        )
      )
        return;
      owner.request++;
      owner.pending = '';
      owner.running = '';
      clearRoute(owner);
      message(owner, initial);
      delete root.dataset.journeyState;
      link.href = directions('');
      form.removeAttribute('aria-busy');
      requestBusy(owner, false);
    };
    root.addEventListener('input', edited, { signal: controller.signal });
    root.addEventListener('change', edited, { signal: controller.signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          clearTimeout(owner.clockTimer);
          owner.finish?.(false);
          owner.pageScroll?.cancel();
          owner.camera?.cancel(true);
        } else syncClock(owner);
      },
      { signal: controller.signal },
    );
    for (const name of ['pointerdown', 'keydown', 'wheel'])
      canvas.addEventListener(name, () => owner.camera?.cancel(), {
        signal: controller.signal,
        passive: true,
      });
    observer?.observe(root);
    if (owner.when) {
      if (observer) observer.observe(owner.when);
      else {
        owner.clockNear = true;
        syncClock(owner);
      }
    }
    return owner;
  }
  function clearRoute(owner) {
    owner.pageScroll?.cancel();
    owner.camera?.cancel();
    clearArrival(owner);
    owner.lines.forEach((line) => line.setMap(null));
    owner.lines = [];
    owner.routeBounds = null;
    owner.last = '';
  }
  function businessLink(id = '') {
    const url = new URL('https://www.google.com/maps/search/');
    url.search = new URLSearchParams({ api: '1', query: destinationAddress });
    if (id) url.searchParams.set('query_place_id', id);
    return url.href;
  }
  async function business(owner) {
    if (owner.placeFlight) return owner.placeFlight;
    const epoch = owner.generation;
    const valid = () => permitted() && epoch === owner.generation && owner.root.isConnected;
    owner.placeFlight = (async () => {
      const { Place } = await window.google.maps.importLibrary('places');
      if (!valid()) throw Error('cancelled');
      // The shared native component owns the verified business identity.
      const id = owner.root.dataset.tdbMapsPlaceId;
      if (!id || !valid()) throw Error('business-unavailable');
      const place = new Place({ id });
      await place.fetchFields({ fields: ['displayName', 'rating', 'userRatingCount'] });
      if (!valid()) throw Error('cancelled');
      return place;
    })().catch((error) => {
      if (epoch === owner.generation) owner.placeFlight = null;
      throw error;
    });
    return owner.placeFlight;
  }
  async function openBusiness(owner, InfoWindow) {
    if (!permitted() || !owner.map) return;
    const epoch = owner.generation;
    const card = document.createElement('div');
    card.className = 'tdb-journey-place';
    const stars = document.createElement('span');
    stars.className = 'tdb-journey-place-stars';
    stars.setAttribute('aria-hidden', 'true');
    stars.hidden = true;
    const rating = document.createElement('p');
    rating.className = 'tdb-journey-place-rating';
    rating.setAttribute('role', 'status');
    rating.setAttribute('aria-label', 'Loading Google review rating');
    const count = document.createElement('span');
    count.className = 'tdb-journey-place-count';
    count.textContent = '…';
    rating.append(stars, count);
    const link = document.createElement('a');
    link.textContent = 'Google reviews';
    const google = document.createElement('img');
    google.src =
      'https://cdn.prod.website-files.com/677cf86cf9952f978d94d80c/6ac7b972653444187f404ca8_tdb-review-google.svg';
    google.alt = '';
    google.width = google.height = 24;
    link.append(google);
    link.href = businessLink(owner.root.dataset.tdbMapsPlaceId);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Read The Dental Barns Google reviews (opens in a new tab)');
    card.append(rating, link);
    owner.info?.close();
    const info = new InfoWindow({
      content: card,
      ariaLabel: 'The Dental Barns · Google reviews',
      maxWidth: 260,
    });
    owner.info = info;
    info.open({ map: owner.map, anchor: owner.marker, shouldFocus: true });
    try {
      const place = await business(owner);
      if (!permitted() || epoch !== owner.generation || owner.info !== info) return;
      link.href = businessLink(place.id);
      if (
        Number.isFinite(place.rating) &&
        place.rating >= 0 &&
        place.rating <= 5 &&
        Number.isSafeInteger(place.userRatingCount)
      ) {
        stars.style.setProperty('--tdb-rating-fill', (place.rating / 5) * 100 + '%');
        stars.hidden = false;
        count.textContent = `(${place.userRatingCount.toLocaleString('en-GB')})`;
        rating.setAttribute(
          'aria-label',
          `Rated ${place.rating.toFixed(1)} out of 5 from ${place.userRatingCount.toLocaleString('en-GB')} Google reviews`,
        );
      } else {
        count.textContent = 'Rating unavailable';
        rating.setAttribute('aria-label', 'Google review rating unavailable');
      }
    } catch (_) {
      if (owner.info === info && epoch === owner.generation) {
        count.textContent = 'Rating unavailable';
        rating.setAttribute('aria-label', 'Google review rating unavailable');
      }
    }
  }
  async function map(owner) {
    if (owner.map) return owner.map;
    if (owner.loading) return owner.loading;
    const epoch = owner.generation;
    busy(owner.canvas, true);
    owner.root.dataset.journeyMap = 'loading';
    owner.loading = (async () => {
      await sdk(owner.root);
      if (!permitted() || !owner.root.isConnected || epoch !== owner.generation) return null;
      const [{ Map, InfoWindow }, { AdvancedMarkerElement, PinElement }] = await Promise.all([
        window.google.maps.importLibrary('maps'),
        window.google.maps.importLibrary('marker'),
      ]);
      if (!permitted() || !owner.root.isConnected || epoch !== owner.generation) return null;
      owner.canvas.replaceChildren();
      owner.map = new Map(owner.canvas, {
        center: destination,
        backgroundColor: getComputedStyle(owner.canvas).backgroundColor,
        zoom: 17,
        mapTypeId: 'satellite',
        tilt: 0,
        isFractionalZoomEnabled: true,
        mapId: owner.root.dataset.tdbMapId,
        colorScheme: 'LIGHT',
        gestureHandling: 'cooperative',
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        clickableIcons: false,
        keyboardShortcuts: true,
      });
      const cream = colour(owner.root, '--base-color-brand--orange-1');
      const pin = new PinElement({
        background: colour(owner.root, '--base-color-neutral--neutral-darker'),
        borderColor: cream,
        glyphColor: cream,
        scale: 1.15,
      });
      owner.marker = new AdvancedMarkerElement({
        map: owner.map,
        position: destination,
        title: 'The Dental Barns — view Google rating and reviews',
        gmpClickable: true,
        content: pin,
      });
      owner.pinClick = () => openBusiness(owner, InfoWindow);
      owner.marker.addEventListener('gmp-click', owner.pinClick);
      owner.mapTypes = { AdvancedMarkerElement };
      if (owner.arrive) owner.arrive.disabled = Boolean(owner.running);
      owner.root.dataset.journeyMap = 'ready';
      const loaded = () => {
        if (epoch !== owner.generation) return;
        clearTimeout(owner.tileWait);
        busy(owner.canvas, false);
      };
      owner.tiles = window.google.maps.event?.addListenerOnce?.(owner.map, 'tilesloaded', loaded);
      if (owner.tiles) owner.tileWait = setTimeout(loaded, 20000);
      else loaded();
      return owner.map;
    })()
      .catch(() => {
        if (permitted() && owner.generation === epoch) {
          busy(owner.canvas, false);
          delete owner.root.dataset.journeyMap;
          message(owner, 'The map could not load. You can still open directions in Google Maps.');
        }
        throw Error('map-unavailable');
      })
      .finally(() => {
        owner.loading = null;
      });
    return owner.loading;
  }
  function setMapType(instance, type) {
    if (instance.getMapTypeId() !== type) instance.setMapTypeId(type);
  }
  async function presentRoute(
    owner,
    instance,
    bounds,
    valid,
    type = 'roadmap',
    maxZoom = 17,
    padding = 48,
  ) {
    const motion = window.TDBMotion;
    const direct = () => {
      setMapType(instance, type);
      instance.fitBounds(bounds, padding);
    };
    owner.info?.close();
    const projection = instance.getProjection?.();
    const center = instance.getCenter?.();
    const zoom = instance.getZoom();
    const width = owner.canvas.clientWidth - padding * 2;
    const height = owner.canvas.clientHeight - padding * 2;
    if (
      !motion?.fadeController ||
      motion.reduced.matches ||
      !visible(owner.canvas) ||
      !projection ||
      !center ||
      !Number.isFinite(zoom) ||
      width <= 0 ||
      height <= 0 ||
      !window.KeyframeEffect ||
      !window.Animation ||
      !instance.moveCamera
    ) {
      direct();
      return;
    }
    const southwest = projection.fromLatLngToPoint(bounds.getSouthWest());
    const northeast = projection.fromLatLngToPoint(bounds.getNorthEast());
    const start = projection.fromLatLngToPoint(center);
    if (!southwest || !northeast || !start) {
      direct();
      return;
    }
    // Google world coordinates span 256 pixels at zoom zero. Fit the complete
    // route once, then travel to that camera; a final fitBounds can snap.
    const spanX = (northeast.x - southwest.x + 256) % 256;
    const spanY = Math.abs(southwest.y - northeast.y);
    const targetX = southwest.x + spanX / 2;
    const targetY = (southwest.y + northeast.y) / 2;
    const deltaX = ((targetX - start.x + 384) % 256) - 128;
    const targetZoom = Math.max(
      1,
      Math.min(
        maxZoom,
        Math.log2(width / Math.max(spanX, 0.000001)),
        Math.log2(height / Math.max(spanY, 0.000001)),
      ),
    );
    const move = (progress) => {
      const currentZoom = zoom + (targetZoom - zoom) * progress;
      // Keep the starting place moving steadily across the screen as we pull
      // back, instead of panning miles away while the camera is still close.
      const pan =
        targetZoom <= zoom
          ? progress * Math.min(1, 2 ** (targetZoom - currentZoom))
          : 1 - (1 - progress) * Math.min(1, 2 ** (zoom - currentZoom));
      instance.moveCamera({
        center: projection.fromPointToLatLng(
          new window.google.maps.Point(start.x + deltaX * pan, start.y + (targetY - start.y) * pan),
        ),
        zoom: currentZoom,
        tilt: 0,
        heading: 0,
      });
    };
    const fade = motion.fadeController();
    let cancelled = false,
      completeWait;
    const camera = {
      cancel(settle = false) {
        cancelled = true;
        completeWait?.();
        fade.destroy();
        if (settle && valid()) direct();
      },
    };
    owner.camera = camera;
    const active = () => !cancelled && valid() && !motion.reduced.matches && visible(owner.canvas);
    const settled = () => {
      if (active()) return false;
      if (!cancelled && valid()) direct();
      return true;
    };
    const wait = (duration, action) =>
      new Promise((resolve) => {
        let listener;
        const done = () => {
          clearTimeout(timer);
          listener?.remove();
          if (completeWait === done) completeWait = null;
          resolve();
        };
        const timer = setTimeout(done, duration);
        completeWait = done;
        if (action) listener = window.google.maps.event?.addListenerOnce?.(instance, 'idle', done);
        action?.();
      });
    try {
      // Use the native animation timeline for the central travel easing without
      // adding a visual element or a second tween library. The frame loop is
      // bounded and is released on completion, user input or consent teardown.
      await new Promise((resolve) => {
        const effect = new KeyframeEffect(null, [], {
          duration: motion.defaults.mapTravel,
          easing: motion.easing('travel', 'cubic-bezier(.3,0,.2,1)'),
          fill: 'both',
        });
        const animation = new Animation(effect, document.timeline);
        let frame;
        const done = () => {
          cancelAnimationFrame(frame);
          animation.cancel();
          if (completeWait === done) completeWait = null;
          resolve();
        };
        const step = () => {
          if (settled()) return done();
          const progress = effect.getComputedTiming().progress ?? 0;
          move(progress);
          if (progress >= 1) return done();
          frame = requestAnimationFrame(step);
        };
        completeWait = done;
        animation.play();
        frame = requestAnimationFrame(step);
      });
      if (settled() || instance.getMapTypeId() === type) return;
      fade.to(owner.canvas, 0.7, motion.defaults.fadeOut);
      await wait(motion.defaults.fadeOut);
      if (settled()) return;
      // Only the map style changes here: centre and zoom are already final.
      await wait(motion.defaults.base * 2, () => setMapType(instance, type));
      if (settled()) return;
      fade.to(owner.canvas, 1, motion.defaults.fadeIn);
      await wait(motion.defaults.fadeIn);
    } finally {
      completeWait?.();
      fade.destroy();
      if (owner.camera === camera) owner.camera = null;
    }
  }
  function clearArrival(owner) {
    owner.arrivalMarkers.forEach(({ marker, toggle, escape }) => {
      marker.removeEventListener('gmp-click', toggle);
      marker.removeEventListener('keydown', escape);
      marker.content?.getAnimations?.().forEach((animation) => animation.cancel());
      marker.map = null;
    });
    owner.arrivalLines.forEach((line) => line.setMap(null));
    owner.arrivalMarkers = [];
    owner.arrivalLines = [];
    owner.arrivalView = false;
    if (owner.arrive) {
      owner.arrive.setAttribute('aria-pressed', 'false');
      const label = owner.arrive.querySelector('[data-tdb-journey-arrive-label]');
      if (label) label.textContent = 'Arrive with confidence';
    }
  }
  async function centerMap(owner, valid, allSizes = false) {
    if (!allSizes && innerWidth >= 768) return;
    const box = owner.canvas.getBoundingClientRect();
    const viewport = window.visualViewport;
    const height = viewport?.height || innerHeight;
    const start = window.scrollY;
    const end = Math.max(
      0,
      Math.min(
        document.documentElement.scrollHeight - height,
        start + box.top + box.height / 2 - height / 2 - (viewport?.offsetTop || 0),
      ),
    );
    if (Math.abs(end - start) < 2) return;
    const motion = window.TDBMotion;
    const move = (top) =>
      window.lenis
        ? window.lenis.scrollTo(top, { immediate: true, force: true })
        : window.scrollTo({ top, behavior: 'instant' });
    if (!motion?.profile || motion.reduced.matches || !window.KeyframeEffect || !window.Animation) {
      if (valid()) move(end);
      return;
    }
    // A bounded, user-cancellable page scroll uses the same central travel
    // profile as the rest of the site. The map camera starts once it is in view.
    await new Promise((resolve) => {
      const controller = new AbortController();
      const effect = new KeyframeEffect(null, [], {
        duration: motion.profile.vertical(Math.abs(end - start)),
        easing: motion.easing('travel', 'cubic-bezier(.3,0,.2,1)'),
        fill: 'both',
      });
      const animation = new Animation(effect, document.timeline);
      let frame;
      const scroll = { cancel: () => done() };
      const done = () => {
        cancelAnimationFrame(frame);
        animation.cancel();
        controller.abort();
        if (owner.pageScroll === scroll) owner.pageScroll = null;
        resolve();
      };
      const step = () => {
        if (!valid() || document.hidden) return done();
        const progress = motion.reduced.matches ? 1 : (effect.getComputedTiming().progress ?? 0);
        move(start + (end - start) * progress);
        if (progress >= 1) return done();
        frame = requestAnimationFrame(step);
      };
      owner.pageScroll = scroll;
      for (const name of ['pointerdown', 'wheel', 'keydown'])
        window.addEventListener(name, done, {
          signal: controller.signal,
          passive: true,
          once: true,
        });
      animation.play();
      frame = requestAnimationFrame(step);
    });
  }
  // Build a narrow, square-ended ribbon around the owner's projected route.
  // Mitered corners retain the architectural turns; clamp near-reversals.
  function arrivalRibbon(points, radius) {
    const p = points.filter(
      (v, i) => !i || Math.hypot(v.x - points[i - 1].x, v.y - points[i - 1].y) > 0.01,
    );
    if (p.length < 2) return '';
    const directions = p.slice(1).map((v, i) => {
      const length = Math.hypot(v.x - p[i].x, v.y - p[i].y);
      return { x: (v.x - p[i].x) / length, y: (v.y - p[i].y) / length };
    });
    const sides = [1, -1].map((side) =>
      p.map((v, i) => {
        const a = directions[Math.max(0, i - 1)],
          b = directions[Math.min(i, directions.length - 1)];
        const divisor = Math.max(0.25, 1 + a.x * b.x + a.y * b.y);
        const cap = i === 0 ? -radius : i === p.length - 1 ? radius : 0;
        return {
          x: v.x - (side * radius * (a.y + b.y)) / divisor + b.x * cap,
          y: v.y + (side * radius * (a.x + b.x)) / divisor + b.y * cap,
        };
      }),
    );
    return (
      sides[0]
        .concat(sides[1].reverse())
        .map((v, i) => `${i ? 'L' : 'M'}${v.x.toFixed(2)} ${v.y.toFixed(2)}`)
        .join('') + 'Z'
    );
  }
  let arrivalOutlineId = 0;
  function arrivalGlass(owner, paths, OverlayView) {
    class Ribbon extends OverlayView {
      onAdd() {
        this.element = document.createElement('div');
        this.element.className = 'tdb-journey-route-ribbon';
        this.element.setAttribute('aria-hidden', 'true');
        this.glass = document.createElement('div');
        this.glass.className = 'tdb-journey-route-glass';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const ns = 'http://www.w3.org/2000/svg';
        const defs = document.createElementNS(ns, 'defs');
        const filter = document.createElementNS(ns, 'filter');
        filter.id = 'tdb-route-outline-' + ++arrivalOutlineId;
        const erode = document.createElementNS(ns, 'feMorphology');
        erode.setAttribute('in', 'SourceAlpha');
        erode.setAttribute('operator', 'erode');
        erode.setAttribute('radius', '1');
        erode.setAttribute('result', 'interior');
        const border = document.createElementNS(ns, 'feComposite');
        border.setAttribute('in', 'SourceGraphic');
        border.setAttribute('in2', 'interior');
        border.setAttribute('operator', 'out');
        filter.append(erode, border);
        defs.append(filter);
        this.outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        this.outline.setAttribute('filter', `url(#${filter.id})`);
        svg.append(defs, this.outline);
        this.element.append(this.glass, svg);
        this.getPanes().overlayLayer.append(this.element);
      }
      draw() {
        const projected = paths.map((path) =>
          path.map(([lat, lng]) => this.getProjection().fromLatLngToDivPixel({ lat, lng })),
        );
        const points = projected.flat();
        if (points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;
        const x = Math.min(...points.map((p) => p.x)) - 20,
          y = Math.min(...points.map((p) => p.y)) - 20;
        const width = Math.max(...points.map((p) => p.x)) - x + 20,
          height = Math.max(...points.map((p) => p.y)) - y + 20;
        Object.assign(this.element.style, {
          left: x + 'px',
          top: y + 'px',
          width: width + 'px',
          height: height + 'px',
        });
        // Same-winding subpaths form one nonzero-fill union. Derive the border
        // from that union's alpha, so intersecting routes have no internal seam.
        const d = projected
          .map((path) =>
            arrivalRibbon(
              path.map((p) => ({ x: p.x - x, y: p.y - y })),
              4,
            ),
          )
          .join('');
        this.glass.style.clipPath = `path("${d}")`;
        this.outline.setAttribute('d', d);
      }
      onRemove() {
        this.element?.remove();
      }
    }
    const ribbon = new Ribbon();
    ribbon.setMap(owner.map);
    return ribbon;
  }
  async function arrival(owner) {
    if (!permitted() || !owner.map || owner.running) return;
    owner.pageScroll?.cancel();
    owner.camera?.cancel();
    const epoch = ++owner.request;
    const valid = () => permitted() && owner.root.isConnected && owner.request === epoch;
    await centerMap(owner, valid);
    if (!valid()) return;
    const wasArrival = owner.arrivalView;
    clearArrival(owner);
    owner.lines.forEach((line) => line.setMap(wasArrival ? owner.map : null));
    if (wasArrival && owner.routeBounds) {
      await presentRoute(owner, owner.map, owner.routeBounds, valid);
      return;
    }
    if (wasArrival) {
      setMapType(owner.map, 'satellite');
      owner.map.moveCamera?.({ center: destination, zoom: 17, tilt: 0, heading: 0 });
      return;
    }
    try {
      const parse = (value) =>
        (value || '')
          .trim()
          .split(/\s+/)
          .map((pair) => pair.split(',').map(Number));
      const data = {
        parking: parse(owner.root.dataset.tdbJourneyParking)[0],
        paths: [1, 2].map((n) => parse(owner.root.getAttribute('data-tdb-journey-path-' + n))),
        walks: [1, 2].map((n) => parse(owner.root.getAttribute('data-tdb-journey-walk-' + n))[0]),
        amenities: ['coffee', 'flowers', 'wellness'].map((kind) => ({
          kind,
          position: parse(owner.root.getAttribute('data-tdb-journey-' + kind))[0],
        })),
      };
      const point = (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(Number.isFinite) &&
        Math.abs(p[0] - destination.lat) < 0.005 &&
        Math.abs(p[1] - destination.lng) < 0.005;
      if (
        !data ||
        !point(data.parking) ||
        !Array.isArray(data.paths) ||
        data.paths.length !== 2 ||
        !data.paths.every(
          (path) =>
            Array.isArray(path) && path.length >= 2 && path.length <= 20 && path.every(point),
        )
      )
        return;
      const [{ Polyline, OverlayView }, { LatLngBounds }] = await Promise.all([
        window.google.maps.importLibrary('maps'),
        window.google.maps.importLibrary('core'),
      ]);
      if (!valid()) return;
      const ll = ([lat, lng]) => ({ lat, lng });
      const bounds = new LatLngBounds();
      bounds.extend(destination);
      bounds.extend(ll(data.parking));
      let closeExpandedPin;
      const mark = (position, label, kind, display = label, expandLeft = false) => {
        const content = document.createElement('span');
        content.className = 'tdb-journey-arrival-pin';
        content.dataset.kind = kind;
        if (expandLeft) content.dataset.expand = 'left';
        content.textContent = display;
        content.setAttribute('aria-label', label);
        content.setAttribute('aria-expanded', 'false');
        const marker = new owner.mapTypes.AdvancedMarkerElement({
          map: owner.map,
          position: ll(position),
          title: label,
          content,
          gmpClickable: true,
          anchorLeft: expandLeft ? 'calc(-100% + 1.125rem)' : '-1.125rem',
          anchorTop: '-50%',
        });
        marker.setAttribute?.('aria-expanded', 'false');
        const setExpanded = (expanded) => {
          const from = content.getBoundingClientRect().width;
          content.getAnimations?.().forEach((animation) => animation.cancel());
          content.setAttribute('aria-expanded', String(expanded));
          marker.setAttribute?.('aria-expanded', String(expanded));
          marker.zIndex = expanded ? 1000 : 1;
          content.textContent = expanded ? label : '';
          const to = content.getBoundingClientRect().width;
          const motion = window.TDBMotion;
          if (motion && !motion.reduced.matches && !document.hidden && content.animate)
            content.animate([{ width: from + 'px' }, { width: to + 'px' }], {
              duration: motion.time(300),
              easing: motion.easing('travel', 'ease'),
            });
        };
        const toggle = () => {
          const expand = content.getAttribute('aria-expanded') !== 'true';
          closeExpandedPin?.();
          closeExpandedPin = null;
          if (expand) {
            setExpanded(true);
            closeExpandedPin = () => setExpanded(false);
          }
        };
        const escape = (event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          closeExpandedPin?.();
          closeExpandedPin = null;
        };
        marker.addEventListener('gmp-click', toggle);
        marker.addEventListener('keydown', escape);
        owner.arrivalMarkers.push({ marker, toggle, escape });
      };
      mark(data.parking, 'Free parking', 'parking', '');
      const glassRoutes =
        OverlayView && window.CSS?.supports?.('clip-path', 'path("M0 0L1 0L1 1Z")');
      if (glassRoutes) owner.arrivalLines.push(arrivalGlass(owner, data.paths, OverlayView));
      data.paths.forEach((path, index) => {
        path.forEach((p) => bounds.extend(ll(p)));
        if (!glassRoutes)
          for (const [token, weight, zIndex] of [
            ['--base-color-neutral--neutral-darker', 8, 1],
            ['--base-color-brand--orange-1', 4, 2],
          ])
            owner.arrivalLines.push(
              new Polyline({
                map: owner.map,
                path: path.map(ll),
                clickable: false,
                strokeColor: colour(owner.root, token),
                strokeOpacity: 1,
                strokeWeight: weight,
                zIndex,
              }),
            );
        const end = path.at(-1),
          previous = path.at(-2);
        mark(
          point(data.walks[index])
            ? data.walks[index]
            : [(end[0] + previous[0]) / 2, (end[1] + previous[1]) / 2],
          index ? 'Walk along the brook side · <1 min' : 'Walk through the courtyard · <1 min',
          'approach',
          '',
          index === 1,
        );
      });
      for (const { kind, position } of data.amenities) {
        if (!point(position)) continue;
        bounds.extend(ll(position));
        mark(
          position,
          { coffee: 'LB’s Coffee Shop', flowers: 'Florist', wellness: 'Yoga' }[kind],
          kind,
          '',
        );
      }
      owner.arrivalView = true;
      owner.arrive?.setAttribute('aria-pressed', 'true');
      const label = owner.arrive?.querySelector('[data-tdb-journey-arrive-label]');
      if (label)
        label.textContent = owner.routeBounds ? 'Back to my journey' : 'Back to surroundings';
      await presentRoute(owner, owner.map, bounds, valid, 'satellite', 19, 64);
    } catch (_) {
      if (valid()) {
        clearArrival(owner);
        owner.lines.forEach((line) => line.setMap(owner.map));
      }
    }
  }
  async function submit(root, rawOrigin, capturedChoices) {
    const owner = mount(root);
    if (!owner) return;
    const origin = String(rawOrigin).trim().replace(/\s+/g, ' ').slice(0, 120);
    if (origin.length < 2) {
      message(owner, 'Please enter your postcode or town.');
      owner.form.elements.namedItem('origin')?.focus();
      return;
    }
    const options = capturedChoices || choices(root);
    const timed = options.later || options.appointment;
    const when = timed ? departure(options.when) : null;
    if (timed && (!when || when.getTime() <= Date.now() + (options.appointment ? 900000 : 0))) {
      const warning = options.appointment
        ? 'Choose an appointment more than 15 minutes ahead in UK time. Avoid the clock-change hour.'
        : 'Choose a future UK departure time. Avoid the clock-change hour.';
      message(owner, warning);
      owner.when?.setCustomValidity(warning);
      owner.when?.reportValidity();
      owner.when?.focus();
      return;
    }
    const key = JSON.stringify([
      origin.toLowerCase(),
      options.appointment ? 'appointment:' + options.when : options.later ? options.when : 'now',
      options.avoid,
    ]);
    if (owner.last === key && Date.now() - owner.lastAt < 60000) {
      if (options.center && owner.routeBounds) {
        owner.pageScroll?.cancel();
        owner.camera?.cancel();
        const epoch = ++owner.request;
        const valid = () => permitted() && root.isConnected && owner.request === epoch;
        await centerMap(owner, valid, true);
        if (!valid()) return;
        clearArrival(owner);
        owner.lines.forEach((line) => line.setMap(owner.map));
        await presentRoute(owner, owner.map, owner.routeBounds, valid);
      }
      return;
    }
    if (owner.running === key) return;
    owner.pending = { origin, options };
    owner.link.href = directions(origin);
    if (!permitted()) {
      message(
        owner,
        'Choose your cookie preferences to see your journey here, or open directions in Google Maps.',
      );
      window.openCookieSettingsPanel?.();
      return;
    }
    owner.pending = '';
    const id = ++owner.request;
    owner.running = key;
    clearRoute(owner);
    owner.form.setAttribute('aria-busy', 'true');
    requestBusy(owner, true);
    message(owner, 'Finding your way to The Dental Barns…');
    root.dataset.journeyState = 'loading';
    const valid = () => permitted() && root.isConnected && owner.request === id;
    try {
      const instance = await map(owner);
      if (!instance || !valid()) return;
      if (options.center) await centerMap(owner, valid, true);
      if (!valid()) return;
      const { Route } = await window.google.maps.importLibrary('routes');
      if (!valid()) return;
      const arriveBy = options.appointment ? new Date(when.getTime() - 900000) : null;
      const request = {
        origin: origin + ', UK',
        destination: destinationAddress,
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_AWARE',
        ...(when ? { departureTime: arriveBy || when } : {}),
        routeModifiers: { avoidHighways: Boolean(options.avoid) },
        language: 'en-GB',
        region: 'uk',
        fields: ['path', 'durationMillis', 'distanceMeters'],
      };
      const checkedRoute = (result) => {
        const route = result.routes?.[0];
        if (
          !route?.path?.length ||
          !Number.isFinite(route.durationMillis) ||
          route.durationMillis <= 0
        )
          throw Error('no-route');
        if (result.geocodingResults?.origin?.partialMatch) throw Error('ambiguous');
        return route;
      };
      let result = await Route.computeRoutes(request);
      if (!valid()) return;
      let route = checkedRoute(result),
        plan;
      if (arriveBy) {
        // Driving has no arrive-by API. One bounded refinement checks traffic
        // at the estimated departure; never start an unbounded request loop.
        const seed = Math.floor((arriveBy.getTime() - route.durationMillis) / 60000) * 60000;
        result = await Route.computeRoutes({
          ...request,
          departureTime: new Date(Math.max(Date.now() + 60000, seed)),
        });
        if (!valid()) return;
        route = checkedRoute(result);
        let leaveBy = Math.floor((arriveBy.getTime() - route.durationMillis) / 60000) * 60000;
        if (seed > Date.now()) leaveBy = Math.min(seed, leaveBy);
        plan = { appointment: when, arriveBy, leaveBy: new Date(leaveBy) };
      }
      const { LatLngBounds } = await window.google.maps.importLibrary('core');
      if (!valid()) return;
      owner.lines = route.createPolylines();
      owner.lines.forEach((line) => {
        line.setOptions({
          strokeColor: colour(root, '--base-color-neutral--neutral-dark'),
          strokeOpacity: 1,
          strokeWeight: 5,
        });
        line.setMap(instance);
      });
      const bounds = new LatLngBounds();
      route.path.forEach((point) => bounds.extend(point));
      owner.routeBounds = bounds;
      await presentRoute(owner, instance, bounds, valid);
      if (!valid()) return;
      const minutes = Math.max(1, Math.round(route.durationMillis / 60000));
      const miles = Math.round((route.distanceMeters / 1609.344) * 10) / 10;
      showResult(owner, minutes, miles, origin, options, result.fallbackInfo, plan);
      owner.last = key;
      owner.lastAt = Date.now();
      root.dataset.journeyState = 'result';
    } catch (error) {
      if (!valid()) return;
      message(
        owner,
        error.message === 'ambiguous'
          ? 'Please enter a more specific postcode or town, or open directions in Google Maps.'
          : 'We could not calculate that journey. Try a full UK postcode or open directions in Google Maps.',
      );
      root.dataset.journeyState = 'error';
    } finally {
      if (owner.request === id) {
        owner.running = '';
        owner.form.removeAttribute('aria-busy');
        requestBusy(owner, false);
      }
    }
  }
  function suspend(owner) {
    clearTimeout(owner.clockTimer);
    owner.request++;
    owner.generation++;
    owner.running = '';
    clearRoute(owner);
    clearTimeout(owner.tileWait);
    owner.tiles?.remove();
    owner.tiles = null;
    busy(owner.canvas, false);
    busy(owner.button, false);
    owner.info?.close();
    if (owner.pinClick) owner.marker?.removeEventListener('gmp-click', owner.pinClick);
    owner.info = owner.pinClick = owner.placeFlight = null;
    if (owner.marker) owner.marker.map = null;
    if (owner.map) window.google?.maps?.event?.clearInstanceListeners(owner.map);
    owner.marker = owner.map = null;
    if (owner.arrive) owner.arrive.disabled = true;
    owner.canvas.replaceChildren(...owner.placeholder);
    owner.form.removeAttribute('aria-busy');
    message(owner, owner.initial);
    owner.link.href = directions('');
    delete owner.root.dataset.journeyMap;
    delete owner.root.dataset.journeyState;
  }
  const observer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.target.matches('[data-tdb-journey-when]')) {
                const owner = owners.get(entry.target.closest('[data-tdb-journey]'));
                if (owner) {
                  owner.clockNear = entry.isIntersecting;
                  syncClock(owner);
                }
                continue;
              }
              const owner = owners.get(entry.target);
              if (owner && entry.isIntersecting) {
                owner.seen = true;
                if (permitted()) map(owner).catch(() => {});
              }
            }
          },
          { rootMargin: '400px' },
        )
      : null;
  function refresh() {
    if (disposed) return;
    document.querySelectorAll('[data-tdb-journey]').forEach(mount);
    for (const [root, owner] of owners) {
      if (!root.isConnected) {
        suspend(owner);
        owner.controller.abort();
        observer?.unobserve(root);
        if (owner.when) observer?.unobserve(owner.when);
        owners.delete(root);
        continue;
      }
      if (!permitted()) {
        clearTimeout(owner.clockTimer);
        if (owner.map || owner.loading) suspend(owner);
        continue;
      }
      syncClock(owner);
      if (owner.pending) submit(root, owner.pending.origin, owner.pending.options);
      else if (owner.seen || nearby(root)) map(owner).catch(() => {});
    }
  }
  window.TDBJourney = Object.freeze({
    version: '1.8.2',
    refresh,
    submit,
    owns: (root) => owners.has(root),
    destroy() {
      disposed = true;
      lifecycle.abort();
      unsubscribe?.();
      observer?.disconnect();
      for (const owner of owners.values()) {
        owner.pending = '';
        suspend(owner);
        owner.controller.abort();
      }
      owners.clear();
    },
  });
  window.addEventListener('pageshow', refresh, { signal: lifecycle.signal });
  window.addEventListener('online', refresh, { signal: lifecycle.signal });
  unsubscribe = window.TDBConsent?.subscribe(refresh);
  if (!unsubscribe) refresh();
})();
