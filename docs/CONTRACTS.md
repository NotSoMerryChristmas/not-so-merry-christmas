# Four-player MVP Contracts

Status: implemented four-player server/shared wire baseline, including the #35
migration specified in #34. Phaser Navigator tools run in the development preview.
Live React role controls, including token-bound door unlock, are connected;
final same-revision visual/human integration verification remains pending.
[GDD](GDD.md) and [Visual Design](VISUAL_DESIGN.md) distinguish remaining targets.

## Permanent door lock and directional unlock (#59)

This migration supersedes every earlier temporary-door-duration description below.
Deploy shared/server/client compatibility changes together; close existing rooms
and refresh old clients. No rolling protocol negotiation or legacy DTO fallback.

- Saboteur locks persist until Operator unlock. The 15000 ms Saboteur lock
  cooldown remains. Thief cannot unlock. Locking an occupied/already locked door
  or a protected door is rejected without gameplay cooldown mutation.
- New event: operator:unlock-door takes exactly {requestId, direction, scanToken},
  with the same strict UUID/direction validation and ACK rules as operator:disable.
  No door IDs, coordinates, distance or effect counts are returned to Operator.
- OperatorView adds required lockedDoorDirections in N,NE,E,SE,S,SW,W,NW order,
  distinct from trapDirections. Both use the existing Chebyshev range (default 1),
  excluding center, and one independent opaque UUID per 100 ms projection.
- The same connection/membership/match-scoped 5000 ms scan token binds separate
  trap and door target maps. Door ties use nearest Chebyshev, then Manhattan,
  then y/x, exactly as trap targets. Door lock versions remain server-private.
  Cache TTL/count (51) and lifecycle cleanup remain unchanged.
- A scan may be consumed once across either action. A missing/expired/foreign
  token or direction absent from the requested target type gives ACTION_REJECTED
  and no ability cooldown. A valid selection consumes the common Operator
  10000 ms cooldown and returns the same success ACK even when stale.
- Unlock affects only the original door and original lock version if Thief has
  not moved and the door is still locked in the original range/direction. Never
  retarget a replacement lock, a different nearby door or a trap.
- Successful effective unlock starts 5000 ms per-door relock protection; equality
  permits locking, subject to Saboteur cooldown and all existing validations.
  Stale no-effect success adds no protection and discloses no reason/effect.
- DoorState replaces lockedRemainingMs with required locked:boolean and
  relockProtectedRemainingMs:nonnegative integer, sent only to Saboteur.
  DEFAULT_BALANCE.doorRelockProtectionMs replaces doorLockDurationMs (5000).
  No Infinity or fabricated duration appears on the wire.
