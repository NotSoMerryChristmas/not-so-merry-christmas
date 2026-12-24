# Engineering Guide for Agents

## Project overview and source of truth

Not So Merry Christmas is a browser-based asymmetric multiplayer heist game in
development. Server mechanics and client foundations exist; approved target gaps
remain documented. Do not start application implementation or scaffolding unless
the current task authorizes it.

- [GDD](docs/GDD.md): primary gameplay reference; preserve confirmed decisions, provisional values, and TBDs.
- [MVP](docs/MVP.md): approved release scope.
- [Architecture](docs/ARCHITECTURE.md): approved stack and component boundaries.
- [Contracts](docs/CONTRACTS.md): shared contract structure and protocol TBDs.
- [Roadmap](docs/ROADMAP.md): sequencing and provisional responsibilities.
- Relevant frontend/Phaser visual work must follow [Visual Design](docs/VISUAL_DESIGN.md) and its embedded approved references, within existing issue scope and gameplay information boundaries.

The GDD selects no technologies itself; subsequent technical decisions live in
ARCHITECTURE.md. Do not invent mechanics or silently resolve conflicting
requirements. Seek clarification before work dependent on a blocking ambiguity.

## Technology stack

Use TypeScript, React, Vite, Phaser, Node.js, Socket.IO, Vitest, and GitHub Actions.
No additional dependencies or technology replacements without an established
decision. Use Node.js 24 LTS and pnpm 10.34.10; exact tooling versions are pinned
in package.json and pnpm-lock.yaml. See README.md for installation and checks.

## Contract-first development

Read CONTRACTS.md before changing shared types, events, or state boundaries.
Resolve blocking TBDs and review contracts before dependent implementation.
Changes affecting multiple components require affected component owners' review
before dependent implementation begins. Confirm reviewers while responsibilities
remain provisional. Check every producer and consumer for compatibility and
document migration needs. Do not invent final events, payloads, or gameplay rules.

## Repository structure and component boundaries

The workspace separates existing components and their authority:

- `packages/client`: React interfaces, Phaser presentation, and action requests.
- `packages/server`: Node.js/Socket.IO, canonical state, validation, gameplay rules, and projections.
- `packages/shared`: TypeScript types and explicit contracts, not a duplicated authoritative game engine.

Client and server consume shared contracts, not each other's internals. Keep
modules focused and avoid unnecessary layers. Never duplicate authoritative
gameplay logic in clients or expose server-private state as a public payload.

## Language and naming conventions

Documentation, code identifiers, issues, and PR descriptions use English.
Communicate with developers in Turkish unless requested otherwise; preserve
standard English engineering terminology. Use descriptive names; exact event,
type, and file conventions remain TBD until contracts/scaffolding establish them.

## Multiplayer security

The server owns canonical state. Clients submit action requests, never
authoritative state changes. Server-side runtime validation must check payloads,
identity, room membership, role, match phase, movement, abilities, cooldowns,
lockdown, and victory as applicable. TypeScript types are not runtime validation.

Construct explicit role-authorized projections on the server. Never send hidden
information and rely on UI filtering. Check snapshots, deltas, acknowledgments,
errors, broadcasts, and reconnect responses. Never commit credentials or secrets
or expose them in logs, examples, or browser bundles. Resolve session identity,
abuse controls, and reconnect contracts before implementing those paths.

## Testing and verification

From the repository root use pnpm 10.34.10: `pnpm typecheck`, `pnpm test`,
`pnpm lint`, and `pnpm format:check`. README.md documents the equivalent npx
commands when pnpm is not globally installed. Vitest provides `pnpm test:watch`
for local feedback. No application build/dev commands exist yet. Do not invent
results. Report actual results, skipped checks, and environment limitations.

Test normal, boundary, and failure paths. Relevant multiplayer coverage includes
forged actions, wrong room/role, information leakage, invalid movement, cooldown
bypass, lockdown, timer/victory boundaries, and reconnect behavior. Check affected
contract producers/consumers. For documentation-only work check scope, links,
consistency, and preservation of established decisions.

## Issue and Kanban management

Every implementation task must correspond to a GitHub issue. Use the existing
[organization project](https://github.com/orgs/NotSoMerryChristmas/projects/1):
Backlog → Ready → In Progress → In Review → Done.

Respect dependencies; do not start blocked tasks without explicit permission.
Move authorized tasks to In Progress when work begins and In Review when a PR
opens. Done requires acceptance criteria and completed review. Report blockers,
not silent scope changes. These rules do not authorize issue creation or board
changes outside the current task's scope.

## Git workflow

- Each subsequent task uses its own branch: `feat/<issue-number>-<topic>`, `fix/<issue-number>-<topic>`, `docs/<issue-number>-<topic>`, `chore/<issue-number>-<topic>`, `test/<issue-number>-<topic>`, or `refactor/<issue-number>-<topic>`.
- Use Conventional Commits. PRs target `main`; prefer squash merging.
- Require review by at least one other developer as a team workflow rule. This does not imply GitHub branch protection is configured.
- PR descriptions include related issue, rationale, verification results, and known limitations. Use `Closes #N` only when fully resolving the issue.
- Inspect branch/status and diffs before changes, and staged scope/secrets before committing.
- Do not modify unrelated files, overwrite another developer's work, force-push, or rewrite shared history.
- Commit, push, PR creation, and merge need task authorization. Never post GitHub comments on a developer's behalf.

## Definition of Done

- Issue acceptance criteria are satisfied.
- Relevant tests and checks pass; new behavior and relevant failure scenarios have appropriate coverage.
- Documentation matches actual behavior.
- Multiplayer information boundaries are preserved.
- No secrets or unrelated changes are committed.
- Another developer reviewed the implementation.
- The developer can explain the submitted changes.

Report unmet criteria. Agent self-review does not replace developer review.

## Skill routing

Load the relevant local SKILL.md before work in its scope; combine only those
needed. See the [catalog and provenance](.agents/skills/README.md).

| Task | Skill |
| --- | --- |
| Shared types/events, room/match state, component contracts | [game-contract](.agents/skills/game-contract/SKILL.md) |
| Movement, visibility, traps, abilities, penalties, victory | [game-mechanics](.agents/skills/game-mechanics/SKILL.md) |
| Socket.IO handlers, actions, membership, projections | [multiplayer-security](.agents/skills/multiplayer-security/SKILL.md) |
| Maze rendering, tilemaps, sprites, scenes | [phaser-development](.agents/skills/phaser-development/SKILL.md) |
| React, lobby/role UI, responsive layout | [frontend-development](.agents/skills/frontend-development/SKILL.md) |
| Focused cleanup, dead code, duplication | [refactor-clean](.agents/skills/refactor-clean/SKILL.md) |
| Security-sensitive and multiplayer-boundary review | [security-review](.agents/skills/security-review/SKILL.md) |
| Preparation before opening a PR | [pr-prepare](.agents/skills/pr-prepare/SKILL.md) |

Skills guide work; they do not authorize implementation, dependencies, external
actions, or gameplay changes.

## Agent autonomy and approval rules

Routine actions within authorized scope, including reading, diff inspection,
scoped edits, and relevant checks, need no repeated confirmation. Honor existing
task authorization for scoped external operations.

Stop for genuinely blocking ambiguities, destructive operations, permission
changes, unexpected costs, or scope expansion. Never bypass sandbox/platform
security controls; use supported approval mechanisms where needed. Never claim
unperformed checks passed. Report assumptions, limitations, unresolved decisions,
and actual verification results.
