# Multiplayer verification — backend phase of #14

This phase uses real development-only Socket.IO clients against the local server.
It does not complete issue #14 or its React/Phaser acceptance gates. Native issue
dependencies remain unchanged, including pending #26 consumer work.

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

| Area                                                                 | Automated evidence                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Four-player create/join/start, unique roles and separate rooms       | `security.integration.test.ts` records all bot events and ACKs; existing `lobby.test.ts` retains capacity, host transfer and initialization failure cases                                                                                                                  |
| Exact active/locked envelopes, role/view correlation and nested DTOs | Independent strict Zod test oracle in `testing/wire.ts`; all events in the existing movement integration suite pass through it                                                                                                                                             |
| ACKs, errors, unknown events and excess arguments                    | Bot transcript allowlists plus existing lobby/movement protocol tests; test-only negative fixtures inject extra secrets and invalid event arity                                                                                                                            |
| Hidden-state non-interference                                        | Complete wire payload comparisons for every role at equal clock values with coupled Operator nonce randomness; authorized positive controls must change output                                                                                                             |
| Invalid/forged/cross-room actions and throttling                     | Two live rooms in the harness; strict nested payload, foreign trap ID, forged membership, ignored ACK-less/unknown packets and 20-request window; existing protocol tests retain monotonic request-ID/precedence coverage                                                  |
| Current #35 mechanics                                                | Existing `operator-scans.test.ts`, `abilities.test.ts` and `movement.integration.test.ts`: direction/TTL 4999–5000, 51-entry bound, empty scans/cadence, foreign/replayed tokens, stale no-effect success, no retargeting, removal/capacity/no-refund and 6/10 initializer |
| Lockdown, recovery, both victories and cleanup                       | Reuse existing real-client movement integration scenarios and now recursively audit their delivered state/terminal/closure events; no duplicate gameplay implementation                                                                                                    |
| Production trust boundary                                            | Existing `production.test.ts` retains Origin, transport limits, backpressure, lifecycle and HTTP tests                                                                                                                                                                     |
| Client bundle boundary                                               | `tooling/client-bundle.test.js` builds the actual production client entry/config in memory, inspects the output module graph and emitted assets; negative controls inject server paths and private map rows                                                                |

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

## Remaining final integration gate

After #26 lands, use the same reviewed client/server revision and four independent
browser sessions, then four human players. Verify actual Operator direction
selection retains its original token and expiry, removal controls preserve
placement cooldown/capacity, and local Navigator annotations survive ordinary
snapshots but clear on lockdown, role/match changes, closure, disconnect and finish.

Inspect browser frames and UI/Phaser state across local visibility changes,
lockdown/recovery, both outcomes and disconnect. Verify that UI controls do not
expose unauthorized IDs, map data, live Navigator door states or stale views.
Include mobile touch, desktop controls and real-device checks as available.
These checks, final client integration and human playtesting have not been
performed by the backend harness. Do not mark #14 complete on this evidence alone.
