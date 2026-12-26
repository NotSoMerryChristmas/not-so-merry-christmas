import { expect, test, vi } from 'vitest';
import { createAudioSession } from './session.js';
import type { MatchState } from '@nsmc/shared';
test('paired Saboteur hidden changes are silent; only confirmed local placement sounds', async () => {
  const outputs: unknown[] = [];
  for (const count of [0, 2]) {
    const sink = { play: vi.fn(), reset: vi.fn() },
      s = createAudioSession(sink);
    s.event({
      type: 'joined',
      payload: {
        playerId: 'p',
        lobby: { roomCode: 'ABCDEF', hostId: 'p', players: [] },
      },
    });
    const state: MatchState = {
      matchId: 'm',
      role: 'saboteur',
      phase: 'playing',
      remainingMs: 1000,
      view: {
        kind: 'saboteur',
        map: { width: 0, height: 0, tiles: [], doors: [] },
        gift: { x: 9, y: 9 },
        thiefPosition: { x: count, y: 3 },
        traps: Array.from({ length: count }, (_, i) => ({
          id: String(i),
          x: i,
          y: 1,
          disabledRemainingMs: 0,
        })),
        doors: [],
        maxTraps: 10,
        trapPlacementCooldownMs: 0,
        doorLockCooldownMs: 0,
      },
    };
    s.event({ type: 'match', payload: state });
    sink.play.mockClear();
    s.event({ type: 'match', payload: state });
    expect(sink.play).not.toHaveBeenCalled();
    await s.action('place', async () => ({ ok: true }));
    s.event({
      type: 'match',
      payload: {
        ...state,
        view: { ...state.view, trapPlacementCooldownMs: 10000 },
      },
    });
    expect(sink.play).toHaveBeenCalledExactlyOnceWith('spring-set');
    outputs.push(sink.play.mock.calls);
  }
  expect(outputs[0]).toEqual(outputs[1]);
});

test.each(['remove', 'lock'] as const)(
  '%s requires matching authorized confirmation and ignores ambient changes',
  async (action) => {
    const sink = { play: vi.fn(), reset: vi.fn() },
      s = createAudioSession(sink);
    s.event({
      type: 'joined',
      payload: {
        playerId: 'p',
        lobby: { roomCode: 'ABCDEF', hostId: 'p', players: [] },
      },
    });
    const state: MatchState = {
      matchId: 'm',
      role: 'saboteur',
      phase: 'playing',
      remainingMs: 1000,
      view: {
        kind: 'saboteur',
        map: { width: 0, height: 0, tiles: [], doors: [] },
        gift: { x: 9, y: 9 },
        thiefPosition: { x: 1, y: 1 },
        traps: [{ id: 't', x: 2, y: 2, disabledRemainingMs: 0 }],
        doors: [{ id: 'd', locked: false, relockProtectedRemainingMs: 0 }],
        maxTraps: 10,
        trapPlacementCooldownMs: 0,
        doorLockCooldownMs: 0,
      },
    };
    s.event({ type: 'match', payload: state });
    sink.play.mockClear();
    await s.action(
      action,
      async () => ({ ok: true }),
      action === 'remove' ? 't' : 'd',
    );
    expect(sink.play).not.toHaveBeenCalled();
    const changed: MatchState = {
      ...state,
      view: {
        ...state.view,
        traps: [],
        doors: [{ id: 'd', locked: true, relockProtectedRemainingMs: 0 }],
      },
    };
    s.event({ type: 'match', payload: changed });
    expect(sink.play).toHaveBeenCalledExactlyOnceWith(
      action === 'remove' ? 'spring-release' : 'bolt',
    );
    s.event({ type: 'match', payload: changed });
    expect(sink.play).toHaveBeenCalledTimes(1);
  },
);
