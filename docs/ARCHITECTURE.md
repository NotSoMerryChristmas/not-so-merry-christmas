# Architecture

Status: Approved engineering direction; no implementation or scaffolding yet.
[GDD.md](GDD.md) remains the gameplay authority. Its statement that it selects no
technology applies to that document; technical decisions are recorded here
without changing the GDD.

## Approved stack

| Technology | Responsibility |
| --- | --- |
| TypeScript | Client, server, and shared contracts |
| React | Lobby and role-specific interfaces |
| Vite | Client development/build tooling |
| Phaser | Maze and gameplay presentation |
| Node.js | Authoritative server runtime |
| Socket.IO | Multiplayer transport |
| Vitest | Automated tests |
| GitHub Actions | Future CI checks |

Versions, package manager, scripts, and configuration are TBD. No additional
dependency or installation is authorized by this document.

## Planned monorepo

```text
packages/
  client/    React interfaces, Phaser rendering, Socket.IO client integration
  server/    Node.js, Socket.IO handlers, canonical state and validation
  shared/    TypeScript types and contracts consumed by client and server
docs/        Design, scope, architecture, contracts, roadmap
.agents/
  skills/    Repository-local guidance
```

Package directories above are planned only, not scaffolded. Keep a simple monorepo;
do not introduce microservices or speculative layers.

Client and server depend on shared contracts, not each other's internals. Shared
contains protocol/domain types, not duplicated authoritative rules or canonical
state serialized to clients. Shared types do not replace runtime validation or
authorize disclosure of every value they describe.

## Authority and information flow

1. Client submits an action request using a reviewed contract.
2. Server validates input, sender identity, room, role, match phase, and gameplay restrictions.
3. Server alone updates canonical state and resolves movement, abilities, cooldowns, penalties, timer, and victory.
4. Server builds only information authorized for each recipient and current state.
5. React and Phaser present projections without receiving a hidden full-state broadcast.

Clients do not choose authoritative positions, roles, cooldown readiness,
penalties, or winners. UI feedback never substitutes for server validation.
Do not duplicate authoritative gameplay logic across client and server.

React owns interface presentation; Phaser owns scene presentation. Their exact
integration and lifecycle remain TBD. Neither owns canonical game state. During
lockdown the server must enforce action restrictions and restrict information
under the reviewed contract; hiding the UI alone is insufficient.

## Contract and security boundaries

[CONTRACTS.md](CONTRACTS.md) defines required areas. Review shared contracts before
dependent handlers, interfaces, or scenes. Cross-component changes require affected
component owners' review before dependent implementation.

Apply projections to snapshots, deltas, acknowledgments, errors, broadcasts, and
reconnect responses. A room code enables joining; it is not by itself proof of an
existing player's identity or role. Identity, membership, abuse limits, and
reconnect ownership require explicit contracts before implementation.

## Verification direction

Future tests cover server gameplay rules, contract compatibility, runtime input
rejection, information exposure, and relevant presentation behavior. Add transport
and reconnect integration checks when implemented. GitHub Actions will run
established checks after scaffolding defines them. No CI workflow or executable
test/build/lint commands exist yet.

## Technical decisions remaining (TBD)

- Tool/runtime versions, package manager, workspace setup, and exact scripts.
- Runtime validation approach, final event names, schemas, and type conventions.
- Session identity, room-code policy, authorization, and event-abuse limits.
- Room/start authority, role-assignment timing, and reconnect policies.
- Server scheduling/time representation, delivery/order/duplicate handling, and resynchronization.
- React/Phaser integration and local client state organization.
- Hosting, deployment, persistence needs, and CI details.

These are decision areas, not commitments to additional systems. Resolve only
what authorized work needs while preserving simple boundaries.
