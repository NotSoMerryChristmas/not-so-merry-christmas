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
import { createServer } from 'node:http';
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

/** Server-authoritative room lifecycle, movement and recipient snapshots. */
export function createLobbyServer(
  now: () => number = () => performance.now(),
  matchOptions: MatchOptions = {},
  schedule: (tick: () => void) => () => void = scheduleSnapshots,
  deadlineSchedule: (
    expire: () => void,
    delay: number,
  ) => () => void = scheduleDeadline,
) {
  const http = createServer();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    maxHttpBufferSize: FOUR_PLAYER_RULES.maxPayloadBytes,
  });
  type Member = { socketId: string; playerId: string; displayName: string };
  const rooms = new Map<string, Member[]>();
  const memberships = new Map<string, string>();
  const matches = new Map<string, CanonicalMatch>();
  const snapshotStops = new Map<string, () => void>();
  const deadlineStops = new Map<string, () => void>();
  function stopSnapshots(code: string) {
    matches.get(code)?.operatorScans.clear();
    snapshotStops.get(code)?.();
    snapshotStops.delete(code);
    deadlineStops.get(code)?.();
    deadlineStops.delete(code);
  }
  function sendSnapshots(code: string) {
    const match = matches.get(code);
    if (!match || match.result) return;
    const time = now();
    if (time >= match.deadline) {
      const result = terminal(code, 'time_expired');
      if (result) sendResult(code, result);
      return;
    }
    for (const member of rooms.get(code)!)
      io.to(member.socketId).emit(
        'match:state',
        projectState(match, member.playerId, time),
      );
  }
  function terminal(
    code: string,
    reason: 'time_expired' | 'gift_reached',
  ): MatchFinished | undefined {
    const match = matches.get(code)!;
    const result = finishMatch(match, reason);
    if (result) stopSnapshots(code);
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
    const state = lobby(code);
    for (const member of rooms.get(code)!)
      io.to(member.socketId).emit('lobby:state', state);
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
                : event === 'operator:disable'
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
            event === 'operator:disable'
              ? {
                  kind: 'disable',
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
          if (outcome.result) stopSnapshots(code);
          if (outcome.error) fail(outcome.error);
          else ack({ ok: true, requestId: id });
          if (outcome.result) sendResult(code, outcome.result);
          else if ('lockdown' in outcome && outcome.lockdown)
            sendSnapshots(code);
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
          ack({ ok: true, requestId: id });
          members.forEach((member, index) =>
            io.to(member.socketId).emit('match:state', snapshots[index]!),
          );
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
        ack({ ok: true, requestId: id });
        socket.emit('room:joined', {
          playerId: member.playerId,
          lobby: lobby(code),
        });
        broadcast(code);
      });
    }
    socket.on('disconnect', () => {
      if (memberships.has(socket.id)) depart(socket.id, false)();
    });
  });
  return {
    http,
    io,
    close: () =>
      new Promise<void>((resolve, reject) => {
        for (const code of snapshotStops.keys()) stopSnapshots(code);
        io.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
