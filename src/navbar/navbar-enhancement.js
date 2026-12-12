(() => {
  if (window.TDBNavbar || !document.querySelector('.navbar10_component')) return;
  const navProfile = window.TDBMotionProfile?.forFamily?.('navigation') || window.TDBMotionProfile;
  const panelMotion = window.TDBPanelMotion.forFamily?.('navigation') || window.TDBPanelMotion;
  const t = () => {
    if (window.TDBNavbar) return;
    const navState = window.TDBNavbarState.forNav(document.querySelector('.navbar10_component'));
    // Blur settlement is an animation optimisation, so install it late.
    const nativeNav = document.querySelector('[data-tdb-navbar-native]');
    const blurAttribute = 'data-tdb-nav-blur-idle';
    function clearBlur() {
      nativeNav
        ?.querySelectorAll('[' + blurAttribute + ']')
        .forEach((node) => node.removeAttribute(blurAttribute));
    }
    nativeNav?.addEventListener('animationend', (event) => {
      if (
        !navState.phone.matches ||
        event.pseudoElement ||
        !nativeNav.querySelector('.navbar10_menu-button.w--open')
      )
        return;
      const node = event.target;
      if (
        (event.animationName === 'tdb-nav-bar-open' &&
          node.matches('.tdb-nav-bar-glass.is-nav-solid')) ||
        (event.animationName === 'tdb-nav-menu-open' &&
          node.matches('.navbar10_menu.is-menu-solid'))
      ) {
        node.setAttribute(blurAttribute, '');
        for (const animation of node.getAnimations?.() || [])
          if (['backdrop-filter', '-webkit-backdrop-filter'].includes(animation.transitionProperty))
            animation.finish();
      }
    });
    navState.watch(
      () =>
        navState.phone.matches +
        ':' +
        Boolean(nativeNav?.querySelector('.navbar10_menu-button.w--open')),
      clearBlur,
    );
    const t = document.createElement('style');
    ((t.dataset.tdbNavbarState = ''), (t.textContent = __TDB_NAV_STATE_CSS__));
    const e = document.querySelector('[data-tdb-navbar-motion-anchor]');
    (e ? e.after(t) : document.head.append(t),
      (() => {
        const t = document.querySelector('.navbar10_component');
        if (!t) return;
        const e = document.documentElement;
        let n;
        function a() {
          const a = panelMotion.duration(),
            o = (t) => Math.round((t * a) / 500);
          (n && n.panel === a) ||
            ((n = Object.freeze({
              panel: a,
              textIn: o(520),
              textOut: o(420),
              delay: o(70),
              lock: o(590) + 30,
              cleanup: a + 50,
            })),
            e.style.setProperty('--tdb-nav-duration', a + 'ms'),
            e.style.setProperty('--tdb-nav-detail-duration', n.textOut + 'ms'),
            e.style.setProperty('--tdb-nav-text-in-duration', n.textIn + 'ms'),
            e.style.setProperty('--tdb-nav-text-delay', n.delay + 'ms'),
            t.setAttribute('data-duration', String(a)));
          const r = window.jQuery?.data?.(t, '.w-nav');
          return (r?.config && r.config.duration !== a && (r.config.duration = a), n);
        }
        const o = () =>
            t.classList.contains('tdb-menu-transitioning') ||
            t.querySelector(
              '[data-tdb-desktop-panel="opening"],[data-tdb-desktop-panel="closing"]',
            ),
          r = () => t.querySelector('.w-nav-button.w--open');
        function i(e) {
          o() || ((t.contains(e.target) || r()) && a());
        }
        ((window.TDBNavMotion = Object.freeze({
          refresh: a,
          surfaceEasing:
            navProfile?.easing('panel', 'cubic-bezier(0.4,0,0.2,1)') || 'cubic-bezier(0.4,0,0.2,1)',
          get current() {
            return n;
          },
        })),
          document.addEventListener('pointerdown', i, {
            capture: !0,
            passive: !0,
          }),
          document.addEventListener('click', i, !0),
          document.addEventListener(
            'keydown',
            (t) => {
              ['Enter', ' ', 'Escape'].includes(t.key) && i(t);
            },
            !0,
          ),
          addEventListener(
            'resize',
            () => {
              o() || r() || t.hasAttribute('data-tdb-desktop-dropdown') || a();
            },
            {
              passive: !0,
            },
          ),
          a(),
          (window.Webflow = window.Webflow || []).push(a));
      })(),
      (() => {
        const t = document.querySelector('.navbar10_component');
        if (!t) return;
        const e = document.documentElement,
          n = 'true' === t.getAttribute('transparent-nav'),
          a = matchMedia('(max-width:767px)');
        // One scroll policy for every native navbar appearance and breakpoint.
        // Transparency controls colour/surface treatment only.
        const scrollPolicy = Object.freeze({
          revealViewports: 0.75,
          showDistance: 120,
          hideDistance: 140,
        });
        // Explicit page opt-in: keep the About navigation available throughout
        // its pinned chapters. At the final chapter it joins the page and
        // scrolls away with that screen before normal floating navigation resumes.
        // A selector unsupported by an older WebView must not prevent the
        // shared navbar from initialising, even on pages without a campaign.
        const pinnedIntro = document
          .querySelector(
            '[data-tdb-stepped-intro][data-tdb-intro-pin-nav], [data-tdb-campaign-hero] [data-tdb-campaign-panel]',
          )
          ?.closest('[data-tdb-stepped-intro][data-tdb-intro-pin-nav], [data-tdb-campaign-hero]');
        const originalTop = t.style.top;
        let pinnedUntil = 0,
          pinnedRelease = 0;
        const measurePinnedIntro = () => {
          const introBox = pinnedIntro?.getBoundingClientRect();
          pinnedUntil = introBox ? scrollY + introBox.bottom : 0;
          const campaignPanel = pinnedIntro?.querySelector('[data-tdb-campaign-panel]');
          // Match the campaign controller's document anchor. A toolbar resize
          // can run while the panel is translated hundreds of pixels in flight.
          pinnedRelease = campaignPanel
            ? scrollY + introBox.top + campaignPanel.offsetTop
            : Math.max(
                0,
                pinnedUntil -
                  (pinnedIntro?.firstElementChild?.getBoundingClientRect().height || innerHeight),
              );
        };
        measurePinnedIntro();
        if (pinnedIntro) {
          addEventListener('resize', measurePinnedIntro, { passive: true });
          addEventListener('load', measurePinnedIntro, { once: true });
          if (typeof ResizeObserver === 'function')
            new ResizeObserver(measurePinnedIntro).observe(pinnedIntro);
        }
        let o = innerWidth,
          r = scrollPolicy.revealViewports * innerHeight,
          i = Math.max(scrollY || e.scrollTop || 0, 0),
          s = i,
          d = 0,
          c = 0,
          l = null,
          u = 0,
          b = 0,
          p = 0,
          m = 0,
          v = 0,
          f = 0,
          g = null,
          w = null,
          h = 0,
          y = '',
          scrollDirection = 0,
          revealFrame = 0,
          k = 0,
          _ = [],
          L = i <= 4;
        function syncFloatingVisibility() {
          const visible = !!(m || v || p || (f && y === 'translateY(0)'));
          if (t.hasAttribute('data-tdb-nav-floating-visible') !== visible)
            t.toggleAttribute('data-tdb-nav-floating-visible', visible);
        }
        function E() {
          _ = [
            ...document.querySelectorAll(
              '#nav-button-link,.navbar10_component,.navbar10_logo-link,.navbar10_link,.menu-icon5',
            ),
          ];
        }
        function x(e) {
          cancelAnimationFrame(revealFrame);
          revealFrame = 0;
          e !== y && ((y = e), (t.style.transform = e));
          syncFloatingVisibility();
        }
        function T() {
          if (!n) return;
          const t = u || b || p || m;
          t !== w &&
            ((w = t),
            _.length || E(),
            _.forEach((e) => {
              e.classList.toggle('is-trans', t);
            }));
        }
        function q(e) {
          const n = t.style.transition;
          ((t.style.transition = 'none'),
            e(),
            t.offsetHeight,
            n ? (t.style.transition = n) : t.style.removeProperty('transition'));
        }
        function z() {
          cancelAnimationFrame(revealFrame);
          revealFrame = 0;
          (q(() => {
            ((t.style.position = 'absolute'),
              (t.style.transform = 'translateY(0)'),
              (y = 'translateY(0)'));
          }),
            (f = 0),
            (u = 0),
            syncFloatingVisibility());
        }
        function M() {
          ((u = 1),
            T(),
            q(() => {
              ((t.style.position = 'fixed'),
                (t.style.transform = 'translateY(-100%)'),
                (y = 'translateY(-100%)'));
            }),
            (f = 1),
            syncFloatingVisibility(),
            (revealFrame = requestAnimationFrame(() => {
              revealFrame = 0;
              // Returning to the hero before this frame must cancel the reveal.
              if (f) x('translateY(0)');
            })));
        }
        function B() {
          i = Math.max(scrollY || e.scrollTop || 0, 0);
          if (pinnedIntro && i < pinnedUntil) {
            const attached = i >= pinnedRelease;
            // A visible floating bar returning from below must not attach to
            // the final chapter while its anchor is still above the viewport.
            // Keep its glass surface until that anchor reaches the top again.
            const returning = attached && i > pinnedRelease && f && u && y === 'translateY(0)';
            const inPage = attached && !returning;
            t.style.position = inPage ? 'absolute' : 'fixed';
            t.style.top = inPage ? `${pinnedRelease}px` : originalTop;
            f = inPage ? 0 : 1;
            if (!returning) u = 0;
            d = c = 0;
            s = i;
            x('translateY(0)');
            T();
            h = 0;
            return;
          }
          if (pinnedIntro) t.style.top = originalTop;
          const o = i - s,
            b = i < r;
          if (o) scrollDirection = Math.sign(o);
          l?.isDragging()
            ? (d = c = 0)
            : o > 0
              ? ((d = 0), (c += o))
              : o < 0 && ((c = 0), (d -= o));
          const g =
            l &&
            (d > scrollPolicy.showDistance || c > scrollPolicy.hideDistance || (i <= 40 && o < 0))
              ? l.onRelease
              : null;
          if (
            (n &&
              (a.matches ? (i <= 4 ? (L = !0) : i > 24 && (L = !1)) : (L = !1),
              e.classList.toggle('tdb-nav-at-top', !!L)),
            i <= 0)
          )
            return (
              (t.style.position = 'absolute'),
              (f = 0),
              (u = 0),
              x('translateY(0)'),
              (d = 0),
              (c = 0),
              (s = i),
              T(),
              (h = 0),
              void g?.()
            );
          (b
            ? (l || (d = c = 0), f && y.includes('-100%') && z())
            : m || v || p
              ? (f ? x('translateY(0)') : M(), l || (d = c = 0))
              : o > 0
                ? f
                  ? c > scrollPolicy.hideDistance && x('translateY(-100%)')
                  : l || (c = 0)
                : o < 0 &&
                  d > scrollPolicy.showDistance &&
                  (f ? ((u = 1), x('translateY(0)')) : M(), (d = 0)),
            (s = i),
            T(),
            (h = 0),
            g?.());
        }
        function A() {
          h || (h = requestAnimationFrame(B));
        }
        function C() {
          ((o = innerWidth), (r = scrollPolicy.revealViewports * innerHeight), z(), A());
        }
        ((window.TDBNavScroll = Object.freeze({
          version: '1.4.1',
          policy: scrollPolicy,
          // Programmatic landings must reconcile the attached/fixed pose in
          // the same task as scrollTo, before the browser can paint the jump.
          sync() {
            cancelAnimationFrame(h);
            B();
          },
          get floatingVisible() {
            return t.hasAttribute('data-tdb-nav-floating-visible');
          },
          get clearSurface() {
            return n && !u;
          },
          focus(t, n) {
            ((l = {
              onRelease: t,
              isDragging: n,
            }),
              (s = Math.max(scrollY || e.scrollTop || 0, 0)),
              (d = c = 0),
              e.classList.contains('tdb-slider-focus') || e.classList.add('tdb-slider-focus'));
          },
          release({ respectDirection = false } = {}) {
            // A held section can hide a previously visible navbar while its
            // distance counters are paused. Settle the underlying pose before
            // releasing that hold, so a downward exit reveals only the banner.
            if (respectDirection && scrollDirection > 0 && i >= r && !m && !v && !p) {
              t.style.position = 'fixed';
              f = u = 1;
              x('translateY(-100%)');
              T();
            }
            ((l = null),
              e.classList.contains('tdb-slider-focus') && e.classList.remove('tdb-slider-focus'));
          },
        })),
          n && E(),
          addEventListener('scroll', A, {
            passive: !0,
          }),
          addEventListener(
            'resize',
            () => {
              (innerWidth !== o &&
                ((o = innerWidth), (r = scrollPolicy.revealViewports * innerHeight), n && E()),
                A());
            },
            {
              passive: !0,
            },
          ),
          a.addEventListener ? a.addEventListener('change', C) : a.addListener(C));
        (t.addEventListener('mouseenter', () => {
          ((b = !a.matches ? 1 : 0), T());
        }),
          t.addEventListener('mouseleave', () => {
            ((b = 0), T());
          }));
        a.addEventListener('change', () => {
          b = 0;
          T();
        });
        const P = [...t.querySelectorAll('.navbar10_dropdown-toggle')];
        if (P.length) {
          navState.watch(
            () =>
              t.hasAttribute('data-tdb-desktop-dropdown') ||
              P.some((t) => t.classList.contains('w--open')),
            (open) => {
              p = open;
              T();
              syncFloatingVisibility();
            },
          );
        }
        const N = document.querySelector('.navbar10_menu-button'),
          F = document.querySelector('.w-nav-menu'),
          O = document.querySelector('.w-nav-overlay');
        // Webflow owns the toggle. During opening, coalesce further taps into
        // one close. Never replay a toggle if another route already closed it.
        let closeAfterOpen = false;
        function D() {
          (clearTimeout(g), (g = null), (v = 0), t.classList.remove('tdb-menu-transitioning'));
          syncFloatingVisibility();
          if (!closeAfterOpen) return;
          closeAfterOpen = false;
          if (
            !navState.desktop.matches &&
            !document.hidden &&
            N.isConnected &&
            N.classList.contains('w--open') &&
            !N.closest('[inert]') &&
            N.getClientRects().length
          )
            N.click();
        }
        function Y() {
          ((m = !!(
            (N && N.classList.contains('w--open')) ||
            (F && F.classList.contains('w--open')) ||
            (O && O.classList.contains('w--open'))
          )),
            clearTimeout(k),
            m
              ? t.classList.add('z-hold')
              : (k = setTimeout(
                  () => t.classList.remove('z-hold'),
                  window.TDBNavMotion.current.cleanup,
                )),
            T(),
            syncFloatingVisibility());
        }
        N &&
          N.addEventListener(
            'click',
            function (e) {
              if (v) {
                if (N.classList.contains('w--open')) closeAfterOpen = true;
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
              }
              ((v = 1),
                t.classList.add('tdb-menu-transitioning'),
                x('translateY(0)'),
                clearTimeout(g),
                (g = setTimeout(D, window.TDBNavMotion.current.lock)));
            },
            !0,
          );
        (navState.watch(
          () => [N, F, O].filter(Boolean).some((t) => t.classList.contains('w--open')),
          Y,
        ),
          T());
        ((t.style.position = 'absolute'), x('translateY(0)'), B());
      })(),
      (() => {
        const t = () => {
          const t = document.querySelector('.navbar10_menu-button, .w-nav-button'),
            e = document.querySelector('.navbar10_menu');
          if (!t || !e || '1' === t.dataset.tdbTextClose) return;
          t.dataset.tdbTextClose = '1';
          let n,
            a = [];
          const r = () => {
              (clearTimeout(n),
                a.forEach((t) => {
                  try {
                    t.cancel();
                  } catch (t) {}
                }),
                (a = []));
            },
            i = () => {
              (r(),
                e.querySelectorAll('.navbar10_menu-left, .navbar10_menu-right').forEach((t) => {
                  const e = getComputedStyle(t),
                    n = 'none' === e.transform ? 'translate3d(0, 0, 0)' : e.transform,
                    o = Number.parseFloat(e.opacity),
                    r = t.animate(
                      [
                        {
                          opacity: Number.isFinite(o) ? o : 1,
                          transform: n,
                          offset: 0,
                        },
                        {
                          opacity: 0.5,
                          transform: 'translate3d(0, -0.2rem, 0)',
                          offset: 0.2,
                        },
                        {
                          opacity: 0.15,
                          transform: 'translate3d(0, -0.45rem, 0)',
                          offset: 0.42,
                        },
                        {
                          opacity: 0,
                          transform: 'translate3d(0, -0.75rem, 0)',
                          offset: 0.68,
                        },
                        {
                          opacity: 0,
                          transform: 'translate3d(0, -0.95rem, 0)',
                          offset: 1,
                        },
                      ],
                      {
                        duration: window.TDBNavMotion.current.textOut,
                        easing:
                          navProfile?.easing('fade', 'cubic-bezier(0, 0, 0.2, 1)') ||
                          'cubic-bezier(0, 0, 0.2, 1)',
                        fill: 'forwards',
                      },
                    );
                  a.push(r);
                }),
                (n = setTimeout(r, window.TDBNavMotion.current.cleanup)));
            };
          navState.watch(
            () => t.classList.contains('w--open'),
            (open, previous) => {
              if (open || navState.desktop.matches) r();
              else if (previous === true) i();
            },
          );
          navState.desktop.addEventListener('change', r);
        };
        'loading' === document.readyState
          ? document.addEventListener('DOMContentLoaded', t, {
              once: !0,
            })
          : t();
      })(),
      (() => {
        const t = document.documentElement,
          e = document.querySelector('.navbar10_component'),
          n = document.querySelector('.navbar10_menu-button,.w-nav-button'),
          a = matchMedia('(max-width:767px)');
        if (!e || !n || 'true' !== e.getAttribute('transparent-nav')) return;
        let o,
          r = !1;
        const i = () => n.classList.contains('w--open');
        navState.watch(i, (open) => {
          clearTimeout(o);
          if (open) {
            r = a.matches && t.classList.contains('tdb-nav-at-top');
            t.classList.toggle('tdb-nav-clear-cycle', r);
          } else
            return r
              ? void (o = setTimeout(() => {
                  ((r = !1), t.classList.remove('tdb-nav-clear-cycle'));
                }, window.TDBNavMotion?.current.cleanup || 470))
              : t.classList.remove('tdb-nav-clear-cycle');
        });
        const s = () => {
          a.matches || (clearTimeout(o), (r = !1), t.classList.remove('tdb-nav-clear-cycle'));
        };
        a.addEventListener ? a.addEventListener('change', s) : a.addListener(s);
      })(),
      (() => {
        const t = document.querySelector('.navbar10_component');
        if (!t) return;
        const e = matchMedia('(min-width:992px)'),
          n = document.documentElement,
          a = [...t.querySelectorAll('.navbar10_menu-dropdown')]
            .map((t) => ({
              toggle: t.querySelector('.w-dropdown-toggle'),
              panel: t.querySelector('.w-dropdown-list'),
              open: !1,
              live: !1,
              animations: [],
              generation: 0,
            }))
            .filter((t) => t.toggle && t.panel);
        if (!a.length) return;
        const o = t.querySelector('.tdb-desktop-nav-backdrop');
        if (!o) return;
        const r = o.parentNode,
          i = o.nextSibling;
        let s = null,
          d = !1,
          c = null;
        function l() {
          const r = e.matches && a.some((t) => t.live);
          (o.classList.toggle('is-open', e.matches && a.some((t) => t.open)),
            r && !c
              ? ((c = {
                  prevent: document.body.getAttribute('data-lenis-prevent'),
                }),
                document.addEventListener('wheel', k, {
                  capture: !0,
                  passive: !1,
                }),
                window.lenis?.scrollTo?.(scrollY, {
                  immediate: !0,
                  force: !0,
                }),
                document.body.setAttribute('data-lenis-prevent', ''),
                n.classList.add('tdb-desktop-nav-locked'),
                t.setAttribute('data-tdb-desktop-dropdown', ''),
                window.TDBNavScroll?.release?.())
              : !r &&
                c &&
                (null === c.prevent
                  ? document.body.removeAttribute('data-lenis-prevent')
                  : document.body.setAttribute('data-lenis-prevent', c.prevent),
                n.classList.remove('tdb-desktop-nav-locked'),
                t.removeAttribute('data-tdb-desktop-dropdown'),
                (c = null),
                document.removeEventListener('wheel', k, !0)));
        }
        function u(t) {
          (t.animations.forEach((t) => t.cancel()), (t.animations = []));
        }
        const b = [
            'left',
            'right',
            'top',
            'width',
            'min-width',
            'max-width',
            'box-sizing',
            'padding-left',
            'padding-right',
            'padding-top',
            'padding-bottom',
          ],
          p = [
            'is-dropdown-clear',
            'is-dropdown-frosted',
            'is-dropdown-solid',
            'is-dropdown-solid-clear',
          ];
        function m(t, e) {
          p.forEach((n) => t.panel.classList.toggle(n, n === e));
        }
        function v(t) {
          const e = getComputedStyle(t);
          return {
            backgroundColor: e.backgroundColor,
            backdropFilter: e.backdropFilter,
            webkitBackdropFilter: e.webkitBackdropFilter || e.backdropFilter,
          };
        }
        function f(t) {
          if (t.appearance) return;
          const e = getComputedStyle(t.panel),
            n = b.map((t) => [t, e.getPropertyValue(t)]);
          ((t.appearance = b.map((e) => [
            e,
            t.panel.style.getPropertyValue(e),
            t.panel.style.getPropertyPriority(e),
          ])),
            n.forEach(([e, n]) =>
              t.panel.style.setProperty(
                e,
                n,
                'padding-top' === e || 'padding-bottom' === e ? '' : 'important',
              ),
            ));
        }
        function g(t) {
          (t.appearance?.forEach(([e, n, a]) =>
            n ? t.panel.style.setProperty(e, n, a) : t.panel.style.removeProperty(e),
          ),
            (t.appearance = null));
        }
        function w(t) {
          (t.generation++,
            u(t),
            t.panel.removeAttribute('data-tdb-desktop-panel'),
            g(t),
            m(t, null),
            (t.clearSurface = null),
            (t.panel.inert = t.originalInert),
            (t.open = t.live = !1));
        }
        function h() {
          (a.forEach((n) => {
            if (!e.matches) return void (n.live && w(n));
            const a = 'true' === n.toggle.getAttribute('aria-expanded');
            a !== n.open &&
              (function (e, n) {
                const a = window.TDBNavMotion.refresh(),
                  { panel: o } = e,
                  r = o.querySelector(':scope > .navbar10_container');
                if (!r) return;
                const i = [
                    ...r.querySelectorAll(
                      '.navbar10_dropdown-content-left,.navbar10_dropdown-content-right',
                    ),
                  ],
                  s = e.live,
                  initialStyle = s ? getComputedStyle(o) : null,
                  navHeight = t.getBoundingClientRect().height,
                  d = s ? o.getBoundingClientRect().height : 0,
                  c = initialStyle?.paddingTop || '0px',
                  b = initialStyle?.paddingBottom || '0px',
                  p = s ? getComputedStyle(r).transform : 'translateY(-100%)',
                  g = i.map((t) => {
                    const css = s ? getComputedStyle(t) : null;
                    return {
                      opacity: css?.opacity || '0',
                      transform: css?.transform || 'translateY(-0.75rem)',
                    };
                  });
                let h = s ? v(o) : null;
                (u(e),
                  n && f(e),
                  s ||
                    ((e.clearSurface = window.TDBNavScroll.clearSurface),
                    m(e, e.clearSurface ? 'is-dropdown-clear' : 'is-dropdown-frosted'),
                    (h = v(o))),
                  m(
                    e,
                    n
                      ? e.clearSurface
                        ? 'is-dropdown-solid-clear'
                        : 'is-dropdown-solid'
                      : e.clearSurface
                        ? 'is-dropdown-clear'
                        : 'is-dropdown-frosted',
                  ));
                const y = v(o),
                  k = ++e.generation;
                ((e.open = n),
                  (e.live = !0),
                  o.setAttribute('data-tdb-desktop-panel', n ? 'opening' : 'closing'),
                  (o.inert = !n),
                  t.style.setProperty('--tdb-desktop-nav-height', navHeight + 'px'),
                  l());
                const _ = (t, n, a) => {
                    const o = t.animate(n, {
                      ...a,
                      fill: 'both',
                    });
                    return (e.animations.push(o), o);
                  },
                  finalStyle = getComputedStyle(o),
                  L = finalStyle.paddingTop,
                  S = finalStyle.paddingBottom,
                  E =
                    r.getBoundingClientRect().height + (parseFloat(L) || 0) + (parseFloat(S) || 0);
                (_(o, [h, y], {
                  duration: a.textOut,
                  easing: window.TDBNavMotion.surfaceEasing,
                }),
                  _(
                    o,
                    [
                      {
                        height: d + 'px',
                        paddingTop: c,
                        paddingBottom: b,
                      },
                      {
                        height: n ? E + 'px' : '0px',
                        paddingTop: n ? L : '0px',
                        paddingBottom: n ? S : '0px',
                      },
                    ],
                    {
                      duration: a.panel,
                      easing: panelMotion.easing,
                    },
                  ),
                  _(
                    r,
                    [
                      {
                        transform: p,
                      },
                      {
                        transform: n ? 'translateY(0)' : 'translateY(-100%)',
                      },
                    ],
                    {
                      duration: a.panel,
                      easing: panelMotion.easing,
                    },
                  ),
                  i.forEach((t, e) =>
                    _(
                      t,
                      n
                        ? [
                            g[e],
                            {
                              opacity: 1,
                              transform: 'translateY(0)',
                            },
                          ]
                        : [
                            {
                              ...g[e],
                              offset: 0,
                            },
                            {
                              opacity: 0.5,
                              transform: 'translateY(-0.2rem)',
                              offset: 0.2,
                            },
                            {
                              opacity: 0.15,
                              transform: 'translateY(-0.45rem)',
                              offset: 0.42,
                            },
                            {
                              opacity: 0,
                              transform: 'translateY(-0.75rem)',
                              offset: 0.68,
                            },
                            {
                              opacity: 0,
                              transform: 'translateY(-0.95rem)',
                              offset: 1,
                            },
                          ],
                      {
                        duration: n ? a.textIn : a.textOut,
                        delay: n ? a.delay : 0,
                        easing:
                          navProfile?.easing(
                            'fade',
                            n ? 'cubic-bezier(0.5,0,1,1)' : 'cubic-bezier(0,0,0.2,1)',
                          ) || (n ? 'cubic-bezier(0.5,0,1,1)' : 'cubic-bezier(0,0,0.2,1)'),
                      },
                    ),
                  ),
                  Promise.all(e.animations.map((t) => t.finished.catch(() => {}))).then(() => {
                    k === e.generation &&
                      (n ? (u(e), o.setAttribute('data-tdb-desktop-panel', 'open')) : (w(e), l()));
                  }));
              })(n, a);
          }),
            l());
        }
        a.forEach((t) => {
          t.originalInert = t.panel.inert;
        });
        let stopWatching = null;
        function k(t) {
          c &&
            !t.ctrlKey &&
            (a.some((e) => e.open && e.panel.contains(t.target)) || t.preventDefault());
        }
        function _() {
          a.filter((t) => t.open && 'open' === t.panel.dataset.tdbDesktopPanel).forEach((t) => {
            (g(t), f(t));
          });
        }
        function L() {
          d &&
            (stopWatching?.(),
            (stopWatching = null),
            a.forEach(w),
            l(),
            removeEventListener('resize', _),
            s.remove(),
            (s = null),
            r.insertBefore(o, i?.parentNode === r ? i : null),
            (d = !1));
        }
        function S() {
          e.matches
            ? d ||
              ((d = !0),
              (s = document.createElement('style')),
              (s.dataset.tdbDesktopDropdowns = ''),
              (s.textContent = __TDB_NAV_DESKTOP_CSS__),
              document.head.append(s),
              document.body.append(o),
              (stopWatching = navState.watch(
                () => a.map((t) => t.toggle.getAttribute('aria-expanded')).join('|'),
                h,
              )),
              addEventListener('resize', _, {
                passive: !0,
              }),
              h())
            : L();
        }
        (e.addEventListener('change', S),
          addEventListener('pagehide', L),
          addEventListener('pageshow', S),
          S());
        // This bundle is already consent-gated by the loader. Warm only the
        // intended desktop menu; keep native lazy loading for all others.
        const warmed = new WeakSet();
        function warm(entry) {
          if (!e.matches || warmed.has(entry.panel)) return;
          warmed.add(entry.panel);
          entry.panel.querySelectorAll('img').forEach((img) => {
            img.fetchPriority = 'low';
            img.decoding = 'async';
            img.loading = 'eager';
            img.decode?.().catch(() => {});
          });
        }
        a.forEach((entry) => {
          entry.toggle.addEventListener(
            'pointerenter',
            (event) => {
              if (event.pointerType !== 'touch') warm(entry);
            },
            { passive: true },
          );
          entry.toggle.addEventListener('focus', () => warm(entry));
          entry.toggle.addEventListener('pointerdown', () => warm(entry), { passive: true });
        });
      })(),
      (() => {
        const t = document.querySelector('.navbar10_component'),
          e = t?.querySelector('.tdb-nav-bar-glass'),
          n = t?.querySelector('.navbar10_menu');
        if (!t || !e || !n) return;
        const a = t.querySelector('.navbar10_logo-link'),
          o = t.querySelector('.navbar_line'),
          r = document.documentElement,
          i = matchMedia('(max-width:767px)'),
          s = matchMedia('(min-width:992px)'),
          d = t.querySelector('.w-nav-button'),
          c = 'true' === t.getAttribute('transparent-nav'),
          l = (t, e, n) =>
            t &&
            e.forEach((e) => {
              const a = e === n;
              t.classList.contains(e) !== a && t.classList.toggle(e, a);
            });
        function u() {
          (l(t, ['is-nav-desktop'], s.matches ? 'is-nav-desktop' : null),
            l(a, ['is-nav-motion'], s.matches ? 'is-nav-motion' : null),
            l(o, ['is-nav-motion'], 'is-nav-motion'));
          const u =
              r.classList.contains('tdb-nav-at-top') || r.classList.contains('tdb-nav-clear-cycle'),
            b = d?.classList.contains('w--open'),
            p = s.matches && !!t.querySelector('.w-dropdown-toggle.w--open');
          let m = null,
            v = null;
          (i.matches
            ? (u ||
                (m = b
                  ? 'is-nav-solid'
                  : t.classList.contains('is-trans')
                    ? 'is-nav-frosted'
                    : null),
              (v = b ? 'is-menu-solid' : u ? 'is-menu-clear' : 'is-menu-frosted'))
            : s.matches &&
              (m = p
                ? 'is-nav-solid'
                : !c || t.classList.contains('is-trans')
                  ? 'is-nav-frosted'
                  : null),
            l(e, ['is-nav-frosted', 'is-nav-solid'], m),
            l(n, ['is-menu-frosted', 'is-menu-solid', 'is-menu-clear'], v));
        }
        t.setAttribute('data-tdb-nav-surfaces', '');
        navState.watch(
          () =>
            [
              i.matches,
              s.matches,
              r.classList.contains('tdb-nav-at-top'),
              r.classList.contains('tdb-nav-clear-cycle'),
              t.classList.contains('is-trans'),
              d?.classList.contains('w--open'),
              !!t.querySelector('.w-dropdown-toggle.w--open'),
            ].join('|'),
          u,
        );
      })(),
      (window.TDBNavbar = Object.freeze({
        version: '1.8.1',
      })));
  };
  window.TDBNavbarLoader ? window.TDBNavbarLoader.register(t) : t();
})();
