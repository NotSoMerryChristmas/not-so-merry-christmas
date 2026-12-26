# Architecture

Status: approved engineering direction for a four-player-only hackathon release.
Server room/gameplay mechanics and client UI/Phaser foundations exist; live client
integration and the latest approved design targets are not claimed complete.
[GDD.md](GDD.md) remains the gameplay authority. Its statement that it selects no
technology applies to that document; technical decisions are recorded here
without changing the GDD.

## Approved stack

| Technology     | Responsibility                       |
| -------------- | ------------------------------------ |
| TypeScript     | Client, server, and shared contracts |
| React          | Lobby and role-specific interfaces   |
| Vite           | Client development/build tooling     |
| Phaser         | Maze and gameplay presentation       |
| Node.js        | Authoritative server runtime         |
| Socket.IO      | Multiplayer transport                |
| Vitest         | Automated tests                      |
| GitHub Actions | Future CI checks                     |

Node.js 24 LTS and pnpm 10.34.10 are established. Exact development-tool versions
are pinned in package.json and pnpm-lock.yaml; installation/check commands are in
[README.md](../README.md). No additional dependency is authorized by this document.

## Monorepo boundaries

```text
packages/
  client/    React interfaces, Phaser rendering, Socket.IO client integration
  server/    Node.js, Socket.IO handlers, canonical state and validation
  shared/    TypeScript types and contracts consumed by client and server
docs/        Design, scope, architecture, contracts, roadmap
.agents/
  skills/    Repository-local guidance
```

Keep the existing simple monorepo;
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
adapter/lifecycle are defined in CONTRACTS.md and shared adapter.ts. Neither
owns canonical game state. During
lockdown the server must enforce action restrictions and restrict information
under the reviewed contract; hiding the UI alone is insufficient.

## Contract and security boundaries

[CONTRACTS.md](CONTRACTS.md) defines required areas. Review shared contracts before
dependent handlers, interfaces, or scenes. Cross-component changes require affected
component owners' review before dependent implementation.

Apply projections to snapshots, deltas, acknowledgments, errors, broadcasts, and
reconnect responses. A room code enables joining; it is not by itself proof of an
existing player's identity or role. CONTRACTS.md defines connection-scoped identity,
membership, request limits, strict errors, ordered events, and cancellation instead
of reconnect recovery for the four-player MVP. Existing server behavior follows
that baseline; approved target differences are explicitly listed in CONTRACTS.md.

Shared exports only DTO/event/adapter types and public balance/rule defaults.
The real gameplay asset, spawn candidates, traps and canonical state stay in
server-only modules. MapDto may be sent only to Navigator/Saboteur. React owns
the socket/store; Phaser receives full replacement views or null and has no
transport. See CONTRACTS.md for exact ownership and lifecycle requirements.

## Verification direction

Future tests cover server gameplay rules, contract compatibility, runtime input
rejection, information exposure, and relevant presentation behavior. Add transport
and reconnect integration checks when implemented. The minimal GitHub Actions
workflow runs typecheck, Vitest, ESLint, and Prettier checks on PRs and main pushes.
See README.md for actual existing development and verification commands.

## Technical decisions remaining (TBD)

- Integrate React/Phaser consumers with the exact [Contracts](CONTRACTS.md#approved-migration-contract) implemented in #35 following #34. Shared types, server behavior, validators and tests move together; future cross-component changes still require affected-owner review.
- Playtest the implemented 10/15 trap defaults and stale-selection cooldown consumption; preserve initializer/route invariants when balancing.
- Integrate the top-down square-tile renderer with live authorized views, retaining zero-based x-right/y-down coordinates and server map authority.
- Client store/component organization within the reviewed React/Phaser adapter boundary.
- Hosting, deployment, persistence needs, and future application-specific CI checks.

These are decision areas, not commitments to additional systems. Resolve only
what authorized work needs while preserving simple boundaries.

## Visual and release boundaries

Follow [Visual Design](VISUAL_DESIGN.md) for the top-down target, one-tile entity
footprints and single-tile-wide corridors. Navigator and Saboteur consume the same
underlying map geometry; only authorized dynamic overlays differ. Navigator receives
no live door lock state. Local Navigator annotations are client-only guesses, not
server tracking or shared pings. No topology, renderer or shared type is changed by
this documentation revision. A topology compliance gap must be reported for a
separate task, not corrected by copying a reference image's maze.

Only four-player 3v1 belongs to the hackathon release. Watcher, guards and
five-player contracts/UI are post-hackathon possibilities, not architectural
requirements or release blockers. See [MVP](MVP.md) and [Roadmap](ROADMAP.md).

## Permanent lock migration (#59)

Shared/server now define token-bound Operator unlock and boolean Saboteur lock
state with relock-protection duration. Existing render/audio/lock-control consumers
are migrated together. Operator transport/store/radar integration is included; coordinate
with active frontend PRs and deploy the reviewed revision atomically after that
work. No sentinel lock duration, automatic opening timer or new service is used.
