# Not So Merry Christmas

A browser-based, Christmas-themed asymmetric multiplayer heist game with
top-down target presentation and real-time grid-based movement. A heist team coordinates
through distinct roles to reach a golden gift while a Saboteur opposes them.
The hackathon release supports only four-player 3v1. Five-player/Watcher/guard
features are deferred post-hackathon possibilities, not active requirements.

Development is in progress. Server mechanics and client foundations exist;
live integration and the latest approved target changes are not claimed complete.

See the [Game Design Document](docs/GDD.md) for approved target mechanics,
provisional balancing values, and unresolved design decisions.

## Engineering Foundation

Approved stack: TypeScript, React, Vite, Phaser, Node.js, Socket.IO, Vitest, and
GitHub Actions. The monorepo separates `packages/client`,
`packages/server`, and `packages/shared`. The server owns canonical game state;
clients request actions and receive only role-authorized information.

- [Release scope](docs/MVP.md)
- [Architecture and planned structure](docs/ARCHITECTURE.md)
- [Multiplayer contract foundation](docs/CONTRACTS.md)
- [Roadmap and provisional responsibilities](docs/ROADMAP.md)
- [Production build and Render Free runbook](docs/DEPLOYMENT.md)
- [Agent guide](AGENTS.md) and [local skill catalog](.agents/skills/README.md)

See [Visual Design](docs/VISUAL_DESIGN.md) for the approved references and
[Contracts](docs/CONTRACTS.md) for target-versus-implementation differences.
Server/shared implements 6 initial / 10 maximum traps, selected-direction
Operator disable with 5-second opaque scan tokens, and Saboteur trap removal.
See the [contract migration](docs/CONTRACTS.md#approved-migration-contract).
These are initial playtesting values. React controls and Phaser planning tools
remain consumer integration work in #25/#26, not completed UI features.

## Local Development

Prerequisites: Node.js 24 LTS, npm (included with Node), and Git. Clone the private
repository using your GitHub access, then work from its root:

```sh
git clone https://github.com/NotSoMerryChristmas/not-so-merry-christmas.git
cd not-so-merry-christmas
npx --yes pnpm@10.34.10 install --frozen-lockfile
```

The repository pins pnpm 10.34.10. If that version is already installed, use
`pnpm` in place of `npx --yes pnpm@10.34.10` below. No global installation is
required. Node 24 is declared in `.node-version` and enforced during installation.

```sh
npx --yes pnpm@10.34.10 typecheck
npx --yes pnpm@10.34.10 test
npx --yes pnpm@10.34.10 lint
npx --yes pnpm@10.34.10 format:check
```

All checks should exit successfully. Typecheck builds declaration files and
incremental metadata under ignored package `dist/` directories; it does not
produce runnable applications. The smoke test verifies that the client can
resolve and load the shared TypeScript workspace package.

For a local test feedback loop, use `npx --yes pnpm@10.34.10 test:watch` (quit with
`q`). Apply source/configuration formatting with `npx --yes pnpm@10.34.10 format`.
The React menu and lobby connect to the live lobby server (below); the
isolated Phaser preview uses the same Vite server.

Client and server depend on `@nsmc/shared` through pnpm workspace links. Package
TypeScript project references build shared declarations first; package root
directories and ESLint import restrictions prevent crossing application internals.
Shared must not depend on either application. The shared gameplay contract baseline
is defined in `packages/shared/src` and [CONTRACTS.md](docs/CONTRACTS.md);
server/shared migration is implemented; live UI, planning tools and visual integration remain pending.

CI runs the same four checks for pull requests and pushes to `main` in one
standard Ubuntu job, with a timeout and cancellation of superseded runs. It uses
GitHub Actions included quota, configures no paid runner or service, and changes
no billing settings. If included quota is exhausted, report the blocker rather
than enabling paid usage.

### Client (live menu and lobby)

Start the [lobby server](#lobby-server) first, then in a second terminal:

```sh
npx --yes pnpm@10.34.10 --filter @nsmc/client dev
```

Open the URL Vite prints. The menu creates, joins and leaves real rooms: the
client opens one same-origin Socket.IO connection on the first room request, and
Vite forwards `/socket.io` to the server on `127.0.0.1:3001` in development
(`packages/client/vite.config.ts`). Automatic reconnection is disabled; after a
lost connection the next request opens a new connection starting at requestId 1,
with no retained room. Open several browser windows to see the shared lobby
list. With four players the host starts the match; each window then shows only
its own role screen from the server snapshot (timer, lockdown, Thief move buttons
and arrow/WASD keys, Operator scanner, Saboteur trap count and door locks) and the
result screen. Role maps need the Phaser adapter factory (`createPhaserAdapter`,
#25); until `main.tsx` passes one, the map area shows a status message. Operator
selected-direction disable, Saboteur trap removal and Navigator tools are #26.

The room boundary is `packages/client/src/room/client.ts`; `main.tsx` selects
the live `socketClient.ts`. The mock client remains for Vitest only.

### Phaser maze preview (development only)

Run the client command above and open `/maze.html` on the URL printed by Vite.
The default page still opens the menu. The preview has its own React root
and a synthetic 9 × 7 fixture in `packages/client/src/dev/maze.ts`. Rows use
`tiles[y][x]` order. This existing development proof still draws an angled view;
the approved top-down target is not implemented by this documentation update.
No server, gameplay map,
role view, or action callbacks are involved. The production build uses only
the normal menu entry.

To check cleanup, alternate **Unmount** and **Mount**. After a frame, expect
zero canvases while unmounted and one angled maze with raised teal walls and
gold floors while mounted. Check that window and document listener counts
return to baseline and the animation loop stops after unmount.

Issue #4 verification against main `4b4b699dfcf56f9c8ee41f8f9b7285fbde8e8136`:
typecheck, 303 Vitest tests, lint, format check and client build passed.
The build contained only the menu entry. In headless Edge, ten toggle cycles
left one canvas and one pending animation frame when mounted, zero of each
after unmount, and no accumulated Phaser listeners. Desktop and narrow viewport
screenshots were visually inspected. Vitest uses a mocked game for early
unmount and repeated disposal checks.

### Lobby server

From the repository root after installation:

```sh
npx --yes pnpm@10.34.10 --filter @nsmc/server dev
```

This uses the existing Vite tooling to bundle the server/shared TypeScript, then
starts Node at `http://127.0.0.1:3001`. Stop with Ctrl+C; restart after edits.
Set `PORT` in your shell to use another port. No browser UI or health page exists
yet. The server supports room/start, movement and all four four-player abilities;
use the exact ACK/event contracts in docs/CONTRACTS.md. See the
[server notes](packages/server/README.md) for map format, initialization and
departure behavior. Server movement/projections and trap/gift transitions are available;
abilities and automatic timer expiry are available. Rooms are memory-only;
restart loses all memberships. No reconnect recovery or accounts are provided.

The server is bound to loopback for local development; remote browser deployment
and cross-origin configuration remain outside this issue. Tests use real
Socket.IO clients on ephemeral loopback ports with automatic reconnection disabled.
Run `npx --yes pnpm@10.34.10 test` to verify creation/joining, capacity, strict
payloads, identity, request IDs/rate limiting, ACK ordering, host transfer, leave,
and disconnect, plus server movement, projections, lockdown and terminal results.
Browser integration and the full gameplay loop remain incomplete.

## Development Team

- Mustafa Emir Küçük
- Sena Boncuk
- İbrahim Alp Turan

## Mentor

- Yaprak Aslan
