import { once as nodeOnce } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { DEFAULT_BALANCE, type ActionAck, type RoomJoined } from '@nsmc/shared';
import {
  createStaticHandler,
  parseAllowedOrigins,
  parsePort,
} from './http-handler.js';
import { createLobbyServer, DEFAULT_SERVER_LIMITS } from './lobby.js';

const tempDirs: string[] = [];
const sockets: Socket[] = [];
let server: ReturnType<typeof createLobbyServer> | undefined;

function makeTempDir(prefix = 'nsmc-prod-test-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeClientDist(): {
  distDir: string;
  outsideDir: string;
} {
  const base = makeTempDir();
  const distDir = join(base, 'dist', 'app');
  const outsideDir = join(base, 'outside');
  mkdirSync(join(distDir, 'assets'), { recursive: true });
  mkdirSync(outsideDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html><body><div id="root"></div></body></html>',
  );
  writeFileSync(join(distDir, 'assets', 'app-123.js'), 'console.log("ok");');
  writeFileSync(join(distDir, 'assets', 'app-123.css'), 'body{}');
  writeFileSync(join(distDir, 'assets', 'app-123.js.map'), '{"version":3}');
  writeFileSync(join(distDir, '.env'), 'SECRET=nope');
  writeFileSync(join(distDir, 'package.json'), '{"private":true}');
  writeFileSync(join(distDir, 'maze.html'), '<html>preview</html>');
  writeFileSync(join(outsideDir, 'secret.js'), 'export const secret = 1;');
  return { distDir, outsideDir };
}

