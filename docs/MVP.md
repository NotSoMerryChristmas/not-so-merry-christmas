# Hackathon Release Scope

The hackathon release exclusively supports four-player 3v1: Thief, Navigator,
Operator and Saboteur. Five-player 4v1, Watcher, guards, patrol and distraction
are post-hackathon possibilities, not release requirements or blockers.

## Approved target

- Room creation/code joining, random roles and a valid random Thief spawn.
- One shared server-private maze, top-down presentation, uniform square grid and
  single-tile-wide corridors. Thief, traps, doors and gift fit one tile each.
- Immediate local 3x3 Thief visibility and cardinal movement.
- Navigator static map/gift, one local guessed-position marker and local path
  drawing/clear tools; no automatic tracking, trap information or shared pings.
- Operator eight-direction scanner and selected-direction trap disable for 5s,
  with 10s cooldown; no map or absolute player positions.
- Saboteur live map/Thief/traps/doors, place/remove trap and lock-door controls.
  Approved initial playtesting values are 6 initial / 10 maximum traps, subject
  to balancing; placement cooldown 10s, door duration/cooldown 5s/15s.
- Safe routes, non-stacking 10s heist lockdown, continuing timer, fresh recovery,
  immediate gift victory and timeout defeat; no extraction.
- Cohesive factory pixel art, English UI, accessible controls and readable tiles
  following [Visual Design](VISUAL_DESIGN.md).

## Current baseline and implementation gaps

Approved targets are not claims of completion. Server room/match mechanics,
movement/projections, abilities, lockdown and results exist. Current defaults
remain 3 initial / 3 maximum traps; Operator disables all in-range traps and the
wire protocol has no trap removal or selected-direction request. Existing Phaser
development rendering is angled, not the approved top-down target. Navigator
planning tools and final role UI are not claimed complete.

See [Contracts](CONTRACTS.md) for the unchanged implemented baseline and exact
approved migration. Documentation/review #34 precedes coordinated server/shared
implementation #35; client migration and visual tools remain #25/#26 work. This
documentation changes no code, constants, map or live protocol.

## Delivery and readiness

Complete live integration #13, verification #14 and four-player playtesting #20,
then deployment #21. Visuals #25, role polish #26, audio #27 and final four-player
readiness #28 remain tracked separately. Do not silently add target migration work
to a teammate's active integration branch. Report outstanding gaps honestly.

Relevant acceptance criteria, developer review, regression checks, information
boundaries and production smoke tests must pass before declaring readiness.
Release dates, exact fonts and final asset production remain pending. Gameplay
follows [GDD](GDD.md); technology follows [Architecture](ARCHITECTURE.md).
