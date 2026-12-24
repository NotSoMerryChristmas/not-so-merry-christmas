import { once as nodeOnce } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { ActionAck, RoomJoined, LobbyState } from '@nsmc/shared';
import { createLobbyServer } from './lobby.js';
import { DEFAULT_BALANCE, type ActiveMatchState } from '@nsmc/shared';
import { MAZE_ROWS } from './maze.js';

let clock = 0;
let server: ReturnType<typeof createLobbyServer>;
const clients: Socket[] = [];
afterEach(async () => {
  for (const client of clients) client.disconnect();
  clients.length = 0;
  await server?.close();
});
async function connect() {
  if (!server || !server.http.listening) {
    clock = 0;
    server = createLobbyServer(() => clock);
    server.http.listen(0, '127.0.0.1');
    await nodeOnce(server.http, 'listening');
  }
  const client = io(
    `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`,
    { reconnection: false, forceNew: true },
  );
  clients.push(client);
  await once(client, 'connect');
  return client;
}
function request(
  client: Socket,
  event: string,
  payload: unknown,
): Promise<ActionAck> {
  return client.timeout(2000).emitWithAck(event, payload);
}
async function create(client: Socket, id = 1) {
  const joined = once(client, 'room:joined');
  expect(
    await request(client, 'room:create', {
      requestId: id,
      displayName: '  Host  ',
    }),
  ).toEqual({ ok: true, requestId: id });
  return (await joined)[0] as RoomJoined;
}
test('creates opaque identity and orders ACK, private joined, then public lobby', async () => {
  const client = await connect();
  const order: string[] = [];
  client.on('room:joined', () => order.push('joined'));
  client.on('lobby:state', () => order.push('lobby'));
  const state = once(client, 'lobby:state');
  client.emit('room:create', { requestId: 1, displayName: 'Host' }, () =>
    order.push('ack'),
  );
  const lobby = (await state)[0] as LobbyState;
  expect(order).toEqual(['ack', 'joined', 'lobby']);
  expect(lobby.players[0]!.playerId).not.toBe(client.id);
  expect(Object.keys(lobby).sort()).toEqual(['hostId', 'players', 'roomCode']);
  expect(lobby.roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
});
test('four members, safe fifth rejection, host transfer, leave and deletion', async () => {
  const host = await connect();
  const room = await create(host);
  const others = await Promise.all(Array.from({ length: 4 }, () => connect()));
  for (const client of others.slice(0, 3))
    expect(
      await request(client, 'room:join', {
        requestId: 1,
        roomCode: room.lobby.roomCode,
        displayName: 'Same',
      }),
    ).toEqual({ ok: true, requestId: 1 });
  expect(
    await request(others[3]!, 'room:join', {
      requestId: 1,
      roomCode: room.lobby.roomCode,
      displayName: 'Fifth',
    }),
  ).toEqual({ ok: false, requestId: 1, code: 'ROOM_FULL' });
  const update = once(others[0]!, 'lobby:state');
  const closed = once(host, 'room:closed');
  expect(await request(host, 'room:leave', { requestId: 2 })).toEqual({
    ok: true,
    requestId: 2,
  });
  expect((await closed)[0]).toEqual({ reason: 'player_left' });
  const lobby = (await update)[0] as LobbyState;
  expect(lobby.players).toHaveLength(3);
  expect(lobby.hostId).toBe(lobby.players[0]!.playerId);
  for (const client of others.slice(0, 3))
    await request(client, 'room:leave', { requestId: 2 });
  expect(
    await request(host, 'room:join', {
      requestId: 3,
      roomCode: room.lobby.roomCode,
      displayName: 'Host',
    }),
  ).toEqual({ ok: false, requestId: 3, code: 'ROOM_UNAVAILABLE' });
});
test('strict payloads, safe errors, consumed IDs and membership preservation', async () => {
  const client = await connect();
  for (const payload of [
    null,
    { requestId: 0 },
    { requestId: 1, displayName: ' ' },
    { requestId: 2, displayName: 'X', playerId: 'forged' },
    { requestId: 3, displayName: 'X', roomCode: 'foreign' },
    { requestId: 4, displayName: 'bad\u0000' },
    { requestId: 5, displayName: 'x'.repeat(25) },
  ]) {
    expect(await request(client, 'room:create', payload)).toMatchObject({
      ok: false,
      code: 'INVALID_REQUEST',
    });
  }
  expect(
    await request(client, 'room:create', { requestId: 5, displayName: 'ok' }),
  ).toEqual({ ok: false, requestId: 5, code: 'STALE_REQUEST' });
  const room = await create(client, 7);
  expect(room.lobby.players[0]!.displayName).toBe('Host');
  expect(
    await request(client, 'room:create', { requestId: 8, displayName: 'ok' }),
  ).toEqual({ ok: false, requestId: 8, code: 'ALREADY_IN_ROOM' });
  expect(
    await request(client, 'room:leave', { requestId: 9, playerId: 'other' }),
  ).toEqual({ ok: false, requestId: 9, code: 'INVALID_REQUEST' });
  expect(await request(client, 'room:leave', { requestId: 10 })).toEqual({
    ok: true,
    requestId: 10,
  });
});
test('rate limit precedes validation, consumes fresh IDs, resets by monotonic window', async () => {
  const client = await connect();
  for (let id = 1; id <= 20; id++)
    expect(await request(client, 'room:leave', { requestId: id })).toEqual({
      ok: false,
      requestId: id,
      code: 'NOT_IN_ROOM',
    });
  expect(
    await request(client, 'room:create', {
      requestId: 21,
      displayName: 'Host',
    }),
  ).toEqual({ ok: false, requestId: 21, code: 'RATE_LIMITED' });
  expect(await request(client, 'room:leave', null)).toEqual({
    ok: false,
    requestId: null,
    code: 'RATE_LIMITED',
  });
  clock = 1000;
  expect(await request(client, 'room:leave', { requestId: 21 })).toEqual({
    ok: false,
    requestId: 21,
    code: 'STALE_REQUEST',
  });
  await create(client, 22);
});
test('disconnect transfers host; new transport has fresh identity and ID counter', async () => {
  const host = await connect();
  const room = await create(host);
  const member = await connect();
  const initial = once(member, 'lobby:state');
  await request(member, 'room:join', {
    requestId: 1,
    roomCode: room.lobby.roomCode,
    displayName: 'Member',
  });
  await initial;
  const changed = once(member, 'lobby:state');
  host.disconnect();
  const lobby = (await changed)[0] as LobbyState;
  expect(lobby.players).toHaveLength(1);
  expect(lobby.hostId).toBe(lobby.players[0]!.playerId);
  const fresh = await connect();
  const joined = await create(fresh);
  expect(joined.playerId).not.toBe(room.playerId);
  expect(await request(fresh, 'room:leave', { requestId: 2 })).toEqual({
    ok: true,
    requestId: 2,
  });
});
test('missing ACK and unknown events have no membership effects; invalid codes are safe', async () => {
  const client = await connect();
  client.emit('room:create', { requestId: 1, displayName: 'Ignored' });
  client.emit('unknown', { requestId: 1 });
  expect(await request(client, 'room:leave', { requestId: 1 })).toEqual({
    ok: false,
    requestId: 1,
    code: 'NOT_IN_ROOM',
  });
  expect(
    await request(client, 'room:join', {
      requestId: 2,
      displayName: 'A',
      roomCode: 'abcdef',
    }),
  ).toEqual({ ok: false, requestId: 2, code: 'INVALID_REQUEST' });
  expect(
    await request(client, 'room:join', {
      requestId: 3,
      displayName: 'A',
      roomCode: 'AAAAAA',
    }),
  ).toEqual({ ok: false, requestId: 3, code: 'ROOM_UNAVAILABLE' });
});
function once(socket: Socket, event: string): Promise<unknown[]> {
  return new Promise((resolve) =>
    socket.once(event, (...args: unknown[]) => resolve(args)),
  );
}

test('forged membership cannot affect another room; Unicode names count code points', async () => {
  const owner = await connect();
  const room = await create(owner);
  const attacker = await connect();
  expect(
    await request(attacker, 'room:leave', {
      requestId: 1,
      playerId: room.playerId,
      roomCode: room.lobby.roomCode,
    }),
  ).toEqual({ ok: false, requestId: 1, code: 'INVALID_REQUEST' });
  expect(await request(attacker, 'room:leave', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'NOT_IN_ROOM',
  });
  const joined = once(attacker, 'room:joined');
  await request(attacker, 'room:join', {
    requestId: 3,
    displayName: '🎄'.repeat(24),
    roomCode: room.lobby.roomCode,
  });
  expect(((await joined)[0] as RoomJoined).lobby.players).toHaveLength(2);
});

test('transport rejects oversized packets and server still accepts new clients', async () => {
  const client = await connect();
  const disconnected = once(client, 'disconnect');
  client.emit(
    'room:create',
    { requestId: 1, displayName: 'x'.repeat(20_000) },
    () => {
      throw new Error('Oversized request must not be acknowledged');
    },
  );
  await disconnected;
  const fresh = await connect();
  await create(fresh);
});

test.each(['room:create', 'room:join', 'room:leave'])(
  'rejects missing payload with real ACK for %s',
  async (event) => {
    const client = await connect();
    expect(await client.timeout(350).emitWithAck(event)).toEqual({
      ok: false,
      requestId: null,
      code: 'INVALID_REQUEST',
    });
  },
);
test('rejects extra arguments and consumes the first payload ID without mutating membership', async () => {
  const client = await connect();
  expect(
    await client
      .timeout(350)
      .emitWithAck(
        'room:create',
        { requestId: 1, displayName: 'Ignored' },
        { requestId: 99 },
      ),
  ).toEqual({ ok: false, requestId: 1, code: 'INVALID_REQUEST' });
  expect(await request(client, 'room:leave', { requestId: 1 })).toEqual({
    ok: false,
    requestId: 1,
    code: 'STALE_REQUEST',
  });
  await create(client, 2);
});

test.each(['room:create', 'room:join', 'room:leave'])(
  'rejects extra payload for %s without state changes',
  async (event) => {
    const client = await connect();
    const room = await create(client);
    const payload =
      event === 'room:join'
        ? { requestId: 2, displayName: 'X', roomCode: room.lobby.roomCode }
        : event === 'room:create'
          ? { requestId: 2, displayName: 'X' }
          : { requestId: 2 };
    expect(
      await client.timeout(1000).emitWithAck(event, payload, null),
    ).toEqual({ ok: false, requestId: 2, code: 'INVALID_REQUEST' });
    expect(await request(client, 'room:leave', { requestId: 2 })).toEqual({
      ok: false,
      requestId: 2,
      code: 'STALE_REQUEST',
    });
    expect(await request(client, 'room:leave', { requestId: 3 })).toEqual({
      ok: true,
      requestId: 3,
    });
  },
);
test('malformed packets preserve error precedence and missing ACK does not consume IDs', async () => {
  const client = await connect();
  client.emit('room:create', { requestId: 10, displayName: 'Ignored' }, null);
  expect(await client.timeout(1000).emitWithAck('room:create', null)).toEqual({
    ok: false,
    requestId: null,
    code: 'INVALID_REQUEST',
  });
  expect(
    await client
      .timeout(1000)
      .emitWithAck('room:create', { requestId: 1 }, 'extra'),
  ).toEqual({ ok: false, requestId: 1, code: 'INVALID_REQUEST' });
  expect(
    await client
      .timeout(1000)
      .emitWithAck('room:create', { requestId: 1 }, 'extra'),
  ).toEqual({ ok: false, requestId: 1, code: 'STALE_REQUEST' });
  expect(await request(client, 'room:create', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'INVALID_REQUEST',
  });
  await create(client, 3);
});

async function fullRoom() {
  const host = await connect();
  const room = await create(host);
  const members = [host];
  for (let i = 0; i < 3; i++) {
    const client = await connect();
    const ready = once(client, 'lobby:state');
    await request(client, 'room:join', {
      requestId: 1,
      roomCode: room.lobby.roomCode,
      displayName: `Player ${i}`,
    });
    await ready;
    members.push(client);
  }
  return { members, room };
}
test('sparse map fails without snapshots and preserves lobby for valid retry', async () => {
  const rows: string[] = [...MAZE_ROWS];
  delete rows[0];
  server = createLobbyServer(() => clock, { rows });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const { members, room } = await fullRoom();
  const snapshots: unknown[] = [];
  for (const member of members)
    member.on('match:state', (state) => snapshots.push(state));
  expect(await request(members[0]!, 'match:start', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'INTERNAL_ERROR',
  });
  // ACK barriers on every connection drain any earlier match:state packets.
  for (let index = 0; index < members.length; index++) {
    const id = index === 0 ? 3 : 2;
    expect(
      await request(members[index]!, 'room:create', {
        requestId: id,
        displayName: 'Existing',
      }),
    ).toEqual({ ok: false, requestId: id, code: 'ALREADY_IN_ROOM' });
  }
  expect(snapshots).toEqual([]);
  const lobbyUpdate = once(members[0]!, 'lobby:state');
  await request(members[3]!, 'room:leave', { requestId: 3 });
  expect(((await lobbyUpdate)[0] as LobbyState).players).toHaveLength(3);
  const joined = once(members[3]!, 'lobby:state');
  await request(members[3]!, 'room:join', {
    requestId: 4,
    roomCode: room.lobby.roomCode,
    displayName: 'Again',
  });
  await joined;
  rows[0] = MAZE_ROWS[0];
  const started = members.map((member) => once(member, 'match:state'));
  expect(await request(members[0]!, 'match:start', { requestId: 4 })).toEqual({
    ok: true,
    requestId: 4,
  });
  await Promise.all(started);
  expect(snapshots).toHaveLength(4);
});
test('host starts exactly four roles after ACK; repeat, forged and late join requests reject', async () => {
  const { members, room } = await fullRoom();
  const host = members[0]!;
  expect(await request(members[1]!, 'match:start', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'NOT_HOST',
  });
  expect(
    await request(host, 'match:start', { requestId: 2, role: 'saboteur' }),
  ).toEqual({ ok: false, requestId: 2, code: 'INVALID_REQUEST' });
  const order: string[] = [];
  host.on('match:state', () => order.push('state'));
  const states = members.map((client) => once(client, 'match:state'));
  const ack = await orderedRequest(
    host,
    'match:start',
    { requestId: 3 },
    order,
  );
  expect(ack).toEqual({ ok: true, requestId: 3 });
  const snapshots = (await Promise.all(states)).map(
    (args) => args[0] as ActiveMatchState,
  );
  expect(order).toEqual(['ack', 'state']);
  expect(new Set(snapshots.map((s) => s.role))).toEqual(
    new Set(['thief', 'navigator', 'operator', 'saboteur']),
  );
  expect(new Set(snapshots.map((s) => s.matchId)).size).toBe(1);
  for (const state of snapshots) {
    expect(state.role).toBe(state.view.kind);
    expect(state.remainingMs).toBe(DEFAULT_BALANCE.matchDurationMs);
    expect(Object.keys(state).sort()).toEqual([
      'matchId',
      'phase',
      'remainingMs',
      'role',
      'view',
    ]);
  }
  expect(await request(host, 'match:start', { requestId: 3 })).toEqual({
    ok: false,
    requestId: 3,
    code: 'STALE_REQUEST',
  });
  expect(await request(host, 'match:start', { requestId: 4 })).toEqual({
    ok: false,
    requestId: 4,
    code: 'WRONG_PHASE',
  });
  const outsider = await connect();
  expect(
    await request(outsider, 'room:join', {
      requestId: 1,
      roomCode: room.lobby.roomCode,
      displayName: 'Late',
    }),
  ).toEqual({ ok: false, requestId: 1, code: 'ROOM_UNAVAILABLE' });
});
test('missing member, missing payload and failed initialization leave lobby usable', async () => {
  const host = await connect();
  await create(host);
  expect(await request(host, 'match:start', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'ACTION_REJECTED',
  });
  expect(await host.timeout(1000).emitWithAck('match:start')).toEqual({
    ok: false,
    requestId: null,
    code: 'INVALID_REQUEST',
  });
  const outsider = await connect();
  expect(await request(outsider, 'match:start', { requestId: 1 })).toEqual({
    ok: false,
    requestId: 1,
    code: 'NOT_IN_ROOM',
  });
});
test('initialization failure is atomic and retry succeeds without rejoining', async () => {
  const rows: string[] = [];
  server = createLobbyServer(() => clock, { rows });
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const { members, room } = await fullRoom();
  expect(await request(members[0]!, 'match:start', { requestId: 2 })).toEqual({
    ok: false,
    requestId: 2,
    code: 'INTERNAL_ERROR',
  });
  // Injectable server-only options: no client can override the authored map.
  const closed = once(members[3]!, 'room:closed');
  await request(members[3]!, 'room:leave', { requestId: 2 });
  await closed;
  const join = once(members[3]!, 'lobby:state');
  expect(
    await request(members[3]!, 'room:join', {
      requestId: 3,
      roomCode: room.lobby.roomCode,
      displayName: 'Again',
    }),
  ).toEqual({ ok: true, requestId: 3 });
  await join;
  rows.push(...MAZE_ROWS);
  const started = members.map((client) => once(client, 'match:state'));
  expect(await request(members[0]!, 'match:start', { requestId: 3 })).toEqual({
    ok: true,
    requestId: 3,
  });
  await Promise.all(started);
});
test.each([false, true])(
  'playing departure aborts before deadline (disconnect=%s)',
  async (disconnect) => {
    const { members, room } = await fullRoom();
    const states = members.map((c) => once(c, 'match:state'));
    await request(members[0]!, 'match:start', { requestId: 2 });
    await Promise.all(states);
    const closures = members
      .slice(disconnect ? 1 : 0)
      .map((c) => once(c, 'room:closed'));
    if (disconnect) members[0]!.disconnect();
    else await request(members[0]!, 'room:leave', { requestId: 3 });
    for (const args of await Promise.all(closures))
      expect(args[0]).toEqual({
        reason: disconnect ? 'player_disconnected' : 'player_left',
      });
    expect(await request(members[1]!, 'room:leave', { requestId: 2 })).toEqual({
      ok: false,
      requestId: 2,
      code: 'NOT_IN_ROOM',
    });
    const outsider = await connect();
    expect(
      await request(outsider, 'room:join', {
        requestId: 1,
        roomCode: room.lobby.roomCode,
        displayName: 'Late',
      }),
    ).toEqual({ ok: false, requestId: 1, code: 'ROOM_UNAVAILABLE' });
  },
);
test.each([false, true])(
  'deadline departure emits timeout once and preserves survivor screens (disconnect=%s)',
  async (disconnect) => {
    const { members } = await fullRoom();
    const states = members.map((c) => once(c, 'match:state'));
    await request(members[0]!, 'match:start', { requestId: 2 });
    const initial = (await Promise.all(states))[0]![0] as ActiveMatchState;
    clock = DEFAULT_BALANCE.matchDurationMs;
    const order: string[] = [];
    const results: unknown[] = [];
    for (const client of members)
      client.on('match:finished', (value) => results.push(value));
    members[0]!.on('match:finished', () => order.push('finished'));
    members[0]!.on('room:closed', () => order.push('closed'));
    const finished = members
      .slice(disconnect ? 1 : 0)
      .map((c) => once(c, 'match:finished'));
    const closed = disconnect ? undefined : once(members[0]!, 'room:closed');
    if (disconnect) members[0]!.disconnect();
    else
      await orderedRequest(members[0]!, 'room:leave', { requestId: 3 }, order);
    for (const args of await Promise.all(finished))
      expect(args[0]).toEqual({
        matchId: initial.matchId,
        winner: 'saboteur',
        reason: 'time_expired',
      });
    if (closed) {
      await closed;
      expect(order).toEqual(['ack', 'finished', 'closed']);
    }
    for (const client of members.slice(1)) {
      const left = once(client, 'room:closed');
      await request(client, 'room:leave', { requestId: 2 });
      await left;
    }
    expect(results).toHaveLength(disconnect ? 3 : 4);
  },
);
function orderedRequest(
  client: Socket,
  event: string,
  payload: unknown,
  order: string[],
): Promise<ActionAck> {
  return new Promise((resolve) =>
    client.emit(event, payload, (response: ActionAck) => {
      order.push('ack');
      resolve(response);
    }),
  );
}
