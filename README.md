# Not So Merry Christmas

A browser-based, Christmas-themed asymmetric multiplayer heist game with an
angled 2D perspective and real-time grid-based movement. A heist team coordinates
through distinct roles to reach a golden gift while a Saboteur opposes them.
The game has separate 4-player (3v1) and 5-player (4v1) modes.

Currently in the planning stage. Minimal workspace scaffolds and development
checks are available; application and gameplay implementation have not started.

See the [Game Design Document v0.1](docs/GDD.md) for confirmed mechanics,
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
- [Agent guide](AGENTS.md) and [local skill catalog](.agents/skills/README.md)

The four-player prototype precedes five-player features and the final release.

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
There are no application development servers or application build commands yet;
React, Phaser, and Socket.IO applications belong to Issues #2, #3, and #4.

Client and server depend on `@nsmc/shared` through pnpm workspace links. Package
TypeScript project references build shared declarations first; package root
directories and ESLint import restrictions prevent crossing application internals.
Shared must not depend on either application. The shared gameplay contract baseline
is defined in `packages/shared/src` and [CONTRACTS.md](docs/CONTRACTS.md);
runtime gameplay implementation has not started.

CI runs the same four checks for pull requests and pushes to `main` in one
standard Ubuntu job, with a timeout and cancellation of superseded runs. It uses
GitHub Actions included quota, configures no paid runner or service, and changes
no billing settings. If included quota is exhausted, report the blocker rather
than enabling paid usage.

## Development Team

- Mustafa Emir Küçük
- Sena Boncuk
- İbrahim Alp Turan

## Mentor

- Yaprak Aslan
