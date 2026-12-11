# Home first-visit speakers

## Controller 1.6.0 — first-hold streaming

Home and First Visit use the same native Webflow speaker component. Its small
“Hold to experience” caption and accessible label are authored in Designer.
The existing loader prepares an empty media element on a qualifying gesture.
It first assigns the MP3 URL on a permitted hold. A cold controller and the
initial media bytes can load together. Proximity still requests only the controller.

The controller feeds the native media stream through the existing Web Audio
gain. The first playable frames can start the sound and visual sequence while
the rest of the MP3 is still arriving. Releasing a pending hold cancels playback.
All three cards share the playhead and the 600 ms release fade. The release uses
the existing startup and speaker bundles and the existing Webflow release pins.

## Controller 1.5.3

The page-wide trial is now the default on the ordinary staging URL, including
touch input. Version 1.5.2 gated it behind the comparison query, so a normal
mobile reload still showed the contained, immediate-release baseline. The
published source confirmed that rollout gap; it does not prove which URL was
open on David's phone. Explicit diagnostic URLs keep their previous comparison
behaviour, and production hostnames keep the contained immediate-release mode.
Both plain staging and the explicit page-wide URL are checked for the same
outer overflow, preserved inner photo crop, 500ms fade and scroll cleanup.

David reports the 180ms `soft-ripple` comparison is **all very smooth**, but
the circle still ends abruptly. At his request,
`?tdb-speaker-test=page-wide-ripple` is a separate trial: the outer photo
frame allows overflow while the existing inner image clip remains intact.
Both existing ring siblings use a `200vw` diameter, so the expansion can cross
the viewport from any of the three speaker centres. The main page's existing
overflow clip keeps that decoration inside the page width. Release dissolves
at its current size for 500ms; scroll/new input still parks the tail immediately.
This larger blur surface needs its own Android check. The ordinary staging URL
now uses this trial; the accepted `soft-ripple` comparison is unchanged. No DOM
nodes or head CSS are added. Temporary inline size/overflow overrides exist only
on staging and are restored when its controller is destroyed. If accepted,
permanent static styling belongs in Designer.

David confirmed that the ordinary 1.5.0 staging page has **no issues at all**
on his Android test, including the full held blur, outline, words and zoom.
He finds its immediate release less attractive. Immediate cleanup remains the
production baseline while `?tdb-speaker-test=soft-ripple` compares a 180ms opacity-only
dissolve at each ring's current size. It never shrinks on release. Scroll,
wheel, a new touch/pointer press, another hold, and page exit clear the tail;
normal completion also cancels and hides it. No filled ring is retained.
David has now confirmed this short contained comparison is smooth; this is
device feedback rather than a compositor trace. All other timings and held
visual layers remain unchanged.

The loader now prepares its one shared audio context on an earlier page tap
or key gesture, including the consent decision. This fetches neither the
controller nor sound, creates no source, and plays nothing. Previously those
gestures were ignored until a speaker press created the context. A fresh
touch-down without earlier activation may still require touch-up under browser
policy. If it remains suspended without prior activation, after 250ms the
spinner becomes **Tap once, then hold** in the existing word element, with a
matching accessible description. This is permission feedback, not the word
sequence. Release restores the original word and unlocks silently; the next
hold uses the prepared device and any cached sound. An earlier successful tap
lets the original held press wait for download/decode and start normally.
No audio is permitted to start after release. Head CSS, native CSS, markup and
initial audio-request timing are unchanged. Only staging is published.

The former ripple return and retention branches have been removed. Old
`stop-ripple` and `retain-ripple` query values are harmless and ignored.
Other diagnostic flags remain available while the full effect is checked.

Webflow's **Speaker — Hold to listen / Dark glass** component owns the real
button, speaker artwork and appearance. It reuses `vimeo-player__btn`
and `vimeo-player__btn-play-svg`, scoped through a component variant. Home's
existing overlay supplies the position and bottom inset. No head CSS or
runtime stylesheet is required.

Each photo frame has `data-tdb-audio-card` and `data-tdb-audio-src`. Its native
button has `data-tdb-hold-audio`, `type="button"` and a descriptive accessible
label. All three currently reference the existing Five Senses calm MP3.

