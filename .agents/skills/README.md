# Repository-local Skills

These skills support [AGENTS.md](../../AGENTS.md). Load the matching SKILL.md
before work in its scope, or request a skill by name. Combine relevant skills for
cross-component changes; do not load every skill for every task.

| Skill | Use for |
| --- | --- |
| [game-contract](game-contract/SKILL.md) | Shared types/events, room/match state, compatibility |
| [game-mechanics](game-mechanics/SKILL.md) | Movement, visibility, traps, abilities, cooldowns, lockdown, victory |
| [multiplayer-security](multiplayer-security/SKILL.md) | Socket.IO, requests, membership, projections |
| [phaser-development](phaser-development/SKILL.md) | Maze rendering, tilemaps, sprites, scenes |
| [frontend-development](frontend-development/SKILL.md) | React, lobby/role UI, accessibility, responsive layout |
| [refactor-clean](refactor-clean/SKILL.md) | Behavior-preserving cleanup |
| [security-review](security-review/SKILL.md) | Security-sensitive multiplayer review |
| [pr-prepare](pr-prepare/SKILL.md) | Issue scope, diff, verification, documentation, PR preparation |

## Usage

References inside skills to AGENTS.md or docs/ paths are repository-root relative.
Follow the GDD, architecture, and contracts. TBDs remain unresolved. Skills do
not authorize implementation or external actions; planning-only tasks use their
planning/review steps. These files do not imply automatic registration by any
agent platform; AGENTS.md provides explicit routing.

## Provenance

All eight skills are original project-specific instructions written from this
project's approved requirements and repository documents. No third-party skill
content was copied; no external authorship or license provenance is claimed.