function rawGet(
  port: number,
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<{
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}> {
  return new Promise((resolve, reject) => {
    const payload = options.body;
    const headers: Record<string, string> = { ...options.headers };
    if (payload !== undefined) {
      headers['content-type'] ??= 'text/plain; charset=utf-8';
      headers['content-length'] = String(Buffer.byteLength(payload, 'utf8'));
    }
    const req = httpRequest(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: options.method ?? 'GET',
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end(payload);
  });
}

function waitEvent<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for ${event}`)),
      2000,
    );
    socket.once(event, (value: T) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

function connectClient(
  port: number,
  options: {
    transports?: ('polling' | 'websocket')[];
    origin?: string;
  } = {},
): Promise<Socket> {
  const client = io(`http://127.0.0.1:${port}`, {
    reconnection: false,
    forceNew: true,
    transports: options.transports ?? ['websocket'],
    extraHeaders: options.origin ? { Origin: options.origin } : undefined,
  });
  sockets.push(client);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Timed out connecting')),
      2000,
    );
    client.once('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

afterEach(async () => {
  for (const s of sockets) s.disconnect();
  sockets.length = 0;
  if (server?.http.listening) await server.close();
  server = undefined;
  vi.useRealTimers();
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('production configuration validation', () => {
  test('parsePort accepts default and valid decimal ports and rejects invalid values', () => {
    expect(parsePort(undefined, 3001)).toBe(3001);
    expect(parsePort('1')).toBe(1);
    expect(parsePort(' 10000 ')).toBe(10000);
    expect(parsePort('65535')).toBe(65535);
    for (const bad of ['', ' ', '0', '65536', '-1', '3000.5', '3000abc']) {
      expect(() => parsePort(bad)).toThrow();
    }
  });

  test('parseAllowedOrigins requires strict http(s) origins with no wildcards or paths', () => {
    const origins = parseAllowedOrigins(
      'https://NSMC.onrender.com, http://127.0.0.1:3001',
    );
    expect([...origins]).toEqual([
      'https://nsmc.onrender.com',
      'http://127.0.0.1:3001',
    ]);
    for (const bad of [
      undefined,
      '',
      ' ',
      '*',
      'https://*.onrender.com',
      'https://nsmc.onrender.com/path',
      'https://nsmc.onrender.com?a=1',
      'https://nsmc.onrender.com#hash',
      'https://user:pass@nsmc.onrender.com',
      'ftp://nsmc.onrender.com',
      'not-a-url',
      'https://ok.example,',
    ]) {
      expect(() => parseAllowedOrigins(bad)).toThrow();
    }
  });

  test('createStaticHandler fails loudly when production output or index.html is missing', () => {
    const missing = join(makeTempDir(), 'does-not-exist');
    expect(() => createStaticHandler(missing)).toThrow(/Missing or invalid/);
    const empty = makeTempDir();
    expect(() => createStaticHandler(empty)).toThrow(/Missing or invalid/);
    const fileAsDir = join(empty, 'file');
    writeFileSync(fileAsDir, 'not a dir');
    expect(() => createStaticHandler(fileAsDir)).toThrow(/Missing or invalid/);
  });
});

describe('HTTP static serving and /healthz', () => {
  test('serves allowlisted assets, HEAD, /healthz and security headers while blocking traversal/maps/dotfiles/symlinks', async () => {
    const { distDir, outsideDir } = makeClientDist();
    let hasEscapeDirLink = false;
    try {
      // Directory junction works on Windows without elevation when permitted.
      symlinkSync(
        outsideDir,
        join(distDir, 'escape'),
        process.platform === 'win32' ? 'junction' : 'dir',
      );
      hasEscapeDirLink = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
    }
    const handler = createStaticHandler(distDir);
    server = createLobbyServer(() => 0, {}, undefined, undefined, {
      requestListener: handler,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;

    writeFileSync(join(distDir, 'assets', 'cue.wav'), 'RIFF-test');
    const wav = await rawGet(port, '/assets/cue.wav');
    expect(wav.statusCode).toBe(200);
    expect(wav.headers['content-type']).toBe('audio/wav');
    expect(wav.headers['x-content-type-options']).toBe('nosniff');
    expect(wav.body).toBe('RIFF-test');

    const health = await rawGet(port, '/healthz');
    expect(health.statusCode).toBe(200);
    expect(health.body).toBe('{"ok":true}');
    expect(health.headers['content-type']).toBe(
      'application/json; charset=utf-8',
    );
    expect(health.headers['cache-control']).toBe('no-store');
    expect(health.headers['x-content-type-options']).toBe('nosniff');

    const index = await rawGet(port, '/');
    expect(index.statusCode).toBe(200);
    expect(index.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(index.headers['cache-control']).toBe('no-cache');
    expect(index.headers['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    );
    expect(index.headers['x-frame-options']).toBe('DENY');
    expect(index.headers['cross-origin-resource-policy']).toBe('same-origin');

    const js = await rawGet(port, '/assets/app-123.js');
    expect(js.statusCode).toBe(200);
    expect(js.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(js.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );

    const css = await rawGet(port, '/assets/app-123.css');
    expect(css.statusCode).toBe(200);
    expect(css.headers['content-type']).toBe('text/css; charset=utf-8');

    const head = await rawGet(port, '/assets/app-123.js', { method: 'HEAD' });
    expect(head.statusCode).toBe(200);
    expect(head.body).toBe('');
    expect(Number(head.headers['content-length'])).toBeGreaterThan(0);

    const post = await rawGet(port, '/healthz', { method: 'POST' });
    expect(post.statusCode).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');

    for (const bad of [
      '/../package.json',
      '/%2e%2e/package.json',
      '/%252e%252e/package.json',
      '/assets/..%2f..%2fpackage.json',
      '/assets/..%5c..%5cpackage.json',
      '/assets/app-123.js%00.png',
      '/%E0%A4%A',
      '//evil.example/',
      '/assets/',
      '/assets/app-123.js.map',
      '/.env',
      '/package.json',
      '/escape/secret.js',
      '/unknown-route',
    ]) {
      const res = await rawGet(port, bad);
      expect([400, 404]).toContain(res.statusCode);
      expect(res.body).not.toContain('SECRET=nope');
      expect(res.body).not.toContain('export const secret');
      expect(res.body).not.toContain('"version":3');
      expect(res.body).not.toContain('"private":true');
    }

    if (hasEscapeDirLink) {
      const escaped = await rawGet(port, '/escape/secret.js');
      expect(escaped.statusCode).toBe(404);
      expect(escaped.body).not.toContain('export const secret');
    }
    // Also verify symlinked regular files are blocked when platform permits creating them.
    try {
      const linkPath = join(distDir, 'assets', 'linked.js');
      symlinkSync(join(outsideDir, 'secret.js'), linkPath, 'file');
      const res = await rawGet(port, '/assets/linked.js');
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('export const secret');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
    }

    // Confirm dev preview maze.html would only exist if copied into dist; extensionless/server paths stay 404.
    const serverSrc = await rawGet(port, '/packages/server/src/maze.ts');
    expect(serverSrc.statusCode).toBe(404);
  });
});

describe('Socket.IO origin policy and handshake controls', () => {
  test('enforces exact Origin allowlist and missing-origin policy across polling and WebSocket', async () => {
    const allowed = 'https://nsmc.onrender.com';
    server = createLobbyServer(() => 0, {}, undefined, undefined, {
      allowedOrigins: new Set([allowed]),
      allowMissingOriginForSafeGet: true,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;

    // Approved origin works for both polling and WebSocket.
    const wsClient = await connectClient(port, {
      transports: ['websocket'],
      origin: allowed,
    });
    const pollClient = await connectClient(port, {
      transports: ['polling'],
      origin: allowed,
    });
    expect(wsClient.connected).toBe(true);
    expect(pollClient.connected).toBe(true);

    // Unapproved/forged origins are rejected even with spoofed Host / X-Forwarded-* headers.
    for (const badOrigin of [
      'https://evil.example',
      'https://nsmc.onrender.com.evil.example',
      'http://nsmc.onrender.com',
      'null',
    ]) {
      await expect(
        connectClient(port, { transports: ['websocket'], origin: badOrigin }),
      ).rejects.toThrow();
      await expect(
        connectClient(port, { transports: ['polling'], origin: badOrigin }),
      ).rejects.toThrow();
    }

    const spoofed = await rawGet(port, '/socket.io/?EIO=4&transport=polling', {
      headers: {
        Origin: 'https://evil.example',
        Host: 'nsmc.onrender.com',
        'X-Forwarded-Host': 'nsmc.onrender.com',
        'X-Forwarded-Proto': 'https',
      },
    });
    expect(spoofed.statusCode).toBe(403);

    // Missing Origin on WebSocket upgrade is rejected.
    await expect(
      connectClient(port, { transports: ['websocket'] }),
    ).rejects.toThrow();

    // Missing Origin on polling GET is allowed only when Sec-Fetch-Site is absent or same-origin.
    const missingGetSameOrigin = await rawGet(
      port,
      '/socket.io/?EIO=4&transport=polling',
      { headers: { 'Sec-Fetch-Site': 'same-origin' } },
    );
    expect(missingGetSameOrigin.statusCode).toBe(200);
    const sid = JSON.parse(missingGetSameOrigin.body.slice(1)).sid as string;

    const missingGetNoFetchSite = await rawGet(
      port,
      '/socket.io/?EIO=4&transport=polling',
    );
    expect(missingGetNoFetchSite.statusCode).toBe(200);

    const missingGetCrossSite = await rawGet(
      port,
      '/socket.io/?EIO=4&transport=polling',
      { headers: { 'Sec-Fetch-Site': 'cross-site' } },
    );
    expect(missingGetCrossSite.statusCode).toBe(403);

    // Missing Origin on polling POST is rejected even with a valid sid.
    const missingPost = await rawGet(
      port,
      `/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`,
      { method: 'POST' },
    );
    expect(missingPost.statusCode).toBe(403);

    // Unapproved Origin or cross-site Sec-Fetch-Site on existing-sid polling POST is rejected.
    const evilPost = await rawGet(
      port,
      `/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`,
      { method: 'POST', headers: { Origin: 'https://evil.example' } },
    );
    expect(evilPost.statusCode).toBe(403);
    const crossSitePost = await rawGet(
      port,
      `/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`,
      {
        method: 'POST',
        headers: { Origin: allowed, 'Sec-Fetch-Site': 'cross-site' },
      },
    );
    expect(crossSitePost.statusCode).toBe(403);
  });
});

describe('connection, room, handshake limits and stale resource cleanup', () => {
  test('enforces maxConnections, allows existing sid polling at cap, rejects prototype sid bypass and limits handshake rate', async () => {
    let clock = 0;
    server = createLobbyServer(() => clock, {}, undefined, undefined, {
      maxConnections: 2,
      maxHandshakesPerSecond: 10,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;

    const first = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
    expect(first.statusCode).toBe(200);
    const sid = JSON.parse(first.body.slice(1)).sid as string;
    const second = await connectClient(port, { transports: ['websocket'] });
    expect(second.connected).toBe(true);

    // At capacity (2/2), new clients and prototype-key sid attempts are rejected.
    await expect(
      connectClient(port, { transports: ['websocket'] }),
    ).rejects.toThrow();
    const protoBypass = await rawGet(
      port,
      '/socket.io/?EIO=4&transport=polling&sid=__proto__',
    );
    expect([400, 403]).toContain(protoBypass.statusCode);
    expect(protoBypass.body).not.toContain('"sid"');

    // An existing sid can still send polling packets without hitting the new-connection cap.
    const existingPoll = await rawGet(
      port,
      `/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`,
      { method: 'POST', body: '40' },
    );
    expect(existingPoll.statusCode).toBe(200);

    // Disconnecting frees a connection slot.
    second.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const replacement = await connectClient(port, {
      transports: ['websocket'],
    });
    expect(replacement.connected).toBe(true);

    // Global O(1) handshake rate limit rejects excess handshakes in the same 1s window.
    await server.close();
    clock = 0;
    server = createLobbyServer(() => clock, {}, undefined, undefined, {
      maxConnections: 10,
      maxHandshakesPerSecond: 2,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const ratePort = (server.http.address() as AddressInfo).port;
    await connectClient(ratePort, { transports: ['websocket'] });
    await connectClient(ratePort, { transports: ['websocket'] });
    await expect(
      connectClient(ratePort, { transports: ['websocket'] }),
    ).rejects.toThrow();
    clock = 1000;
    const afterWindow = await connectClient(ratePort, {
      transports: ['websocket'],
    });
    expect(afterWindow.connected).toBe(true);
  });

  test('enforces maxRooms safely without affecting existing rooms and frees slots on leave', async () => {
    expect(DEFAULT_SERVER_LIMITS.maxConnections).toBe(64);
    expect(DEFAULT_SERVER_LIMITS.maxRooms).toBe(8);
    server = createLobbyServer(() => 0, {}, undefined, undefined, {
      maxRooms: 2,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;

    const a = await connectClient(port);
    const b = await connectClient(port);
    const c = await connectClient(port);

    expect(
      (await a.emitWithAck('room:create', {
        requestId: 1,
        displayName: 'A',
      })) as ActionAck,
    ).toEqual({ ok: true, requestId: 1 });
    expect(
      (await b.emitWithAck('room:create', {
        requestId: 1,
        displayName: 'B',
      })) as ActionAck,
    ).toEqual({ ok: true, requestId: 1 });
    expect(
      (await c.emitWithAck('room:create', {
        requestId: 1,
        displayName: 'C',
      })) as ActionAck,
    ).toEqual({ ok: false, requestId: 1, code: 'ACTION_REJECTED' });

    await a.emitWithAck('room:leave', { requestId: 2 });
    expect(
      (await c.emitWithAck('room:create', {
        requestId: 2,
        displayName: 'C',
      })) as ActionAck,
    ).toEqual({ ok: true, requestId: 2 });
  });

  test('expires idle unroomed sockets, stale lobbies and finished rooms while preserving active matches and clearing timers', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let clock = 0;
    server = createLobbyServer(
      () => clock,
      { pick: () => 0 },
      () => () => {},
      () => () => {},
      {
        idleSocketTtlMs: 1_000,
        lobbyTtlMs: 2_000,
        finishedRoomTtlMs: 1_500,
        cleanupIntervalMs: 500,
      },
    );
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;

    // 1. Idle unroomed socket expires.
    const idle = await connectClient(port);
    const idleDisconnected = waitEvent(idle, 'disconnect');

    // 2. Stale lobby expires.
    const lobbyHost = await connectClient(port);
    await lobbyHost.emitWithAck('room:create', {
      requestId: 1,
      displayName: 'LobbyHost',
    });
    const lobbyDisconnected = waitEvent(lobbyHost, 'disconnect');

    // 3. Active playing match survives lobby/idle TTL.
    const activeMembers = await Promise.all(
      Array.from({ length: 4 }, () => connectClient(port)),
    );
    const activeJoined = waitEvent<RoomJoined>(
      activeMembers[0]!,
      'room:joined',
    );
    await activeMembers[0]!.emitWithAck('room:create', {
      requestId: 1,
      displayName: 'Host',
    });
    const activeRoom = await activeJoined;
    for (const member of activeMembers.slice(1)) {
      await member.emitWithAck('room:join', {
        requestId: 1,
        roomCode: activeRoom.lobby.roomCode,
        displayName: 'Player',
      });
    }
    const started = activeMembers.map((m) => waitEvent(m, 'match:state'));
    await activeMembers[0]!.emitWithAck('match:start', { requestId: 2 });
    await Promise.all(started);

    clock = 1_000;
    vi.advanceTimersByTime(500);
    await idleDisconnected;
    expect(lobbyHost.connected).toBe(true);
    expect(activeMembers.every((m) => m.connected)).toBe(true);

    clock = 2_000;
    vi.advanceTimersByTime(500);
    await lobbyDisconnected;
    expect(activeMembers.every((m) => m.connected)).toBe(true);

    // 4. Finished room expires after finishedRoomTtlMs.
    clock = DEFAULT_BALANCE.matchDurationMs;
    const finished = activeMembers.map((m) => waitEvent(m, 'match:finished'));
    expect(
      (await activeMembers[0]!.emitWithAck('thief:move', {
        requestId: 3,
        direction: 'north',
      })) as ActionAck,
    ).toEqual({ ok: false, requestId: 3, code: 'WRONG_PHASE' });
    await Promise.all(finished);

    const closedAfterFinish = activeMembers.map((m) =>
      waitEvent(m, 'disconnect'),
    );
    clock = DEFAULT_BALANCE.matchDurationMs + 1_500;
    vi.advanceTimersByTime(500);
    await Promise.all(closedAfterFinish);

    await server.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});

async function upgradeStatus(port: number, sid: string, origin?: string) {
  return new Promise<number>((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      path: '/socket.io/?EIO=4&transport=websocket&sid=' + sid,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        ...(origin ? { Origin: origin } : {}),
      },
    });
    req.on('upgrade', (res, socket) => {
      socket.destroy();
      resolve(res.statusCode!);
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode!);
    });
    req.on('error', reject);
    req.end();
  });
}
test('review: existing sid upgrades enforce allowed, forbidden and missing Origin', async () => {
  const allowed = 'https://game.example';
  server = createLobbyServer(undefined, {}, undefined, undefined, {
    allowedOrigins: new Set([allowed]),
    allowMissingOriginForSafeGet: true,
  });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  for (const origin of ['https://evil.example', undefined, allowed]) {
    const r = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
    const sid = JSON.parse(r.body.slice(1)).sid;
    expect(await upgradeStatus(port, sid, origin)).toBe(
      origin === allowed ? 101 : 400,
    );
  }
});
test('review: pending handshakes count atomically against capacity', async () => {
  server = createLobbyServer(undefined, {}, undefined, undefined, {
    maxConnections: 1,
  });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  const original = server.io.engine.generateId.bind(server.io.engine);
  const releases: (() => void)[] = [];
  server.io.engine.generateId = async (req) => {
    await new Promise<void>((resolve) => releases.push(resolve));
    return original(req);
  };
  const responses = Array.from({ length: 4 }, () =>
    rawGet(port, '/socket.io/?EIO=4&transport=polling'),
  );
  await vi.waitFor(() => expect(releases.length).toBeGreaterThan(0));
  await new Promise((resolve) => setTimeout(resolve, 30));
  releases.forEach((release) => release());
  const results = await Promise.all(responses);
  expect(results.filter((r) => r.statusCode === 200)).toHaveLength(1);
});
test('review: every served HTML document receives CSP regardless of filename case', async () => {
  const { distDir } = makeClientDist();
  writeFileSync(join(distDir, 'other.HTML'), '<html>test</html>');
  server = createLobbyServer(undefined, {}, undefined, undefined, {
    requestListener: createStaticHandler(distDir),
  });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  for (const path of [
    '/other.HTML',
    ...(process.platform === 'win32' ? ['/INDEX.HTML'] : []),
  ]) {
    const r = await rawGet(port, path);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-security-policy']).toContain(
      "default-src 'self'",
    );
  }
});
test('review: reliable output to a stalled transport has a bounded disconnect policy', async () => {
  server = createLobbyServer();
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  await connectClient(port);
  const socket = [...server.io.sockets.sockets.values()][0]!;
  socket.conn.transport.writable = false;
  for (let i = 0; i < 100; i++)
    socket.emit('lobby:state', {
      roomCode: 'TEST22',
      hostId: 'host',
      players: [],
    });
  expect(
    (Reflect.get(socket.conn, 'writeBuffer') as unknown[]).length,
  ).toBeLessThanOrEqual(64);
  expect(socket.connected).toBe(false);
});

test('review: failed and aborted pending admissions recover capacity', async () => {
  server = createLobbyServer(undefined, {}, undefined, undefined, {
    maxConnections: 1,
  });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  const original = server.io.engine.generateId.bind(server.io.engine);
  server.io.engine.generateId = async () => {
    throw new Error('fixture failure');
  };
  expect(
    (await rawGet(port, '/socket.io/?EIO=4&transport=polling')).statusCode,
  ).toBe(400);
  let release!: () => void;
  server.io.engine.generateId = async (req) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    return original(req);
  };
  const aborted = httpRequest({
    host: '127.0.0.1',
    port,
    path: '/socket.io/?EIO=4&transport=polling',
  });
  aborted.on('error', () => {});
  aborted.end();
  await vi.waitFor(() => expect(release).toBeTypeOf('function'));
  aborted.destroy();
  await new Promise((resolve) => setTimeout(resolve, 20));
  release();
  await vi.waitFor(() => expect(server!.io.engine.clientsCount).toBe(0));
  server.io.engine.generateId = original;
  expect(
    (await rawGet(port, '/socket.io/?EIO=4&transport=polling')).statusCode,
  ).toBe(200);
});
test('review: periodic backpressure drops only replaceable snapshots and healthy clients continue', async () => {
  let clock = 0;
  let tick!: () => void;
  server = createLobbyServer(
    () => clock,
    { pick: () => 0 },
    (fn) => {
      tick = fn;
      return () => {};
    },
    () => () => {},
  );
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  const clients = await Promise.all(
    Array.from({ length: 4 }, () => connectClient(port)),
  );
  const joined = waitEvent<RoomJoined>(clients[0]!, 'room:joined');
  await clients[0]!.emitWithAck('room:create', {
    requestId: 1,
    displayName: 'Host',
  });
  const room = await joined;
  for (const client of clients.slice(1))
    await client.emitWithAck('room:join', {
      requestId: 1,
      displayName: 'Player',
      roomCode: room.lobby.roomCode,
    });
  const starts = clients.map((c) => waitEvent(c, 'match:state'));
  await clients[0]!.emitWithAck('match:start', { requestId: 2 });
  await Promise.all(starts);
  const slow = server.io.sockets.sockets.get(clients[0]!.id!)!;
  slow.conn.transport.writable = false;
  const healthy = waitEvent(clients[1]!, 'match:state');
  for (let i = 0; i < 40; i++) {
    clock += 100;
    tick();
  }
  await healthy;
  expect((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length).toBe(0);
  slow.emit('match:state', {
    matchId: 'fixture',
    phase: 'playing',
    role: 'thief',
    view: { kind: 'locked' },
  });
  expect((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length).toBe(1);
  const ack = clients[0]!
    .timeout(2000)
    .emitWithAck('room:create', { requestId: 3, displayName: 'Existing' });
  await vi.waitFor(() =>
    expect((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length).toBe(2),
  );
  slow.emit('match:finished', {
    matchId: 'fixture',
    winner: 'heist',
    reason: 'gift_reached',
  });
  const queued = (
    Reflect.get(slow.conn, 'writeBuffer') as { data: string }[]
  ).map((packet) => packet.data);
  expect(queued[0]).toContain('"kind":"locked"');
  expect(queued[1]).toMatch(/^3/); // Socket.IO ACK remains between reliable transitions.
  expect(queued[2]).toContain('match:finished');
  slow.conn.transport.writable = true;
  (Reflect.get(slow.conn, 'flush') as () => void).call(slow.conn);
  expect(await ack).toEqual({
    ok: false,
    requestId: 3,
    code: 'ALREADY_IN_ROOM',
  });
  slow.conn.transport.writable = false;
  // The production slow checker is a real interval: advance the injected monotonic clock.
  const disconnected = waitEvent(clients[0]!, 'disconnect');
  clock += 10000;
  await new Promise((resolve) => setTimeout(resolve, 1100));
  clock += 6000;
  await disconnected;
  expect(clients[1]!.connected).toBe(true);
});

test.each([62, 63, 64])(
  'review: real polling create survives synchronous disconnect at buffer %i',
  async (fill) => {
    let clock = 0;
    server = createLobbyServer(() => clock, {}, undefined, undefined, {
      maxRooms: 1,
      maxConnections: 2,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;
    const opened = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
    const sid = JSON.parse(opened.body.slice(1)).sid;
    const path = '/socket.io/?EIO=4&transport=polling&sid=' + sid;
    await rawGet(port, path, { method: 'POST', body: '40' });
    const socket = [...server.io.sockets.sockets.values()][0]!;
    let id = 0;
    while (
      (Reflect.get(socket.conn, 'writeBuffer') as unknown[]).length < fill
    ) {
      clock += 1000;
      id++;
      await rawGet(port, path, {
        method: 'POST',
        body: '42' + id + JSON.stringify(['room:leave', { requestId: id }]),
      });
    }
    clock += 1000;
    id++;
    await rawGet(port, path, {
      method: 'POST',
      body:
        '42' +
        id +
        JSON.stringify(['room:create', { requestId: id, displayName: 'Slow' }]),
    });
    expect(socket.connected).toBe(false);
    const healthy = await connectClient(port);
    expect(
      await healthy.emitWithAck('room:create', {
        requestId: 1,
        displayName: 'Healthy',
      }),
    ).toEqual({ ok: true, requestId: 1 });
  },
);

test.each([62, 63, 64])(
  'review: polling join disconnect at %i leaves no stale lobby member',
  async (fill) => {
    let clock = 0;
    server = createLobbyServer(() => clock, {}, undefined, undefined, {
      maxRooms: 1,
      maxConnections: 2,
    });
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
    const port = (server.http.address() as AddressInfo).port;
    const host = await connectClient(port);
    const joined = waitEvent<RoomJoined>(host, 'room:joined');
    await host.emitWithAck('room:create', {
      requestId: 1,
      displayName: 'Host',
    });
    const room = await joined;
    const lobbies: { players: unknown[] }[] = [];
    host.on('lobby:state', (s) => lobbies.push(s));
    const opened = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
    const sid = JSON.parse(opened.body.slice(1)).sid;
    const path = '/socket.io/?EIO=4&transport=polling&sid=' + sid;
    await rawGet(port, path, { method: 'POST', body: '40' });
    const slow = [...server.io.sockets.sockets.values()].find(
      (s) => s.id !== host.id,
    )!;
    let id = 0;
    while ((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length < fill) {
      clock += 1000;
      id++;
      await rawGet(port, path, {
        method: 'POST',
        body: '42' + id + JSON.stringify(['room:leave', { requestId: id }]),
      });
    }
    clock += 1000;
    id++;
    await rawGet(port, path, {
      method: 'POST',
      body:
        '42' +
        id +
        JSON.stringify([
          'room:join',
          { requestId: id, displayName: 'Slow', roomCode: room.lobby.roomCode },
        ]),
    });
    expect(slow.connected).toBe(false);
    await host.emitWithAck('room:create', {
      requestId: 2,
      displayName: 'Barrier',
    });
    expect(lobbies.at(-1)!.players).toHaveLength(1);
    await vi.waitFor(() => expect(server!.io.engine.clientsCount).toBe(1));
    const replacement = await connectClient(port);
    const replacementJoined = waitEvent<RoomJoined>(replacement, 'room:joined');
    expect(
      await replacement.emitWithAck('room:join', {
        requestId: 1,
        displayName: 'Replacement',
        roomCode: room.lobby.roomCode,
      }),
    ).toEqual({ ok: true, requestId: 1 });
    expect((await replacementJoined).lobby.players).toHaveLength(2);
    await host.emitWithAck('room:leave', { requestId: 3 });
    await replacement.emitWithAck('room:leave', { requestId: 2 });
    expect(
      await host.emitWithAck('room:create', {
        requestId: 4,
        displayName: 'Recovered',
      }),
    ).toEqual({ ok: true, requestId: 4 });
  },
);

test('review: nested polling host disconnect cannot overwrite survivors with stale broadcast state', async () => {
  let clock = 0;
  server = createLobbyServer(() => clock, {}, undefined, undefined, {
    maxRooms: 1,
  });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  const opened = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
  const path =
    '/socket.io/?EIO=4&transport=polling&sid=' +
    JSON.parse(opened.body.slice(1)).sid;
  await rawGet(port, path, { method: 'POST', body: '40' });
  const slow = [...server.io.sockets.sockets.values()][0]!;
  let code = '';
  slow.onAnyOutgoing((name, payload) => {
    if (name === 'room:joined') code = payload.lobby.roomCode;
  });
  let id = 1;
  await rawGet(port, path, {
    method: 'POST',
    body:
      '421' +
      JSON.stringify([
        'room:create',
        { requestId: id, displayName: 'Slow host' },
      ]),
  });
  while ((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length < 64) {
    clock += 1000;
    id++;
    await rawGet(port, path, {
      method: 'POST',
      body:
        '42' +
        id +
        JSON.stringify([
          'room:create',
          { requestId: id, displayName: 'Existing' },
        ]),
    });
  }
  const healthy = await connectClient(port);
  const lobbies: { players: unknown[] }[] = [];
  healthy.on('lobby:state', (s) => lobbies.push(s));
  expect(
    await healthy.emitWithAck('room:join', {
      requestId: 1,
      displayName: 'Survivor',
      roomCode: code,
    }),
  ).toEqual({ ok: true, requestId: 1 });
  await healthy.emitWithAck('room:create', {
    requestId: 2,
    displayName: 'Barrier',
  });
  expect(slow.connected).toBe(false);
  expect(lobbies.at(-1)!.players).toHaveLength(1);
  await healthy.emitWithAck('room:leave', { requestId: 3 });
  expect(
    await healthy.emitWithAck('room:create', {
      requestId: 4,
      displayName: 'New room',
    }),
  ).toEqual({ ok: true, requestId: 4 });
});

test('review: start ACK disconnect cancels initialization without stale snapshots or timers', async () => {
  let scheduled = 0,
    clock = 0;
  server = createLobbyServer(
    () => clock,
    { pick: () => 0 },
    () => {
      scheduled++;
      return () => {
        scheduled--;
      };
    },
    () => {
      scheduled++;
      return () => {
        scheduled--;
      };
    },
    { maxRooms: 1 },
  );
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const port = (server.http.address() as AddressInfo).port;
  const opened = await rawGet(port, '/socket.io/?EIO=4&transport=polling');
  const path =
    '/socket.io/?EIO=4&transport=polling&sid=' +
    JSON.parse(opened.body.slice(1)).sid;
  await rawGet(port, path, { method: 'POST', body: '40' });
  const slow = [...server.io.sockets.sockets.values()][0]!;
  let code = '';
  slow.onAnyOutgoing((name, payload) => {
    if (name === 'room:joined') code = payload.lobby.roomCode;
  });
  let id = 1;
  await rawGet(port, path, {
    method: 'POST',
    body:
      '421' +
      JSON.stringify(['room:create', { requestId: id, displayName: 'Host' }]),
  });
  const peers: Socket[] = [];
  for (let i = 0; i < 3; i++) {
    const c = await connectClient(port);
    await c.emitWithAck('room:join', {
      requestId: 1,
      displayName: 'Peer',
      roomCode: code,
    });
    peers.push(c);
  }
  while ((Reflect.get(slow.conn, 'writeBuffer') as unknown[]).length < 64) {
    clock += 1000;
    id++;
    await rawGet(port, path, {
      method: 'POST',
      body:
        '42' +
        id +
        JSON.stringify([
          'room:create',
          { requestId: id, displayName: 'Existing' },
        ]),
    });
  }
  const order: string[] = [];
  for (const c of peers) c.on('match:state', () => order.push('state'));
  const closed = peers.map((c) => waitEvent(c, 'room:closed'));
  clock += 1000;
  id++;
  await rawGet(port, path, {
    method: 'POST',
    body: '42' + id + JSON.stringify(['match:start', { requestId: id }]),
  });
  await Promise.all(closed);
  expect(slow.connected).toBe(false);
  expect(scheduled).toBe(0);
  expect(order).toEqual([]);
  expect(
    await peers[0]!.emitWithAck('room:create', {
      requestId: 2,
      displayName: 'Recovery',
    }),
  ).toEqual({ ok: true, requestId: 2 });
});
