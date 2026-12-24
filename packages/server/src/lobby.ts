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

/** Lobby-only server; gameplay events are intentionally not registered here. */
export function createLobbyServer(now: () => number = () => performance.now()) {
  const http = createServer();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    maxHttpBufferSize: FOUR_PLAYER_RULES.maxPayloadBytes,
  });
  type Member = { socketId: string; playerId: string; displayName: string };
  const rooms = new Map<string, Member[]>();
  const memberships = new Map<string, string>();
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
  io.on('connection', (socket) => {
    let lastId = 0;
    let windowStart = now();
    let count = 0;
    for (const event of ['room:create', 'room:join', 'room:leave'] as const) {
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
              : leaveRequest;
        const result = schema.safeParse(payload);
        if (!result.success) {
          fail('INVALID_REQUEST');
          return;
        }
        if (event === 'room:leave') {
          if (!memberships.has(socket.id)) {
            fail('NOT_IN_ROOM');
            return;
          }
          const code = remove(socket.id)!;
          ack({ ok: true, requestId: id });
          socket.emit('room:closed', { reason: 'player_left' });
          if (rooms.has(code)) broadcast(code);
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
          if (!rooms.has(code)) {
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
      const code = remove(socket.id);
      if (code && rooms.has(code)) broadcast(code);
    });
  });
  return {
    http,
    io,
    close: () =>
      new Promise<void>((resolve, reject) =>
        io.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
