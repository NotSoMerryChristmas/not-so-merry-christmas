# Roadmap

## Active hackathon scope

Deliver only four-player 3v1. [MVP](MVP.md) defines the approved target;
[GDD](GDD.md), [Visual Design](VISUAL_DESIGN.md) and [Contracts](CONTRACTS.md)
distinguish that target from the current implementation. Do not treat new target
mechanics as implemented because a reference image depicts them.

| Stage                   | Tracked work and prerequisites                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing foundation     | Workspace #1, contracts #6, rooms #2, match start #10, movement #11 and abilities/results #12 are merged; UI/Phaser foundations #3/#4 are merged                                               |
| Integration             | #13 live room/role UI and React/Phaser integration retains its authorized scope; #14 verifies multiplayer information boundaries after its existing prerequisites                              |
| Target alignment        | Subsequent coordinated work is needed for selected-direction disable, trap removal and 6/10 configuration; top-down rendering and local Navigator tools remain target gaps, not completed work |
| Four-player validation  | #20 follows #13/#14; four real players verify all roles, transitions, disconnect and privacy                                                                                                   |
| Deployment              | #21 follows #20; free production setup and four-player smoke test                                                                                                                              |
| Visual/audio completion | #25 follows #4; #26/#27 follow #13; written design rules override reference inconsistencies                                                                                                    |
| Final readiness         | #28 follows #21, #25, #26 and #27; four-player regression, balancing, privacy and production smoke tests                                                                                       |

The target alignment row records follow-up work, not new implementation issues
created by this documentation change. Protocol and server/balance changes need a
separately authorized task and affected-component-owner review before dependent
implementation. Existing client branches must not be rewritten or expanded silently.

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
