import { expect, test, vi } from 'vitest';
import { withAudio, createAudioSession } from './session.js';
import type { RoomClient } from '../room/client.js';
test('decorator binds disable token and removal ID through the existing confirmation owner', async () => {
  const disable = vi.fn(async () => ({ ok: true as const })),
    removeTrap = vi.fn(async () => ({ ok: true as const }));
  const session = createAudioSession({ play: vi.fn(), reset: vi.fn() });
  const action = vi.spyOn(session, 'action');
  const client = withAudio(
    { disable, removeTrap } as unknown as RoomClient,
    session,
  );
  await client.disable('NE', 'original-token');
  await client.removeTrap('authorized-id');
  expect(disable).toHaveBeenCalledExactlyOnceWith('NE', 'original-token');
  expect(removeTrap).toHaveBeenCalledExactlyOnceWith('authorized-id');
  expect(action.mock.calls.map(([kind, , id]) => [kind, id])).toEqual([
    ['disable', undefined],
    ['remove', 'authorized-id'],
  ]);
});

test('unlock cannot turn a pending disable into an ACK-only or shared-cooldown sound', async () => {
  const sink = { play: vi.fn(), reset: vi.fn() };
  const session = createAudioSession(sink);
  const client = withAudio(
    {
      disable: async () => ({ ok: true }),
      unlockDoor: async () => ({ ok: true }),
    } as unknown as RoomClient,
    session,
  );
  session.event({
    type: 'joined',
    payload: {
      playerId: 'p',
      lobby: { roomCode: 'ABCDEF', hostId: 'p', players: [] },
    },
  });
  const state = {
    matchId: 'm',
    phase: 'playing' as const,
    role: 'operator' as const,
    remainingMs: 1000,
    view: {
      kind: 'operator' as const,
      scanToken: 'original',
      trapDirections: ['E' as const],
      lockedDoorDirections: ['N' as const],
      abilityCooldownMs: 0,
    },
  };
  session.event({ type: 'match', payload: state });
  sink.play.mockClear();
  await client.disable('E', 'original');
  await client.unlockDoor('N', 'original');
  expect(sink.play).not.toHaveBeenCalled();
  session.event({
    type: 'match',
    payload: { ...state, view: { ...state.view, abilityCooldownMs: 10000 } },
  });
  expect(sink.play).not.toHaveBeenCalled();
});
