# Not So Merry Christmas

**Steal the gift. Ruin Christmas.**

**[Play online](https://not-so-merry-christmas.onrender.com)** — free hosting may
need about a minute to wake up. Create a room, share its code with three friends,
and start when all four have joined. Use external voice communication.

A browser-based Christmas heist for four players: three teammates with different
information face one Saboteur inside a dark gift factory. The Thief sees only
nearby corridors, the Navigator guides by voice, and the Operator warns about
traps. The Saboteur sees the chase and tries to run out the clock.

Top-down pixel art and real-time square-grid movement support a game about
communication under pressure. The current release supports **four-player 3v1**
matches. Potential future enhancements include five-player support, additional
roles and guard mechanics.

## How the heist works

Roles are assigned randomly when the host starts a room with exactly four players.
Use external voice communication: there is no in-game chat, account system or
reconnect recovery.

| Role          | Authorized information                                                                                | Controls                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Thief**     | Immediate 3×3 terrain and local wall motifs, no traps, global map, coordinates or exploration history | Arrow keys, WASD, on-screen direction buttons or an adjacent walkable canvas tile; one cardinal tile per accepted move, initially a 1-second cooldown          |
| **Navigator** | Full static maze and gift location; no automatic Thief position, traps or live door lock states       | Guide the Thief by voice. Guess and Path buttons place a private marker and route on your own map; Clear guess/path remove them. Nothing is sent to the server |
| **Operator**  | Nearby trap and locked-door radar; no global map, absolute position or trap IDs                       | Select a radar target and disable a trap or unlock a door within the 5-second scan window; both actions share a 10-second cooldown                             |
| **Saboteur**  | Full maze, live Thief position, traps and door states                                                 | Click/tap an eligible floor to request a trap, an installed trap (or its Remove button) to request removal, or an open door/the door buttons to request a lock |

The heist team wins immediately when the Thief reaches the golden gift. The
Saboteur wins if the initial **5-minute** timer expires first. There is no
extraction phase. An active trap is consumed on entry and causes a **10-second
team-wide lockdown**: heist controls and information disappear while the timer
continues; Saboteur stays active. Disconnecting or leaving during play cancels
the room rather than declaring a winner.

Locked doors remain locked until the Operator unlocks them.

Server ability defaults are 5-second selected-trap disable / 10-second Operator
cooldown, 10 initial / 15 maximum installed traps, 10-second placement cooldown,
and permanent door lock / 15-second lock cooldown, with 5-second protection after Operator unlock. Placement and locks preserve an Operator-solvable
route, allowing obstacles on the last clear path. These balancing values remain subject to playtesting; the confirmed
lockdown rule is unchanged. See [GDD](docs/GDD.md) and
[Contracts](docs/CONTRACTS.md) for exact rules and the target/current distinction.

## Run locally

Prerequisites: **Node.js 24 LTS**, npm, Git and access to this private repository.
The workspace pins **pnpm 10.34.10**; no global pnpm installation is required.

```sh
git clone https://github.com/NotSoMerryChristmas/not-so-merry-christmas.git
cd not-so-merry-christmas
npx --yes pnpm@10.34.10 install --frozen-lockfile
```

From the repository root, start the server in one terminal:

```sh
npx --yes pnpm@10.34.10 --filter @nsmc/server dev
```

Start the client in a second terminal:

```sh
npx --yes pnpm@10.34.10 --filter @nsmc/client dev
```

Open the URL Vite prints. Enter a display name and choose **Create room**; the
other three players enter a name and the room code, then choose **Join room**.
The host chooses **Start match** once all four appear. Each client receives its
own role screen. The result screen provides **Back to menu**; a new room is needed
for another match.

For a single-machine check, use four separate browser windows/tabs. Four-person
play needs four human players; extra local windows are not that validation.
The development server is loopback-only and Vite proxies `/socket.io` to
`127.0.0.1:3001`; these instructions do not expose it to remote devices. Remote
play is available through the live link above. Rooms exist only in
memory and are lost on server restart. Stop servers with Ctrl+C; restart the
development server after server edits.

Developer checks, preview instructions, troubleshooting details and historical
verification records are in the [Developer Guide](docs/DEVELOPER_GUIDE.md).

## Current implementation status

The four-player release is deployed on Render Free. Verification includes local
four-session playtesting, automated regressions and a live multiplayer smoke
test confirmed by the project owner. Four distinct human testers, detailed deployed network
inspection and 8/12-player load tests are not verified. Rooms are in memory;
free hosting can sleep or restart, and reconnect recovery is not supported.
See [multiplayer verification](docs/MULTIPLAYER_TESTING.md) and the
[deployment runbook](docs/DEPLOYMENT.md).

## Architecture and stack

TypeScript throughout; React/Vite for interfaces, Phaser for map presentation,
Node.js/Socket.IO for multiplayer, Zod for runtime validation, Vitest for tests,
and GitHub Actions for CI. pnpm workspaces separate `packages/client`,
`packages/server` and `packages/shared` contracts.

The server owns canonical state and validates actions. Clients request actions
and receive only role-authorized projections; they never receive a hidden full
state for UI filtering. Rendering and local Navigator annotations do not own
gameplay truth. See [Architecture](docs/ARCHITECTURE.md) and
[Contracts](docs/CONTRACTS.md).

## Team and mentor

- **Mustafa Emir Küçük** (`EmirKck434`) — backend, multiplayer and integration.
- **Sena Boncuk** (`SenaBoncuk`) — frontend and UI/UX.
- **İbrahim Alp Turan** (`ibrahimalp126-alt`) — Phaser, visuals and animation.
- **Yaprak Aslan** (`yprq`) — mentor.

## Assets and provenance

Current gameplay artwork uses the approved #42 PNG pack: generated artwork and
programmatic pixel processing/drawing in ChatGPT for this project. See the
[art provenance](packages/client/src/assets/issue42/README.md) and
[checksum manifest](packages/client/src/assets/issue42/manifest.json). No external
asset sources are claimed; this does not establish legal clearance or an
originality guarantee. Character resemblance still needs review before public
distribution. See [wall decorations and visibility](docs/ISSUE_73_DECOR_REVIEW.md).

The prepared [audio pack](assets/audio/README.md) records original composition,
arrangement and synthesis/effects authored by OpenAI Codex in `assets/audio/render.ts`,
without external samples/recordings or third-party scores. It declares project
use, not a public redistribution license. Audio is integrated; browsers may
require a user interaction before playback.

[Visual references](docs/VISUAL_DESIGN.md) guide atmosphere and composition, not
authoritative map layouts or production-ready assets. Krillion is an interface
inspiration only; its branding/assets are not copied. No repository-wide license
or additional asset permissions are granted by this README.

## Project documentation

- [GDD](docs/GDD.md) — [MVP scope](docs/MVP.md) — [Roadmap](docs/ROADMAP.md)
- [Visual design](docs/VISUAL_DESIGN.md) — [Developer Guide](docs/DEVELOPER_GUIDE.md)
- [Production/deployment runbook](docs/DEPLOYMENT.md)
- [Multiplayer verification](docs/MULTIPLAYER_TESTING.md) — [Demo plan](docs/DEMO_PLAN.md)
- [Agent guide](AGENTS.md) — [Local skills](.agents/skills/README.md)
