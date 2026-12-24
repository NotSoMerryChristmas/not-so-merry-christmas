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
const scheduleSnapshots = (tick: () => void) => {
  const timer = setInterval(tick, FOUR_PLAYER_RULES.snapshotIntervalMs);
  return () => clearInterval(timer);
};

/** Server-authoritative room lifecycle, movement and recipient snapshots. */
export function createLobbyServer(
  now: () => number = () => performance.now(),
  matchOptions: MatchOptions = {},
  schedule: (tick: () => void) => () => void = scheduleSnapshots,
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
  function stopSnapshots(code: string) {
    snapshotStops.get(code)?.();
    snapshotStops.delete(code);
  }
  function sendSnapshots(code: string) {
    const match = matches.get(code);
    if (!match || match.result) return;
    const time = now();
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
                : leaveRequest;
        const result = schema.safeParse(payload);
        if (!result.success) {
          fail('INVALID_REQUEST');
          return;
        }
        if (event === 'thief:move') {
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
          const outcome = moveThief(
            match,
            member.playerId,
            (result.data as z.infer<typeof moveRequest>).direction,
            time,
          );
          if (outcome.result) stopSnapshots(code);
          if (outcome.error) fail(outcome.error);
          else ack({ ok: true, requestId: id });
          if (outcome.result) sendResult(code, outcome.result);
          else if (outcome.lockdown) sendSnapshots(code);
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
            snapshots = members.map((member) =>
              initialState(prepared, member.playerId),
            );
            // Initialization work must not consume the playable match duration.
            prepared.startedAt = now();
            prepared.deadline =
              prepared.startedAt + prepared.balance.matchDurationMs;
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
