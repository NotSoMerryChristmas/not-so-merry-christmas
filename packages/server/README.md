# Server match lifecycle and movement

Run from the repository root with Node 24 and the pinned pnpm:
`npx --yes pnpm@10.34.10 --filter @nsmc/server dev`.
The development launcher bundles server/shared code with the existing Vite tool,
then listens on loopback port 3001 (override with `PORT`). Restart after edits.

`src/maze.ts` contains the authored 21x21 wall-heavy map: `#` is a wall,
`.` a floor, `D` an initially open door, and `G` the single floor gift.
Coordinates are zero-based, x right/y down. Door IDs derive from their unique
coordinates. Edit the rows directly; dimensions, border, symbols, gift and
connectivity are validated before a match starts. The asset and canonical state
stay server-only; only Navigator/Saboteur receive an allowlisted map projection.

`src/match.ts` enumerates valid floor spawns, reserving the N/E/S/W-tiebroken
shortest route and the complete spawn 3x3 from initial traps. It selects a spawn
uniformly and distinct trap cells without replacement, then verifies a safe route.
Balancing defaults come from shared `DEFAULT_BALANCE`; server-only factory options
support test maps/configuration/random selection, never wire overrides.

Only a lobby host with four members may start. Roles, map, spawn, traps and all
initial role snapshots are prepared before committing the playing phase.
Initialization failure leaves the lobby unchanged and returns generic INTERNAL_ERROR.
The ACK precedes each member's private initial match state; no roles enter lobby
payloads. Start time/deadline use the server's monotonic clock.

Before the deadline, a playing departure cancels the entire room. A departure at
or after the deadline first commits one timeout result, then performs finished
departure: survivors retain results, voluntary leaver receives room:closed, and
the last departure deletes the room. Movement uses the same idempotent terminal
transition: expiry is resolved before role/action checks, and gift arrival before
the deadline ends the match immediately. ACKs precede terminal events; no playing
snapshot follows a result.

`thief:move` strictly validates one cardinal direction and the connection-owned
role, phase, lockdown, movement cooldown, bounds, walls and locked doors. Rejections
do not consume gameplay cooldown or mutate position. Clients cannot submit position,
role, membership or timing claims. Cooldowns and door/trap durations are monotonic
server timestamps, projected as nonnegative rounded-up remaining milliseconds.

Entering an active trap consumes it and starts the confirmed non-stacking 10-second
heist lockdown. All heist snapshots become only the locked envelope, without timer,
world or cooldown fields; Saboteur remains active. Movement is blocked until expiry.
At the next fixed snapshot after expiry, a fresh authorized view replaces the locked
one. Disabled traps do not trigger or get consumed until active again.

Each playing room sends recipient-specific allowlisted snapshots every 100 ms,
including unchanged static views; hidden changes never schedule extra notifications.
The exceptions are initial state and immediate trap-lockdown transitions. Snapshot
timers stop on result, cancellation, last departure and server shutdown. Timer
callbacks are tied to their originating match. No canonical object is serialized.

`operator:disable` selects exactly one original trap using its direction and
opaque scan token. A valid stale selection has no effect but consumes the shared
10-second Operator cooldown; empty/expired selections reject without cooldown.
The effect lasts 5 seconds. `operator:unlock-door` shares that cooldown and token
lifetime, with a separate captured door target/version. Lockdown blocks both
Operator actions while Saboteur remains active.

`saboteur:place-trap` accepts only an empty floor excluding the Thief, gift, doors
and existing traps. Disabled traps count toward capacity. `saboteur:lock-door`
rejects unknown, already locked or occupied doors. Placement and locking must leave
a route to the gift treating every trap (even disabled) and permanently locked door
as blocked. Defaults remain shared: placement cooldown 10 seconds, relock protection
5 seconds and lock cooldown 15 seconds. Failed actions consume no gameplay cooldown.
Doors remain locked until a token-bound Operator unlock succeeds; opening
adds a five-second per-door relock protection. All ordinary updates arrive on the fixed snapshot cadence; ability
ACKs contain no affected counts, targets, IDs or extra information.

A cancellable one-shot timer resolves the monotonic deadline even with idle clients.
Early timer delivery re-arms for the remaining duration; long delays are capped to
Node's timer limit and rechecked. Snapshots also resolve an expired deadline before
emitting state. All gameplay requests and leave/disconnect retain their deadline
checks, sharing the existing idempotent result transition. Both timers are cancelled
on terminal result, cancellation and shutdown; stale callbacks check match identity.
Shared DTOs, defaults and the authored map remain unchanged.

Run the root typecheck/test/lint/format checks from README. Vitest uses actual
Socket.IO clients to exercise startup, private role payloads, rejected requests,
atomic failure/retry, movement/projections, lockdown/recovery and terminal ordering.
Tests inject a monotonic clock and optionally a cancellable snapshot scheduler;
the default scheduler is separately checked at 99/100/300 ms using fake intervals
while real Socket.IO networking remains active. Paired private fixtures verify
hidden-change noninterference with authorized positive controls. No test claims
browser/Phaser integration. Focused ability tests cover Operator-solvable routes and impossible-route refusal, cooldown
and duration boundaries, Operator refresh/empty use, lockdown, and strict ACKs.
The deadline scheduler is injectable for deterministic callback/race/lifecycle
tests while the default timeout registration is checked with real Socket.IO clients.

### Outbound backpressure policy

Only periodic recipient-specific snapshots are replaceable: when a transport is
not writable, discard that tick rather than queueing stale views. Scan issuance
still follows the regular cadence. Initial snapshots, immediate lockdown views,
ACKs and terminal events remain reliable and ordered while connected.

A connection is closed when its pending batch reaches 64 Engine.IO packets or
256 KiB (with at most the final bounded packet crossing the byte threshold).
A one-second checker also disconnects a transport blocked for five seconds
(after first observation; at most about six seconds total). Disconnect cancels
active rooms under existing rules; delivery after forced disconnection is not
guaranteed. These bounds cover application/Engine.IO buffering, not OS socket
buffers. Healthy clients are unaffected. Production Origin checks use Engine.IO
middleware for initial, polling and existing-session upgrade requests.

Permanent door migration: see [Contracts](../../docs/CONTRACTS.md#permanent-door-lock-and-directional-unlock-59).
Operator unlock and trap disable share the 10-second cooldown. Door IDs/versions
stay private to the server/cache or authorized Saboteur view, never the Operator.
