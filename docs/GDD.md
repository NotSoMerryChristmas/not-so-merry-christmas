# Not So Merry Christmas — Game Design Document

Version: 0.3 — four-player hackathon target

Project status: implementation in progress; this document describes the approved
target, not a claim that every target mechanic is implemented. See current
protocol/configuration differences in [CONTRACTS.md](CONTRACTS.md).

## 1. Purpose and decision status

This document is the primary reference for gameplay design. It records the
established design without selecting a technology stack or technical architecture.

- **Confirmed:** Established mechanics and constraints. Changes require an explicit design decision.
- **Provisional:** Initial balancing values that require playtesting.
- **TBD:** Unresolved decisions; no behavior should be inferred from their absence.

## 2. Game overview (confirmed)

Not So Merry Christmas is a browser-based asymmetric multiplayer heist game with
a Christmas theme. Its characters are an original Christmas-hating gang inspired
by the Grinch aesthetic, rather than elves.

The approved target uses top-down presentation and real-time, grid-based movement.
It is not turn-based. Matches take place in large, wall-heavy maze maps. The heist
team coordinates through different information and abilities while a Saboteur
opposes it.

## 3. Hackathon mode (confirmed)

Only four-player 3v1 is in the release: Thief, Navigator and Operator cooperate
against one Saboteur. Five-player 4v1, Watcher, guards, patrol and distraction are
post-hackathon possibilities only; none is an active requirement or release gate.

## 4. Roles and information boundaries (confirmed)

### Thief

- Spawns at a random valid starting location.
- Moves one tile per action in one of four cardinal directions; diagonal movement is unavailable.
- Movement has a short cooldown; its proposed initial value is provisional (see Section 7).
- Sees the eight surrounding tiles in a 3x3 local area.
- Can distinguish walls and walkable tiles but cannot detect traps.
- Has no global map or coordinate information.
- Uses immediate local visibility: tiles become completely hidden when they leave the visibility area. Previously seen tiles are not retained as visible map information.

### Navigator

- Sees the complete maze layout and golden gift location.
- Does not automatically know the Thief's initial or current location.
- Cannot see traps.
- Determines the Thief's location through communication about surrounding walls and walkable tiles.
- Guides the Thief toward the objective.
- Approved local UI tools: one manually placed position guess marker, local path
  drawing and clear tools. These are private annotations, never confirmed tracking
  or shared pings. No coordinate display, marker color selector or grid toggle.
- Uses the same underlying map geometry as Saboteur, without live door lock states.

### Operator

- Detects traps near the Thief and receives directional information.
- Approved target: an eight-direction proximity scanner, select one detected
  direction and disable the selected trap for 5 seconds, with 10-second cooldown.