`src/loaders/hold-audio-loader.js` is assembled into the small early entry so
it can record a held press while foundation/runtime are still downloading.
The consent-released runtime activates its loading gate immediately, before
the idle feature queue. Until then it makes no controller/audio requests.
Within 600px of the cards it loads the separate `tdb-hold-audio.js` controller.
Focus or a press can also request it. A cold press requests Web Audio resume
synchronously and is replayed only if still held when the controller arrives.
The original resume promise is shared with the controller; a pending audio
permission does not block audio downloading. Zoom, ripple and the word sequence
start together only after the context resumes, the sound is decoded and playback
starts. While waiting, only the existing loading/pressed feedback is active.
Waiting consumes none of the ten-second visual sequence or its words. Releasing
before readiness clears loading without starting return animations or playing
later; playback still respects browser permission.
The controller fetches and decodes the sound only on the first deliberate press,
then shares that buffer across the cards. Pointer/keyboard release, touch
cancellation, lost capture, blur and page hiding stop playback. A pending
download never starts playback after the press has ended. Failed downloads
can be retried on the next hold.

The shared native loading circle replaces the speaker icon while the controller,
audio device or sound is pending; the blocked-first-touch case instead shows
the explicit permission hint described above. The loader sets `data-tdb-loading` immediately
on press; the controller clears it when playback starts. Every release, failure
and teardown clears it as well. Early release still prevents late playback.
The speaker's Dark glass variant positions the spinner above the button so a
holding finger does not cover it. Its 3rem square matches the existing review
control indicator; it uses the exact shared SVG arc and rotation. Other
controls retain their existing spinner position.

The image uses an individual scale animation: a steady 6% increase over ten
seconds, then a fixed limit. Release returns it over 1.2 seconds. Existing
Home parallax translates the same existing photo inside its original image clip.
The nested-layer experiment was rejected by the phone test and removed. In the
review candidate, the native numeric variable `--tdb-photo-scale` supplies the
Home `Image 2` scale of 1.06 and describes its centred, full-frame resting crop.
The motion owner combines this scale with the current card rectangle, avoiding
animated image measurements. It re-reads the native variable on geometry/viewport
changes and explicit refresh. Missing/invalid tokens use ordinary measurement.
The resting/full-held scale remains 1.06/1.1236, including mid-hold mounting.
Sound fades out with an
exponential 600ms tail, and the shared playhead includes that tail. A quick
re-press reverses the fade on the same source; later presses resume at the saved
position. No audio is fetched merely by approaching the cards.

The existing native word elements are restored. The nine-word sequence is
authored in `data-tdb-audio-word-sequence`: HOLD, BREATHE, RELAX, UNWIND,
PEACEFUL, CALM, STILL, REST, EASE. Three words fade in and out per ten-second hold; the next
hold continues across any card. Releasing early cancels the remaining cues.
All three use the middle card's native `text-size-large` Home variant, centred
over the image. Following David's 22 October request, its main font size is
`1.125rem` at every breakpoint, matching the existing mobile rule instead of
the former desktop `2rem`. This changes one native variant declaration; the
absolute overlay, weight, line height, tracking and word timings are retained.

Designer owns `tdb-hold-image-clip`, `tdb-hold-blur-circle`, `tdb-hold-ripple-edge` and the centred word
style. The 22 October staging boundary candidate changes only the Home
`aspect-ratio-portrait` variant from `overflow:visible` to `overflow:clip`.
This bounds both ripple siblings to their own photo. The inner image
clip still preserves the original aspect ratio and crops zoom/parallax. The decorative
32px backdrop-blur circle lives in the native speaker overlay, sharing the
button's centre. Its soft radial mask leaves the centre and outside clear. The
ring reaches 2.4 times the speaker diameter in 150ms, then expands more gently
while dissolving. Its animated geometry still grows beyond the card, but its
visible paint now stops at the photo edge. Its separate native 2px cream outline begins
at 50% opacity and follows the same fade to transparent. The edge
is a sibling so its outline remains outside the mask and the photo backdrop
is not blocked by an ancestor's opacity. On release, both ripple layers now
cancel and return to native visibility:hidden immediately. There is no
shrinking return or retained transparent ripple. The full ten-second held
sequence still fades out naturally if the user keeps holding; completion
also discards the finished effect. This changes the ring's early-release
appearance deliberately, following the successful Android comparison.
Words and controls sit above it. The external controller animates only
scale/opacity with the Web Animations API and cancels all effects/timers
on teardown. The next ripple starts from its parked native appearance;
image zoom still reverses from its current scale. Inactive words, blur and
outline are natively `visibility:hidden`.
The controller makes only the current effect visible until it finishes or is
cancelled, then restores the hidden state. A cancelled predecessor cannot hide a
new animation. This parks the oversized backdrop-filter surface after use while
preserving the expanding held ripple. Page hiding/exit cancels all
remaining visual and audio tails, including tails from a released session; a
later deliberate hold still resumes the cached audio playhead. No CSS or markup
is injected at runtime; no head blocks are added.

