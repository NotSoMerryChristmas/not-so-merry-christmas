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
penalty loops must be prevented. The prevention rules are TBD; this requirement
must not be treated as already resolved.

## 6. Victory conditions (confirmed)

- The heist team wins immediately when the Thief reaches the golden gift.
- The Saboteur wins if the match timer expires before the Thief reaches the gift.
- There is no extraction or return journey phase.

## 7. Provisional balancing values

| Parameter | Initial proposal | Status |
| --- | --- | --- |
| Match duration | 10 minutes | Subject to playtesting |
| Thief movement cooldown | 1 second | Proposed initial value; subject to playtesting |

The 10-second lockdown is an established rule, not a provisional balancing value
in this version. Other unspecified ranges, durations, and cooldown values are TBD.

## 8. Unresolved design decisions (TBD)

These are open questions, not additional approved mechanics or requirements.

| Area | Decision still required |
| --- | --- |
| Maps and spawning | Exact map dimensions, map creation approach, and criteria for valid random starting locations |
| Local visibility | Whether walls affect visibility of surrounding tiles |
| Communication | Communication channels and how players communicate role information |
| Operator | Detection range, directional feedback format, disable targeting/scope, duration, and cooldown |
| Saboteur | Exact trap manipulation actions, trap behavior, door-lock duration, cooldowns, and how route-blocking restrictions are enforced |
| Watcher and guards | Alert range/format, distraction range, lure targeting, duration/cooldown, patrol behavior, catch conditions, and return-to-patrol rules |
| Lockdown | Rules preventing unavoidable repeat penalties, handling overlapping triggers, and the exact blocked-screen presentation |
| Timing | Resolution when gift arrival and timer expiry coincide |

No technology stack, architecture, dependencies, or implementation plan is selected
by this document.
