# VIP appointment availability events

Version 2.3.0 uses the existing Meta Pixel, dataset `1326762815429148`. Webflow continues to process the form and the existing Webflow-to-Brevo integration is unchanged.

| Event | Trigger |
| --- | --- |
| `Appointment_Request_In_Progress` | The first trusted edit to an editable field in an embedded VIP form or drawer. Opening, focusing, pre-filling and further edits do not count. |
| `Appointment_Request` | Webflow returns a successful response for that form's native submission. Failed validation, failed posts and duplicate callbacks do not count. A subsequent successful enquiry can count again. |

The local browser events carry no detail. They apply on every page with the VIP component and are independent of consent, button wording and form IDs. These events measure enquiries about future availability. They do not report scheduled appointments or attribute revenue.

## Meta forwarding

Set `data-tdb-meta-appointments="on"` on the existing `data-tdb-start` script to enable forwarding. The Pixel receives the custom event name without custom parameters. Its normal browser metadata and existing browser identifier still apply. There are no additional scripts, cookies, identifiers, campaign changes or server-side events.

Targeting permission is checked at the first edit and at both submission and acknowledgement. Consent withdrawal cancels an in-flight permission, even if consent is granted again. Nothing is queued for a later grant. The existing base Pixel continues to use its original performance permission. A visitor who opts into targeting alone on a fresh page can only send an event if the existing Pixel is already available.

Forwarding requires the correct Pixel, active Meta core setup, inactive automatic matching and inferred events, and empty customer-data maps. If those checks are unavailable, the form and its local events continue to work. Only practice-owned pages and direct, practice-owned or recognised neutral referrers qualify. The same checks apply on treatment and acquisition pages. No field values, selections, IDs, paths or URLs are supplied as custom parameters.

## Testing and rollback

Use Meta Events Manager's website test on the existing dataset. Allow targeting and performance cookies in the test browser. Open an embedded form or a drawer, edit a field twice and look for one start event. Leave a required field blank and verify that no completion is recorded. Submit valid synthetic details, wait for Webflow's thank-you state, then look for one completion. A real submission can create a Webflow record and reach Brevo.

Remove the forwarding attribute from the shared site footer and publish to stop both Meta custom events while retaining local events, Webflow, Brevo and the existing PageView. To roll back the runtime as well, restore all Webflow startup, foundation and stylesheet references together to `6a512b53ae55a39e3509495abc60d6d05b245267` (2.2.1). Leave the retired Meta Lead and InitiateCheckout button rules removed.
