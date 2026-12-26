import {
  initializeMatch,
  initialState,
  projectState,
  moveThief,
  finishMatch,
  type CanonicalMatch,
  type MatchOptions,
} from './match.js';
import { randomInt, randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
  type RequestListener,
} from 'node:http';
import { Server } from 'socket.io';
import { z } from 'zod';
import { useAbility, type Ability } from './abilities.js';
import {
  FOUR_PLAYER_RULES,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type LobbyState,
  type ErrorCode,
  type MatchFinished,
} from '@nsmc/shared';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const requestId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const displayName = z
  .string()
  .refine((value) =>
    [...value].every((char) => {
      const code = char.codePointAt(0)!;
      return code > 31 && (code < 127 || code > 159);
    }),
  )
  .transform((value) => value.trim())
  .refine(
    (value) =>
      [...value].length >= 1 &&
      [...value].length <= FOUR_PLAYER_RULES.displayNameMaxLength,
  );
const createRequest = z.strictObject({ requestId, displayName });
const joinRequest = createRequest.extend({
  roomCode: z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/),
});
const leaveRequest = z.strictObject({ requestId });
const moveRequest = leaveRequest.extend({
  direction: z.enum(['north', 'east', 'south', 'west']),
});
const coordinate = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const placeRequest = leaveRequest.extend({
  position: z.strictObject({ x: coordinate, y: coordinate }),
});
const lockRequest = leaveRequest.extend({ doorId: z.string().min(1).max(64) });
const opaqueId = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
const disableRequest = leaveRequest.extend({
  direction: z.enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']),
  scanToken: opaqueId,
});
const removeRequest = leaveRequest.extend({ trapId: opaqueId });
const scheduleSnapshots = (tick: () => void) => {
  const timer = setInterval(tick, FOUR_PLAYER_RULES.snapshotIntervalMs);
  return () => clearInterval(timer);
};
const scheduleDeadline = (expire: () => void, delay: number) => {
  const timer = setTimeout(expire, Math.min(delay, 2_147_483_647));
  return () => clearTimeout(timer);
};

export interface ServerSecurityOptions {
  readonly requestListener?: RequestListener;
  readonly allowedOrigins?: ReadonlySet<string>;
  readonly allowMissingOriginForSafeGet?: boolean;
  readonly maxConnections?: number;
  readonly maxRooms?: number;
  readonly maxHandshakesPerSecond?: number;
  readonly lobbyTtlMs?: number;
  readonly finishedRoomTtlMs?: number;
  readonly idleSocketTtlMs?: number;
  readonly cleanupIntervalMs?: number;
}

export const DEFAULT_SERVER_LIMITS = Object.freeze({
  maxConnections: 64,
  maxRooms: 8,
  maxHandshakesPerSecond: 32,
  lobbyTtlMs: 30 * 60_000,
  finishedRoomTtlMs: 5 * 60_000,
  idleSocketTtlMs: 2 * 60_000,
  cleanupIntervalMs: 30_000,
});

function positiveLimit(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0)
    throw new Error(`${name} must be a positive safe integer`);
  return value;
}

function checkOriginPolicy(
  req: {
    method?: string;
    headers: Record<string, string | string[] | undefined>;
  },
  allowedOrigins: ReadonlySet<string>,
  allowMissingOriginForSafeGet: boolean,
): string | undefined {
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite !== undefined && fetchSite !== 'same-origin')
    return 'Forbidden origin';
  const origin = req.headers.origin;
  const upgrade = req.headers.upgrade;
  const isUpgrade =
    typeof upgrade === 'string' && upgrade.toLowerCase() === 'websocket';
  if (origin !== undefined) {
    if (typeof origin !== 'string' || !allowedOrigins.has(origin))
      return 'Forbidden origin';
    return undefined;
  }
  if (!allowMissingOriginForSafeGet || isUpgrade || req.method !== 'GET')
    return 'Origin required';
  return undefined;
}

