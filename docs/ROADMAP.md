# Roadmap

Status: Planning. Dates and estimates are TBD. See [MVP.md](MVP.md) for release
scope, [GDD.md](GDD.md) for gameplay, and [CONTRACTS.md](CONTRACTS.md) for readiness.

## Sequencing

| Stage | Outcome and dependencies |
| --- | --- |
| Engineering foundation | Approved technical boundaries, release scope, contract structure, agent guidance; documentation only |
| Technical/contract readiness | Shared four-player contract foundation (#6); affected component owners review before dependent implementation |
| Authorized scaffolding | Establish client/server/shared workspace, exact commands, tests, and CI in separately authorized issue-based tasks |
| v0.1 — Core Prototype | Rooms/codes, random roles, one maze, valid random spawn, four-player interfaces, movement/visibility, traps/abilities, Saboteur, lockdown, timer/results, placeholder visuals |
| v0.2 — Feature Complete | Five-player mode, Watcher, guards/distraction, balancing, interface improvements |
| v1.0 — Release | Original characters, Christmas environments, animations/audio, fixes, playtesting, deployment |

This is dependency direction, not task assignment or authorization to create
issues, scaffold packages, implement CI, or build gameplay now. Resolve relevant
GDD/contract TBDs before dependent features; do not block independent work on
unrelated later decisions.

## Proposed responsibilities

Allocations remain provisional until confirmed by the team.

| Member | GitHub | Proposed responsibility |
| --- | --- | --- |
| Mustafa Emir Küçük | EmirKck434 | Backend and multiplayer |
| Sena Boncuk | SenaBoncuk | Frontend and UI/UX |
| İbrahim Alp Turan | ibrahimalp126-alt | Game engine and mechanics |
| Yaprak Aslan | yprq | Mentor |

Game engine/mechanics responsibility spans server rules and client presentation;
it does not transfer authority to Phaser. Coordinate with backend/frontend
owners at those boundaries. Cross-component contracts require affected owners'
review before dependent implementation; another developer's PR review is also
required by the team workflow.

## Tracking and release readiness

Use the existing board: Backlog → Ready → In Progress → In Review → Done. Future
implementation needs issues, acceptance criteria, dependencies, and branches/PRs
under [AGENTS.md](../AGENTS.md).

## Three-day MVP integration plan

First review the #6 contracts with Emir (server/shared), Sena (React/store), and
Ibrahim (Phaser/mechanics). Responsibilities remain subject to team confirmation.
No agent should independently redefine protocol fields, state ownership, or map
coordinates. Integrate small PRs at least twice daily from the same reviewed
contract revision. Contract changes go back through affected-owner review.

- Day 1: contract review, then parallel #2 room server, #3 mock React UI, #4 isolated
  Phaser fixture. No scope expansion is implied for those existing issues.
- Day 2: separately authorized server mechanics and role UI/live integration.
- Day 3: multiplayer bot/information-boundary tests, four-person playtest and fixes.

### Proposed additional issues (not created)

| Proposed task | Suggested lead | Dependency and acceptance focus |
| --- | --- | --- |
| Authoritative match start, roles and private map/spawn | Emir with Ibrahim | Reviewed #6 and #2; unique roles, finite valid initial traps/spawn, server-only map |
| Movement and role projections | Ibrahim with Emir | Match/map; cardinal cooldown validation, immediate local view, authorized DTOs |
| Abilities, safe routes, lockdown, timer and results | Emir with Ibrahim | Match/movement; configured cooldowns, route invariants, single terminal result |
| Live room/role UI and React/Phaser adapter | Sena with Ibrahim | #2/#3/#4 plus reviewed events; full view replacement, locked clearing, no duplicate socket |
| Bot integration and information leakage verification | Emir, all developers playtest | Implemented server/client; CONTRACTS.md verification matrix, both victory paths and disconnect |

These are proposals requiring separate authorization/issues, not work started by
the contract task. #2, #3 and #4 alone do not deliver a playable match. Bots remain
development/integration tools; reuse the planned Socket.IO client with Vitest,
without another testing framework or bot service.

Readiness requires applicable acceptance criteria, verification, preserved
information boundaries, accurate docs, and developer review. This roadmap does
not claim features are implemented or tests passed.
