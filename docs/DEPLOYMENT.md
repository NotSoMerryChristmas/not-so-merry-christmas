# Production Build and Render Free Runbook

This document defines the local reproducible production build/start workflow and
the selected single-service Render Free configuration prepared in issue #38.
No deployment has been performed; deployment remains gated by #20 and #21.
This runbook is preparation, not deployment authorization or evidence that the
checks below have passed. Keep #21 open until its deployment and test criteria
are satisfied.

## Local production build and smoke start

Prerequisites: Node.js 24 LTS (`.node-version`) and pnpm 10.34.10.

```sh
pnpm install --frozen-lockfile --prod=false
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

## Selected Render Free settings

- **Repository root:** repository root; leave the dashboard Root Directory blank
  (no Docker, separate static service or render.yaml)
- **Runtime:** Native Node.js (`24` via `.node-version`)
- **Plan:** Free (no paid services, databases, Redis, or billing changes)
- **Auto-deploy:** Disabled / manual deploy until #21 release authorization
- **Build command:**
  `npm install --global pnpm@10.34.10 && pnpm install --frozen-lockfile --prod=false && pnpm build`
- **Start command:** `pnpm start`
- **Health check path:** `/healthz`

The explicit `--prod=false` installs the build tools (including Vite) even if
`NODE_ENV=production` is set. Startup uses only already-built output. These
commands must still be verified in the actual Render build environment.

### Render Dashboard setup (future authorized deployment)

1. Complete the #20 prerequisite and select the reviewed main revision for #21.
   In Render Dashboard, choose **New > Web Service > Git Provider** and select
   the private repository. Use the owner's existing repository connection where
   available; do not change repository permissions or billing as part of setup.
2. Choose **Node**, branch **main**, one **Free** instance and an available region
   near the players. Leave Root Directory blank. Do not add databases, disks or
   extra services. Set build/start commands and health check exactly as above.
3. Keep **Auto-Deploy disabled**. Let `.node-version` select Node 24; remove any
   conflicting dashboard `NODE_VERSION` override. Confirm Node 24 and pnpm
   10.34.10 in the build logs when deployment is authorized.
4. Set `ALLOWED_ORIGINS` to the exact HTTPS origin assigned to this service,
   without a path or trailing slash. If that origin is only available after
   creation, set a valid reserved placeholder origin first, then replace it with
   the actual origin and redeploy before inviting players. The placeholder must
   never be treated as a working public endpoint. Use Render's injected `PORT`.
5. Review the **Free** selection, existing workspace usage and billing settings.
   Do not add a payment method, paid resource or upgrade. Stop if the dashboard
   requires payment or changes outside the approved free setup.
6. **Deploy web service starts the first build/deployment**; it is not a harmless
   save action. Only select it after separate deployment authorization. Record
   the actual URL and deployed commit SHA; do not publish placeholder values.

Render manages public HTTPS/TLS and proxies HTTP plus WebSocket traffic to the
same application port. No application certificate, second public port, separate
WSS hostname or purchased domain is needed. See
[Web Services](https://render.com/docs/web-services) and
[WebSockets](https://render.com/docs/websocket).

### Environment variable names

Do not commit secret values or credentials to the repository.

| Variable          | Required         | Format / example                                                                                                 |
| ----------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `PORT`            | Platform-managed | Integer `1..65535`; Render injects it (normally `10000`); application defaults to `3001` only when unset locally |
| `ALLOWED_ORIGINS` | Yes              | Comma-separated exact `http(s)` origins, e.g. `https://<app>.onrender.com`                                       |

No wildcard (`*`), path, query string, hash, or embedded credentials are
permitted in `ALLOWED_ORIGINS`.

For local PowerShell, replace the POSIX inline environment assignment above with:

```powershell
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:3001'
$env:PORT = '3001'
pnpm start
```

Use the same hostname in the browser and allowlist; `localhost` and `127.0.0.1`
are different origins.

## HTTP, static asset and Socket.IO security behavior

- The same HTTP server serves only allowlisted static web assets from
  `packages/client/dist/app` and `/healthz` (`GET`/`HEAD` only).
- Path traversal (including encoded `%2e`, `%2f`, `%5c`, null bytes), dotfiles,
  source maps (`.map`), unknown extensions, directory listings, symlinks, and
  unknown routes return `400`/`404`.
