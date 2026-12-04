# Opening the VIP form from the cookie notice

The shared VIP collection template owns the first-visit button labelled **Join VIP without optional cookies**. This includes new published entries in the collection. The template is identified by its existing `data-tdb-vip-campaign` marker. The site-wide privacy component stays in place on Home, Contact and other pages.

## Native layout

The VIP template uses the Webflow component **Cookie Consent – VIP**. It uses the same privacy copy, links, category controls and stored-choice format as **Privacy / Cookie Consent**. Keep the two copies of the privacy notice in sync when changing policy text. The new native button is mirrored in `src/consent/vip-action.html`. There is no template script, injected button or new font.

## Consent and first tap

- The shortcut is a third action on the initial VIP notice. Accept all and Essential only retain their existing meanings. Reopening cookie preferences remains a privacy action.
- Joining records the same strictly necessary choice as Essential only. It does not submit the VIP form, check its separate contact permission, or grant analytics or advertising consent.
- The existing VIP drawer and CMS form own the experience. The shortcut should provide feedback on the first tap without waiting for the appointment announcement. If the drawer cannot be made usable promptly, use the native inline form and leave focus there. A late network response must not reopen the drawer over someone already typing.

The site entry requests `tdb-vip-consent.js` in parallel with the essential foundation only when the marked VIP page contains the native button and the visitor has no saved choice. The helper manages the pending visual state. A tap is recorded by the consent owner even if the helper fails. If the drawer misses its 2.5-second deadline, focus moves to the first field in the inline form. The existing hero Join VIP link is the return target when the drawer closes.

## Verification and rollback

Test a fresh visit with no saved consent on a generic VIP entry and on Signature Assessment. Check the actual consent categories, optional tracker requests, editable first field, treatment options and keyboard focus. Repeat with delayed dependencies, returning visitors and reopened preferences. Compare Home and a non-VIP interior page against their previous consent markup, startup requests and transferred JavaScript.

Against the previous staging pin, the two essential JavaScript files total 16,663 bytes at Brotli quality 4 (previously 16,681). With the existing post-consent runtime the total is 85 bytes smaller. After the shared drawer, content and form scripts are included it is still 17 bytes smaller. These are like-for-like compressed body sizes, excluding HTTP headers. Neither the standard notice nor a returning VIP visit requests the new campaign helper.

Stage changes against the runtime already pinned on the Webflow staging host. For this change the previous staging pin is `f213621c92f062054038850b18f69f28cd86855c`. To revert on staging, restore the standard consent component on the shared VIP template, restore that pin in the existing loader and preload references, and publish to the Webflow subdomain. Leave the custom domain untouched. Follow the TDB Home architecture and engineering standard for any later promotion.
