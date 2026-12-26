# Developer Guide

Detailed development and preview instructions moved from the project introduction.
The historical verification records below apply only to their named revisions;
they do not establish current release readiness. Start with [README](../README.md)
for the current player-facing scope and known UI gaps.

## Local development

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
The lobby server command is documented below. The React menu and lobby use the live server (below); the
isolated Phaser preview uses the same Vite server.

Client and server depend on `@nsmc/shared` through pnpm workspace links. Package
TypeScript project references build shared declarations first; package root
directories and ESLint import restrictions prevent crossing application internals.
Shared must not depend on either application. The shared gameplay contract baseline
is defined in `packages/shared/src` and [CONTRACTS.md](CONTRACTS.md);
server/shared migration is implemented. The live UI/Phaser foundation and the Operator, Saboteur removal and Navigator controls are merged; remaining polish belongs to #26.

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
result screen. Thief, Navigator and Saboteur maps use the #25 Phaser adapter
(`createPhaserAdapter`, passed in `main.tsx`). The map follows the store
directly, so lockdown, Operator, finish, room closure and a lost connection
clear the world and its input in the same update; heist gameplay requests are
not sent while locked.

Role controls (#26): the Operator picks a detected scanner direction; the store
keeps that scan's token and a local estimate of 5 s from its receipt, never
moving the choice to a newer scan. It clears on use, rejection, a vanished
direction, lockdown, a new match, finish, closure and disconnect, and an expired
choice is not sent. The Saboteur removes a trap by tapping it or with its Remove
button; only IDs from its own trap list are sent. Navigator Guess/Path/Clear
buttons call the adapter's local tools and send nothing.

Styling (#26): `packages/client/src/styles.css` applies the approved Midnight
Factory palette from [Visual Design](VISUAL_DESIGN.md) with sharp panels and a
system monospace stack; the pixel font is still TBD, so no font is bundled.
The menu shows Host a heist / Join a heist / How to play first; name and room
code inputs appear only after a choice. Maps keep their aspect ratio and fit the
panel (narrow screens cap height at 70vh; full-map desktop roles use the
available workspace described below), so the whole maze is visible without
sideways scrolling; the Thief's 3×3 view is centred and enlarged, and
the map box is hidden during lockdown. The conveyor is static for all motion
preferences.

### Interface accessibility and layout checks (#26)

Keyboard and focus:

- Every control is a native button, input, select or form with a visible
  label or accessible name; focus shows a 3px cream outline.
- Menu: a choice moves focus to the name field; Back and returning from a
  lobby focus Host a heist. Lobby, role and result screens focus their heading.
- Thief: arrow keys/WASD or the four buttons. Operator: Tab to a detected
  trap or locked-door direction, Enter to select, then Disable trap or Unlock door. Saboteur: Column/Row selects
  and Place trap, Remove per trap, Lock per door.
- Navigator: select Guess or Path to focus the map. Arrow keys move the
  highlighted tile; Enter/Space places a guess or starts a path. In Path mode,
  arrow keys extend or backtrack one adjacent tile. Pointer and touch gestures
  remain available.
- When lockdown removes the focused control, focus moves to the lockdown
  message; when recovery removes the message, focus returns to the role heading.

Layout: maps fit the panel; Zoom in draws Navigator/Saboteur tiles at about
44px and scrolls the map box, not the page. Measured in headless Chrome with
canvases at the adapter's sizes: at 375px wide a 21×21 map fits as 281px
(about 13px tiles) or 924px zoomed; at 1280px it fits as 630px.

Text and control contrast (WCAG 2.x ratios for the theme colours): text on
panel 11.2:1, primary button text 6.4:1, gold labels/links 7.4:1, hint text
8.4:1, error text 11.9:1; the small red title line is 4.1:1 and is kept at
bold large-text size; input borders 3.2:1 and secondary button borders 3.8:1.

The user-reported local multiplayer run on 2026-12-26 passed Navigator Guess/Path
keyboard controls across four independent browser sessions operated by two
people (see [Multiplayer verification](MULTIPLAYER_TESTING.md)). The exact
tested commit and browser/OS versions were not recorded. Focus styling and
screen-reader announcements were not confirmed; screen readers and physical
phones remain unverified. The final pixel font is TBD.

The room boundary is `packages/client/src/room/client.ts`; `main.tsx` selects
the live `socketClient.ts`. The mock client remains for Vitest only.

### Phaser maze preview (development only)

Run the client command above and open `/maze.html` on the URL printed by Vite.
The default page still opens the menu. The preview has its own React root
and a synthetic 9 × 7 fixture in `packages/client/src/dev/maze.ts`. Rows use
`tiles[y][x]` order on a top-down square grid. The production build has only the main app entry; the standalone preview is
not a production page. This page uses synthetic snapshots without a connection.

- **Saboteur** shows live-state examples. Use **Next snapshot** to change
  the Thief position, trap states, installed count and a door. The preview
  uses a small illustrative trap list and reads capacity from the view.
- **Navigator** keeps the same maze
  and gift with static gates and no tracking or trap indicators.
  Choose **Guess** and tap a floor or door to replace the local marker.
  Choose **Path** and tap or drag through adjacent cardinal tiles. Backtrack
  to shorten the path. Clear each overlay separately. **Next snapshot**
  preserves both. Changing roles or clearing the world resets both and the tool.
- **Thief** shows only nine local cells. A step plays in place when the
  movement cooldown increases. No global position is inferred from the snapshot.
- **Clear** sends `setView(null)`. **Unmount** destroys Phaser. **Mount**
  starts a new instance. Operator has no world view.
- **Simulated state** exercises lockdown, disconnect, room closure and finish.
  Lockdown clears the Thief and Navigator, while Saboteur stays active. Return
  to **Active** to check recovery without earlier annotations. In Saboteur,
  **Next snapshot** shows a disabled trap beneath the Thief as a corner badge.

The renderer in [factory/adapter.ts](../packages/client/src/factory/adapter.ts)
replaces the current view on each update. The live integration passes null
synchronously for Operator, lockdown, disconnect, closure and finish, then
supplies a fresh authorized snapshot on recovery. Also clear before a new match.
A primary press requests a move on an adjacent walkable Thief cell. For
Saboteur, a completed short tap/click on an installed trap requests removal,
an open door requests locking and empty floor requests placement. Map drags,
pointer cancellation and cleared views cancel pending actions. Removal
requests go out only from the live client; the preview callbacks send none. Navigator annotations stay local.
The preview supplies no-op gameplay callbacks. Reduced motion freezes cosmetic animation.

**Current artwork.** The renderer uses the approved #42 PNG pack. See its
[provenance](../packages/client/src/assets/issue42/README.md) and
[manifest](../packages/client/src/assets/issue42/manifest.json). Earlier
TypeScript placeholder drawings authored by OpenAI Codex, including the Coal Crew
portraits described in
the old preview notes, are superseded; they are not the current PNG asset credits.
See the [wall decor review](ISSUE_73_DECOR_REVIEW.md) for #73. External keyboard
movement does not supply horizontal facing to the current Thief DTO, so the
renderer cannot always infer facing; direct local canvas input can set it.

### Lobby server

From the repository root after installation:

```sh
npx --yes pnpm@10.34.10 --filter @nsmc/server dev
```

This uses the existing Vite tooling to bundle the server/shared TypeScript, then
starts Node at `http://127.0.0.1:3001`. Stop with Ctrl+C; restart after edits.
Set `PORT` in your shell to use another port. The existing Vite proxy targets
3001, so keep that port for the documented client flow; changing server `PORT`
alone does not update the proxy. This development launcher does not serve the browser UI; use the Vite client.
The production server serves the client and `/healthz` (see [Deployment](DEPLOYMENT.md)). The server supports rooms, match start, movement and the four ability actions;
use the exact ACK/event contracts in docs/CONTRACTS.md. See the
[server notes](../packages/server/README.md) for map format, initialization and
departure behavior. Server movement/projections and trap/gift transitions are available;
abilities and automatic timer expiry are available. Rooms are memory-only;
restart loses all memberships. No reconnect recovery or accounts are provided.

The server is bound to loopback for local development; remote browser deployment
and cross-origin configuration follow the separate deployment/release gates. Tests use real
Socket.IO clients on ephemeral loopback ports with automatic reconnection disabled.
Run `npx --yes pnpm@10.34.10 test` to verify creation/joining, capacity, strict
payloads, identity, request IDs/rate limiting, ACK ordering, host transfer, leave,
and disconnect, plus server movement, projections, lockdown and terminal results.
The live room/role baseline and the #26 role controls are merged; full
integrated gameplay/security validation is not complete.

## Current verification and production workflow

The server notes linked above describe map/lifecycle details; [CONTRACTS.md](CONTRACTS.md)
is authoritative for current Operator scan-token behavior. Do not use old
area-disable or empty-range-use descriptions as the current protocol.

Use [MULTIPLAYER_TESTING.md](MULTIPLAYER_TESTING.md) for backend harness coverage,
commands and its limits. Production build/start, environment variables, Origin
policy and free-hosting constraints live in [DEPLOYMENT.md](DEPLOYMENT.md).
For PowerShell local production startup after a build, set variables in the
current terminal before starting the existing command:

```powershell
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:3001'
$env:PORT = '3001'
npx --yes pnpm@10.34.10 start
```

Do not run development and production servers on the same port simultaneously.
This is local startup guidance, not deployment authorization.
See [DEMO_PLAN.md](DEMO_PLAN.md) for proposed presentation and submission preparation.

## Historical verification records

These are retained records, not fresh test results for the current revision.

**Issue #25 checks** against `ce7c072` included typecheck, 385 Vitest tests,
lint, formatting and a client build. Headless Edge passed simulated touch
at 360 and 768 CSS pixels and mouse input at 1280. Checks covered planning,
role changes, occupied traps, pixel clearing through simulated transitions,
recovery and four unmount/remount cycles per viewport. Reduced motion was
tested at 768. Physical devices and live multiplayer transitions remain
unverified.

Issue #4 verification against main `4b4b699dfcf56f9c8ee41f8f9b7285fbde8e8136`:
typecheck, 303 Vitest tests, lint, format check and client build passed.
The build contained only the menu entry. In headless Edge, ten toggle cycles
left one canvas and one pending animation frame when mounted, zero of each
after unmount, and no accumulated Phaser listeners. Desktop and narrow viewport
screenshots were visually inspected. Vitest uses a mocked game for early
unmount and repeated disposal checks.

## Full-map desktop roles and spawn balancing (#73)

Navigator and Saboteur use a 65/35 map/control workspace from 1000 CSS pixels
wide. The viewport bounds the page; only the right controls scroll in fit mode.
The square canvas fits the actual map container height and width. Zoom retains
internal map scrolling and Navigator keyboard tools retain focus. Narrow screens
keep the stacked flow. Thief, Operator, menu, sound and result styling are unchanged.

Defaults are ten initial / fifteen installed traps (five initial spare slots),
including disabled traps in capacity. Cooldowns and the ten-second lockdown are
unchanged. Server-only static BFS filters random spawns at minSpawnDistanceMoves
(default 35); no traps/locks inflate distance and no minimum fallback is allowed.
The authored 21x21 map and nine doors are unchanged.

The map has 198 non-gift floor spawn cells, static distances 1-42. Exactly 20
qualify at 35-42 moves, with enough trap pool space for ten initial traps.
The initializer still reserves its existing shortest safe route and spawn 3x3,
excludes gift/doors from traps and samples without replacement. Distance and
spawn metadata never enter Thief/Operator payloads. No total move limit is added.

### Browser measurements and screenshots

A temporary, development-only review harness rendered the actual React/Phaser
components with role-authorized snapshots from the actual server initializer.
It did not run a four-human network match or test physical mobile devices.
At 1920x1080 and 1366x768, document dimensions matched the viewport; fitted
21x21 maps were square at approximately 777px and 465px respectively, fully
visible without canvas clipping. The Saboteur sidebar scrolled independently.
At 390x844 and 360x800, views stacked with no horizontal overflow; vertical
scrolling is expected on mobile. Zoom/fit, Navigator keyboard-tool focus and
locked-view clearing were checked.

| Role      | 1920x1080                                     | 1366x768                                     |
| --------- | --------------------------------------------- | -------------------------------------------- |
| Navigator | [Screenshot](issue73/navigator-1920x1080.png) | [Screenshot](issue73/navigator-1366x768.png) |
| Saboteur  | [Screenshot](issue73/saboteur-1920x1080.png)  | [Screenshot](issue73/saboteur-1366x768.png)  |

Final visual approval and merge remain with the repository owner.

## Live route safety and five-minute matches

DEFAULT_BALANCE.matchDurationMs is 300_000. Live placement and door locks may
block the last clear path if the Operator can clear obstacles sequentially; see
[Contracts](CONTRACTS.md#map-coordinates-spawning-and-initial-traps) for the exact reachability rule.
Initial spawn reservations, 35-move minimum, ten initial / fifteen installed traps
and every ability/lockdown cooldown are unchanged. The screenshots above record
the earlier seven-minute layout review; they are not current timer evidence.
