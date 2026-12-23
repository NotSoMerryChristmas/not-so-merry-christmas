# Not So Merry Christmas

A browser-based, Christmas-themed asymmetric multiplayer heist game with an
angled 2D perspective and real-time grid-based movement. A heist team coordinates
through distinct roles to reach a golden gift while a Saboteur opposes them.
The game has separate 4-player (3v1) and 5-player (4v1) modes.

Currently in the planning stage. The engineering direction is approved; application
implementation, scaffolding, dependency setup, and CI have not started.

See the [Game Design Document v0.1](docs/GDD.md) for confirmed mechanics,
provisional balancing values, and unresolved design decisions.

## Engineering Foundation

Approved stack: TypeScript, React, Vite, Phaser, Node.js, Socket.IO, Vitest, and
GitHub Actions. The planned monorepo separates `packages/client`,
`packages/server`, and `packages/shared`. The server owns canonical game state;
clients request actions and receive only role-authorized information.

- [Release scope](docs/MVP.md)
- [Architecture and planned structure](docs/ARCHITECTURE.md)
- [Multiplayer contract foundation](docs/CONTRACTS.md)
- [Roadmap and provisional responsibilities](docs/ROADMAP.md)
- [Agent guide](AGENTS.md) and [local skill catalog](.agents/skills/README.md)

Versions, package manager, setup commands, and executable checks are TBD.
The four-player prototype precedes five-player features and the final release.

## Development Team

- Mustafa Emir Küçük
- Sena Boncuk
- İbrahim Alp Turan

## Mentor

- Yaprak Aslan
