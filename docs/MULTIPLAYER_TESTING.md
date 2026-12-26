# Multiplayer verification — backend phase of #14

This phase uses real development-only Socket.IO clients against the local server.
It does not complete issue #14 or its React/Phaser acceptance gates. Native issue
dependencies remain unchanged, including the remaining manual accessibility
verification tracked by #26.

## Running the checks

Use Node.js 24 and pnpm 10.34.10 from the repository root after the normal
`pnpm install --frozen-lockfile` setup. No separate service, credentials, bot
endpoint or paid infrastructure is needed.

```sh
pnpm exec vitest run packages/server/src/security.integration.test.ts packages/server/src/movement.integration.test.ts
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
pnpm build
```

Tests start ephemeral loopback servers and close their own clients/servers.
`src/testing/bots.ts` and `wire.ts` in the server package are test-only helpers;
production entry points do not import them. These are not autonomous production
players, a supported public bot API or a substitute for four human playtesters.

## Coverage and reuse

| Area                                                                 | Automated evidence                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Four-player create/join/start, unique roles and separate rooms       | `security.integration.test.ts` records all bot events and ACKs; existing `lobby.test.ts` retains capacity, host transfer and initialization failure cases                                                                                                                   |
| Exact active/locked envelopes, role/view correlation and nested DTOs | Independent strict Zod test oracle in `testing/wire.ts`; all events in the existing movement integration suite pass through it                                                                                                                                              |
| ACKs, errors, unknown events and excess arguments                    | Bot transcript allowlists plus existing lobby/movement protocol tests; test-only negative fixtures inject extra secrets and invalid event arity                                                                                                                             |
| Hidden-state non-interference                                        | Complete wire payload comparisons for every role at equal clock values with coupled Operator nonce randomness; authorized positive controls must change output                                                                                                              |
| Invalid/forged/cross-room actions and throttling                     | Two live rooms in the harness; strict nested payload, foreign trap ID, forged membership, ignored ACK-less/unknown packets and 20-request window; existing protocol tests retain monotonic request-ID/precedence coverage                                                   |
| Current #35 mechanics                                                | Existing `operator-scans.test.ts`, `abilities.test.ts` and `movement.integration.test.ts`: direction/TTL 4999–5000, 51-entry bound, empty scans/cadence, foreign/replayed tokens, stale no-effect success, no retargeting, removal/capacity/no-refund and 10/15 initializer |
| Lockdown, recovery, both victories and cleanup                       | Reuse existing real-client movement integration scenarios and now recursively audit their delivered state/terminal/closure events; no duplicate gameplay implementation                                                                                                     |
| Production trust boundary                                            | Existing `production.test.ts` retains Origin, transport limits, backpressure, lifecycle and HTTP tests                                                                                                                                                                      |
| Client bundle boundary                                               | `tooling/client-bundle.test.js` builds the actual production client entry/config in memory, inspects the output module graph and emitted assets; negative controls inject server paths and private map rows                                                                 |

The test oracle is deliberately separate from production validation/projection
code. Successful real payloads are positive controls; extra fields, mismatched
role views and synthetic private bundle data must be rejected. Adding a public
contract field requires a reviewed change to this explicit oracle.

Clock/scheduler injection uses existing server hooks. Network delivery is ordered
with ACK barriers, not arbitrary sleeps; barriers are real requests and count
against the existing rate limit. Snapshot ticks are manually driven in the new
harness. Equal-time paired-state ticks are counterfactual comparisons, not claims
about real-world network timing. Nonce coupling is confined to tests; production
randomness and server behavior are unchanged.

The bundle audit detects server/test module imports and literal authored map rows.
It is a regression guard, not proof against arbitrary encoding or deliberate
obfuscation of private data. Static package-boundary lint tests remain in force.

## User-reported local multiplayer run (2026-12-26)

The user reported running the current-main game on two physical computers
connected by Ethernet on the same LAN. Two human participants operated four
independent browser sessions.

The reported test target was current `main`. The exact commit SHA checked out in
the four sessions, browser/OS versions and captured network payloads were not
provided. The repository's `origin/main` was verified as
`6987c550f2b8b402861b97d49bbc22c83aff20f3` while recording this report; this
does not independently prove that every test session used that exact revision.

| Reported result | Scenario                                                                |
| --------------- | ----------------------------------------------------------------------- |
| PASS            | Create a room and start a match with four sessions                      |
| PASS            | Thief movement and visibility boundary                                  |
| PASS            | Navigator Guess/Path tools and keyboard controls                        |
| PASS            | Saboteur trap placement and removal                                     |
| PASS            | Door locking and Operator unlock                                        |
| PASS            | Operator trap disable                                                   |
| PASS            | 10-second lockdown and recovery                                         |
| PASS            | Gift pickup victory and timeout Saboteur victory                        |
| PASS            | Audio/music playback and mute/volume controls                           |
| PASS            | Disconnect and create a new room                                        |
| PASS            | No hidden information was observed between roles in player-facing views |

These are user-reported observations, not independently witnessed checks.
The information-leakage result describes what was observable in the sessions;
raw event/ACK payload capture and inspection were not reported. The automated
Phase A tests above remain the evidence for payload allowlists and counterfactual
hidden-state checks.

This was two human participants, not four human players. The exact browser/OS,
output devices and tested SHA were not recorded. Physical mobile, screen-reader,
detailed audio mix/privacy and public deployment checks were not performed or
reported. Do not mark those criteria complete based on this run.

## Remaining final integration gate

The reported run does not satisfy the four-human acceptance criterion or verify
that all four sessions used the same recorded revision. Before treating #14 as
complete, conduct the four-human test and record its tested SHA. The report did
not include raw payload capture, Operator token/expiry boundary cases or
Navigator annotation behavior across every lifecycle transition.

Inspect browser frames and UI/Phaser state across local visibility changes,
lockdown/recovery, both outcomes and disconnect. Verify that UI controls do not
expose unauthorized IDs, map data, live Navigator door states or stale views.
Mobile touch, screen-reader checks, detailed audio mix/privacy and public
deployment remain outside the reported run. The backend harness did not perform
these manual checks. Do not mark #14 complete on the available evidence alone.
