# Audio integration (#27)

Uses the existing eleven WAVs unchanged. Source and project-use terms remain in
[assets/audio/README.md](../assets/audio/README.md); no new music is generated.

`audio/playback.ts` owns one Web Audio context, one background loop and one
replaceable effect. Enable audio explicitly, then use the labelled volume and
mute controls. Failed autoplay/loading is silent and never blocks gameplay.
Effects are dropped if unavailable, never queued for later loading. Music starts
quieter than effects. Mute and lifecycle resets cancel pending asynchronous work.

`audio/session.ts` consumes only RoomClient events and accepted local actions.
The main entry decorates the existing client; no Phaser socket or new network
events are introduced. Cooldown increases or target door/trap confirmations in
the subsequent authorized snapshot are required. Missing/ambiguous confirmation
is dropped; ACK alone does not play a cue. First snapshots and recovery are
silent baselines. Results replace gameplay audio; cancellation is silent.

Periodic server snapshots are volatile, not a delivery guarantee. A cooldown
increase can be missed while transport is unwritable, or can decay below the
previous value before receipt. The first subsequent snapshot consumes pending
confirmation even when it does not confirm a cue. Dropping that sound is
intentional; no ACK-only fallback, delayed inference, polling or retry is added.
An accepted stale Operator selection and an effective disable use identical
cooldown confirmation and relay sound, without detecting whether a trap was hit.

## #26 coordination boundary

Use `session.action('disable', request)` for the exact original-token disable
request; `session.action('remove', request, trapId)` for removal. The request
returns the existing RoomResult, not a synthetic effect result. The decorator
already handles move/place/lock; do not double-wrap those actions.

Call `session.annotate()` only after a successful local Navigator guess placement
or first valid path tile of a manual gesture. Never call on redraw, subsequent
path points, snapshots or automatic lifecycle changes. No network event is needed.
The merged role controls now use the decorator for disable/removal. The client-only
optional annotation callback is connected in main.tsx; it fires after a successful
guess placement or the first successful path edit per gesture, never on redraw.
No shared adapter interface or network event changes.
On mute, call `session.cancelPending()` alongside playback mute; the included
controls already do this, so unmuting cannot revive an earlier accepted action.

Validate live original-token expiry/stale selection, removal confirmation and
Navigator annotation with #26 on the same revision. Also complete four-human
mix/privacy tests, speakers/headphones listening, browser/device accessibility
and autoplay checks. Automated mocks or a running browser audio context do not
constitute human listening or final issue #14/#20 validation.

## Verification for this implementation

The full local suite passed 468 tests in 24 files, with typecheck, lint,
format and production client/server builds passing. The existing large-client
chunk warning remains. All eleven WAV files are byte-identical to their Git
baseline. Production static serving now permits `.wav` as `audio/wav`, retaining
the existing path/security controls, with a targeted HTTP regression assertion.
SHA-256 comparisons also confirmed all eleven emitted production WAVs match the
original source files. Final review added unrelated-snapshot/role/match ACK
regressions and fixed context-construction failure handling and explicit retry
after failed loading. This does not add automatic cue retries.

The mounted browser test in `tooling/audio-strictmode.test.js` uses actual React
DOM StrictMode and AudioControls with fake audio hardware/downloads. It reproduced
missing music after effect setup/cleanup/setup before the fix. It verifies
explicit activation, music, mute/unmute, accepted gameplay confirmation, locked
silence, result audio and delayed old-context closure after singleton reuse.
The browser-only fixture is not imported by production. It runs with installed
Edge/Chrome/Chromium; environments without those browsers explicitly skip this
test rather than establish mounted coverage. This is not a listening test.
On the Windows verification host, temporary Edge profile removal reported EPERM
after browser shutdown. The test reports that cleanup warning explicitly; a
temporary test profile may remain. No permissions are changed to remove it.

Edge 159 headless loaded and decoded the real assets through Vite and started
music plus one effect with a running 48 kHz AudioContext. This used a CDP
user-activation-marked evaluation, not a human-operated listening session or
proof of autoplay/accessibility on every browser. Human speakers/headphones
listening, in-game mix, physical-device checks and #26 live cue verification
remain pending. No four-human audio playtest or deployment was performed.

## Role-hook integration follow-up

The #26 disable and removal requests are now connected without editing the
files owned by pending PRs #53/#54. Token and authorized TrapId are passed through
unchanged. ACK-only playback remains forbidden; existing authorized snapshot
confirmation, mute and lifecycle cancellation apply. Focused tests cover wrapper
routing and successful local annotation/first-path-tile notifications. Final
four-human audio listening, live same-revision privacy/mix and #53/#54 UI
verification remain pending. Earlier test counts above identify the prior baseline.

## Door unlock consumer integration (#59)

Unlock is deliberately silent: no new cue mapping was approved for this action.
The audio decorator clears pending confirmations before sending unlock so its
shared cooldown cannot falsely confirm a previous trap-disable sound. Trap
disable retains ACK-plus-authorized-snapshot confirmation. No ACK-only cue is
added. Same-revision human mix/privacy and visual integration checks remain open.
