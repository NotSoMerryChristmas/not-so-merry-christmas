# Hackathon Submission and Demo Plan

Phase A of #40: proposed preparation only. This is not a claim of submission,
deployment, release readiness or completion of #26, #27, #14, #20, #21 or #28.
Use [GDD](GDD.md), [Contracts](CONTRACTS.md), [Deployment](DEPLOYMENT.md) and
[Multiplayer Testing](MULTIPLAYER_TESTING.md) as the existing authorities.

## Proposed five-minute presentation

Speaking assignments below are proposed for team rehearsal, not new issue
assignments. Random gameplay roles remain random and are independent of speakers.

| Time      | Lead                                                     | Content                                                                                                                                             |
| --------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:35 | Emir                                                     | Pitch: three players communicate to steal the gift while a fourth delays them. Explain immediate gift victory and timeout victory                   |
| 0:35–1:15 | Sena                                                     | Explain four role screens, information asymmetry, current controls and external voice. Identify unresolved UI limitations                           |
| 1:15–1:45 | Alp                                                      | Show top-down factory presentation, 3×3 Thief visibility, neutral Navigator gates and authorized overlays; credit actual asset sources              |
| 1:45–3:45 | All four players; Sena narrates UI, Alp map presentation | Run the rehearsed sequence below. Do not promise a full 5-minute match inside this segment                                                          |
| 3:45–4:30 | Emir                                                     | Explain server authority, shared contracts and role-specific projections. Summarize actual revision-specific validation and remaining limits        |
| 4:30–5:00 | Sena, with team                                          | Close with current status and next steps. Give the verified URL only if #21/#28 evidence supports it; otherwise say deployment/readiness is pending |

Emir coordinates the demo revision, local/server startup and deployment evidence.
Sena coordinates UI rehearsal and screen/recording layout. Alp checks Phaser
rendering, readability, reduced-motion behavior and art attribution. The team
selects a fourth participant and confirms availability before rehearsal.

## Four-player live sequence

1. Use one reviewed client/server revision. Start local services using
   [README](../README.md) or the separately authorized deployment after #21.
   Check browser windows, voice, controls and the recording beforehand.
2. Have one player create a room and three join by code. Show the four-player
   lobby and host start. There is no spectator or manual role-assignment system.
3. Each player reads their randomly assigned role. The Thief describes local
   walls; Navigator guides using the static map; Operator reports authorized
   scanner directions; Saboteur places a legal trap or locks a suitable door.
4. Show accepted cardinal moves, cooldown feedback and role-specific views.
   Do not let the Thief consult another role's screen or the projected full map.
   An audience overview is presentation material, not a spectator mode.
5. Once #26 is integrated and validated, include original-token directional
   disable, trap removal without cooldown refund and Navigator local annotations.
   Until then, identify these as implemented backend features with pending UI;
   do not use console commands as if they were production controls.
6. Rehearse a legal trap encounter to show consumed trap, ten-second lockdown,
   continuing match clock, active Saboteur and fresh heist recovery. A natural
   encounter depends on spawn/route; if it does not occur within the slot, use
   a labelled recorded excerpt rather than changing map or timer rules.
7. Show a live gift result only if reached normally within the allotted segment.
   Otherwise show a labelled recording of a completed match. Explain the timeout
   outcome; a full timeout takes the normal match duration, not the demo slot.
8. Rehearse disconnect cancellation separately: it is not a victory and ends the
   playing room. Prepare a fresh room afterward; there is no reconnect recovery.

### Fourth-player requirement

Three developers cannot demonstrate four independently controlled human roles
alone. Confirm a fourth volunteer (identity/availability TBD), one client/device
per player, voice access and a backup participant. Do not substitute development
bots for human playtesting or represent four tabs operated by one person as
four-player human validation.

## Backup recording checklist

- [ ] Wait for an integrated playable revision and relevant #26/#27 changes;
      do not label an incomplete rehearsal as final release footage.
- [ ] Record revision, date, environment, participant/role coverage and whether
      footage is local or deployed. Obtain participant consent and hide personal
      notifications, credentials and unrelated browser content.
- [ ] Capture create/join/start, each role's authorized view, legal movement,
      abilities, lockdown/recovery, gift result and disconnect cleanup. Record
      normal timeout separately if a second full match is required.
- [ ] Keep players restricted to their own information while recording an
      audience-friendly overview. Footage does not replace payload inspection.
- [ ] Include audio only after #27 integration and permission/provenance review;
      test mute/volume and avoid hidden-information cues. Voice narration can
      explain a silent build accurately.
- [ ] Label edits, separate matches and accelerated/excerpted waiting periods.
      Keep an unedited source recording; do not fabricate a continuous victory.
- [ ] Prepare a short fallback excerpt and test local offline playback on the
      presentation machine. Confirm the allowed submission format/length first.
- [ ] Verify final claims against #28 evidence; store/share/upload only when
      separately authorized. No recording or publication occurred in Phase A.

## Deployment and submission checklist

The #40 issue states a **Saturday 23:59 submission deadline** and a **Sunday
presentation**. Confirm calendar dates, timezone and organizer instructions;
this plan does not infer them. Submission portal, required fields, file formats,
video length, repository-access rules and judging criteria remain **TBD** until
verified with the organizer. Do not invent requirements or make the repository public.

- [ ] Complete #26 UI integration/polish and #27 audio integration with their
      required checks. Prepared assets/backend support alone do not complete them.
- [ ] Finish #14 same-revision client information-boundary verification and #20
      four-human integrated playtests/blocking fixes. Reuse backend test evidence
      while retaining existing limitations and dependencies.
- [ ] After #20, carry out #21 only with deployment authorization. Follow the
      runbook, exact allowed origins, HTTPS/WebSocket routing, free-tier checks
      and required four-player smoke tests; record revision and actual live URL.
      No paid plan, service or expenditure is authorized by this plan.
- [ ] Complete #28 after its existing #21/#25/#26/#27 blockers: deployed smoke,
      four-player balancing/regression/privacy assessment and readiness decision.
      This plan preserves all native dependencies and release gates.
- [ ] Recheck README, controls, credits and known limitations against that final
      revision; verify generated-art resemblance and asset-use terms before sharing.
- [ ] Fill only verified organizer requirements. Add the live URL only after
      validating it; no URL is invented here. Keep secrets out of screenshots/forms.
- [ ] Confirm the fourth player, rehearse within five minutes and test backup
      playback. Preserve labels for local/deployed and current/recorded footage.
- [ ] Obtain authorization for actual submission/upload/publication, submit
      through the verified channel and retain the receipt/status for #40 closure.
      Preparation alone does not satisfy its final acceptance criteria.