- Navigator map/doors stay static; Thief gets local blocked/walkable
  cells with optional visible wall decor (#73). Locked heist projections contain no scanner/token/timer/world data.
  Deadline/role/lockdown checks precede target lookup, and timeout/result ordering
  is unchanged. Live safe-route validation allows sequential Operator-solvable
  obstacles on the last route (see Map, coordinates, spawning and initial traps below); an unlock only
  removes an obstacle. No automatic opening timer.
- Existing renderer, Saboteur lock state/button and audio lock-confirmation
  consumers use boolean lock state. Operator client transport/store now dispatch unlock, and the radar separates trap
  and locked-door targets. Selection retains kind, original scanToken, receivedAt
  and expiresAt across snapshots. Shared cooldown/in-flight gating applies to
  either action. Missing/expired selections are never auto-refreshed. Unlock is
  intentionally silent and cancels pending disable audio attribution; ACK alone
  cannot trigger a cue. Same-revision human multiplayer, audio and accessibility verification remain gates.

## Approved target versus current baseline

| Area            | Implemented baseline retained here                                | Approved target / follow-up                                                          |
| --------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Operator        | Direction plus opaque scanToken, 5s TTL, 51-entry private cache   | Token-bound trap/door selection and expiry UI connected; human verification pending  |
| Trap counts     | 10 initial / 15 maximum defaults                                  | Initial playtesting values, subject to balancing                                     |
| Trap removal    | Strict TrapId removal and effective maxTraps; no placement refund | Map and labelled removal controls connected; human verification pending              |
| Navigator tools | Client-only guess and path overlays in the preview                | Live local Guess/Path/Clear tools connected; human verification pending              |
| Presentation    | Live top-down square grid, fit/zoom presentation                  | Common underlying geometry for Navigator and Saboteur, no protocol coordinate change |

The server/shared baseline implements the exact reviewed payloads below;
old requestId-only Operator payloads are rejected. Consumers must use this revision
without area-disable fallbacks. Subsequent protocol changes require coordinated review
by Emir (server/shared), Sena (React/store) and Alp (Phaser/adapter) for affected
producers/consumers, then coordinated tests and implementation. Do not expand the
ongoing #13 integration task or edit its branch to bridge these gaps silently.

The active release is four-player only. Five-player/Watcher/guard work is deferred
post-hackathon and is not a prerequisite for this baseline or release validation.

## Approved migration contract

Specified in #34 and implemented together in #35: shared types, server behavior,
validators, public defaults and tests. The authored map and Thief DTO are unchanged.
Affected owners must review cross-component contract changes before dependent
implementation. Client role controls, zoom and keyboard trap placement are implemented; human verification remains a release gate.

### Exact request and projection changes

`operator:disable` changes from ActionRequest to OperatorDisableRequest:

```json
{
  "requestId": 42,
  "direction": "NE",
  "scanToken": "a5c6c5b8-6ba4-4df3-b20a-fbf16d7ddf8c"
}
```

`direction` is exactly one of N, NE, E, SE, S, SW, W, NW (TrapDirection).
`scanToken` is a server-generated opaque scan UUID, not a TrapId. Introduce
`saboteur:remove-trap` with RemoveTrapRequest:

```json
{
  "requestId": 57,
  "trapId": "609454db-4742-4b73-8f92-081d69d512d1"
}
```

Both token and TrapId use canonical lowercase UUIDv4 strings: exactly 36 ASCII
characters matching `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`.
Unknown keys, missing fields and wrong types/formats are INVALID_REQUEST.
Requests still require exactly one strict payload and the real Socket.IO ACK.
Missing ACK discards the request without gameplay or request-counter effects.
For ACK-bearing requests, requestId remains a positive safe integer consumed
under the existing monotonicity/rate-limit rules even on rejected payloads.

These are the exact new request types and complete replacement Operator view;
existing aliases keep their current definitions. SaboteurView retains every
existing field and adds only the readonly maxTraps: number field listed below.

```ts
interface OperatorDisableRequest extends ActionRequest {
  readonly direction: TrapDirection;
  readonly scanToken: string;
}
interface RemoveTrapRequest extends ActionRequest {
  readonly trapId: TrapId;
}
interface OperatorView {
  readonly kind: 'operator';
  readonly trapDirections: readonly TrapDirection[];
  readonly abilityCooldownMs: Milliseconds;
  readonly scanToken: string;
}
```

Wire validation of maxTraps requires a positive safe integer selected by the
server; installed traps.length must never exceed it. All existing envelopes,
MapDto/TrapDto fields, readonly arrays and role/view discrimination remain exact.

| Shared interface     | Exact delta                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| OperatorView         | Add readonly scanToken: string; retain kind, trapDirections and abilityCooldownMs                             |
| SaboteurView         | Add readonly maxTraps: number from effective match configuration; all existing fields remain                  |
| ClientToServerEvents | Replace operator:disable request type; add saboteur:remove-trap(request: RemoveTrapRequest, ack: Acknowledge) |
| PhaserCallbacks      | Add onRemoveTrap(trapId: TrapId): void; only Saboteur UI supplies IDs already in its authorized TrapDto list  |
| PhaserAdapter        | Add the client-only Navigator methods below; no wire event or Navigator DTO field                             |
| Gameplay defaults    | initialTrapCount 10, maxTraps 15; initial playtesting values subject to balancing                             |
| Protocol constants   | operatorScanTtlMs 5000; operatorScanCacheLimit 51, under FOUR_PLAYER_RULES                                    |

No new ACK/error fields or server event names. Operator receives no trap IDs,
absolute positions, distances, map, private cache data or global revision counter.
Installed count is `SaboteurView.traps.length`; maxTraps must reflect the server's
effective configuration rather than an assumed client import default. No removal
cooldown field, currency or inventory is introduced. Locked heist envelopes remain
unchanged and contain neither scanToken nor timer/cooldown/world data.

### Operator scans, cache and selected target

Generate an independent randomUUID token for each active Operator projection:
the initial snapshot and the existing fixed 100 ms cadence. Issue a token even
when trapDirections is empty; never mint tokens or send additional projections
because private state changed. During lockdown there is no active scanner/token;
recovery creates a fresh token on the next regular authorized snapshot.

Keep a server-private cache per connection/player/membership/match. Each entry
contains token, monotonic issuedAt, the captured Thief position, and the selected
TrapId for each detected direction. Never serialize that cache. Eligible scan
targets are active installed traps within operatorRangeTiles, excluding the
occupied center, grouped by the signs of dx/dy. Choose one target per direction:
minimum Chebyshev distance, then Manhattan distance, then y and x. Radius 1 gives
at most one candidate per direction. Distances/tie-break coordinates stay private.

An entry is live only while `0 <= now - issuedAt < 5000`; equality is expired.
Purge expired entries before every issuance and Operator action. After insertion
keep at most 51 entries, evicting oldest issuance first (insertion order breaks
equal-time ties). Bounds and eviction depend on age/cadence, not hidden target
count or state changes. At steady 100 ms cadence the TTL permits at most 50 live
periodic scans; 51 is a hard bound covering the initial snapshot/cadence boundary.
Do not add a per-entry timer. Clear the whole cache on lockdown, membership loss,
room closure/cancellation, match completion, disconnect and shutdown; a new
membership/connection/match never inherits old entries. Tokens from another
connection or match are unavailable even if their strings are well formed.

Process requests under existing precedence: rate limit, ID, strict payload,
membership, playing phase, deadline, role, lockdown, ability cooldown, then scan
and target validation. Resolve timeout through the common terminal mechanism
before any eligible gameplay mutation. Wrong role is FORBIDDEN, locked Operator
is LOCKDOWN and a known unready ability is COOLDOWN, without target lookup first.

- A missing, expired or consumed cache entry, or a direction absent from that
  referenced scan, gets generic ACTION_REJECTED and consumes no ability cooldown.
  Its fresh requestId is still consumed. An absent direction is information
  already available to this recipient in that scan, not a current-target probe.
- For a live entry and detected direction, consume the token once and start the
  configured 10-second ability cooldown whether or not an effect remains possible.
- Apply the 5-second disable only if the exact captured trap still exists and is
  active, the current Thief position equals the captured position, and that trap
  is still in the configured range/direction. Disable only that trap. Never fall
  back to another trap, even a replacement at the same position.
- If those current-target checks fail, return the identical successful ACK and
  consume cooldown with no effect. Removal, trigger/consumption, disable or Thief
  movement cannot be distinguished by ACK/error. This stale-selection cooldown
  behavior is approved for initial playtesting and remains subject to balancing.
- Success is only `{ok:true, requestId}`. Do not confirm a target hit, affected
  count, target identity, movement, refresh time or rejection reason detail.

For example an expired well-formed selection returns only
`{ok:false, requestId:42, code:'ACTION_REJECTED'}`. Invalid structure uses
INVALID_REQUEST, without echoing token/direction. Exceptions use generic
INTERNAL_ERROR with no partial mutation. Existing terminal/event order is unchanged:
resolve deadline first, ACK before queued match:finished/room:closed events, stop
snapshots after terminal completion, and never produce a second result.

The old empty-range use no longer exists as an initial selection: the UI must
select a detected direction and the referenced scan must contain it. A formerly
valid selection becoming stale is deliberately a successful no-effect use.

### Operator UI selection lifetime

Store the selected direction together with its original scanToken and that scan's
local receipt timestamp. Later snapshots may update the live scanner but must
not replace the selection's token or restart its countdown. Clear selection if
the direction disappears from the latest authorized scanner; do not retarget.

Display selection time remaining from original receipt plus 5000 ms, disable the
action and indicate expiration when it reaches zero. The display is an estimate:
transport delay means server expiry can be earlier, as with existing remainingMs
presentation; the server's issuedAt is authoritative and no clock synchronization
or absolute server timestamp is added. On ACTION_REJECTED clear selection and
use fixed text such as "Selection expired or unavailable. Select a direction
again." Never explain hidden movement or trap removal. Clear after accepted use,
lockdown, role/match change, disconnect, room closure, finish and unmount. Do not
automatically retry or silently bind a selection to a new scan.

### Saboteur trap removal

After ordinary identity/phase/deadline/role checks, the exact TrapId must identify
an installed trap in the sender's current match; otherwise ACTION_REJECTED.
Allow active, disabled and initially spawned traps, including a disabled trap
currently beneath the Thief. Consumed traps are no longer installed. Never accept
client-supplied actor, owner, position or capacity claims. Saboteur remains active
during heist lockdown; finished matches accept no removal.

Remove exactly that trap and free one installed slot. There is no separate removal
cooldown and no placement-cooldown gate on removal. Never reset, reduce or refund
trapPlacementReadyAt. A later placement is a separate request with a new TrapId
and all existing placement cooldown/target/capacity/safe-route checks. It does not
transfer the removed trap's disabled state. Disabled traps still count while
installed; initial traps carry no separate ownership or inventory rules.

Removal only eliminates a routing obstacle and cannot invalidate an existing
safe route; do not introduce an additional route-based rejection for removal.
Placement/door locking must preserve Operator-solvable reachability as defined
in Map, coordinates, spawning and initial traps. Door defaults
are permanent locks, 5000 ms relock protection / 15000 ms lock cooldown, placement cooldown remains 10000 ms.
Rejected removal changes neither canonical traps nor gameplay cooldowns.

ACK precedes resulting events, with no new immediate ability notification. Reflect
removal only in the fixed recipient-specific snapshots; only Saboteur receives
trap IDs/counts/positions, while Operator updates use its normal scanner cadence.

### Client-only Navigator and presentation boundary

PhaserAdapter declares these client-only methods; implementation belongs to #25:

```ts
setNavigatorTool(tool: 'guess' | 'path' | null): void;
clearNavigatorGuess(): void;
clearNavigatorPath(): void;
```

React owns tool buttons and lifecycle; Phaser owns local hit-testing and ephemeral
annotation drawing. One guess marker replaces the previous guess. One manually
drawn path follows adjacent cardinal walkable/static-door tiles in the authorized
Navigator map. No pathfinding from a hidden Thief position, coordinates in UI,
marker color selector, grid toggle, shared pings or new network events. Local
coordinates used for hit-testing are not wire data or confirmed player tracking.

Retain annotations across ordinary same-match Navigator snapshots. Clear guess,
path and selected tool on setView(null), role change, destruction and before a new
match. React detects matchId changes and clears via setView(null) before presenting
the new view, since RenderView itself has no matchId. Lockdown/disconnect/closure/
finish/unmount invoke the same clearing boundary. Methods have no effect outside
an active Navigator view or after destruction; destroy remains idempotent.

Preserve the authored map and x-right/y-down coordinates. Navigator and Saboteur
use identical geometry, with Navigator doors static. Thief keeps nine relative cells and a cooldown. See the #73 exception below
for the only allowed cosmetic field. Never derive decorations from viewport
offsets, movement history, seeds, tile IDs or coordinate hashes.

### Implementation, acceptance and rollout gate

The #35 implementation groups compatible actions/events/DTOs/callbacks,
validators, server behavior, configuration and tests. #34 is merged. Future
cross-component changes still require affected-owner review; do not merge breaking
types alone or add an area-disable fallback. Operator requests missing the new
fields receive INVALID_REQUEST.
Deploy client/server from the same reviewed revision, close existing rooms and
refresh old clients. No reconnect recovery or rolling protocol negotiation is added.

Sena coordinates transport/store and selection UI in #13/#26; do not overwrite or
silently expand her current branch. Alp coordinates callbacks, top-down rendering
and local Navigator overlays in #25. Server/shared is Emir's responsibility.
Contract approval and consumer readiness are explicit gates; local UI work may
continue independently where it does not depend on the changed boundary.

Implementation and remaining consumer surfaces:

- Shared: actions.ts, events.ts, match.ts, adapter.ts, balance.ts, index.ts and
  contracts.test.ts under packages/shared/src; common/map/error definitions remain
  unchanged unless an actual compatibility finding requires owner review.
- Server: lobby.ts strict schemas/dispatch/cache lifecycle, match.ts projections
  and initializer, abilities.ts effects, and their unit/Socket.IO integration tests.
  Canonical cache/target identities never enter packages/shared.
- React: room transport/store consumers, Operator/Saboteur controls and lifecycle
  tests; Sena owns changes on her issue branch, not an automatic edit to #13.
- Phaser: adapter consumers/fixtures, callbacks and Navigator annotation lifecycle
  tests in #25; Alp owns rendering. Do not edit the authored maze asset.

Required implementation acceptance evidence:

- Strict payload/extra-field/arity rejection, cross-room/role/connection token
  rejection, consumed/stale IDs, rate limits and existing error/ACK ordering.
- TTL at 4999/5000 ms, count never above 51, deterministic eviction, empty scans,
  independent fixed-cadence token generation and lifecycle cache cleanup. Paired
  hidden-state fixtures must preserve token issuance/value distribution under
  coupled test randomness, not merely omit tokens from assertions.
- One selected target among multiple candidates; Thief movement, removal,
  consumption, disable and replacement produce no retarget. Valid stale uses have
  identical success/cooldown output; unknown/expired scans reject without cooldown.
- Removal of initial/active/disabled/occupied-cell traps, repeated/unknown IDs,
  slot accounting, no placement cooldown refund and preserved route checks.
- Actual initialization with 10 traps / capacity 15, malformed maps/configuration,
  distinct initial traps, protected 3x3 and trap-free reserved route. Verify the
  real initializer rather than only independently counting candidate pools.
- Exact active/locked role allowlists including scanToken/maxTraps deltas,
  client-local Navigator cleanup and stable same-match overlays, no Thief DTO
  additions, static Navigator doors and common Navigator/Saboteur geometry.
- Existing real Socket.IO movement/ability/lobby tests, lockdown/recovery, timer
  cleanup, deadline equality and single terminal result races remain passing;
  typecheck/test/lint/format run in the implementation PR, followed by #14/#20.

Server/shared tests cover the implemented boundaries. Live Navigator tools,
selection lifetime UI, zoom, keyboard trap placement and focus handling are
implemented. Final same-revision real-player, physical-device and accessibility
checks remain #14/#20 acceptance gates; implementation does not prove release readiness.
#22–#24 remain Post-hackathon and are not dependencies.

## Source and review gate

`packages/shared/src` is the single TypeScript contract source: common.ts,
balance.ts, room.ts, map.ts, match.ts, actions.ts, errors.ts, events.ts, adapter.ts,
and the index.ts public barrel. Read these definitions for exact readonly fields
and discriminated unions; do not maintain parallel client/server DTO definitions.
Canonical server types and the real map asset are not shared DTOs.

Emir coordinates contracts/server, Sena reviews React/store consumption, Ibrahim
reviews Phaser and mechanics boundaries. Each affected owner must review a
cross-component contract change before dependent implementation begins. Keep
changes additive where possible; this MVP has no rolling protocol migration.
Deploy client/server from the same reviewed revision, and restart rooms for a
breaking contract change. Existing #2, #3 and #4 remain unchanged and do not
authorize all the gameplay work described here.

## Identity, room and lifecycle

- One transport connection owns at most one room membership. Server generates an
  opaque unique playerId at successful create/join; it is not socket.id, a display
  name, an account, or a credential supplied by the client. Match IDs are likewise
  server-generated and unique. A fresh membership gets a fresh playerId.
- Codes are six characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, generated by
  the server with collision retry against existing rooms. Client trims and
  uppercases join input; server requires the normalized format.
- Display names are trimmed, 1–24 Unicode code points, with C0/C1 control
  characters rejected. Duplicates are allowed; use playerId as the UI key and
  render names as text, never HTML.
- Room capacity is four including the creator. Player list order is join order.
  First player is host; lobby departure transfers host to the earliest remaining
  player. No ready system. Only the host may start, with exactly four members.
- Room phases: lobby -> playing -> finished. Start randomly assigns exactly one
  thief, navigator, operator, and saboteur, selects valid spawn/traps, and starts
  the timer in one server transaction. Roles are sent only to their owners in
  match:state; the public lobby contains no roles.
- Join is allowed only in lobby. A well-formed code that identifies no existing
  lobby returns ROOM_UNAVAILABLE. A fifth player in a lobby gets ROOM_FULL. Repeated create/join
  by an existing member gets ALREADY_IN_ROOM.
- Finished rooms accept only leave. No in-room rematch. Last departure deletes
  the room/code. Create a new room for another match.
- Lobby disconnect removes membership and emits lobby:state to survivors.
  Disconnect/leave during playing aborts the room, emits room:closed to connected
  members, and deletes state/timers/membership. This is a technical cancellation,
  not a victory. During finished, departure updates no lobby and last departure
  deletes the room. A member voluntarily leaving receives room:closed too.
- No accounts, reconnect recovery, chat or spectators. The release is four-player only.
  Client disconnect clears active state and disables controls. Reconnection is a
  new connection with no retained identity/room/role. Do not replay buffered actions
  or claim Socket.IO reconnection restores membership. Disable automatic transport
  reconnection for the MVP; an explicit new connection starts at requestId 1.
  Use external voice.

## Requests, validation and ordering

Exact event maps are in events.ts. Every client event takes its request plus an
ack callback. All request objects are strict: unknown keys are rejected, not
silently accepted/stripped. Runtime validation uses server-side Zod strict schemas;
TypeScript is not a security boundary.

| Client event         | Request fields besides requestId          |
| -------------------- | ----------------------------------------- |
| room:create          | displayName                               |
| room:join            | roomCode, displayName                     |
| room:leave           | none                                      |
| match:start          | none                                      |
| thief:move           | direction: north/east/south/west          |
| operator:disable     | direction: N/NE/E/SE/S/SW/W/NW, scanToken |
| saboteur:remove-trap | trapId                                    |
| saboteur:place-trap  | position: integer x/y                     |
| saboteur:lock-door   | doorId                                    |

- requestId is a positive safe integer. Client counter starts at zero and the
  first issued ID is 1 on each new transport connection; server last-consumed
  ID also starts at zero. IDs strictly increase across events and memberships.
  Gaps are allowed. Rejoin on the same connection does not reset it. Reconnection
  resets the client counter and creates a new server counter.
- Within the rate limit, invalid/unreadable IDs get INVALID_REQUEST with requestId:null. A valid ID at
  or below the last consumed ID gets STALE_REQUEST; no cached replay or action
  retry. Consume each fresh valid ID even if its payload/action is rejected.
  Rejections do not mutate gameplay state; counter/abuse accounting still advances.
- A missing ack callback is discarded without gameplay effects. Enforce the
  16,384-byte transport payload cap before dispatch. Count requests in a server
  monotonic one-second fixed window per connection, maximum 20; valid fresh IDs
  over the limit receive RATE_LIMITED and are consumed. Over-limit malformed or
  stale IDs receive RATE_LIMITED with a valid numeric ID or null; they never
  lower the counter. Rate-limit processing precedes semantic validation. Unknown event names have
  no handler. Repeated/invalid-ID responses are still subject to abuse accounting.
- Serialize processing per connection; apply a complete state transaction without
  awaiting asynchronous work inside it. Never trust client role, position,
  membership, cooldown, elapsed time, winner, or map contents.
- Validate identity/membership and phase before gameplay checks. Resolve an
  expired deadline, then validate role, lockdown/cooldown and target legality.
  Role checks always precede target-dependent checks. Failed movement/placement
  consumes no gameplay cooldown.
- For each processed request: commit transaction, enqueue exactly one ack, then
  enqueue its events. No periodic snapshot may interleave this sequence. Ack
  means processed, not that the UI already received a snapshot.
- Success ack is only {ok:true, requestId}. Failure ack is only
  {ok:false, requestId:number|null, code}. No result counts, coordinates, raw
  errors, traces, retry timestamps, echoed payloads, or target descriptions.
  UI supplies fixed local messages from errors.ts codes.
- Safe error precedence: rate limit; invalid ID; stale ID; invalid payload;
  membership; phase; deadline; role; lockdown/cooldown; generic ACTION_REJECTED.
  ROOM/NOT_HOST codes apply only to room/lobby actions. INTERNAL_ERROR is generic
  and must not expose details. Never apply partial gameplay mutation on failure.

Primitive validation: requestId and coordinates use safe integers; coordinates
are nonnegative, direction is the exact enum, doorId is a nonempty string of at
most 64 characters. Missing/wrong primitive types, invalid name/code format, or
unknown keys get INVALID_REQUEST. Syntactically valid but illegal targets get
ACTION_REJECTED. Missing membership gives NOT_IN_ROOM; start by a non-host gets
NOT_HOST; host start with fewer than four gets ACTION_REJECTED; actions outside
their lifecycle phase get WRONG_PHASE; another role's ability gets FORBIDDEN.
Known cooldown and lockdown states get COOLDOWN/LOCKDOWN without extra fields.

### Server event order

| Transition         | Order after ack to initiating connection                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| Create/join        | room:joined only to joining member, then lobby:state to all members                                 |
| Lobby leave        | room:closed(player_left) to departing member, then lobby:state to survivors                         |
| Match start        | first recipient-specific match:state to each member; no further lobby:state                         |
| Accepted gameplay  | updated recipient projections at next periodic snapshot, except terminal/lockdown transitions below |
| Trap trigger       | immediate locked match:state to all heist members; Saboteur receives its own normal projection      |
| Victory            | match:finished exactly once per member; stop all gameplay snapshots/timers                          |
| Playing leave      | room:closed(player_left) to all connected members; stop snapshots and delete room                   |
| Playing disconnect | no ack to lost connection; room:closed(player_disconnected) to survivors                            |
| Finished leave     | room:closed(player_left) only to departing member; preserve others' result screens                  |

Timer expiry has no request ack. If it is discovered while handling a gameplay
request, commit finish, reject that action with WRONG_PHASE, then emit
match:finished. Before every playing action/departure/disconnect, resolve an
already-expired deadline; a completed match cannot subsequently be cancelled.
A successful gift move gets success ack then match:finished, with no subsequent
playing snapshot. A later leave may close a member's screen, but never produce
a competing winner/cancellation. Clear membership before a new room is joined;
never emit a previous room's scheduled events into the new membership.

If leave/disconnect itself discovers expiry, finish takes priority over abort.
Enqueue the leaving connection's ack when present, send match:finished to all
connected members, then apply finished departure: room:closed only to the voluntary
leaver. Survivors retain the result screen. A lost connection receives no ack or
events. Delete the finished room only when its last member departs.

Delivery order is per connection, not a claim of globally synchronized delivery.
No replay, state deltas, client prediction, acknowledgments for server events, or
application retry queues. On disconnect/room:closed/finish, discard old active
view and pending animation/input. A failed initial create/join grants no membership.
ALREADY_IN_ROOM preserves the existing membership and screen.

## Map, coordinates, spawning and initial traps

The one gameplay map is a server-only authored 21x21 wall-heavy asset. It is not
in shared/client, not served as a static asset, and never imported by client code.
Development and contract fixtures are synthetic, separate maps. MapDto is an
authorized projection, not permission to serialize canonical state.

MapDto fields are width, height, tiles, doors. tiles[y][x] is wall/floor/door:
integer zero-based coordinates, origin top-left, x right, y down. Row count equals
height, each row width; each door tile has exactly one unique doorId at its
coordinate. Walls bound the map. Doors are initially open. gift is a separate
Position in authorized Navigator/Saboteur views. Trap state is never in tiles.
Validate rectangular dimensions, door consistency, a floor gift and connectivity
before a map can start. No map geometry/seed/hash is exported in public defaults.

Initial placement must be finite and valid, with no unbounded random retry:

1. Compute static BFS shortest-path distances to gift with doors open; traps and
   live door locks never increase this distance. Consider only floor spawn cells
   other than gift at least minSpawnDistanceMoves (default 35) edges away.
   For each qualifying floor, find a shortest route to gift with doors open
   (cardinal search, ties north/east/south/west). Discard unreachable candidates.
2. Reserve that route plus the spawn's complete 3x3 neighborhood from initial
   trap placement. Eligible trap cells are reachable floor cells outside those
   reservations, not gift/doors. A spawn is valid only if this pool has at least
   initialTrapCount distinct cells.
3. Choose uniformly among valid spawns; choose initialTrapCount distinct cells
   without replacement from its pool. Default is ten traps, active immediately.
   No role sees the candidate pool, reserved route, random seed, or spawn except
   the Saboteur's permitted current position.
4. If no valid spawn exists or configuration/map validation fails, never lower
   minSpawnDistanceMoves or change the map as a fallback. Do not start or
   partially assign roles; report generic INTERNAL_ERROR. Test malformed maps
   and insufficient pools in future mechanics work.

Live trap placement uses an empty floor tile, not gift, door, occupied Thief tile,
or existing trap. Disabled traps still occupy slots; consumed traps do not.
At most maxTraps are installed. Initial ability cooldowns are zero.
Placement and door lock must preserve an Operator-solvable cardinal path from
current Thief to gift, rather than an uninterrupted trap-free path. Initial
placement remains stricter: its reserved trap-free route and spawn protection
are unchanged. Live validation uses the server-private static geometry and the
proposed obstacle together with existing installed traps and locked doors:

- Walls always block. With an assigned Operator and scanner range >= 1 tile,
  every locked door is unlockable from a reachable cardinal neighbor.
- With that capability and a positive disable duration (default 5 seconds),
  each trap can be disabled from its adjacent approach tile. Wait until movement
  and the shared 10-second ability cooldown are ready before disabling, then
  enter during the disable window. Disabled traps still occupy capacity.
- A trap reactivating underneath a stationary Thief does not trigger: entry is
  required. Thus the Thief may wait on that tile for the shared cooldown before
  clearing the next trap/door. Unlock is permanent; occupied doors cannot relock.
- Without the required Operator capability, the corresponding obstacles remain
  blocked for route validation. A structurally disconnected gift remains invalid;
  rejected placement/lock leaves state and gameplay cooldown unchanged.

This is cooperative structural reachability, not a promise to win before the
remaining deadline or against future Saboteur actions. Do not add a remaining-time
placement cutoff. Lockdown temporarily suspends heist actions but does not make
an otherwise solvable route permanently invalid. Actual actions still require
fresh authorized scans and obey role, token, cooldown, duration, relock protection,
lockdown and deadline checks; the route check changes none of those rules.
Door locks on an already-locked or Thief-occupied door are rejected. No route,
solver/capability metadata or reason is added to projections/ACKs. Trap and door
details fail generically.

## Gameplay timing and projections

DEFAULT_BALANCE in balance.ts centralizes public configurable provisional values:
300,000 ms match; 1,000 ms movement; Operator disable 5,000 ms / cooldown 10,000 ms
/ range 1 tile;
trap placement cooldown 10,000 ms; door relock protection **5,000 ms / lock cooldown 15,000 ms**;
initial/max traps 10/15 and minSpawnDistanceMoves 35. Disabled traps still count
toward installed capacity; initially five additional slots are available. No
player move budget is imposed. Server chooses effective values once at match start, checks
positive safe integers and initial <= max, and never accepts overrides from a
client. Tests may supply alternate server configuration. Confirmed lockdown is
10,000 ms in FOUR_PLAYER_RULES, not a balancing knob. Other rule/protocol constants
there are contract requirements; changing them requires contract review.

Server uses a monotonic clock; wire durations are finite nonnegative integer
milliseconds remaining at snapshot construction, rounded up (zero = ready/active/
open). Client interpolation is presentation only. No absolute clock synchronization
is required. Check the deadline before accepting an action: now >= deadline gives
Saboteur timeout; a processed gift arrival before deadline wins for heist. No
extraction. Freeze terminal result; never send both outcomes.

Thief moves one cardinal tile on success; walls/locked doors/out-of-bounds reject.
Operator detects active traps within operatorRangeTiles (default Chebyshev radius
1), excluding the occupied center and using
unique directions sorted N,NE,E,SE,S,SW,W,NW; no distance/IDs/coordinates.
Direction is determined by the signs of dx/dy. Disable uses only the original
scan's selected target under the exact TTL/stale/no-retarget rules above. Empty
scans cannot select a direction. Valid stale selections consume cooldown without
effect; success ACK discloses no affected count.

An active trap triggers only on successful entry and is removed immediately;
disabled trap traversal does not trigger/consume it. Lockdown lasts exactly 10s,
cannot stack/refresh, blocks all heist actions but not the server timer or
Saboteur. Placement on the occupied tile is forbidden, so no background
retrigger. After expiry replace locked state with a fresh authorized snapshot;
do not restore an old cached view. A timeout during lockdown still ends the match.

### Exact DTO information boundaries

match.ts correlates role and view; no generic optional bag of all-role fields.
Active envelope: matchId, phase:playing, role, remainingMs, view.
Locked envelope: matchId, phase:playing, heist role, view:{kind:locked} ONLY.
No timer/cooldowns/retained world are transmitted to locked heist clients.

| View      | Exact fields besides kind                                                                     |
| --------- | --------------------------------------------------------------------------------------------- |
| thief     | cells, moveCooldownMs                                                                         |
| navigator | map, gift                                                                                     |
| operator  | trapDirections, abilityCooldownMs, scanToken                                                  |
| saboteur  | map, gift, thiefPosition, traps, doors, trapPlacementCooldownMs, doorLockCooldownMs, maxTraps |

Thief cells require dx,dy in -1/0/1 and terrain blocked/walkable. Always
nine unique cells in row-major local order, center included; no wall occlusion.
Walls, locked doors and outside map are blocked; other cells are walkable. No
global position, door ID, map dimensions, traps, gift marker or exploration
history. Replace cells each snapshot, never accumulate.

For #73 the server owns the fixed wall decorations. Only Navigator and
Saboteur receive the same static MapDto.decorations list of {x,y,decor}.
An absent list means no overlays in older or synthetic views. The current
server always includes the list on both maps. A Thief LocalCell may include
only one additional field, decor, for a decorated wall in this snapshot. Placements are server-private and
limited to straight horizontal W/E walls with a walkable south face, never
Vertical/Corner/T/Cross/End pieces. Full-map autotiling uses static map tiles only;
Thief keeps the neutral wall panel, without new neighbour/orientation fields.
The value is bell, candy, control, lamp, sign, vent or wreath. Omit it on
all other cells including locked doors, out-of-bounds cells and the entire
bottom boundary row. Never include the list, global coordinates, a unique
identifier or a placement rule in Thief data. Operator, locked views and
terminal events receive no decorations. No action or ACK changes.
Deploy the updated shared definitions, server and renderer together.
See the [visibility review](ISSUE_73_DECOR_REVIEW.md).

Navigator map is static (including door locations/IDs, not lock state). No traps
or automatic Thief updates. Operator has no map or global position. Saboteur
traps contain id,x,y,disabledRemainingMs; door state contains id,locked,relockProtectedRemainingMs.
Only Saboteur gets these dynamics and current Thief position.

Emit recipient-specific snapshots at a fixed 100ms cadence, not room-wide full
canonical state or hidden-change-triggered notifications. Do not expose a global
state revision counter. Each payload is newly allowlisted, never object-spread
canonical state. ACK/errors are information-free except the allowed codes.
Finished event exposes only matchId,winner,reason, with correlated winner/reason;
no final map, traps, movement trail, or Thief position revealed to other roles.

## React/Phaser integration and ownership

Shared adapter.ts defines RenderView, PhaserCallbacks, PhaserAdapter.
The client-side factory signature is
`createPhaserAdapter(container: HTMLElement, callbacks: PhaserCallbacks): PhaserAdapter`.
Keep this DOM/Phaser-specific factory in client code; shared remains DOM-free.

- React (Sena) owns one Socket.IO connection, request counter, entire current
  MatchState, lobby/navigation, errors, timer display, Operator UI and controls.
- Phaser (Ibrahim) owns only its mounted canvas/scenes/render resources. It
  receives ThiefView, NavigatorView or SaboteurView, never canonical state.
- Call setView(newView) on every permitted snapshot, replacing old view/caches;
  on Operator/locked/disconnect/finish/closure call setView(null) synchronously.
  null clears map, caches, inputs and animations; cannot leave stale tiles visible.
  React must replace the entire MatchState, not shallow-merge locked payloads.
- Callbacks are stable and return void: onMove(direction), onPlaceTrap(position),
  onLockDoor(doorId), onRemoveTrap(trapId). React wraps them in the matching event
  with a new requestId. Navigator local methods use no network events.
  UI Operator button uses operator:disable directly. No callback mutates truth.
- Install callbacks once per mount; destroy is idempotent and removes the canvas,
  listeners and resources. No socket in Phaser, animation-based state authority,
  React imports into scenes, or second network store.
- Emir owns server contracts/validation/projections and integration tests.
  Ibrahim implements later server-mechanics modules with Emir reviewing
  authoritative boundaries; React entry point/router integration stays with Sena.

Contracts require all affected owners' review, not a unilateral AI-agent edit.
Integrate small compatible PRs at least twice daily; each agent starts from the
same reviewed contract revision and reports necessary contract changes first.

## Contract tests versus future implementation verification

Current contracts.test.ts checks public defaults, compile-time field/event/role
boundaries and a synthetic DTO round trip. It does NOT prove runtime validation,
projection safety, ordering, spawn safety, adapter clearing, or working multiplayer.
TypeScript structural typing permits extra properties through variables; future
runtime validators and serializers must enforce strict allowlists.

Future development-only bot plan: reuse the application's planned Socket.IO
client inside Vitest; no bot framework/new test dependency. Start server on a
test port with injectable clock/random source, connect four clients, create/join,
start, discover roles from their own projections, and capture every event/ack.
A fifth client tests capacity. Deterministic test fixtures never become production
endpoints, client query flags, bundled maps, or authoritative bots in matches.

Required integration checks after implementation:

- Seeded maps: every spawn valid, ten distinct initial traps outside protected
  cells; invalid geometry/pools fail atomically; placements/locks preserve a route.
- Strict payloads: extra actor/role/position keys, invalid IDs, cross-room actions,
  malformed targets, stale requests, cooldown/rate/lockdown bypass.
- Ordered transcripts: ack before state, start before actions, single finish,
  timeout/gift equality, no snapshots after terminal/closure, no old-room output,
  fresh connection counter with no identity/recovery, disconnect during lockdown.
- Recursive field allowlists for every role, locked view, ack/error and result.
  Compare paired canonical fixtures differing only in unauthorized information:
  recipient output must match at equal clock/cooldown/authorized state. Include
  cases where allowed local view/detection genuinely changes as positive controls.
- Verify Navigator gets no movement/trap notification; Thief gets no coordinates,
  dimensions, map, trap or old cells. Locked state replaces UI/store AND server
  output. Test malformed/nonmember requests cannot act as target-info oracles.
- Client bundle/import audit excludes real map and server modules. Public map DTO
  schemas are allowed; layout/spawn/trap content and canonical types are not.
- Four separate browser profiles plus Network inspection: walk out of view,
  exercise both abilities, trap/lockdown, gift, timeout, abort/disconnect, and
  inspect actual payloads including failures. Hidden UI alone proves nothing.

Server/shared unit and real Socket.IO tests verify implemented boundaries;
broad bot/browser verification and consumer feature tests remain delivery gates.
Five-player behavior, reconnect recovery, accounts, chat and bot clients are out
of scope. Test-bot usage is development/integration only.