- Security headers include `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  `Cross-Origin-Resource-Policy: same-origin`, and a Content Security Policy on
  every served HTML content type, including case-insensitive file extensions.
- Engine.IO supported middleware (`io.engine.use`) enforces `ALLOWED_ORIGINS`
  for initial handshakes, polling requests and existing-session (`sid`) WebSocket
  upgrades. `allowRequest` separately validates initial admission and reserves
  connection capacity including pending handshakes; it is not the sole Origin
  security boundary. Neither path trusts `Host`, `X-Forwarded-Host` or
  `X-Forwarded-Proto` as proof of authorization.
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

## Implemented same-origin client

`packages/client/src/room/socketClient.ts` already uses
`io({ reconnection: false })`. Production serves React/Phaser, SVG/WAV assets
and `/socket.io` from one HTTPS origin. The browser uses secure WebSocket
upgrades on that origin; there is no client backend-URL environment variable.
Run exactly one instance: canonical rooms live in one process, with no shared
storage or horizontal scaling support.
Development alone uses Vite's loopback proxy. Keep exact Origin validation and
same-origin CSP; do not enable wildcard CORS or split frontend/backend hosts.
Automatic reconnect recovery is intentionally absent: a lost connection does
not restore identity, membership, role or match.

## Free-tier risks and operational recovery

- **Sleep/cold start:** after 15 minutes without inbound HTTP/WebSocket traffic,
  the service sleeps; waking takes about a minute. Warm the real page before a
  scheduled session and wait for readiness before creating a room. An open
  connection alone is not proof of activity; verify actual traffic.
- **Restart/state loss:** Render can restart Free instances. Deploys, restarts
  and sleep lose all in-memory rooms. Active traffic does not guarantee uptime.
  Render has no fixed WebSocket lifetime, but instance replacement closes it.
- **Recovery:** avoid planned deploys during matches. After an interruption,
  wait for health recovery, reload clients and create/join a new room; no match
  resume is available. A rollback restores code, not lost rooms. Record failures.
- **Quota:** 750 free instance hours/month are shared per workspace. Exhaustion
  suspends free services. Bandwidth/build overages can incur charges with a
  payment method; without one they suspend services or stop new builds. Check
  usage before release; do not enable paid capacity to bypass a limit.
- **Compute:** Free RAM/CPU limits require measurement; existing connection/room
  caps are admission limits, not proven playable capacity. Do not raise them
  without evidence and owner review.
- **No per-IP rate limiting:** forwarded IP headers are not trusted. Admission
  uses global handshake limits, per-socket rate limits and connection/room caps.

Free-tier terms can change; recheck
[Render Free](https://render.com/docs/free) and
[WebSocket lifecycle](https://render.com/docs/websocket) before deployment.

## Deployment verification checklist (not yet performed)

- [ ] Record reviewed commit SHA, actual HTTPS URL, Free plan, region, Node/pnpm
      versions and build/start results. Confirm no paid resources or auto-deploy.
- [ ] Verify HTTPS certificate/redirect, `GET /healthz` returning 200
      `{"ok":true}`, and JS/CSS/SVG/WAV loading without mixed-content/CSP errors.
- [ ] Use browser Network tools to confirm same-origin `/socket.io`, successful
      polling and WSS upgrade (101), continued messages and rejected forbidden
      origins. Exercise the documented missing-Origin policy with controlled
      requests; do not weaken it to make the smoke test pass.
- [ ] Four distinct players/devices over the internet: create/join, four unique
      roles, authorized screens, movement, abilities, lockdown/recovery, gift and
      timeout outcomes (separate matches), result screen and disconnect cleanup.
      Use current approved balance values; do not change gameplay for testing.
- [ ] Run controlled normal gameplay at **4 / 8 / 12 concurrent players**
      (**1 / 2 / 3 full rooms**). Record duration, CPU/RAM where available,
      action-to-visible-response latency, disconnects and errors. Verify rooms
      remain isolated. Report unavailable metrics rather than inventing results.
- [ ] Verify cold-start readiness and controlled restart/disconnect recovery
      outside active player sessions. Confirm old room codes/state are gone.
- [ ] Record PASS / FAIL / NOT TESTED with evidence and limitations in #21's
      delivery report. Preserve #14/#20 release gates; keep #21 open until actual
      deployment and its required checks are complete.
