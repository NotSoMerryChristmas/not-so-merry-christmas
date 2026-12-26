import { expect, test, vi, afterEach } from 'vitest';
import { createAudioSession } from './session.js';
import { createPlayback, cues } from './playback.js';
import type { MatchState, RoomJoined } from '@nsmc/shared';
afterEach(() => vi.unstubAllGlobals());
const joined: RoomJoined = {
  playerId: 'p',
  lobby: { roomCode: 'ABCDEF', hostId: 'p', players: [] },
};
const thief = (cooldown = 0): Extract<MatchState, { role: 'thief' }> => ({
  matchId: 'm',
  phase: 'playing',
  role: 'thief',
  remainingMs: 1000,
  view: { kind: 'thief', cells: [], moveCooldownMs: cooldown },
});
function setup() {
  const sink = { play: vi.fn(), reset: vi.fn() };
  const session = createAudioSession(sink);
  session.event({ type: 'joined', payload: joined });
  session.event({ type: 'match', payload: thief() });
  sink.play.mockClear();
  return { sink, session };
}
test('ACK alone is silent; authorized cooldown confirms once; recovery is a silent baseline', async () => {
  const { sink, session } = setup();
  await session.action('move', async () => ({ ok: true }));
  expect(sink.play).not.toHaveBeenCalled();
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).toHaveBeenCalledExactlyOnceWith('boot');
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).toHaveBeenCalledTimes(1);
  session.event({
    type: 'match',
    payload: {
      matchId: 'm',
      phase: 'playing',
      role: 'thief',
      view: { kind: 'locked' },
    },
  });
  session.event({ type: 'match', payload: thief(900) });
  expect(sink.play).toHaveBeenCalledTimes(1);
});
test.each(['closed', 'disconnected', 'finished'] as const)(
  '%s invalidates pending ACK and stale effects',
  async (type) => {
    const { sink, session } = setup();
    let accept!: (v: { ok: true }) => void;
    const pending = session.action(
      'move',
      () => new Promise((r) => (accept = r)),
    );
    if (type === 'closed')
      session.event({ type, payload: { reason: 'player_left' } });
    else if (type === 'finished')
      session.event({
        type,
        payload: { matchId: 'm', winner: 'heist', reason: 'gift_reached' },
      });
    else session.event({ type });
    accept({ ok: true });
    await pending;
    session.event({ type: 'match', payload: thief(1000) });
    expect(sink.play.mock.calls.filter(([cue]) => cue === 'boot')).toEqual([]);
  },
);
test.each([true, false])(
  'Operator stale=%s has identical relay and no hit information',
  async (stale) => {
    const { sink, session } = setup();
    const state: MatchState = {
      matchId: 'm',
      phase: 'playing',
      role: 'operator',
      remainingMs: 1000,
      view: {
        kind: 'operator',
        scanToken: 'opaque',
        trapDirections: stale ? [] : ['E'],
        lockedDoorDirections: [],
        abilityCooldownMs: 0,
      },
    };
    session.event({ type: 'match', payload: state });
    await session.action('disable', async () => ({ ok: true }));
    session.event({
      type: 'match',
      payload: { ...state, view: { ...state.view, abilityCooldownMs: 10000 } },
    });
    expect(sink.play).toHaveBeenCalledExactlyOnceWith('relay');
  },
);
test('hidden histories and token refresh do not create cues; authorized movement is positive control', async () => {
  const a = setup(),
    b = setup();
  for (const instance of [a, b]) {
    instance.session.event({ type: 'match', payload: thief(0) });
    expect(instance.sink.play).not.toHaveBeenCalled();
    await instance.session.action('move', async () => ({ ok: true }));
    instance.session.event({ type: 'match', payload: thief(1000) });
  }
  expect(a.sink.play.mock.calls).toEqual(b.sink.play.mock.calls);
  expect(a.sink.play).toHaveBeenCalledWith('boot');
});
test('locked timeout plays once and replaces all prior audio', () => {
  const { sink, session } = setup();
  session.event({
    type: 'match',
    payload: {
      matchId: 'm',
      phase: 'playing',
      role: 'thief',
      view: { kind: 'locked' },
    },
  });
  const event = {
    type: 'finished' as const,
    payload: {
      matchId: 'm',
      winner: 'saboteur' as const,
      reason: 'time_expired' as const,
    },
  };
  session.event(event);
  session.event(event);
  expect(sink.play).toHaveBeenCalledExactlyOnceWith('clock-out');
  expect(sink.reset).toHaveBeenLastCalledWith(false);
});
function driver() {
  const starts: string[] = [];
  const sources: { stop: ReturnType<typeof vi.fn> }[] = [];
  const gain = { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() };
  const context = {
    state: 'running',
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createGain: () => gain,
    decodeAudioData: vi.fn(async () => ({})),
    createBufferSource: () => {
      const source = {
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        stop: vi.fn(),
        start: () => starts.push('start'),
        onended: null,
      };
      sources.push(source);
      return source;
    },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(0),
    })),
  );
  const audio = createPlayback(() => context as unknown as AudioContext);
  return { audio, context, starts, sources, gain };
}
test('explicit activation, single loop, volume, mute and StrictMode mount cleanup', async () => {
  const d = driver();
  d.audio.play('boot');
  expect(d.starts).toHaveLength(0);
  d.audio.mount();
  await d.audio.enable();
  expect(d.starts).toHaveLength(1);
  await d.audio.enable();
  expect(d.starts).toHaveLength(1);
  d.audio.volume(0.2);
  expect(d.gain.gain.value).toBe(0.2);
  d.audio.mute(true);
  expect(d.gain.gain.value).toBe(0);
  d.audio.play('boot');
  expect(d.starts).toHaveLength(1);
  d.audio.destroy();
  d.audio.mount();
  d.audio.destroy();
  expect(d.context.close).toHaveBeenCalled();
});
test('loading completed after mute or teardown never starts delayed audio', async () => {
  for (const cancel of ['mute', 'destroy'] as const) {
    const d = driver();
    let resume!: () => void;
    d.context.resume.mockImplementation(
      () => new Promise<void>((r) => (resume = r)),
    );
    d.audio.mount();
    const enabling = d.audio.enable();
    if (cancel === 'mute') d.audio.mute(true);
    else d.audio.destroy();
    resume();
    await enabling;
    expect(d.starts).toHaveLength(0);
  }
});
test('autoplay rejection is handled without gameplay failure or queued cues', async () => {
  const d = driver();
  d.context.resume.mockRejectedValue(Error('NotAllowed'));
  d.audio.mount();
  await expect(d.audio.enable()).resolves.toBeUndefined();
  expect(d.starts).toHaveLength(0);
  expect(cues).toHaveLength(11);
});

