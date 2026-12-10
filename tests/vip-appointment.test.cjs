const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const jquery = require('jquery');
const source = fs.readFileSync(path.join(__dirname, '../src/forms/appointment-request.js'), 'utf8');
const base = 'https://www.thedentalbarns.co.uk';
const pixel = '1326762815429148';
const endpoint = 'https://webflow.com/api/v1/form/677cf86cf9952f978d94d80c';
const eventName = 'Appointment_Request';
const expected = ['trackSingleCustom', pixel, eventName];
function fixture({
  route = '/vip/instagram',
  referrer,
  approved = true,
  choice = 'all',
  sdk = 'ready',
  duplicate = false,
  identify = false,
  shareId = false,
  label = 'Reserve my place',
} = {}) {
  const dom = new JSDOM(
    '<html data-wf-site="677cf86cf9952f978d94d80c"><head></head><body><section id="embedded"></section><aside data-tdb-vip-native id="tdb-vip-drawer"></aside><section id="other"></section></body></html>',
    { url: base + route, referrer, runScripts: 'outside-only' },
  );
  const w = dom.window,
    d = w.document,
    $ = (w.jQuery = jquery(w)),
    calls = [],
    notes = [],
    subscribers = new Set(),
    requests = [];
  let state = choice;
  const consent = {
    allows: (category) => category === 'targeting' && ['targeting', 'all'].includes(state),
    subscribe(fn) {
      subscribers.add(fn);
      fn();
      return () => subscribers.delete(fn);
    },
  };
  w.TDBConsent = consent;
  w.fbq = (...args) => {
    calls.push(args);
    if (sdk === 'throws') throw Error('synthetic advertising failure');
  };
  w.fbq.callMethod = () => {};
  w.fbq.getState = () => ({
    pixels: [
      {
        id: sdk === 'other-dataset' ? '000' : pixel,
        userData: sdk === 'matching-fields' ? { synthetic: true } : {},
      },
    ],
  });
  w.fbq.instance = {
    optIns: {
      isOptedIn: (_id, p) =>
        p === 'ProtectedDataMode'
          ? sdk !== 'unprotected'
          : p === 'AutomaticMatching'
            ? sdk === 'auto-matching'
            : p === 'InferredEvents' && sdk === 'inference',
    },
    pluginConfig: { get: () => (sdk === 'missing-policy' ? null : { standardParams: {} }) },
  };
  if (sdk === 'stub') delete w.fbq.callMethod;
  if (sdk === 'absent') delete w.fbq;
  function bind() {
    const s = d.createElement('script');
    if (approved) s.setAttribute('data-tdb-meta-appointments', 'on');
    if (identify) s.setAttribute('data-tdb-enquiry-id', 'internal');
    if (shareId) s.setAttribute('data-tdb-meta-event-id', 'enquiry');
    Object.defineProperty(d, 'currentScript', { configurable: true, value: s });
    w.eval(source);
  }
  bind();
  if (duplicate) bind();
  w.addEventListener(eventName, (e) => notes.push([e.type, e.target === w, 'detail' in e]));
  function make(where) {
    const host = d.getElementById(where);
    host.innerHTML =
      '<div class="w-form"><form ' +
      (where === 'embedded'
        ? 'id="vip-inline-form" data-tdb-vip-form'
        : where === 'tdb-vip-drawer'
          ? 'id="vip-drawer-form"'
          : 'id="email-form"') +
      '><input name="qa" value="SyntheticOnly" required><input type="submit"></form><div class="w-form-done" hidden></div></div>';
    const form = host.querySelector('form');
    form.querySelector('[type=submit]').value = label;
    $.data(form, '.w-form', { form: $(form) });
    return form;
  }
  const embedded = make('embedded'),
    unrelated = make('other'),
    drawer = make('tdb-vip-drawer');
  let uiSuccess = 0;
  $(d).on('submit', '.w-form form', function (e) {
    e.preventDefault();
    const cbs = [],
      xhr = {
        done(cb) {
          cbs.push(cb);
          return xhr;
        },
      };
    $(d).trigger('ajaxSend', [xhr, { url: endpoint, type: 'POST' }]);
    xhr.done((r) => {
      if (r.code === 200) uiSuccess++;
    });
    requests.push((r) => cbs.forEach((cb) => cb(r)));
  });
  return {
    w,
    d,
    notes,
    calls,
    embedded,
    drawer,
    unrelated,
    requests,
    get ui() {
      return uiSuccess;
    },
    change(c) {
      state = c;
      for (const fn of subscribers) fn();
    },
    submit(f = embedded) {
      f.requestSubmit();
    },
    resolve(i = 0, code = 200) {
      requests[i]({ code });
    },
    close() {
      w.close();
    },
  };
}
const run = (name, opts, fn) =>
  test(name, () => {
    const x = fixture(opts);
    try {
      fn(x);
    } finally {
      x.close();
    }
  });
