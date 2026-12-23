# Multiplayer Contract Foundation

Status: Contract structure established; final schemas and protocol names are TBD.
No executable types, final payloads, or final event names are defined here.
Use [GDD.md](GDD.md) for gameplay, [MVP.md](MVP.md) for scope, and
[ARCHITECTURE.md](ARCHITECTURE.md) for authority and boundaries.

## Contract-first process

Before dependent implementation, record each contract's purpose, direction,
producer/consumers, identity and authorization, state preconditions, runtime
validation, permitted information, success/failure effects, and verification.
Define exact types, event names, payloads, ordering, compatibility, and
resynchronization only after the corresponding decisions are made.

Shared TypeScript contracts belong in the `packages/shared` boundary.
Server-private canonical state is not a wire contract. Runtime validation
strategy remains TBD; TypeScript alone does not validate untrusted input.

Changes affecting multiple components must be reviewed by affected component
owners before dependent implementation begins. Confirm reviewers while ownership
is provisional. Identify every producer/consumer, assess compatibility and tests,
and document coordinated migration needs. Versioning/migration policy is TBD;
do not silently break consumers.

## Contract areas

These are conceptual areas, not final event names or payload schemas.

| Area | Established boundary | Required decisions |
| --- | --- | --- |
| Room lifecycle | Server handles room creation and room-code joining for v0.1 | Code format/lifetime, states, capacity enforcement, host/start authority, leave/close rules, and failures: TBD |
| Player and role assignment | Server-controlled identity/membership and random roles; four-player set in v0.1, Watcher only in v0.2 | Session model, identifiers, assignment timing, readiness/start rules, and notifications: TBD |
| Match lifecycle | Server owns match state, time, lockdown, and result | Exact states/transitions, start preconditions, notifications, late joins, replay/rematch behavior: TBD |
| Client-to-server requests | Clients request actions, never authoritative state changes; validate sender, membership, and role | Names, payloads, input bounds, correlation, acknowledgments, ordering, duplicate/replay behavior: TBD |
| Server-to-client events | Send authorized projections and lifecycle/action feedback only | Names, snapshots/deltas, sequencing, delivery assumptions, synchronization, schema versions: TBD |
| Role-specific projections | Server constructs recipient-specific views under the table below | Exact schemas, update/removal representation, and state-dependent restrictions: TBD |
| Movement validation | Server checks role, match state, lockdown, cooldown, map bounds, cardinal one-tile movement, and traversability | Direction representation, door interaction, queued actions, rejection feedback, cooldown accounting on rejection: TBD |
| Abilities and cooldowns | Server validates eligibility, targeting, cooldowns, and GDD restrictions | Ability contracts, ranges, targets, durations, values, and time representation: TBD |
| Lockdown | Trap trigger or guard capture causes 10-second heist-team lockdown; timer continues; Saboteur unaffected | Notifications, restricted projections, overlapping triggers, recovery/resynchronization, unavoidable-loop prevention: TBD |
| Victory | Immediate heist win at gift; expiry before arrival gives Saboteur win; no extraction | Result representation and ordering of simultaneous arrival/expiry: TBD |
| Errors | Reject malformed/unauthorized actions without unauthorized mutation or hidden information disclosure | Categories/codes, safe messages, retryability, correlation, abuse response: TBD |
| Disconnection/reconnection | Reconnection cannot bypass identity, membership, role, or visibility boundaries | Rejoin authentication, grace period, slot/role retention, match/timer behavior, abandonment, recovery snapshots: TBD |

## Role-specific state projections

Explicit server-built projections are required. Never broadcast canonical state
and hide fields in the client. This table defines boundaries, not payload fields.

| Recipient | Authorized information | Restrictions |
| --- | --- | --- |
| Thief | Immediate 3x3 neighborhood: walls and walkable tiles | No traps, global map, coordinates, or retained visibility after leaving local area |
| Navigator | Complete maze and golden gift location | No traps or automatic initial/current Thief location |
| Operator | Nearby trap detection and directional information | No complete maze; exact range/feedback TBD |
| Saboteur | Complete maze, traps, real-time Thief location | Ability constraints remain server-enforced |
| Watcher (v0.2 only) | Alerts about guards near Thief | No cameras/additional abilities; exact feedback TBD |

Other role-visible fields are TBD, not implicitly authorized. Apply boundaries to
snapshots, deltas, errors, action feedback, client-accessible logs, and reconnect
responses. During lockdown all heist members lose controls and information
screens; precise restricted payload policy is TBD. Background updates must not
circumvent information restrictions.

## Gameplay constraints

- Thief moves cardinally one tile per action in real time. Proposed one-second movement cooldown and initial 10-minute match duration are provisional.
- Navigator localizes through communication, not automatic tracking.
- Operator temporarily disables traps with a cooldown; details TBD.
- Saboteur manipulates traps and temporarily locks doors with cooldowns. No placement on the Thief's occupied tile or permanent blocking of all routes.
- Watcher/guards are five-player-only. Distraction is temporary and guards return to patrol. No duties transfer to four-player roles.
- Unavoidable repeated penalties must be prevented; prevention mechanism TBD.

## Verification expectations

For implemented contracts verify valid requests, malformed/missing/boundary
values, wrong identity/room/role, wrong phase, cooldown/lockdown violations, and
absence of unauthorized information in successes and failures. Rejection must
not mutate authoritative state incorrectly. Check affected producers/consumers
and reconnect behavior when defined. See [README.md](../README.md) for the current
tooling check commands; gameplay and protocol tests do not exist yet.
