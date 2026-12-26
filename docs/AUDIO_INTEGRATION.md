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
UI files owned by the then-pending PRs #53/#54 (both now merged). Token and authorized TrapId are passed through
unchanged. ACK-only playback remains forbidden; existing authorized snapshot
confirmation, mute and lifecycle cancellation apply. Focused tests cover wrapper
routing and successful local annotation/first-path-tile notifications. Final
four-human audio listening and live same-revision privacy/mix verification
remain pending. Earlier test counts above identify the prior baseline.

## Door unlock consumer integration (#59)

Unlock is deliberately silent: no new cue mapping was approved for this action.
The audio decorator clears pending confirmations before sending unlock so its
shared cooldown cannot falsely confirm a previous trap-disable sound. Trap
disable retains ACK-plus-authorized-snapshot confirmation. No ACK-only cue is
added. Same-revision human mix/privacy and visual integration checks remain open.

## Automated coverage review

Existing coverage is reused rather than duplicating gameplay or audio ownership.

| Area                                                         | Existing evidence                                                                       | Boundary                                                                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Activation, volume and mute                                  | `audio.test.ts`; labelled controls in `AudioControls.test.tsx`                          | Mocks do not establish physical-device autoplay or perceived loudness.               |
| Async loading, remount and duplicate playback                | `audio.test.ts` and mounted `tooling/audio-strictmode.test.js`                          | Browser fixture uses fake audio hardware/downloads; it is not listening.             |
| ACK/snapshot confirmation, stale Operator and unlock silence | `audio.test.ts`, `role-hooks.test.ts`                                                   | Volatile snapshots may legitimately drop a cue. ACK alone never confirms it.         |
| Role cue privacy and target confirmation                     | `privacy.test.ts`, `audio.test.ts`, local annotation tests in `dev/MazePreview.test.ts` | These are focused counterexamples, not an exhaustive live multiplayer privacy proof. |
| Lockdown, recovery, disconnect and results                   | `audio.test.ts` and mounted StrictMode fixture                                          | Both outcomes, loading races and real-device lifecycle still need live listening.    |

The preparation follow-up adds one missing case: mute cancellation while a local
request is still awaiting its ACK. Its late success plus a subsequent authorized
snapshot must stay silent; a fresh accepted-and-confirmed action is the positive
control and must still play. Runtime audio code is unchanged.

## Reported local check (2026-12-26)

The user reported passing audio/music playback and mute/volume controls during
the local multiplayer run described in
[Multiplayer verification](MULTIPLAYER_TESTING.md). The exact tested commit,
browser/OS, output devices and per-check observations were not recorded.

This high-level result does not verify speaker/headphone comparisons, loop
boundaries, detailed mix or voice intelligibility, role-specific audio privacy,
physical-mobile autoplay, screen-reader behavior or public deployment. The
detailed checklist below remains unchecked; do not infer those results from the
reported control and playback pass.

## Detailed manual verification checklist

Use one reviewed client/server revision with four independent players, one per
role. Start locally using [Developer Guide](DEVELOPER_GUIDE.md); do not deploy or
purchase anything for this checklist. Record commit SHA, date, tester, browser/OS,
physical device versus emulation, output device and PASS / FAIL / NOT TESTED for
each item. Set a comfortable initial volume and keep external voice chat audible.

- [ ] **Speakers/headphones and mix:** listen on both, through at least two music
      loop boundaries. Check clicks, distortion, clipping, excessive repetition
      and effects/voice intelligibility; use the existing assets unchanged.
- [ ] **Autoplay/mobile:** in a fresh browser session, confirm silence before
      Enable audio. Activate using an actual click/tap on desktop and a physical
      mobile browser; note unsupported or suspended audio. Emulation alone does
      not establish mobile autoplay behavior.
- [ ] **Mute/volume/accessibility:** operate the icon, panel, slider and mute with
      keyboard/touch. Check labels, focus, expanded state and Escape focus return.
      Verify zero/intermediate/full slider levels, immediate mute, preserved
      level after unmute and no replay of pre-mute effects.
- [ ] **Local cues:** check join once, Thief confirmed movement, Navigator pencil
      on successful guess/first path edit only, and Saboteur placement/door lock.
      Invalid requests, redraws and duplicate snapshots must not create sounds.
      Current initial menu choices are silent; form buttons use the switch cue.
- [ ] **Lockdown/recovery:** trigger a trap. All heist audio stops; Saboteur gets
      no lockdown hint. Recovery establishes a silent baseline without replay.
- [ ] **Operator selection:** compare effective disable with a still-valid
      original selection made stale by Thief movement before use. Both accepted
      uses consume cooldown; neither sound may disclose effectiveness. Expired
      rejected selections stay silent. Door unlock is intentionally silent.
- [ ] **Trap removal:** only the Saboteur's accepted removal of the requested ID,
      subsequently absent in its authorized snapshot, may confirm release audio.
      Unrelated trap disappearance and other players must not hear a removal cue.
- [ ] **Disconnect/loading:** disconnect or close the room while audio loads and
      during play. Old sounds stop; completing old loads or ACKs must not restart
      them. Rejoin/new matches must not inherit stale effects or duplicate music.
- [ ] **Both results:** play gift victory and timeout in separate matches,
      including timeout during lockdown. The correct result cue replaces gameplay
      once; cancellation/disconnect alone is not a victory cue.
- [ ] **Four-player privacy:** with fixed local volume, compare what each role
      hears during the cases above. Hidden traps, Thief movement and scan refresh
      must not produce unauthorized extra cues, positional variants or volume/
      tempo changes. Record a confirmed-cue positive control; a missed volatile
      confirmation may drop a cue and is not permission for ACK-only playback.

Retain failures and untested combinations in the report. Do not mark #27 complete
on automated tests alone; final #14/#20 checks and human listening remain separate
gates. The detailed checklist items above are not claimed as executed; the
user-reported control/playback result is narrower.