run('no form ID, element GUID, form name, field names or button wording is required', {}, (x) => {
  for (const f of [x.embedded, x.drawer]) {
    f.removeAttribute('id');
    f.removeAttribute('name');
    f.removeAttribute('data-wf-element-id');
    f.parentElement.parentElement.removeAttribute('id');
    f.querySelector('input').name = 'changed';
    f.querySelector('[type=submit]').value = 'Completely different';
    x.submit(f);
    x.resolve(x.requests.length - 1);
  }
  assert.deepEqual(x.calls, [expected, expected]);
  assert.equal(x.notes.length, 2);
});
for (const [name, choice, meta] of [
  ['all', 'all', 1],
  ['targeting with a ready Pixel', 'targeting', 1],
  ['performance only', 'performance', 0],
  ['reject', 'reject', 0],
  ['undecided', 'undecided', 0],
]) {
  for (const f of ['embedded', 'drawer'])
    run(name + ' / ' + f, { choice }, (x) => {
      x.submit(x[f]);
      x.resolve();
      assert.deepEqual(x.notes, [[eventName, true, false]]);
      assert.deepEqual(x.calls, meta ? [expected] : []);
      assert.equal(x.ui, 1);
    });
}
run(
  'site-wide local event while the release transmission setting is absent',
  { approved: false },
  (x) => {
    x.submit();
    x.resolve();
    assert.equal(x.notes.length, 1);
    assert.equal(x.calls.length, 0);
  },
);
for (const route of [
  '/treatments/veneers',
  '/vip/signature-assessment',
  '/vip/instagram?interest=SyntheticOnly',
  '/vip/instagram#SyntheticOnly',
  '/unreviewed-new-page',
])
  run('same generic event on every VIP route with protected URLs ' + route, { route }, (x) => {
    x.submit();
    x.resolve();
    assert.equal(x.notes.length, 1);
    assert.deepEqual(x.calls, [expected]);
  });
run(
  'unknown referring domain cannot accompany an ad call',
  { referrer: 'https://health-referral.example.org/referral' },
  (x) => {
    x.submit();
    x.resolve();
    assert.equal(x.notes.length, 1);
    assert.equal(x.calls.length, 0);
  },
);
run(
  'clean approved referrer does not suppress a general VIP enquiry',
  { referrer: base + '/contact' },
  (x) => {
    x.submit();
    x.resolve();
    assert.deepEqual(x.calls, [expected]);
  },
);
run(
  'different forms may complete in reverse order; withdrawal affects only unconfirmed requests',
  {},
  (x) => {
    x.submit(x.embedded);
    x.submit(x.drawer);
    x.resolve(1);
    x.change('reject');
    x.resolve(0);
    assert.equal(x.notes.length, 2);
    assert.deepEqual(x.calls, [expected]);
  },
);
run(
  'subsequent genuine submission on the same form counts separately',
  { duplicate: true },
  (x) => {
    x.submit();
    x.resolve();
    x.submit();
    x.resolve(1);
    assert.deepEqual(x.calls, [expected, expected]);
    assert.equal(x.notes.length, 2);
  },
);
run(
  'duplicate confirmation, duplicate init and DOM changes count once',
  { duplicate: true },
  (x) => {
    x.submit();
    x.resolve();
    x.resolve();
    x.d.querySelector('.w-form-done').hidden = false;
    x.d.dispatchEvent(new x.w.Event('DOMContentLoaded'));
    assert.deepEqual(x.calls, [expected]);
    assert.equal(x.notes.length, 1);
  },
);
run('unrelated form with the generic email-form ID is excluded', {}, (x) => {
  x.submit(x.unrelated);
  x.resolve();
  assert.equal(x.ui, 1);
  assert.deepEqual(x.notes, []);
  assert.deepEqual(x.calls, []);
});
run('abandonment, UI-only success, invalid submit and failed response do not count', {}, (x) => {
  x.embedded.querySelector('[name=qa]').value = '';
  x.d.querySelector('.w-form-done').hidden = false;
  x.submit();
  assert.equal(x.requests.length, 0);
  x.embedded.querySelector('[name=qa]').value = 'SyntheticOnly';
  x.submit();
  x.resolve(0, 400);
  assert.deepEqual(x.notes, []);
  assert.deepEqual(x.calls, []);
});
run('late consent never replays an unconsented enquiry', { choice: 'reject' }, (x) => {
  x.submit();
  x.change('all');
  x.resolve();
  assert.equal(x.notes.length, 1);
  assert.deepEqual(x.calls, []);
});
run('withdrawal then regrant invalidates the in-flight ticket', {}, (x) => {
  x.submit();
  x.change('reject');
  x.change('all');
  x.resolve();
  assert.equal(x.notes.length, 1);
  assert.deepEqual(x.calls, []);
});
run('cold-loader replay keeps the first submit permission', {}, (x) => {
  x.w.TDBFormsLoader = { permitsReplay: () => false };
  x.submit();
  x.resolve();
  assert.equal(x.notes.length, 1);
  assert.deepEqual(x.calls, []);
});
run('pagehide prevents an old response from replaying on restore', {}, (x) => {
  x.submit();
  x.w.dispatchEvent(new x.w.Event('pagehide'));
  x.resolve();
  assert.deepEqual(x.notes, []);
  assert.deepEqual(x.calls, []);
});
for (const sdk of [
  'absent',
  'stub',
  'other-dataset',
  'throws',
  'unprotected',
  'auto-matching',
  'inference',
  'missing-policy',
  'matching-fields',
])
  run('Webflow succeeds if Pixel is ' + sdk, { sdk }, (x) => {
    x.submit();
    x.resolve();
    assert.equal(x.ui, 1);
    assert.equal(x.notes.length, 1);
    assert.equal(x.calls.length, sdk === 'throws' ? 1 : 0);
  });
