# Server match initialization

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
the last departure deletes the room. This limited deadline resolution is included
for contract-correct leave/disconnect only. There is no automatic expiry, movement,
periodic snapshot, ability, or gift victory implementation yet (#11/#12).

Run the root typecheck/test/lint/format checks from README. Vitest uses actual
Socket.IO clients to exercise startup, private role payloads, rejected requests,
atomic failure/retry and departure ordering; pure map tests cover initialization
and route safety. These tests do not claim live gameplay or browser integration.
