import type {
  LobbyState,
  MatchFinished,
  MatchState,
  SaboteurView,
} from '@nsmc/shared';
import { expect, test } from 'vitest';
import { setupLiveClient } from './fakeSocket.js';
import { createRoomStore } from './store.js';

const lobby: LobbyState = {
  roomCode: 'ABC234',
  hostId: 'p1',
  players: ['p1', 'p2', 'p3', 'p4'].map((playerId) => ({
    playerId,
    displayName: playerId,
  })),
};

const thief: MatchState = {
  matchId: 'm1',
  phase: 'playing',
  remainingMs: 599_000,
  role: 'thief',
  view: {
    kind: 'thief',
    cells: [{ dx: 0, dy: -1, terrain: 'walkable' }],
    moveCooldownMs: 0,
  },
};

const locked: MatchState = {
  matchId: 'm1',
  phase: 'playing',
  role: 'thief',
  view: { kind: 'locked' },
};

const saboteurView: SaboteurView = {
  kind: 'saboteur',
  maxTraps: 10,
  map: {
    width: 3,
    height: 1,
    tiles: [['floor', 'door', 'floor']],
    doors: [{ id: 'd1', x: 1, y: 0 }],
  },
  gift: { x: 2, y: 0 },
  thiefPosition: { x: 0, y: 0 },
  traps: [],
  doors: [{ id: 'd1', lockedRemainingMs: 0 }],
  trapPlacementCooldownMs: 0,
  doorLockCooldownMs: 0,
};

const finished: MatchFinished = {
  matchId: 'm1',
  winner: 'heist',
  reason: 'gift_reached',
};

/** A store already in a four-player lobby on a fake live connection. */
async function inLobby() {
  const live = setupLiveClient();
  const store = createRoomStore(live.client);
  const created = store.create('p1');
  const socket = live.sockets[0]!;
  socket.last().ack({ ok: true, requestId: 1 });
  await created;
  socket.serve('room:joined', { playerId: 'p1', lobby });
  return { ...live, store, socket };
}

test('host start sends match:start and the first snapshot opens the match', async () => {
  const { store, socket } = await inLobby();
  const started = store.start();
  expect(socket.last().event).toBe('match:start');
  expect(socket.last().request).toEqual({ requestId: 2 });
  expect(store.getState().pending).toBe('start');

  socket.last().ack({ ok: true, requestId: 2 });
  await started;
  socket.serve('match:state', thief);
  expect(store.getState()).toMatchObject({
    match: thief,
    role: 'thief',
    pending: null,
  });
});

test('a rejected start shows a fixed start message', async () => {
  const { store, socket } = await inLobby();
  const started = store.start();
  socket.last().ack({ ok: false, requestId: 2, code: 'ACTION_REJECTED' });
  await started;
  expect(store.getState()).toMatchObject({
    match: null,
    pending: null,
    error: 'The match needs exactly four players to start.',
  });
});

test('each snapshot replaces the whole state; locked keeps no old view', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', thief);
  socket.serve('match:state', locked);
  expect(store.getState().match).toEqual(locked);
  expect(store.getState().match).not.toHaveProperty('remainingMs');

  socket.serve('match:state', thief);
  expect(store.getState().match).toEqual(thief);
});

test('gameplay actions send only contract fields and show fixed errors', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', {
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 1000,
    role: 'saboteur',
    view: saboteurView,
  });

  const placed = store.placeTrap({ x: 2, y: 0 });
  expect(socket.last()).toMatchObject({
    event: 'saboteur:place-trap',
    request: { requestId: 2, position: { x: 2, y: 0 } },
  });
  socket.last().ack({ ok: false, requestId: 2, code: 'COOLDOWN' });
  await placed;
  expect(store.getState().actionError).toBe('That action is not ready yet.');

  const locking = store.lockDoor('d1');
  expect(socket.last().request).toEqual({ requestId: 3, doorId: 'd1' });
  expect(store.getState().actionError).toBeNull();
  socket.last().ack({ ok: true, requestId: 3 });
  await locking;
  expect(store.getState().actionError).toBeNull();
});

test('a held move key sends one request until its ACK returns', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', thief);
  const first = store.move('north');
  void store.move('north');
  void store.move('east');
  expect(socket.sent.filter((s) => s.event === 'thief:move')).toHaveLength(1);
  expect(socket.last().request).toEqual({ requestId: 2, direction: 'north' });

  socket.last().ack({ ok: true, requestId: 2 });
  await first;
  void store.move('east');
  expect(socket.last().request).toEqual({ requestId: 3, direction: 'east' });
});

test('no gameplay request is sent outside a match', async () => {
  const { store, socket } = await inLobby();
  const before = socket.sent.length;
  await store.move('north');
  await store.lockDoor('d1');
  expect(socket.sent).toHaveLength(before);
});

test('finish shows the result and ignores late snapshots', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', thief);
  socket.serve('match:finished', finished);
  socket.serve('match:state', thief);
  expect(store.getState()).toMatchObject({
    match: null,
    result: finished,
    role: 'thief',
  });
});

test('another player leaving mid-match returns to the menu with a message', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', thief);
  socket.serve('room:closed', { reason: 'player_left' });
  expect(store.getState()).toMatchObject({
    session: null,
    match: null,
    role: null,
    result: null,
    error: 'The match ended because a player left.',
  });
});

test('leaving by choice returns to the menu without an error', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', thief);
  socket.serve('match:finished', finished);
  const left = store.leave();
  socket.last().ack({ ok: true, requestId: 2 });
  await left;
  socket.serve('room:closed', { reason: 'player_left' });
  expect(store.getState()).toMatchObject({
    session: null,
    result: null,
    error: null,
  });
});

test('a lost connection mid-match clears the match', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', locked);
  socket.serve('disconnect');
  expect(store.getState()).toMatchObject({
    session: null,
    match: null,
    role: null,
    error: 'Connection lost.',
  });
});
