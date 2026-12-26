# Midnight Dispatch · Four-player audio preparation (#27)

The existing eleven WAVs are integrated into the four-player client through
`audio/playback.ts`, `audio/session.ts` and the labelled Sound settings panel.
Role controls and local Navigator annotations are connected. No new audio is
required. Human listening and same-revision four-player mix/privacy verification
remain pending; integration is not evidence that those checks passed.
See [audio integration and manual checklist](../../docs/AUDIO_INTEGRATION.md).

## Source and permissions

Every WAV listed below shares the following provenance and usage terms.

- Source and authorship — original composition, arrangement, instrument design
  and effects written by OpenAI Codex for Not So Merry Christmas in
  [render.ts](render.ts). The script contains the score and all synthesis code.
  No external recordings, samples, soundfonts, generated service clips or
  third-party scores were used.
- License status — first-party project material for use in this game. No
  third-party license applies and no external attribution is required. No
  public redistribution license is declared here. Retain this provenance
  record when moving the files.
- Format — mono PCM WAV, 24 kHz, signed 16-bit. No paid services or credits.
  Run `node assets/audio/render.ts` with Node 24 from the repository root
  to overwrite the 11 renders from source. Preserve any hand edits first.

The 16-bar loop uses a plucked bass, muted offbeat chords, music-box bells
and sleigh percussion at 96 BPM. Loop the full 960,000 samples without
silence or crossfade. Start with the music quieter than the effects and
leave headroom for overlapping voices and external voice chat.

## Cue map and current integration

Each row identifies the only intended recipient and trigger. Use the current
authorized client view and accepted local interactions. Never derive audio
from a private map, another role's payload or an animation completing.

| Asset                                          | Seconds | Recipient and trigger                                                                                                                                                                                                   |
| ---------------------------------------------- | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [midnight-dispatch.wav](midnight-dispatch.wav) |      40 | One non-positional loop per client after audio opt-in, during the menu, lobby or an active authorized role. Keep arrangement and tempo independent of the match.                                                        |
| [switch.wav](switch.wav)                       |    0.14 | Current hook: local menu form-button activation once. Initial Host/Join/How to Play choices do not play this cue. Skip mute, hover, disabled controls and automatic focus.                                              |
| [room-joined.wav](room-joined.wav)             |    0.86 | Joining member only, once on their own new `room:joined`. No repeat on `lobby:state`.                                                                                                                                   |
| [boot.wav](boot.wav)                           |    0.24 | Thief only, once when the active local view shows a new movement cooldown after an accepted move. No direction, terrain, door or trap variant.                                                                          |
| [pencil.wav](pencil.wav)                       |    0.17 | Navigator only, once per successful manual guess placement or first valid tile of a drawing gesture. No sound for automatic redraw or subsequent path points.                                                           |
| [relay.wav](relay.wav)                         |    0.28 | Operator only, once on a new ability cooldown for their accepted disable. Identical for an effective disable and an accepted stale selection. Never announce detection, count, direction, scan-token refresh or effect. |
| [spring-set.wav](spring-set.wav)               |    0.32 | Saboteur only, once for an accepted local `saboteur:place-trap` confirmed by the placement cooldown in an active snapshot.                                                                                              |
| [spring-release.wav](spring-release.wav)       |    0.34 | Saboteur only, once after an accepted local `saboteur:remove-trap` and a subsequent active snapshot without that requested ID. Silent for unrelated trap disappearance or consumption.                                  |
| [bolt.wav](bolt.wav)                           |    0.40 | Saboteur only, once for their accepted `saboteur:lock-door` when the requested door is shown locked. No automatic unlock cue.                                                                                           |
| [gift-secured.wav](gift-secured.wav)           |    2.52 | All recipients of the current match's `match:finished` with heist / gift_reached, once on entering the result screen.                                                                                                   |
| [clock-out.wav](clock-out.wav)                 |    2.52 | All recipients of the current match's `match:finished` with saboteur / time_expired, once on entering the result screen.                                                                                                |

## Integration invariants

- For accepted `thief:move`, `operator:disable` and `saboteur:place-trap`,
  check the matching active `match:state` view's `moveCooldownMs`,
  `abilityCooldownMs` and `trapPlacementCooldownMs`, respectively. If a
  lock or finish replaces that view first, discard the action sound.
  Navigator drawing and guesses stay local and need no server event.
- Keep playback in one client owner. No Socket.IO listeners in Phaser and no
  new wire events. Match each accepted action to its request and current
  membership, match and role. An ACK alone must never play an effect.
  Drop pending cues if confirmation is absent or ambiguous. Never play
  retrospectively when a buffer finishes loading.
- First snapshots, recovery and remount establish a silent baseline. Ignore
  duplicate snapshots and decreasing cooldowns. Never infer a trap from an
  update's arrival time. No positional panning, distance attenuation,
  trap-trigger alarm, lockdown sting, proximity hint or hidden-state ducking.
- On locked view, role or match change, disconnect, room closure, result,
  unmount or world clear, stop old sources, cancel queued work, invalidate
  asynchronous completions and discard pending actions and previous values.
  A locked heist client stays silent. Saboteur gets no cue for that lock.
  Operator has no Phaser world. Use only its active React projection for
  its own cue. Clear the previous world before starting any new role.
- A result replaces all gameplay audio. Play only the matching result cue
  once, even if the previous view was locked. Room closure or disconnect
  alone is silent. Never treat cancellation as a win.
- Provide a labelled keyboard-operable volume slider and mute toggle with
  visible focus and accessible state. Start or resume audio only from an
  explicit gesture. Handle rejected playback quietly. Mute stops audible
  output immediately, preserves the previous volume and drops pending cues.
  Unmuting never replays stale sounds. Visual feedback must stand alone.
- Compare clients with identical authorized histories and different hidden
  states. Their cue choices, timing and levels must match. Include a stale
  Operator selection, a gift arrival immediately followed by finish, a locked
  timeout, disconnect during loading and repeated React StrictMode mounts.

## Historical asset-preparation checks

The assistant auditioned all 10 effects and the 40-second track in sections,
including a continuous last-five / first-five second join. The bass and bells
continued across the seam without an obvious click. The two result sounds
rise and fall respectively. This was an isolated asset review.

All 11 WAV headers and frame counts were checked. No samples clipped. Music
peaked at -5.68 dBFS and individual effects at -4.15 dBFS. All effects start
and end at zero. The loop's first and last samples match. A second render
produced identical SHA-256 file hashes on the preparation machine.

These historical preparation notes are not a new listening result. The remaining
human checks and result-recording format are in the
[manual verification checklist](../../docs/AUDIO_INTEGRATION.md#manual-verification-checklist-not-yet-performed).
Do not regenerate or overwrite the approved WAVs during verification. Operator
unlock is intentionally silent under the current approved cue mapping.