- The server/shared [contract](CONTRACTS.md#approved-migration-contract) uses
  original-selection scan tokens valid for 5 seconds, no retargeting and successful
  no-effect cooldown consumption for stale targets (subject to playtesting).
  Selection/expiry UI remains consumer integration work.
- Also detects nearby locked doors in a separate directional radar category.
  Selects the original scanned lock to open it; trap disable and unlock share
  one 10-second cooldown and the existing 5-second opaque selection lifetime.
  An effectively opened door cannot be relocked for 5 seconds. Valid stale
  selections consume cooldown with no effect or retargeting. Unlock controls use separate labelled door-direction choices and the same
  selection lifetime as trap disable; final human/UI verification remains pending.
- Does not have access to the complete maze.

### Saboteur

- Opposes the heist team.
- Sees the complete maze, traps, and the Thief's real-time location.
- Can manipulate traps and lock doors until Operator unlock.
- Has abilities limited by cooldowns.
- Cannot place traps directly on the tile occupied by the Thief.
- Cannot permanently block every available route.
- Approved controls include trap placement, trap removal and door locking, with
  capacity/cooldown indicators. Approved removal accepts active, disabled and
  initial traps with no removal cooldown and no placement cooldown refund;
  server/shared implementation is present; UI integration remains pending. Placement cooldown is 10 seconds and door
  relock protection/lock cooldown are 5/15 seconds.

## 5. Penalty system (confirmed)

Triggering a trap causes a **10-second
team-wide lockdown**. During the lockdown, all heist team members temporarily lose
access to their controls and information screens. The match timer continues, and
the Saboteur is unaffected.

Repeated unavoidable penalty loops must be prevented. Guards are not part of
the hackathon game. Existing consumed-trap and safe-route protections remain.

## 6. Victory conditions (confirmed)

- The heist team wins immediately when the Thief reaches the golden gift.
- The Saboteur wins if the match timer expires before the Thief reaches the gift.
- There is no extraction or return journey phase.

## 7. Provisional balancing values

| Parameter               | Initial proposal | Status                                                         |
| ----------------------- | ---------------- | -------------------------------------------------------------- |
| Match duration          | 5 minutes        | Subject to playtesting                                         |
| Thief movement cooldown | 1 second         | Proposed initial value; subject to playtesting                 |
| Minimum spawn route     | 35 moves         | Static BFS with open doors; starting position only             |
| Initial / maximum traps | 10 / 15          | Implemented initial playtesting defaults; subject to balancing |

The 10-second lockdown is an established rule, not a provisional balancing value.
Current implementation defaults are centralized in
[`packages/shared/src/balance.ts`](../packages/shared/src/balance.ts); the server
selects effective configuration. The four-player contract baseline uses door lock
relock protection 5 seconds and lock cooldown 15 seconds. These and other configurable values
remain subject to playtesting, not changes to confirmed mechanics.

### Four-player provisional implementation defaults

[CONTRACTS.md](CONTRACTS.md) defines exact DTOs, timing and validation rules.
These defaults resolve the corresponding four-player questions:

- One server-private authored 21x21 wall-heavy map, valid random spawn and finite
  initial trap placement preserving a safe route. Existing implementation uses
  ten initial traps and permits fifteen installed traps. Initializer tests verify
  protected neighborhoods, sufficient pools and reserved safe routes. Initial
  spawn distance is at least 35 static BFS moves from gift (doors open), selected
  randomly among 20 qualifying authored-map floor cells at distances 35-42.
  This limits only starting position, never total player movement.
- No wall occlusion inside the immediate 3x3 Thief view. Local blocked or walkable
  cells can show repeated wall motifs (#73). No remembered map or global coordinates.
- External voice communication; no accounts, in-game chat or reconnect recovery.
- Operator detects neighboring active traps directionally and disables only the
  original selected target. CONTRACTS.md defines scan expiry and safe stale-target
  behavior; old requestId-only payloads are invalid. No affected count is revealed.
- Saboteur places traps and locks doors until Operator unlock under server validation.
  Initial placement still reserves a trap-free route. Later placements/locks
  may obstruct the last clear route when the Operator can clear its obstacles
  sequentially from reachable adjacent tiles. Walls and obstacles outside
  available Operator capabilities must not disconnect the gift. Cooldowns may
  be waited out; this structural check does not guarantee arrival before timeout.
- A triggered trap is consumed. Lockdown does not stack or refresh; recovery
  replaces the locked view with a fresh authorized view. This plus route safety
  prevents unavoidable repeated penalty loops.
- Deadline equality resolves to timeout; a gift reached before expiry still
  wins immediately. A disconnected playing room is cancelled without declaring
  a winner; cancellation is not a new victory condition.

These current defaults and target differences apply only to the four-player MVP.
Cross-component changes require affected-owner review before implementation.

### Visual and spatial target

Use a uniform square grid and single-tile-wide corridors. Thief, traps, doors and
gift each fit one tile. Navigator and Saboteur show identical underlying geometry,
with role-authorized overlays. Walkable tiles remain countable and unobstructed.
Decorations stay outside walkable space, pipes/conveyors have coherent endpoints,
walls/corners remain simple and doors align with corridor orientation. Follow
[VISUAL_DESIGN.md](VISUAL_DESIGN.md); written rules override reference images.
This documentation changes no authored map topology or renderer.

## 8. Unresolved design decisions (TBD)

The four-player defaults above replace the previous open questions for that MVP.
Remaining decisions are not additional approved mechanics or requirements.

| Area            | Decision still required                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| Playtesting     | Final balancing values and final gameplay map layout                                                          |
| Stale selection | Evaluate the approved no-effect cooldown consumption through playtesting; protocol is defined in CONTRACTS.md |
| Presentation    | Final artwork/audio and visual styling of the blank lockdown screen                                           |

No technology stack, architecture, dependencies, or implementation plan is selected
by this document.
