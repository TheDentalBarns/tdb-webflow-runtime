# Opening the VIP form from the cookie notice

The shared VIP collection template owns the first-visit button labelled **Join VIP without optional cookies**. This includes new published entries in the collection. The template is identified by its existing `data-tdb-vip-campaign` marker. The site-wide privacy component stays in place on Home, Contact and other pages.

## Native layout

The VIP template uses the Webflow component **Cookie Consent – VIP**. It uses the same privacy copy, links, category controls and stored-choice format as **Privacy / Cookie Consent**. Keep the two copies of the privacy notice in sync when changing policy text. The new native button is mirrored in `src/consent/vip-action.html`. There is no template script, injected button or new font.

The VIP title, description, actions row and buttons have standalone Designer classes. Shared base classes with campaign-specific combinations cause Webflow to export those rules on other pages that use the base class. Keep the existing IDs, dialog structure and shared privacy behavior.

At Webflow's small breakpoint (up to 767 CSS pixels), allow 6rem between the bottom of the Join VIP button and the bottom of the sheet. The native scroll area already supplies 2rem. The standalone VIP button supplies the remaining 4rem and allows for a larger device safe area. The existing scroll area keeps every choice reachable on a short screen. Wider popups retain their original spacing.

## Consent and first tap

- The shortcut is a third action on the initial VIP notice. Accept all and Essential only retain their existing meanings. Reopening cookie preferences remains a privacy action.
- Joining records the same strictly necessary choice as Essential only. It does not submit the VIP form, check its separate contact permission, or grant analytics or advertising consent.
- The tap starts the existing VIP drawer's upward movement immediately. The cookie sheet slides down behind it. The departing sheet no longer receives taps or focus, and the scroll lock passes to the drawer. With reduced motion enabled the surfaces switch directly.
- The drawer can start moving before the form, drawer controller or appointment announcement has loaded. The ordinary drawer controller takes over the open shell when the form is ready. The template's CMS values and the separate permission to contact the visitor still belong to the form.
- The consent action and the hero use the same decorative upward arrow. The native campaign button declares the three drawer scripts and two stylesheets as dormant links without a URL. Only a fresh Join tap gives them the current release URLs, after saving essential-only consent. This starts their downloads alongside the runtime. Its usual loaders still own execution and recovery. Home, Contact, ordinary choices, and simply opening a VIP page do not start these downloads through this shortcut.

The template supplies the native button. The existing consent controller binds it on the marked VIP page and owns the handoff. It needs no separate startup download. While the two sheets are moving, a second tap cannot activate the underlying page. If the drawer misses its 2.5-second deadline, focus moves to the first field in the existing inline form. A late response must leave someone typing there undisturbed. The existing hero Join VIP link is the return target when the visitor closes the drawer.

## Verification and rollback

Test a fresh visit with no saved consent on a generic VIP entry and on Signature Assessment. Check the actual consent categories, optional tracker requests, editable first field, treatment options and keyboard focus. Repeat with delayed dependencies, returning visitors and reopened preferences. Compare Home and a non-VIP interior page against their previous consent markup, startup requests and transferred JavaScript.

Also check the handoff on a short phone viewport. Scroll to the last action, tap it and sample the real cookie and drawer positions during the transition. The drawer must be above the outgoing sheet. Repeat with reduced motion, with the runtime held back, and with a close during loading. No real form submission is needed.

In phone landscape, verify that the drawer visibly travels up from the bottom of the screen. An immediately open drawer can still have skipped the transition. On a narrow portrait screen, tap the exposed part of the departing cookie sheet a second time. That tap must leave the URL, focus and number of open drawers unchanged.

On a fresh Home or Contact visit, the only initial TDB JavaScript requests are `tdb-start.min.js` and `tdb-foundation.js`. A fresh VIP visit uses those same two files. Compare their combined encoded response bodies against the previous staging release when changing the shared consent owner.

When testing a constrained WebKit session, verify the drawer stylesheet is requested once and the first field accepts input. WebKit can fire the stylesheet load event before its computed readiness flag becomes visible. The shared CSS loader briefly waits for the loaded sheet to take effect before retrying it. Genuine failures continue through the normal retry or inline-form fallback.

For the tap-time download change, check the five resources against the runtime response in a fresh browser waterfall. There should be no VIP requests before tapping and no second network transfer when the regular loaders use the assets. To undo only this optimisation, restore pin `63ffe30f59f871c5987e8e33bd866844982ca71d` and remove the hidden asset list from the VIP consent component. The shared decorative arrow can remain.

The staging pin immediately before this motion change was `e1b817d7c2c624e5a69421f80733a3d57391acd3`. To undo only the handoff and spacing change, restore that pin in the existing loader and preload references, clear the small-breakpoint bottom margin on `tdb-vip-consent-join`, and publish to the Webflow subdomain. To remove the whole shortcut, restore the standard consent component on the shared VIP template and the earlier pin `f213621c92f062054038850b18f69f28cd86855c`. Leave the custom domain untouched. Follow the TDB Home architecture and engineering standard for any later promotion.

## Staging consent controller

The native VIP consent button keeps its action marker and declares the release filename, `tdb-vip-join.js`, in its button value. The consent controller encodes the value as one filename inside the pinned release directory. The existing consent click handler writes the essential-only decision and starts the ordinary runtime. During the same gesture it activates the dormant transfer hints and requests the pinned campaign coordinator. The normal Accept all and Essential only buttons never request that coordinator. Returning visitors opening preferences have the normal two choices.

The native button source in `src/consent/vip-action.html` declares a role, destination and filename for each of its five dormant links. Both drawer paths resolve those roles when the release builds. No manifest is downloaded. When changing a dependency, update that source and its native Webflow component together and verify their published attributes. Keep the VIP page head free of a second gesture listener. The normal drawer, form registration, consent, CMS text and focus owners remain authoritative. Cancellation returns focus to the native link in the VIP hero button group (`#vip-join`). If the form stalls, the existing inline name field receives focus. When reduced motion is requested, the consent controller finishes the native panel transition without changing inline styles.

Clearing the native button's value disables the extra entry while retaining the ordinary handoff. A release rollback must change the full shared immutable pin and publish only to the intended environment.
