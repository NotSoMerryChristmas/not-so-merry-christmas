# Production Build and Render Free Runbook

This document defines the local reproducible production build/start workflow and
the proposed single-service Render Free configuration prepared in issue #38.
No deployment has been performed; deployment remains gated by #20 and #21.

## Local production build and smoke start

Prerequisites: Node.js 24 LTS (`.node-version`) and pnpm 10.34.10.

```sh
pnpm install --frozen-lockfile
pnpm build
ALLOWED_ORIGINS=http://127.0.0.1:3001 PORT=3001 pnpm start
```

- `pnpm build` runs separate client (`packages/client/dist/app`) and server
  (`packages/server/dist/prod/production.js`) Vite production builds.
- `pnpm start` runs the prebuilt server directly with Node.js — no build runs at
  startup. It validates `PORT`, `ALLOWED_ORIGINS`, and the built client output
  (`index.html`), then listens on `0.0.0.0:<PORT>`.
- Health check: `GET /healthz` returns `200 {"ok":true}` with no internal state.
- Local development commands remain unchanged and loopback-only:
  - `pnpm --filter @nsmc/client dev`
  - `pnpm --filter @nsmc/server dev` (`http://127.0.0.1:3001`)

## Proposed Render Free settings

- **Repository root:** `/` (no Docker)
- **Runtime:** Native Node.js (`24` via `.node-version`)
- **Plan:** Free (no paid services, databases, Redis, or billing changes)
- **Auto-deploy:** Disabled / manual deploy until #21 release authorization
- **Build command:**
  `npm install --global pnpm@10.34.10 && pnpm install --frozen-lockfile && pnpm build`
- **Start command:** `pnpm start`
- **Health check path:** `/healthz`

### Environment variable names

Do not commit secret values or credentials to the repository.

| Variable          | Required | Format / example                                                     |
| ----------------- | -------- | -------------------------------------------------------------------- |
| `PORT`            | Yes      | Integer `1..65535` (injected by Render; defaults to `3001` locally)  |
| `ALLOWED_ORIGINS` | Yes      | Comma-separated exact `http(s)` origins, e.g. `https://<app>.onrender.com` |

No wildcard (`*`), path, query string, hash, or embedded credentials are
permitted in `ALLOWED_ORIGINS`.

## HTTP, static asset and Socket.IO security behavior

- The same HTTP server serves only allowlisted static web assets from
  `packages/client/dist/app` and `/healthz` (`GET`/`HEAD` only).
- Path traversal (including encoded `%2e`, `%2f`, `%5c`, null bytes), dotfiles,
  source maps (`.map`), unknown extensions, directory listings, symlinks, and
  unknown routes return `400`/`404`.
- Security headers include `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  `Cross-Origin-Resource-Policy: same-origin`, and a Content Security Policy on
  `index.html`.
- Socket.IO `allowRequest` enforces `ALLOWED_ORIGINS` for both polling and
  WebSocket upgrades without wildcard CORS and without trusting `Host`,
  `X-Forwarded-Host`, or `X-Forwarded-Proto`.
- **Missing-origin policy:**
  - WebSocket upgrades and non-`GET` polling requests (e.g. `POST`) **require**
    an allowlisted `Origin` header.
  - `GET` polling requests without `Origin` are permitted only when
    `Sec-Fetch-Site` is absent or `same-origin` (matching browsers' legitimate
    same-origin polling handshake). `Sec-Fetch-Site: cross-site` or `same-site`
    is always rejected.
- Origin checks are not authentication; existing connection-scoped identity,
  strict Zod validation, rate limiting, role authorization, and server-side
  projections remain enforced.

## Resource limits and cleanup

Server-side defaults (`DEFAULT_SERVER_LIMITS` in `packages/server/src/lobby.ts`,
configurable via `ServerSecurityOptions`):

- `maxConnections`: `64` (2× capacity for 8 full 4-player rooms plus lobby churn)
- `maxRooms`: `8` (returns `ACTION_REJECTED` when full; preserves existing rooms)
- `maxHandshakesPerSecond`: `32` (O(1) global fixed 1-second window; no per-IP map)
- `lobbyTtlMs`: `1,800,000` (30 min inactivity)
- `finishedRoomTtlMs`: `300,000` (5 min after finish)
- `idleSocketTtlMs`: `120,000` (2 min connected without room membership)
- `cleanupIntervalMs`: `30,000` (single `.unref()`'d interval, cleared on shutdown)

Active playing matches are never terminated by idle/lobby/finished cleanup; they
follow the existing monotonic match deadline.

**Contract note:** `RoomClosed.reason` remains strictly
`'player_disconnected' | 'player_left'`. Expired lobbies, finished rooms, and
idle unroomed sockets disconnect the transport cleanly without inventing an
unreviewed wire reason. Adding a distinct `'room_expired'` reason requires
coordinated shared-contract review.

## Client coordination (#13 / #26)

When integrating live client transport, connect Socket.IO to the same origin
(`io({ reconnection: false })` or `window.location.origin`) rather than a
hardcoded `http://127.0.0.1:3001` URL. No client source was modified by #38.

## Known limitations

- **Render Free spin-down & cold start:** Inactive services spin down (~15 min);
  cold starts can take 30–60+ seconds.
- **Ephemeral memory-only state:** Restarts, deploys, and spin-downs clear all
  rooms, matches, and memberships. Single-instance only; no horizontal scaling,
  persistence, or reconnect recovery.
- **Quota & compute:** Free tier provides limited RAM (512 MB), shared CPU, and
  monthly instance hours/bandwidth. Verify real memory/CPU headroom during
  #20/#21 smoke testing.
- **No per-IP rate limiting:** Forwarded IP headers (`X-Forwarded-For`) are not
  trusted without verified proxy configuration. Admission relies on the global
  O(1) handshake cap, per-socket 20 req/s limiter, and hard connection/room caps.
- **Live browser verification pending:** Full four-player browser, WebSocket,
  CSP, and Render HTTPS checks remain in #14, #20, and #21.