## Diagnostic history

The attempted `will-change:opacity` backdrop boundary did not resolve the
reported phone flashing and has been removed. The normal page keeps the full
effect. On the staging hostname only, `?tdb-speaker-test=no-blur` suppresses
only the blur animation to isolate it; outline, zoom, words and audio remain.
The query has no effect on production domains.

Controller 1.4.1 also accepts comma-separated staging comparisons:
`?tdb-speaker-test=no-blur,no-zoom` retains the button glass, outline, words,
audio and parallax, but removes the large blur and photo zoom. This changes
only zoom relative to `no-blur`, which David reports removes Android Chrome
flashing but leaves post-release scroll jitter. These query flags do not change
the ordinary URL's full effect; the later native boundary candidate applies to
every staging mode, including the ordinary URL.

David's subsequent "This is all fine" follows the `no-visuals` comparison and
is treated as a smooth audio-only interaction/release/adjacent-scroll result.
It is not a device trace or an explicit separate confirmation of Safari sound.
The native photo boundary is the next staging trial, retaining full blur,
outline, zoom, words and audio. Desktop verification confirms all three computed
overflows are `clip`, neighbouring words/zoom remain idle, and release clears
pressed/loading state. Physical Android smoothness remains to be checked.
David subsequently reports that the native clipping candidate **still flashes
on scroll**. It is not a successful fix; the photo-boundary rule remains on
staging while the interaction is investigated. That native-only refinement kept runtime pinned to
`3854317cf1be78533511b131e033d6c9e613e21c`;
this native-only refinement adds no markup, head CSS, assets or runtime code.

Controller 1.4.2 adds an isolated staging comparison at
`?tdb-speaker-test=retain-zoom`. Only the completed image return is retained,
at the same native resting scale of 1.06. Hold/release keyframes, blur, words,
audio and parallax are unchanged. Re-press replaces the previous image effect;
page hiding, exit and teardown clear all effects, including retained returns.
There is at most one retained effect per used image (three on Home); untouched
cards receive none. The diagnostic deliberately retains it while scrolling
away, to avoid moving the suspected cleanup into that same scroll gesture.
It adds no observer, frame loop, CSS, markup or eager asset. Normal staging and
production keep the existing completion cleanup. This is a device comparison,
not evidence that Chrome kept a GPU texture or that flashing is fixed.

David reports that the retain-zoom comparison makes Chrome's animation
smoother, but immediate post-release scrolling still misbehaves; pausing first
lets scrolling settle. This is an improvement, not a completed fix or proof of
GPU demotion. Controller 1.4.3 adds the separate staging comparison
`?tdb-speaker-test=retain-zoom,retain-ripple`: keep that zoom behavior and also
retain the two completed, zero-opacity ripple effects. This skips their final
cancel/visibility cleanup, including release after the ten-second ripple has
already faded. All frames, scale, blur, timings, word cleanup and audio fade
remain identical. Re-press replaces the previous effects; page hiding, exit
and teardown clear them. At most three effects per used card remain (one
image, two ripple layers); no new CSS, markup, observer or frame loop is added.
The ordinary URL and the original retain-zoom link keep their existing behavior.
This diagnostic isolates ripple cleanup, not the cost of the moving return.

Controller 1.4.4 adds independent staging flags `no-words` and `no-ripple`.
The former skips word changes, word timers and the release fade; the latter
skips both ripple layers and their release animations. Disabled decorations
stay natively hidden. Both flags leave the ordinary URL and production alone.

David's matched current-build result is **A audio-only good; B words plus
sharp ring bad/janky**. B already disables large ripple blur, button blur and
hold zoom, while retaining the finished sharp ring. This narrows the remaining
reproduction to the overlay path or its interaction with the page; it does not
identify either overlay or a browser compositor mechanism as the root cause.
The next comparisons append `no-ripple` (words only) or `no-words` (sharp ring
only) to `retain-zoom,retain-ripple,no-blur,no-zoom,no-backdrop`. Audio preparation,
release, photo crop/parallax, remaining effect timings and all CSS are unchanged.

David's next Android result is **C words only smooth; D sharp ring janky after
activation**. D has no large blur, button blur, hold zoom or word animation.
This isolates a reproducing ring path, but does not prove a particular Chrome
compositor failure. D deliberately retains the transparent completed ring;
earlier ordinary-cleanup trials also failed, so retention alone is not a fix
or an established cause.

