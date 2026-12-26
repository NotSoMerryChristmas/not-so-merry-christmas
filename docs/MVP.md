# Hackathon Release Scope

The hackathon release exclusively supports four-player 3v1: Thief, Navigator,
Operator and Saboteur. Five-player 4v1, Watcher, guards, patrol and distraction
are post-hackathon possibilities, not release requirements or blockers.

## Approved target

- Room creation/code joining, random roles and a valid random Thief spawn at
  least 35 static BFS moves from gift; 20 authored-map candidates qualify.
- One shared server-private maze, top-down presentation, uniform square grid and
  single-tile-wide corridors. Thief, traps, doors and gift fit one tile each.
- Immediate local 3x3 Thief visibility and cardinal movement.
- Navigator static map/gift, one local guessed-position marker and local path
  drawing/clear tools; no automatic tracking, trap information or shared pings.
- Operator eight-direction trap/locked-door scanner, selected-direction trap
  disable for 5s and door unlock, sharing a 10s cooldown; no map or absolute positions.
- Saboteur live map/Thief/traps/doors, place/remove trap and lock-door controls.
  Approved initial playtesting values are 10 initial / 15 maximum traps, subject
  to balancing; placement cooldown 10s, permanent door locks until Operator unlock,
  15s lock cooldown and 5s relock protection after unlock.
- Operator-solvable routes (initially trap-free), non-stacking 10s heist lockdown,
  continuing 5-minute timer, fresh recovery,
  immediate gift victory and timeout defeat; no extraction.
- Cohesive factory pixel art, English UI, accessible controls and readable tiles
  following [Visual Design](VISUAL_DESIGN.md).

## Current baseline and implementation gaps

Approved targets are not claims of completion. Server room/match mechanics,
movement/projections, abilities, lockdown and results exist. Server/shared
implements 10 initial / 15 maximum traps, scan-token-bound single-target Operator
disable/unlock and trap removal. Live React/Phaser integration includes top-down
rendering, Navigator local planning, distinct trap/door radar selections, expiry
feedback, fit/zoom maps, keyboard trap placement and lifecycle focus handling.
The factory theme uses a static conveyor. These implementations still require
final same-revision human multiplayer and accessibility verification.

See [Contracts](CONTRACTS.md) for the exact implemented server/shared migration
#35 following #34 and the permanent-door migration #59. Client controls and visual
tools are implemented; declarations and automated tests do not replace human
integration verification. Deploy matching revisions and restart rooms/reload
clients for breaking Operator request and door-state changes.

## Delivery and readiness

Complete live integration #13, verification #14 and four-player playtesting #20,
then deployment #21. Visuals #25 and role polish #26 are implemented; their final
human verification remains distinct from implementation. Audio #27 and final
four-player readiness #28 remain tracked separately. Do not silently add target migration work
to a teammate's active integration branch. Report outstanding gaps honestly.

Relevant acceptance criteria, developer review, regression checks, information
boundaries and production smoke tests must pass before declaring readiness.
Release dates, exact fonts and final asset production remain pending. Gameplay
follows [GDD](GDD.md); technology follows [Architecture](ARCHITECTURE.md).
