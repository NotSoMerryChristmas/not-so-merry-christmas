# Roadmap

Status: Planning. Dates and estimates are TBD. See [MVP.md](MVP.md) for release
scope, [GDD.md](GDD.md) for gameplay, and [CONTRACTS.md](CONTRACTS.md) for readiness.

## Sequencing

| Stage | Outcome and dependencies |
| --- | --- |
| Engineering foundation | Approved technical boundaries, release scope, contract structure, agent guidance; documentation only |
| Technical/contract readiness | Resolve decisions required by upcoming work, confirm reviewers, review shared contracts before dependent implementation |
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

Readiness requires applicable acceptance criteria, verification, preserved
information boundaries, accurate docs, and developer review. This roadmap does
not claim features are implemented or tests passed.
