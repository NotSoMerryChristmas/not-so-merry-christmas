# Release Scope

Status: Planning. This document defines scope, not implementation authorization.
Gameplay follows [GDD v0.1](GDD.md); technical boundaries follow
[ARCHITECTURE.md](ARCHITECTURE.md). Minimal tooling/workspace scaffolds exist;
application implementation has not started.

## v0.1 — Core Prototype

- Room creation and room-code joining.
- Four-player (3v1) mode: Thief, Navigator, Operator, and Saboteur.
- Random role assignment, one maze map, and random valid Thief spawn.
- Role-specific interfaces and authorized information projections.
- Real-time grid-based movement and immediate 3x3 local visibility.
- Trap detection and disabling, Saboteur mechanics, and team-wide lockdown.
- Match timer and victory conditions.
- Placeholder visuals.

Preserve applicable GDD restrictions: no diagonal movement, no unauthorized trap
visibility, no remembered Thief map or coordinates, no automatic Navigator
tracking, no trap placement directly on the Thief, no permanent blocking of all
routes, and no unavoidable repeated penalties. Victory occurs at the gift with
no extraction.

Watcher and guards are absent. Watcher duties do not transfer to other roles.
Initial match duration is 10 minutes and proposed movement cooldown is one second,
both subject to playtesting. Lockdown is an established 10-second rule.

## v0.2 — Feature Complete

- Five-player (4v1) mode, adding Watcher.
- Security guards and distraction mechanics exclusively in five-player mode.
- Gameplay balancing and interface improvements.

Retain four-player mode. Guards return to patrol after distraction. Do not
introduce cameras or additional Watcher abilities.

## v1.0 — Release

- Original character designs.
- Christmas-themed environments.
- Animations and sound effects.
- Bug fixes, playtesting, and deployment.

## Readiness

Release dates and detailed issue acceptance criteria are TBD. Resolve relevant
GDD and [contract](CONTRACTS.md) TBDs before dependent implementation. Do not infer
requirements from open questions or move later-release features into v0.1.