run('without a consent owner Webflow and the local event still succeed', {}, (x) => {
  delete x.w.TDBConsent;
  x.submit();
  x.resolve();
  assert.equal(x.ui, 1);
  assert.equal(x.notes.length, 1);
  assert.deepEqual(x.calls, []);
});
run('URL change while the request is in flight holds the ad call', {}, (x) => {
  x.submit();
  x.w.history.replaceState(null, '', '/contact?qa=SyntheticOnly');
  x.resolve();
  assert.equal(x.notes.length, 1);
  assert.deepEqual(x.calls, []);
});
const occurrenceKey = 'tdb_enquiry_event_id';
const occurrenceOf = (f) => f.elements.namedItem(occurrenceKey)?.value;
for (const kind of ['embedded', 'drawer']) {
  run(
    'successful ' + kind + ' shares its random enquiry ID only with the permitted completion',
    { identify: true, shareId: true },
    (x) => {
      const f = x[kind];
      x.submit(f);
      const id = occurrenceOf(f);
      x.resolve();
      assert.deepEqual(JSON.parse(JSON.stringify(x.calls)), [[...expected, {}, { eventID: id }]]);
      assert.match(id, /^[a-f0-9-]{36}$/);
      x.submit(f);
      const next = occurrenceOf(f);
      x.resolve(1);
      assert.notEqual(next, id);
      assert.equal(x.calls[1][4].eventID, next);
    },
  );
}
run(
  'the shared ID cannot override advertising refusal',
  { identify: true, shareId: true, choice: 'reject' },
  (x) => {
    x.submit();
    x.resolve();
    assert.ok(occurrenceOf(x.embedded));
    assert.equal(x.calls.length, 0);
  },
);
for (const kind of ['embedded', 'drawer']) {
  run(
    'one internal ID for retries and a new ID for a returning enquiry in ' + kind,
    { identify: true },
    (x) => {
      const f = x[kind];
      x.submit(f);
      const first = occurrenceOf(f);
      assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert.equal(new x.w.FormData(f).get(occurrenceKey), first);
      assert.equal(f.elements.namedItem(occurrenceKey).dataset.name, occurrenceKey);
      x.resolve(0, 400);
      x.submit(f);
      assert.equal(occurrenceOf(f), first);
      x.resolve(1);
      x.submit(f);
      const second = occurrenceOf(f);
      assert.ok(second && first !== second);
      x.resolve(2);
      assert.deepEqual(x.calls, [expected, expected]);
      assert.deepEqual(
        x.notes.map((n) => n[2]),
        [false, false],
      );
    },
  );
}
run('same in-flight attempt is confirmed only once', { identify: true }, (x) => {
  x.submit();
  const id = occurrenceOf(x.embedded);
  x.submit();
  assert.equal(occurrenceOf(x.embedded), id);
  x.resolve(1);
  x.resolve(0);
  assert.equal(x.calls.length, 1);
});
run(
  'internal correlation works on refused advertising, leaves other forms alone',
  { identify: true, choice: 'reject' },
  (x) => {
    x.submit(x.unrelated);
    assert.equal(occurrenceOf(x.unrelated), undefined);
    x.submit();
    assert.ok(occurrenceOf(x.embedded));
    x.resolve(1);
    assert.equal(x.calls.length, 0);
  },
);
run('never adopt a user-supplied reserved ID', { identify: true }, (x) => {
  const input = x.d.createElement('input');
  input.type = 'hidden';
  input.name = occurrenceKey;
  input.value = 'existing';
  x.embedded.append(input);
  x.submit();
  x.resolve();
  assert.equal(input.value, 'existing');
  assert.deepEqual(x.calls, [expected]);
});
run('no ID field when internal correlation is disabled', {}, (x) => {
  x.submit();
  assert.equal(occurrenceOf(x.embedded), undefined);
  x.resolve();
  assert.deepEqual(x.calls, [expected]);
});
