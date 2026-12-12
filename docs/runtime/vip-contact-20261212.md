# VIP contact entry on staging

The Webflow VIP collection head and the runtime are a coordinated release. Use the same immutable runtime revision in the existing site code references. Publish to the Webflow subdomain for testing.

## Template

Run `node tools/runtime-build/vip-contact-entry.cjs` to generate the style and guard. Install once immediately before the existing `script[data-tdb-vip-entry]` on the collection template. Replace the generated pair together for changes. Preserve the native campaign variables, existing content mount, attribution and drawer entry.

The early copy of the content mount emits `tdb:vip-contact-ready` after attaching the Webflow handler, just as the deferred mount does. Its pending submit uses the original submitter’s click if requestSubmit is unavailable. Keep those two integration points when updating the embedded code. Never replay a request with form.submit(). Remove the guard and its style when rolling back to a runtime that lacks TDBVIPContact.

## Ownership

The guard waits for the existing loaders and Webflow registration. Normal activation prepares a valid value before native pattern validation. Native required controls still apply. Waiting cancels on an edit or dismissal and has a bounded retry state. Only Webflow sends the request. A synchronous AJAX observer maintains the submit lock through input changes. No extra analytics, storage, lookups or sitewide contact script are installed.

The contact rules live in the deferred VIP form bundle and only run on VIP campaign paths. The two contact fields are checked on activation, which also handles silent value changes. Other required fields retain their existing checks. Typo suggestions require an explicit selection and do not rewrite a mailbox automatically. An unsupported value requires correction. No new contact channel is added.

## Verification

Run the repository build checks and `node --test tests/vip-contact.test.cjs`. Check the live template fragment together with the matching release in Safari. Test both regular and fast open paths, error focus, edits while waiting, repeated taps, a failed transport and a retry. Use an intercepted form endpoint for automated submission checks. A successful Webflow response alone cannot establish CRM receipt.
