import type {
  LobbyState,
  MatchState,
  OperatorView,
  SaboteurView,
} from '@nsmc/shared';
import { expect, test } from 'vitest';
import { setupLiveClient } from './fakeSocket.js';
import { createRoomStore, selectionRemainingMs } from './store.js';

const lobby: LobbyState = {
  roomCode: 'ABC234',
  hostId: 'p1',
  players: ['p1', 'p2', 'p3', 'p4'].map((playerId) => ({
    playerId,
    displayName: playerId,
  })),
};

const TOKEN_A = '11111111-1111-4111-8111-111111111111';
const TOKEN_B = '22222222-2222-4222-8222-222222222222';
const TRAP_ID = '33333333-3333-4333-8333-333333333333';

function operator(
  scanToken: string,
  trapDirections: OperatorView['trapDirections'],
  abilityCooldownMs = 0,
  matchId = 'm1',
): MatchState {
  return {
    matchId,
    phase: 'playing',
    remainingMs: 500_000,
    role: 'operator',
    view: {
      kind: 'operator',
      scanToken,
      trapDirections,
      lockedDoorDirections: [],
      abilityCooldownMs,
    },
  };
}

const lockedOperator: MatchState = {
  matchId: 'm1',
  phase: 'playing',
  role: 'operator',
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
  traps: [{ id: TRAP_ID, x: 2, y: 0, disabledRemainingMs: 0 }],
  doors: [{ id: 'd1', locked: false, relockProtectedRemainingMs: 0 }],
  trapPlacementCooldownMs: 4000,
  doorLockCooldownMs: 0,
};

const saboteur: MatchState = {
  matchId: 'm1',
  phase: 'playing',
  remainingMs: 500_000,
  role: 'saboteur',
  view: saboteurView,
};

/** A store in a four-player lobby on a fake connection, with a test clock. */
async function inLobby() {
  const live = setupLiveClient();
  const clock = { now: 1000 };
  const store = createRoomStore(live.client, () => clock.now);
  const created = store.create('p1');
  const socket = live.sockets[0]!;
  socket.last().ack({ ok: true, requestId: 1 });
  await created;
  socket.serve('room:joined', { playerId: 'p1', lobby });
  return { ...live, store, socket, clock };
}

test('disable sends the selected direction with its original scan token', async () => {
  const { store, socket, clock } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['NE']));
  store.select('NE');
  expect(store.getState().selection).toEqual({
    direction: 'NE',
    scanToken: TOKEN_A,
    expiresAt: 6000,
  });

  // Later scans neither replace the token nor restart the countdown.
  clock.now = 3000;
  socket.serve('match:state', operator(TOKEN_B, ['NE', 'S']));
  expect(store.getState().selection?.scanToken).toBe(TOKEN_A);
  expect(selectionRemainingMs(store.getState().selection!, clock.now)).toBe(
    3000,
  );

  const used = store.disable();
  expect(socket.last()).toMatchObject({
    event: 'operator:disable',
    request: { requestId: 2, direction: 'NE', scanToken: TOKEN_A },
  });
  socket.last().ack({ ok: true, requestId: 2 });
  await used;
  expect(store.getState().selection).toBeNull();
  expect(store.getState().actionError).toBeNull();
});

test('only a detected direction can be selected; selecting it again clears', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['N']));
  store.select('S');
  expect(store.getState().selection).toBeNull();
  store.select('N');
  expect(store.getState().selection?.direction).toBe('N');
  store.select('N');
  expect(store.getState().selection).toBeNull();
});

test('a direction missing from the latest scan clears without retargeting', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['N']));
  store.select('N');
  socket.serve('match:state', operator(TOKEN_B, ['E']));
  expect(store.getState().selection).toBeNull();
  const sent = socket.sent.length;
  void store.disable();
  expect(socket.sent.length).toBe(sent);
});

test('an expired selection is not sent', async () => {
  const { store, socket, clock } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['W']));
  store.select('W');
  clock.now = 6000; // exactly five seconds after receipt
  const sent = socket.sent.length;
  void store.disable();
  expect(socket.sent.length).toBe(sent);
  expect(store.getState().selection?.direction).toBe('W');
});

test('a rejected selection clears with fixed text and no retry', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['SE']));
  store.select('SE');
  const used = store.disable();
  socket.last().ack({ ok: false, requestId: 2, code: 'ACTION_REJECTED' });
  await used;
  expect(store.getState().selection).toBeNull();
  expect(store.getState().actionError).toBe(
    'Selection expired or unavailable. Select a direction again.',
  );
  expect(
    socket.sent.filter((s) => s.event === 'operator:disable'),
  ).toHaveLength(1);
});

test('a cooldown rejection keeps the selection', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['N']));
  store.select('N');
  const used = store.disable();
  socket.last().ack({ ok: false, requestId: 2, code: 'COOLDOWN' });
  await used;
  expect(store.getState().selection?.direction).toBe('N');
  expect(store.getState().actionError).toBe('That action is not ready yet.');
});

test('lockdown, a new match, finish and disconnect clear the selection', async () => {
  const lockdown = await inLobby();
  lockdown.socket.serve('match:state', operator(TOKEN_A, ['N']));
  lockdown.store.select('N');
  lockdown.socket.serve('match:state', lockedOperator);
  expect(lockdown.store.getState().selection).toBeNull();
  // Recovery brings a fresh scan, not the old selection.
  lockdown.socket.serve('match:state', operator(TOKEN_B, ['N']));
  expect(lockdown.store.getState().selection).toBeNull();

  const another = await inLobby();
  another.socket.serve('match:state', operator(TOKEN_A, ['N']));
  another.store.select('N');
  another.socket.serve('match:state', operator(TOKEN_B, ['N'], 0, 'm2'));
  expect(another.store.getState().selection).toBeNull();

  const finished = await inLobby();
  finished.socket.serve('match:state', operator(TOKEN_A, ['N']));
  finished.store.select('N');
  finished.socket.serve('match:finished', {
    matchId: 'm1',
    winner: 'saboteur',
    reason: 'time_expired',
  });
  expect(finished.store.getState().selection).toBeNull();

  const lost = await inLobby();
  lost.socket.serve('match:state', operator(TOKEN_A, ['N']));
  lost.store.select('N');
  lost.socket.serve('disconnect');
  expect(lost.store.getState().selection).toBeNull();
});

test('trap removal sends only an ID from the authorized trap list', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', saboteur);
  const sent = socket.sent.length;
  void store.removeTrap('44444444-4444-4444-8444-444444444444');
  expect(socket.sent.length).toBe(sent);

  const removed = store.removeTrap(TRAP_ID);
  expect(socket.last()).toMatchObject({
    event: 'saboteur:remove-trap',
    request: { requestId: 2, trapId: TRAP_ID },
  });
  expect(socket.last().request).toEqual({ requestId: 2, trapId: TRAP_ID });
  socket.last().ack({ ok: false, requestId: 2, code: 'ACTION_REJECTED' });
  await removed;
  expect(store.getState().actionError).toBe(
    'That action is not possible right now.',
  );
});

test('trap removal is not offered to other roles', async () => {
  const { store, socket } = await inLobby();
  socket.serve('match:state', operator(TOKEN_A, ['N']));
  const sent = socket.sent.length;
  void store.removeTrap(TRAP_ID);
  expect(socket.sent.length).toBe(sent);
});
