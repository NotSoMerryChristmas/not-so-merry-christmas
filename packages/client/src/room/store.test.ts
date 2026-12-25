import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMockRoomClient } from './mockClient.js';
import { createRoomStore } from './store.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup() {
  const client = createMockRoomClient(10);
  const create = vi.spyOn(client, 'createRoom');
  const join = vi.spyOn(client, 'joinRoom');
  return { store: createRoomStore(client), create, join };
}

test('create reaches the lobby as host and receives list updates', async () => {
  const { store } = setup();
  void store.create('  Sena ');
  expect(store.getState().pending).toBe('create');
  await vi.advanceTimersByTimeAsync(15);
  const session = store.getState().session!;
  expect(session.lobby.hostId).toBe(session.playerId);
  expect(session.lobby.players.map((p) => p.displayName)).toEqual(['Sena']);
  await vi.advanceTimersByTimeAsync(30);
  expect(store.getState().session!.lobby.players).toHaveLength(2);
});

test('join normalizes the code and reaches the lobby', async () => {
  const { store, join } = setup();
  void store.join(' abc234 ', 'Sena');
  await vi.advanceTimersByTimeAsync(15);
  expect(join).toHaveBeenCalledWith('ABC234', 'Sena');
  expect(store.getState().session!.lobby.roomCode).toBe('ABC234');
});

test('failed join shows an error and can be retried', async () => {
  const { store } = setup();
  void store.join('FULL22', 'Sena');
  await vi.advanceTimersByTimeAsync(15);
  expect(store.getState()).toMatchObject({
    session: null,
    pending: null,
    error: 'That room is already full.',
  });
  void store.join('ABC234', 'Sena');
  expect(store.getState().error).toBeNull();
});

test('duplicate submissions send one request', async () => {
  const { store, create, join } = setup();
  void store.create('Sena');
  void store.create('Sena');
  void store.join('ABC234', 'Sena');
  await vi.advanceTimersByTimeAsync(15);
  expect(create).toHaveBeenCalledTimes(1);
  expect(join).not.toHaveBeenCalled();
});

test('invalid input is rejected before any request', async () => {
  const { store, create, join } = setup();
  await store.create('   ');
  await store.create('a'.repeat(25));
  await store.join('AB', 'Sena');
  expect(create).not.toHaveBeenCalled();
  expect(join).not.toHaveBeenCalled();
  expect(store.getState().error).toBe('Room codes have 6 characters.');
});

test('leaving returns to the menu and cancels later updates', async () => {
  const { store } = setup();
  void store.create('Sena');
  await vi.advanceTimersByTimeAsync(15);
  void store.leave();
  await vi.advanceTimersByTimeAsync(100);
  expect(store.getState()).toMatchObject({
    session: null,
    pending: null,
    error: null,
  });
});