/** Server-authoritative room lifecycle, movement and recipient snapshots. */
export function createLobbyServer(
  now: () => number = () => performance.now(),
  matchOptions: MatchOptions = {},
  schedule: (tick: () => void) => () => void = scheduleSnapshots,
  deadlineSchedule: (
    expire: () => void,
    delay: number,
  ) => () => void = scheduleDeadline,
  securityOptions: ServerSecurityOptions = {},
) {
  const limits = {
    maxConnections: positiveLimit(
      'maxConnections',
      securityOptions.maxConnections ?? DEFAULT_SERVER_LIMITS.maxConnections,
    ),
    maxRooms: positiveLimit(
      'maxRooms',
      securityOptions.maxRooms ?? DEFAULT_SERVER_LIMITS.maxRooms,
    ),
    maxHandshakesPerSecond: positiveLimit(
      'maxHandshakesPerSecond',
      securityOptions.maxHandshakesPerSecond ??
        DEFAULT_SERVER_LIMITS.maxHandshakesPerSecond,
    ),
    lobbyTtlMs: positiveLimit(
      'lobbyTtlMs',
      securityOptions.lobbyTtlMs ?? DEFAULT_SERVER_LIMITS.lobbyTtlMs,
    ),
    finishedRoomTtlMs: positiveLimit(
      'finishedRoomTtlMs',
      securityOptions.finishedRoomTtlMs ??
        DEFAULT_SERVER_LIMITS.finishedRoomTtlMs,
    ),
    idleSocketTtlMs: positiveLimit(
      'idleSocketTtlMs',
      securityOptions.idleSocketTtlMs ?? DEFAULT_SERVER_LIMITS.idleSocketTtlMs,
    ),
    cleanupIntervalMs: positiveLimit(
      'cleanupIntervalMs',
      securityOptions.cleanupIntervalMs ??
        DEFAULT_SERVER_LIMITS.cleanupIntervalMs,
    ),
  };
  const allowedOrigins = securityOptions.allowedOrigins;
  const allowMissingOriginForSafeGet =
    securityOptions.allowMissingOriginForSafeGet ?? false;
  let handshakeWindowStart = now();
  let handshakeCount = 0;

  const engineClients = new Set<string>();
  const reservations = new Map<IncomingMessage, () => void>();
  const http = securityOptions.requestListener
    ? createServer(securityOptions.requestListener)
    : createServer();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    maxHttpBufferSize: FOUR_PLAYER_RULES.maxPayloadBytes,
    allowRequest: (req, callback) => {
      const rawUrl = req.url ?? '';
      if (
        !rawUrl.startsWith('/') ||
        rawUrl.startsWith('//') ||
        rawUrl.length > 2048
      ) {
        callback('Invalid request', false);
        return;
      }
      let url: URL;
      try {
        url = new URL(rawUrl, 'http://localhost');
      } catch {
        callback('Invalid request', false);
        return;
      }
      if (allowedOrigins !== undefined) {
        const denial = checkOriginPolicy(
          req,
          allowedOrigins,
          allowMissingOriginForSafeGet,
        );
        if (denial) {
          callback(denial, false);
          return;
        }
      }
      const sid = url.searchParams.get('sid');
      const isExistingSession = sid !== null && engineClients.has(sid);
      if (!isExistingSession) {
        const time = now();
        if (time - handshakeWindowStart >= 1000) {
          handshakeWindowStart = time;
          handshakeCount = 0;
        }
        handshakeCount++;
        if (handshakeCount > limits.maxHandshakesPerSecond) {
          callback('Rate limited', false);
          return;
        }
        if (engineClients.size + reservations.size >= limits.maxConnections) {
          callback('Server busy', false);
          return;
        }
      }
      const release = () => {
        reservations.delete(req);
        req.removeListener('aborted', release);
        req.socket.removeListener('close', release);
        (req as IncomingMessage & { res?: ServerResponse }).res?.removeListener(
          'finish',
          release,
        );
      };
      reservations.set(req, release);
      req.once('aborted', release);
      req.socket.once('close', release);
      (req as IncomingMessage & { res?: ServerResponse }).res?.once(
        'finish',
        release,
      );
      callback(null, true);
    },
  });
  // Supported Engine.IO middleware runs for initial requests, polling and sid upgrades.
  io.engine.use(
    (
      req: IncomingMessage,
      _res: ServerResponse,
      next: (error?: Error) => void,
    ) => {
      const denial =
        allowedOrigins === undefined
          ? undefined
          : checkOriginPolicy(
              req,
              allowedOrigins,
              allowMissingOriginForSafeGet,
            );
      if (denial) {
        if (req.headers.upgrade?.toLowerCase() === 'websocket') {
          next(new Error(denial));
          return;
        }
        _res.writeHead(403);
        _res.end('Forbidden');
        return;
      }
      next();
    },
  );
  io.engine.on('connection_error', ({ req }) => reservations.get(req)?.());
  io.engine.on('connection', (conn) => {
    engineClients.add(conn.id);
    reservations.get(conn.request)?.();
    conn.once('close', () => engineClients.delete(conn.id));
    if (conn.request.socket.destroyed) conn.close(true);
  });
  type Member = { socketId: string; playerId: string; displayName: string };
  const rooms = new Map<string, Member[]>();
  const memberships = new Map<string, string>();
  const matches = new Map<string, CanonicalMatch>();
  const snapshotStops = new Map<string, () => void>();
  const deadlineStops = new Map<string, () => void>();
  const lobbyLastActivity = new Map<string, number>();
  const finishedAt = new Map<string, number>();
  const socketLastActivity = new Map<string, number>();
  function expireRoom(code: string) {
    const members = rooms.get(code) ?? [];
    stopSnapshots(code);
    rooms.delete(code);
    matches.delete(code);
    lobbyLastActivity.delete(code);
    finishedAt.delete(code);
    for (const member of members) {
      memberships.delete(member.socketId);
      socketLastActivity.delete(member.socketId);
    }
    for (const member of members)
      io.sockets.sockets.get(member.socketId)?.disconnect(true);
  }
  function cleanup() {
    const time = now();
    for (const [socketId, lastActive] of [...socketLastActivity]) {
      if (
        !memberships.has(socketId) &&
        time >= lastActive &&
        time - lastActive >= limits.idleSocketTtlMs
      ) {
        socketLastActivity.delete(socketId);
        io.sockets.sockets.get(socketId)?.disconnect(true);
      }
    }
    for (const [code, lastActive] of [...lobbyLastActivity]) {
      if (
        !matches.has(code) &&
        time >= lastActive &&
        time - lastActive >= limits.lobbyTtlMs
      )
        expireRoom(code);
    }
    for (const [code, match] of [...matches]) {
      if (!match.result) continue;
      const doneAt = finishedAt.get(code);
      if (doneAt === undefined) {
        finishedAt.set(code, time);
        continue;
      }
      if (time >= doneAt && time - doneAt >= limits.finishedRoomTtlMs)
        expireRoom(code);
    }
  }
  const cleanupTimer = setInterval(cleanup, limits.cleanupIntervalMs);
  cleanupTimer.unref?.();
  function stopSnapshots(code: string) {
    matches.get(code)?.operatorScans.clear();
    snapshotStops.get(code)?.();
    snapshotStops.delete(code);
    deadlineStops.get(code)?.();
    deadlineStops.delete(code);
  }
  function sendSnapshots(code: string, reliable = false) {
    const match = matches.get(code);
    if (!match || match.result) return;
    const time = now();
    if (time >= match.deadline) {
      const result = terminal(code, 'time_expired');
      if (result) sendResult(code, result);
      return;
    }
    for (const member of rooms.get(code)!) {
      if (matches.get(code) !== match || match.result) break;
      const socket = io.sockets.sockets.get(member.socketId);
      if (!socket) continue;
      const state = projectState(match, member.playerId, time);
      if (!reliable && !socket.conn.transport.writable) continue;
      if (reliable) socket.emit('match:state', state);
      else socket.volatile.emit('match:state', state);
    }
  }
  function terminal(
    code: string,
    reason: 'time_expired' | 'gift_reached',
  ): MatchFinished | undefined {
    const match = matches.get(code)!;
    const result = finishMatch(match, reason);
    if (result) {
      stopSnapshots(code);
      finishedAt.set(code, now());
    }
    return result;
  }
  function sendResult(code: string, result: MatchFinished) {
    for (const member of rooms.get(code) ?? [])
      io.to(member.socketId).emit('match:finished', result);
  }
  function lobby(roomCode: string): LobbyState {
    const members = rooms.get(roomCode)!;
    return {
      roomCode,
      hostId: members[0]!.playerId,
      players: members.map(({ playerId, displayName }) => ({
        playerId,
        displayName,
      })),
    };
  }
  function broadcast(code: string) {
    // A reliable emit can synchronously disconnect a member and re-enter depart().
    // Re-read state after each emit so an outer broadcast cannot restore stale players.
    for (const member of [...(rooms.get(code) ?? [])]) {
      if (!rooms.has(code) || matches.has(code)) return;
      if (memberships.get(member.socketId) !== code) continue;
      io.to(member.socketId).emit('lobby:state', lobby(code));
    }
  }
  function remove(socketId: string): string | undefined {
    const code = memberships.get(socketId);
    if (!code) return;
    memberships.delete(socketId);
    const members = rooms
      .get(code)!
      .filter((member) => member.socketId !== socketId);
    if (members.length) rooms.set(code, members);
    else rooms.delete(code);
    return code;
  }
  // Mutate first; return notifications so request ACKs always precede their events.
  function depart(socketId: string, voluntary: boolean): () => void {
    const code = memberships.get(socketId)!;
    const match = matches.get(code);
    const members = [...rooms.get(code)!];
    const result =
      match && !match.result && now() >= match.deadline
        ? terminal(code, 'time_expired')
        : undefined;
    if (match && !match.result) {
      stopSnapshots(code);
      for (const member of members) memberships.delete(member.socketId);
      rooms.delete(code);
      matches.delete(code);
      lobbyLastActivity.delete(code);
      finishedAt.delete(code);
      return () => {
        for (const member of members)
          io.to(member.socketId).emit('room:closed', {
            reason: voluntary ? 'player_left' : 'player_disconnected',
          });
      };
    }
    remove(socketId);
    if (!rooms.has(code)) {
      matches.delete(code);
      stopSnapshots(code);
      lobbyLastActivity.delete(code);
      finishedAt.delete(code);
    } else if (!match) {
      lobbyLastActivity.set(code, now());
    }
    return () => {
      if (result)
        for (const member of members)
          io.to(member.socketId).emit('match:finished', result);
      if (voluntary)
        io.to(socketId).emit('room:closed', { reason: 'player_left' });
      if (!match && rooms.has(code)) broadcast(code);
    };
  }
  io.on('connection', (socket) => {
    let queuedBytes = 0;
    let queuedPackets = 0;
    let blockedSince: number | undefined;
    const resetBuffer = () => {
      queuedBytes = 0;
      queuedPackets = 0;
      blockedSince = undefined;
    };
    socket.conn.on('drain', resetBuffer);
    socket.conn.on('packetCreate', (packet) => {
      queuedPackets++;
      queuedBytes +=
        typeof packet.data === 'string'
          ? Buffer.byteLength(packet.data)
          : (packet.data?.byteLength ?? 0);
      if (queuedPackets >= 64 || queuedBytes > 262144) socket.conn.close(true);
    });
    const slowCheck = setInterval(() => {
      if (socket.conn.transport.writable) resetBuffer();
      else {
        blockedSince ??= now();
        if (now() - blockedSince >= 5000) socket.conn.close(true);
      }
    }, 1000);
    slowCheck.unref();
    socket.once('disconnect', () => {
      clearInterval(slowCheck);
      socket.conn.removeListener('drain', resetBuffer);
    });
    if (io.engine.clientsCount > limits.maxConnections) {
      socket.disconnect(true);
      return;
    }
    socketLastActivity.set(socket.id, now());
    let lastId = 0;
    let windowStart = now();
    let count = 0;
    for (const event of [
      'room:create',
      'room:join',
      'room:leave',
      'match:start',
      'thief:move',
      'operator:disable',
      'operator:unlock-door',
      'saboteur:place-trap',
      'saboteur:remove-trap',
      'saboteur:lock-door',
    ] as const) {
      socket.on(event, (...args: unknown[]) => {
        // Socket.IO appends its ACK after all wire arguments, including when payload is absent.
        const ack = args.at(-1);
        if (typeof ack !== 'function') return;
        const payload = args.length > 1 ? args[0] : undefined;
        const candidate =
          typeof payload === 'object' && payload !== null
            ? (Reflect.get(payload, 'requestId') as unknown)
            : undefined;
        const parsedId = requestId.safeParse(candidate);
        const id = parsedId.success ? parsedId.data : null;
        const fail = (code: ErrorCode) =>
          ack({ ok: false, requestId: id, code });
        const time = now();
        socketLastActivity.set(socket.id, time);
        if (time - windowStart >= 1000) {
          windowStart = time;
          count = 0;
        }
        count++;
        if (count > FOUR_PLAYER_RULES.requestsPerSecond) {
          if (id !== null && id > lastId) lastId = id;
          fail('RATE_LIMITED');
          return;
        }
        if (id === null) {
          fail('INVALID_REQUEST');
          return;
        }
        if (id <= lastId) {
          fail('STALE_REQUEST');
          return;
        }
        lastId = id;
        if (args.length !== 2) {
          fail('INVALID_REQUEST');
          return;
        }
        const schema =
          event === 'room:create'
            ? createRequest
            : event === 'room:join'
              ? joinRequest
              : event === 'thief:move'
                ? moveRequest
                : event === 'operator:disable' ||
                    event === 'operator:unlock-door'
                  ? disableRequest
                  : event === 'saboteur:remove-trap'
                    ? removeRequest
                    : event === 'saboteur:place-trap'
                      ? placeRequest
                      : event === 'saboteur:lock-door'
                        ? lockRequest
                        : leaveRequest;
        const result = schema.safeParse(payload);
        if (!result.success) {
          fail('INVALID_REQUEST');
          return;
        }
        if (
          event === 'thief:move' ||
          event === 'operator:disable' ||
          event === 'operator:unlock-door' ||
          event === 'saboteur:place-trap' ||
          event === 'saboteur:remove-trap' ||
          event === 'saboteur:lock-door'
        ) {
          const code = memberships.get(socket.id);
          if (!code) {
            fail('NOT_IN_ROOM');
            return;
          }
          const match = matches.get(code);
          if (!match || match.result) {
            fail('WRONG_PHASE');
            return;
          }
          const member = rooms
            .get(code)!
            .find((member) => member.socketId === socket.id)!;
          const action: Ability =
            event === 'operator:disable' || event === 'operator:unlock-door'
              ? {
                  kind:
                    event === 'operator:unlock-door'
                      ? 'unlock-door'
                      : 'disable',
                  direction: (result.data as z.infer<typeof disableRequest>)
                    .direction,
                  scanToken: (result.data as z.infer<typeof disableRequest>)
                    .scanToken,
                }
              : event === 'saboteur:remove-trap'
                ? {
                    kind: 'remove-trap',
                    trapId: (result.data as z.infer<typeof removeRequest>)
                      .trapId,
                  }
                : event === 'saboteur:place-trap'
                  ? {
                      kind: 'place-trap',
                      position: (result.data as z.infer<typeof placeRequest>)
                        .position,
                    }
                  : {
                      kind: 'lock-door',
                      doorId: (result.data as z.infer<typeof lockRequest>)
                        .doorId,
                    };
          const outcome =
            event === 'thief:move'
              ? moveThief(
                  match,
                  member.playerId,
                  (result.data as z.infer<typeof moveRequest>).direction,
                  time,
                )
              : useAbility(match, member.playerId, action, time);
          if (outcome.result) {
            stopSnapshots(code);
            finishedAt.set(code, time);
          }
          if (outcome.error) fail(outcome.error);
          else ack({ ok: true, requestId: id });
          if (outcome.result) sendResult(code, outcome.result);
          else if ('lockdown' in outcome && outcome.lockdown)
            sendSnapshots(code, true);
          return;
        }
        if (event === 'match:start') {
          const code = memberships.get(socket.id);
          if (!code) {
            fail('NOT_IN_ROOM');
            return;
          }
          if (matches.has(code)) {
            fail('WRONG_PHASE');
            return;
          }
          const members = rooms.get(code)!;
          if (members[0]!.socketId !== socket.id) {
            fail('NOT_HOST');
            return;
          }
          if (members.length !== FOUR_PLAYER_RULES.capacity) {
            fail('ACTION_REJECTED');
            return;
          }
          let prepared: CanonicalMatch;
          let snapshots;
          try {
            prepared = initializeMatch(
              members.map((member) => member.playerId),
              now(),
              matchOptions,
            );
            // Initialization work must not consume the playable match duration or backdate initial tokens.
            prepared.startedAt = now();
            prepared.deadline =
              prepared.startedAt + prepared.balance.matchDurationMs;
            snapshots = members.map((member) =>
              initialState(prepared, member.playerId),
            );
          } catch {
            fail('INTERNAL_ERROR');
            return;
          }
          matches.set(code, prepared);
          lobbyLastActivity.delete(code);
          ack({ ok: true, requestId: id });
          for (const [index, member] of members.entries()) {
            if (matches.get(code) !== prepared) break;
            io.to(member.socketId).emit('match:state', snapshots[index]!);
          }
          if (matches.get(code) !== prepared) return;
          snapshotStops.set(
            code,
            schedule(() => {
              if (matches.get(code) === prepared) sendSnapshots(code);
            }),
          );
          const expire = () => {
            if (matches.get(code) !== prepared || prepared.result) return;
            const delay = prepared.deadline - now();
            if (delay > 0) {
              deadlineStops.set(
                code,
                deadlineSchedule(expire, Math.ceil(delay)),
              );
              return;
            }
            const result = terminal(code, 'time_expired');
            if (result) sendResult(code, result);
          };
          deadlineStops.set(
            code,
            deadlineSchedule(
              expire,
              Math.max(0, Math.ceil(prepared.deadline - now())),
            ),
          );
          return;
        }
        if (event === 'room:leave') {
          if (!memberships.has(socket.id)) {
            fail('NOT_IN_ROOM');
            return;
          }
          const notify = depart(socket.id, true);
          ack({ ok: true, requestId: id });
          notify();
          return;
        }
        if (memberships.has(socket.id)) {
          fail('ALREADY_IN_ROOM');
          return;
        }
        let code: string;
        if (event === 'room:create') {
          if (rooms.size >= limits.maxRooms) {
            fail('ACTION_REJECTED');
            return;
          }
          do {
            code = Array.from(
              { length: 6 },
              () => alphabet[randomInt(alphabet.length)],
            ).join('');
          } while (rooms.has(code));
        } else {
          code = (result.data as z.infer<typeof joinRequest>).roomCode;
          if (!rooms.has(code) || matches.has(code)) {
            fail('ROOM_UNAVAILABLE');
            return;
          }
          if (rooms.get(code)!.length >= FOUR_PLAYER_RULES.capacity) {
            fail('ROOM_FULL');
            return;
          }
        }
        const member = {
          socketId: socket.id,
          playerId: randomUUID(),
          displayName: (result.data as z.infer<typeof createRequest>)
            .displayName,
        };
        rooms.set(code, [...(rooms.get(code) ?? []), member]);
        memberships.set(socket.id, code);
        lobbyLastActivity.set(code, time);
        ack({ ok: true, requestId: id });
        if (!socket.connected || memberships.get(socket.id) !== code) return;
        socket.emit('room:joined', {
          playerId: member.playerId,
          lobby: lobby(code),
        });
        broadcast(code);
      });
    }
    socket.on('disconnect', () => {
      socketLastActivity.delete(socket.id);
      if (memberships.has(socket.id)) depart(socket.id, false)();
    });
  });
  return {
    http,
    io,
    close: () =>
      new Promise<void>((resolve, reject) => {
        clearInterval(cleanupTimer);
        for (const code of [...snapshotStops.keys()]) stopSnapshots(code);
        rooms.clear();
        memberships.clear();
        matches.clear();
        lobbyLastActivity.clear();
        finishedAt.clear();
        socketLastActivity.clear();
        engineClients.clear();
        for (const release of reservations.values()) release();
        io.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