test('mute clears accepted and unresolved action cues without losing membership', async () => {
  const { sink, session } = setup();
  await session.action('move', async () => ({ ok: true }));
  session.cancelPending();
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).not.toHaveBeenCalled();
});

test('mute invalidates an unresolved ACK but permits a later freshly confirmed action', async () => {
  const { sink, session } = setup();
  let accept!: (result: { ok: true }) => void;
  const request = session.action(
    'move',
    () => new Promise((resolve) => (accept = resolve)),
  );
  // AudioControls cancels session confirmations when toggling mute.
  session.cancelPending();
  accept({ ok: true });
  await request;
  expect(sink.play).not.toHaveBeenCalled();
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).not.toHaveBeenCalled();

  // Positive control: cancellation must not permanently silence new actions.
  session.event({ type: 'match', payload: thief(0) });
  await session.action('move', async () => ({ ok: true }));
  expect(sink.play).not.toHaveBeenCalled();
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).toHaveBeenCalledExactlyOnceWith('boot');
});
test('decode completing after lifecycle reset cannot resurrect music or effects', async () => {
  const d = driver();
  const completions: Array<() => void> = [];
  d.context.decodeAudioData.mockImplementation(
    () => new Promise((r) => completions.push(() => r({}))),
  );
  d.audio.mount();
  const loading = d.audio.enable();
  for (let i = 0; i < 20; i++) await Promise.resolve();
  expect(completions).toHaveLength(11);
  d.audio.reset(false);
  for (const complete of completions) complete();
  await loading;
  d.audio.play('boot');
  expect(d.starts).toHaveLength(0);
  d.audio.destroy();
});

test('unrelated snapshot discards pending confirmation; later increase cannot replay it', async () => {
  const { sink, session } = setup();
  await session.action('move', async () => ({ ok: true }));
  session.event({ type: 'match', payload: thief(0) });
  session.event({ type: 'match', payload: thief(1000) });
  expect(sink.play).not.toHaveBeenCalled();
});
test.each(['role', 'match'] as const)(
  '%s replacement invalidates an unresolved ACK',
  async (boundary) => {
    const { sink, session } = setup();
    let finish!: (r: { ok: true }) => void;
    const work = session.action('move', () => new Promise((r) => (finish = r)));
    const next = thief();
    session.event({
      type: 'match',
      payload:
        boundary === 'match'
          ? { ...next, matchId: 'new' }
          : {
              ...next,
              role: 'navigator',
              view: {
                kind: 'navigator',
                map: { width: 0, height: 0, tiles: [], doors: [] },
                gift: { x: 0, y: 0 },
              },
            },
    });
    finish({ ok: true });
    await work;
    session.event({ type: 'match', payload: thief(1000) });
    expect(sink.play).not.toHaveBeenCalled();
  },
);
test('unsupported context creation is quiet and failed asset load can retry explicitly', async () => {
  const unsupported = createPlayback(() => {
    throw Error('Unavailable');
  });
  unsupported.mount();
  await expect(unsupported.enable()).resolves.toBeUndefined();
  unsupported.destroy();
  const d = driver();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false })),
  );
  d.audio.mount();
  await d.audio.enable();
  expect(d.starts).toHaveLength(0);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(0),
    })),
  );
  await d.audio.enable();
  expect(d.starts).toHaveLength(1);
  d.audio.destroy();
});
