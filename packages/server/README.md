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

Automatic expiry, Operator/Saboteur abilities, dynamic placement and door locking
remain #12. This server supports only the existing lobby/start events and movement.
It has no periodic deadline-result resolver; timeout is currently discovered by a
movement request or leave/disconnect. Shared DTOs and the authored map are unchanged.

Run the root typecheck/test/lint/format checks from README. Vitest uses actual
Socket.IO clients to exercise startup, private role payloads, rejected requests,
atomic failure/retry, movement/projections, lockdown/recovery and terminal ordering.
Tests inject a monotonic clock and optionally a cancellable snapshot scheduler;
the default scheduler is separately checked at 99/100/300 ms using fake intervals
while real Socket.IO networking remains active. Paired private fixtures verify
hidden-change noninterference with authorized positive controls. No test claims
complete abilities, automatic expiry, or browser/Phaser integration.
