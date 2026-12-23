# Not So Merry Christmas — Game Design Document

Version: 0.1

Project status: Planning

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

The game uses an angled 2D visual perspective and real-time, grid-based movement.
It is not turn-based. Matches take place in large, wall-heavy maze maps. The heist
team coordinates through different information and abilities while a Saboteur
opposes it.

## 3. Game modes (confirmed)

| Mode | Heist team | Opponent | Security guards |
| --- | --- | --- | --- |
| 4-player (3v1) | Thief, Navigator, Operator | Saboteur | Absent |
| 5-player (4v1) | Thief, Navigator, Operator, Watcher | Saboteur | Present |

Watcher is exclusive to the 5-player mode. Watcher responsibilities are not
transferred to other roles in the 4-player mode. Security guards exist exclusively
in the 5-player mode.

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

### Operator

- Detects traps near the Thief and receives directional information.
- Can temporarily disable traps using a cooldown-based ability.
- Does not have access to the complete maze.

### Saboteur

- Opposes the heist team.
- Sees the complete maze, traps, and the Thief's real-time location.
- Can manipulate traps and temporarily lock doors.
- Has abilities limited by cooldowns.
- Cannot place traps directly on the tile occupied by the Thief.
- Cannot permanently block every available route.

### Watcher

- Exists only in the 5-player mode.
- Receives alerts about security guards near the Thief.
- Can distract nearby guards and lure them away using a cooldown-based ability.
- Guards eventually return to their normal patrol behavior.
- Has no camera system or additional abilities in this design.

## 5. Penalty system (confirmed)

Triggering a trap or being caught by a security guard causes a **10-second
team-wide lockdown**. During the lockdown, all heist team members temporarily lose
access to their controls and information screens. The match timer continues, and
the Saboteur is unaffected.

Guard-related penalties apply only in the 5-player mode. Repeated unavoidable
penalty loops must be prevented. Section 7 records provisional four-player
prevention rules; implementation and verification are still required.

## 6. Victory conditions (confirmed)

- The heist team wins immediately when the Thief reaches the golden gift.
- The Saboteur wins if the match timer expires before the Thief reaches the gift.
- There is no extraction or return journey phase.

## 7. Provisional balancing values

| Parameter | Initial proposal | Status |
| --- | --- | --- |
| Match duration | 10 minutes | Subject to playtesting |
| Thief movement cooldown | 1 second | Proposed initial value; subject to playtesting |

The 10-second lockdown is an established rule, not a provisional balancing value.
Public implementation defaults are centralized in
[`packages/shared/src/balance.ts`](../packages/shared/src/balance.ts); the server
selects effective configuration. The four-player contract baseline uses door lock
duration 5 seconds and cooldown 15 seconds. These and other configurable values
remain subject to playtesting, not changes to confirmed mechanics.

### Four-player provisional implementation defaults

[CONTRACTS.md](CONTRACTS.md) defines exact DTOs, timing and validation rules.
These defaults resolve the corresponding four-player questions:

- One server-private authored 21x21 wall-heavy map; valid random spawn and three
  distinct initial traps selected under the finite placement rules in CONTRACTS.md.
- No wall occlusion inside the immediate 3x3 Thief view. Only local blocked or
  walkable cells are shown; no remembered map or global coordinates.
- External voice communication; no accounts, in-game chat or reconnect recovery.
- Operator detects neighboring active traps directionally and temporarily disables
  nearby traps with a cooldown. Disabling without a target is allowed and gives
  no affected-count feedback.
- Saboteur places traps and temporarily locks doors under server validation.
  Initial placement reserves a trap-free route; later placements/locks must
  preserve a trap-free route from the Thief to the gift.
- A triggered trap is consumed. Lockdown does not stack or refresh; recovery
  replaces the locked view with a fresh authorized view. This plus route safety
  prevents unavoidable repeated penalty loops.
- Deadline equality resolves to timeout; a gift reached before expiry still
  wins immediately. A disconnected playing room is cancelled without declaring
  a winner; cancellation is not a new victory condition.

These defaults apply only to the four-player MVP and require affected-owner
contract review before dependent implementation. Watcher and guards remain
exclusive to the later five-player mode.

## 8. Unresolved design decisions (TBD)

The four-player defaults above replace the previous open questions for that MVP.
Remaining decisions are not additional approved mechanics or requirements.

| Area | Decision still required |
| --- | --- |
| Playtesting | Final balancing values and final gameplay map layout |
| Watcher and guards | Alert range/format, distraction range, lure targeting, duration/cooldown, patrol behavior, catch conditions, and return-to-patrol rules |
| Presentation | Final artwork/audio and visual styling of the blank lockdown screen |

No technology stack, architecture, dependencies, or implementation plan is selected
by this document.