Controller 1.4.5 adds staging-only `stop-ripple`. Append it to D for the next
comparison: the held sharp ring keeps exactly the same frames and timing, but
release immediately cancels both ripple targets and restores their native
hidden state. There is no 1.2-second shrinking return, retained filled effect,
new timer, observer, CSS, markup or asset. This flag overrides `retain-ripple`;
if the ten-second held ring finishes first, it also parks normally. Release
skips the unnecessary ripple style/geometry snapshot. Audio's 600ms fade,
word sequencing/fade when enabled, loading feedback and parallax remain.
The abrupt disappearance on early release is an intentional diagnostic
difference, not the final approved visual design. Other comparison URLs and
the ordinary URL keep their previous behavior. Physical-device outcome is
pending; automated lifecycle checks cannot establish Android smoothness.

Loading is shared for the controller and audio: after the consent gate, any
card within 600px requests the single controller; focus/press can request it
earlier. A first deliberate press fetches/decodes the common MP3 once and the
same buffer is reused by every card. Native words, ripple elements and layout
CSS are already in the page. Each photo remains `loading="lazy"` under browser
control. Speaker artwork is released per button within 400px after consent,
using the same SVG URL; the common spinner artwork is requested on loading.
There is no per-card fetch for words or a new audio download on every scroll.
Image/font loading, resize and explicit refresh can update shared parallax
geometry; this source-level observation is not proof of the Android fault.

Validation: `node --test tests/hold-audio.test.cjs tests/home-speaker-parallax.test.cjs`.
Combined motion checks model changing zoom rectangles at 30fps and 60fps,
offscreen completion, mid-hold mounting, orientation, refresh, pageshow and
cleanup. Existing speaker checks cover audio, keyboard, cancellation and shared
downloads. Available staging browser verification is desktop Chrome; physical
Android/Safari smoothness still requires a device check.

## Playback-ready visual start — 22 October 2026

David requested that the trio's animation and words begin only when its sound
is ready. Controller 1.3.6 moves zoom, ripple and word scheduling to the existing
successful playback handoff, after context resume and sound download/decode.
Pending or failed presses do not consume words; a pending release does not
create a return animation. Existing loading feedback, continuous held-input
handoff, audio caching/playhead, fade tail and visual durations are preserved.
This is a focused timing change; the separate mobile flashing investigation
remains paused. Native markup, styles, preloads and loading policy are unchanged.

The six new source/bundle readiness cases failed against 1.3.5 and pass against
1.3.6. They cover delayed download/decode, delayed permission, release before
readiness, the unconsumed word sequence and failure without visual playback.
The existing motion fixtures now explicitly make audio ready before exercising
the visual lifecycle. Combined speaker/parallax checks: 54 passes. Release build,
generated-artifact consistency, the sequential full suite and formatting pass.
Simulated readiness tests do not establish physical-device audio latency or a
fix for the separately reported phone flashing.

## Loading recovery and rendering review — 22 October 2026

David reported that an early hold still remained on the spinner and reopened
the mobile flashing investigation. Controller 1.4.0 and its entry loader now:

- Retry a suspended, already-created AudioContext on a native activation
  (`pointerup`, `touchend`, `mousedown`, or `keydown`). They never start an
  abandoned hold. A fresh touchscreen's first finger-down is not necessarily
  an activation; the platform may require completing a tap before holding.
- Require the actual `running` state, observe state changes, and recheck that
  state after a slow download. A resolved resume promise alone is insufficient.
- End a stalled hold after 30 seconds. Download/decode has its own bounded
  flight; an expired flight is evicted so a later press can retry. A timeout
  clears busy/pressed feedback and supplies a retry description. It is not
  permission to play on release. No automatic replay occurs after interruption.
- Stop active visual/audio effects if the audio device becomes interrupted or
  suspended. Cancellation removes readiness listeners. Failed source startup
  cannot throw out of cleanup and strand the loading indicator.
- Read the current zoom/ripple/word styles before beginning animation writes.
  This removes repeated read/write alternation during start and release while
  keeping the same scale, opacity, durations, outline, words and normal blur.

The controller's `press()` now returns its readiness/settlement promise. The
early loader keeps its deadline until that settles. Both artifacts must ship
from the same release, as enforced by the four shared Webflow release pins.

Staging-only diagnostics add `no-backdrop` (large ripple and button blur both
off), `no-zoom` (hold zoom off, parallax retained), and `no-visuals` (audio and
loading control retained; decorative hold effects and both backdrops off).
The existing `no-blur` disables only the large ripple blur. There are no extra
asset requests for these modes, and production hostnames ignore them. The
normal staging URL keeps all effects. Diagnostic inline button styles are
restored on teardown; no head CSS or native markup is changed.

See [the detailed review](runtime/trio-audio-rendering-review-20261022.md) for
resource measurements, evidence limits and the next rendering decision.
