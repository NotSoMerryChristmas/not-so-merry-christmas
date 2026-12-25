import type { ActionAck, LobbyState } from '@nsmc/shared';
import { expect, test, vi } from 'vitest';
import type { RoomEvent } from './client.js';
import { createSocketRoomClient, type RoomSocket } from './socketClient.js';
import { createRoomStore } from './store.js';

type Handler = (payload?: unknown) => void;

interface Sent {
  readonly event: string;
  readonly request: Record<string, unknown>;
  readonly ack: (response: ActionAck) => void;
}

/** Records emits and lets a test play server events; no network involved. */
class FakeSocket {
  readonly handlers = new Map<string, Handler>();
  readonly sent: Sent[] = [];

  on(event: string, handler: (payload: never) => void) {
    this.handlers.set(event, handler as Handler);
    return this;
  }
  removeAllListeners() {
    this.handlers.clear();
    return this;
  }
  emit(
    event: string,
    request: Record<string, unknown>,
    ack: (response: ActionAck) => void,
  ) {
    this.sent.push({ event, request, ack });
    return this;
  }
  serve(event: string, payload?: unknown) {
    this.handlers.get(event)?.(payload);
  }
  last(): Sent {
    return this.sent[this.sent.length - 1]!;
  }
}

const lobby: LobbyState = {
  roomCode: 'ABC234',
  hostId: 'p1',
  players: [{ playerId: 'p1', displayName: 'Sena' }],
};

function setup() {
  const sockets: FakeSocket[] = [];
  const connect = vi.fn(() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket as unknown as RoomSocket;
  });
  const client = createSocketRoomClient(connect);
  const events: RoomEvent[] = [];
  client.subscribe((event) => events.push(event));
  return { client, connect, sockets, events };
}

test('create sends the contract request and maps server events', async () => {
  const { client, connect, sockets, events } = setup();
  const result = client.createRoom('Sena');
  const socket = sockets[0]!;
  expect(socket.last().event).toBe('room:create');
  expect(socket.last().request).toEqual({ requestId: 1, displayName: 'Sena' });

  socket.last().ack({ ok: true, requestId: 1 });
  await expect(result).resolves.toEqual({ ok: true });
  socket.serve('room:joined', { playerId: 'p1', lobby });
  socket.serve('lobby:state', lobby);
  expect(events).toEqual([
    { type: 'joined', payload: { playerId: 'p1', lobby } },
    { type: 'lobby', payload: lobby },
  ]);
  expect(connect).toHaveBeenCalledTimes(1);
});

test('request IDs increase on one connection across memberships', async () => {
  const { client, connect, sockets } = setup();
  void client.createRoom('Sena');
  const socket = sockets[0]!;
  socket.serve('room:joined', { playerId: 'p1', lobby });
  void client.leaveRoom();
  socket.serve('room:closed', { reason: 'player_left' });
  void client.joinRoom('XYZ789', 'Sena');

  expect(socket.sent.map((s) => [s.event, s.request.requestId])).toEqual([
    ['room:create', 1],
    ['room:leave', 2],
    ['room:join', 3],
  ]);
  expect(socket.last().request).toEqual({
    requestId: 3,
    roomCode: 'XYZ789',
    displayName: 'Sena',
  });
  expect(connect).toHaveBeenCalledTimes(1);
});

test('failure ACKs return only the error code', async () => {
  const { client, sockets } = setup();
  const result = client.joinRoom('ABC234', 'Sena');
  sockets[0]!.last().ack({ ok: false, requestId: 1, code: 'ROOM_FULL' });
  await expect(result).resolves.toEqual({ ok: false, code: 'ROOM_FULL' });
});

test('a lost connection settles requests, reports once and starts fresh', async () => {
  const { client, connect, sockets, events } = setup();
  const first = client.createRoom('Sena');
  const old = sockets[0]!;
  const oldAck = old.last().ack;

  old.serve('disconnect');
  await expect(first).resolves.toEqual({ ok: false, code: 'INTERNAL_ERROR' });
  expect(events).toEqual([{ type: 'disconnected' }]);
  expect(old.handlers.size).toBe(0);

  // A late ACK from the old connection changes nothing.
  oldAck({ ok: true, requestId: 1 });

  void client.createRoom('Sena');
  expect(connect).toHaveBeenCalledTimes(2);
  expect(sockets[1]!.last().request.requestId).toBe(1);
});

test('an idle connection closing on the menu is not reported', () => {
  const { client, sockets, events } = setup();
  void client.createRoom('Sena');
  const socket = sockets[0]!;
  socket.last().ack({ ok: true, requestId: 1 });
  socket.serve('room:joined', { playerId: 'p1', lobby });
  void client.leaveRoom();
  socket.last().ack({ ok: true, requestId: 2 });
  socket.serve('room:closed', { reason: 'player_left' });
  events.length = 0;

  socket.serve('disconnect');
  expect(events).toEqual([]);
});

test('a failed connection attempt reports the loss', async () => {
  const { client, sockets, events } = setup();
  const result = client.joinRoom('ABC234', 'Sena');
  sockets[0]!.serve('connect_error');
  await expect(result).resolves.toEqual({ ok: false, code: 'INTERNAL_ERROR' });
  expect(events).toEqual([{ type: 'disconnected' }]);
});

test('a loss after a successful create ACK, before room:joined, is reported', async () => {
  const { client, sockets, events } = setup();
  const result = client.createRoom('Sena');
  const socket = sockets[0]!;
  socket.last().ack({ ok: true, requestId: 1 });
  await expect(result).resolves.toEqual({ ok: true });

  socket.serve('disconnect');
  expect(events).toEqual([{ type: 'disconnected' }]);
});

test('the store leaves pending when the connection drops before room:joined', async () => {
  for (const start of ['create', 'join'] as const) {
    const { client, sockets } = setup();
    const store = createRoomStore(client);
    const done =
      start === 'create' ? store.create('Sena') : store.join('abc234', 'Sena');
    const socket = sockets[0]!;
    socket.last().ack({ ok: true, requestId: 1 });
    await done;
    expect(store.getState().pending).toBe(start);

    socket.serve('disconnect');
    expect(store.getState()).toEqual({
      session: null,
      pending: null,
      error: 'Connection lost.',
    });
  }
});

test('the store keeps the connection-lost message over a settled request', async () => {
  const { client, sockets } = setup();
  const store = createRoomStore(client);
  const done = store.join('abc234', 'Sena');
  expect(store.getState().pending).toBe('join');

  sockets[0]!.serve('disconnect');
  await done;
  expect(store.getState()).toEqual({
    session: null,
    pending: null,
    error: 'Connection lost.',
  });
});

test('the store follows live lobby events to the lobby and back', async () => {
  const { client, sockets } = setup();
  const store = createRoomStore(client);
  const created = store.create('Sena');
  const socket = sockets[0]!;
  socket.last().ack({ ok: true, requestId: 1 });
  await created;
  expect(store.getState().pending).toBe('create');

  socket.serve('room:joined', { playerId: 'p1', lobby });
  expect(store.getState().session).toEqual({ playerId: 'p1', lobby });

  const joinedLater: LobbyState = {
    ...lobby,
    players: [...lobby.players, { playerId: 'p2', displayName: 'Alp' }],
  };
  socket.serve('lobby:state', joinedLater);
  expect(store.getState().session?.lobby).toEqual(joinedLater);

  const left = store.leave();
  socket.last().ack({ ok: true, requestId: 2 });
  await left;
  socket.serve('room:closed', { reason: 'player_left' });
  expect(store.getState()).toEqual({
    session: null,
    pending: null,
    error: null,
  });
});
