# Roadmap

## Active hackathon scope

Deliver only four-player 3v1. [MVP](MVP.md) defines the approved target;
[GDD](GDD.md), [Visual Design](VISUAL_DESIGN.md) and [Contracts](CONTRACTS.md)
distinguish that target from the current implementation. Do not treat new target
mechanics as implemented because a reference image depicts them.

| Stage                   | Tracked work and prerequisites                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing foundation     | Workspace #1, contracts #6, rooms #2, match start #10, movement #11 and abilities/results #12 are merged; UI/Phaser foundations #3/#4 are merged                                                      |
| Integration             | #13 live room/role UI and React/Phaser integration retains its authorized scope; #14 verifies multiplayer information boundaries after its existing prerequisites                                     |
| Target alignment        | Contract documentation/review #34 precedes server/shared migration #35: selected-direction disable, trap removal and 6/10 defaults. #25/#26 implement consumer presentation; none is claimed complete |
| Four-player validation  | #14 follows #10/#11/#12/#13 plus #35/#25/#26; #20 follows #13/#14/#25/#26. Four real players verify the approved target, transitions, disconnect and privacy                                          |
| Deployment              | #21 follows #20; free production setup and four-player smoke test                                                                                                                                     |
| Visual/audio completion | #25 follows #4 with affected-owner review and coordinated adapter revision before changed interfaces; #26 follows #13/#35; #27 follows #13. Written rules override reference inconsistencies          |
| Final readiness         | #28 follows #21, #25, #26 and #27; four-player regression, balancing, privacy and production smoke tests                                                                                              |

The target alignment contract is exact in [Contracts](CONTRACTS.md#approved-migration-contract--not-implemented).
#35 remains blocked by #34 and affected-component-owner review. Merge shared
types, server behavior, validators, defaults and tests together; do not land a
breaking type-only PR. Coordinate same-revision client/server integration and
restart existing rooms. #13 retains its current scope and dependencies; do not
rewrite or silently expand an active branch. #25 may continue independent visual
work while its changed adapter integration waits for the reviewed #35 boundary.
No new Thief DTO fields or authored-map changes are part of this migration.

## Responsibilities and coordination

- Emir (`EmirKck434`): server/shared contracts, gameplay integration and shared
  visual direction; review authority and information boundaries.
- Sena (`SenaBoncuk`): React interfaces, menu/lobby, HUDs, typography and UI effects.
- Alp (`ibrahimalp126-alt`): Phaser presentation, top-down factory environment,
  character/environment sprites, animation and visual effects.
- Yaprak Aslan (`yprq`): mentor.

Use issue branches, small compatible PRs and frequent integration from the same
reviewed contract revision. Share contract changes with all affected producers
and consumers before implementation. Follow [AGENTS.md](../AGENTS.md) and the
existing Backlog → Ready → In Progress → In Review → Done workflow. Done requires
acceptance criteria, verification and developer review; self-review is insufficient.

## Post-hackathon possibilities

#22 five-player mode, #23 guard/Watcher mechanics and #24 five-player UI are
deferred possibilities only. Preserve their issue history and internal dependency
chain without making them blockers for the hackathon release. They are marked
Post-hackathon in the project release scope. No five-player capacity, Watcher,
guards, patrols or distraction mechanics are active delivery requirements.

Exact dates and final balancing remain pending. Track findings and blockers;
this roadmap does not claim a complete playable release or finished final assets.
