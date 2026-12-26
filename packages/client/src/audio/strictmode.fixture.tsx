// Browser test entry only. Never imported by the production entry.
import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { AudioControls } from './AudioControls.js';
import { createPlayback } from './playback.js';
import { createAudioSession } from './session.js';

const run = async () => {
  const cycles: string[] = [];
  const starts: boolean[] = [];
  const closes: (() => void)[] = [];
  const contexts: { closed: boolean }[] = [];
  function check(condition: unknown, message: string) {
    if (!condition) throw new Error(message);
  }
  const audio = createPlayback(() => {
    const state = { closed: false };
    contexts.push(state);
    return {
      state: 'running',
      destination: {},
      resume: async () => {
        check(!state.closed, 'closed context resumed');
      },
      close: () =>
        new Promise<void>((resolve) =>
          closes.push(() => {
            state.closed = true;
            resolve();
          }),
        ),
      decodeAudioData: async () => ({}),
      createGain: () => ({ gain: { value: 0 }, connect() {}, disconnect() {} }),
      createBufferSource: () => {
        const source = {
          buffer: null,
          loop: false,
          onended: null,
          connect() {},
          disconnect() {},
          stop() {},
          start() {
            check(!state.closed, 'closed context playback');
            starts.push(source.loop);
          },
        };
        return source;
      },
    } as unknown as AudioContext;
  });
  const mount = audio.mount,
    destroy = audio.destroy;
  audio.mount = () => {
    cycles.push('setup');
    mount();
  };
  audio.destroy = () => {
    cycles.push('cleanup');
    destroy();
  };
  // Real React DOM/effects; only the audio device and downloads are stubbed.
  const originalFetch = window.fetch;
  window.fetch = async () => new Response(new ArrayBuffer(0));
  const session = createAudioSession(audio);
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () =>
      root.render(
        <StrictMode>
          <AudioControls
            audio={audio}
            clear={session.clear}
            cancelPending={session.cancelPending}
          />
        </StrictMode>,
      ),
    );
    check(
      cycles.join(',') === 'setup,cleanup,setup',
      'StrictMode effects did not replay',
    );
    const toggle = element.querySelector<HTMLButtonElement>(
      '[aria-label="Sound settings"]',
    )!;
    const panel = element.querySelector<HTMLDivElement>(
      '.audio-settings-panel',
    )!;
    check(
      toggle.getAttribute('aria-expanded') === 'false' && panel.hidden,
      'panel did not start closed',
    );
    check(
      toggle.getAttribute('aria-controls') === panel.id,
      'toggle controls wrong panel',
    );
    await act(async () => {
      toggle.click();
    });
    check(
      toggle.getAttribute('aria-expanded') === 'true' && !panel.hidden,
      'panel did not open',
    );
    const buttons = panel.querySelectorAll('button');
    buttons[0]?.focus();
    await act(async () => {
      buttons[0]?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    check(
      panel.hidden && toggle.getAttribute('aria-expanded') === 'false',
      'Escape did not close panel',
    );
    check(document.activeElement === toggle, 'Escape did not restore focus');
    await act(async () => {
      toggle.click();
    });
    await act(async () => {
      (buttons[0] as HTMLButtonElement).click();
    });
    check(
      starts.filter(Boolean).length === 1,
      'music missing after StrictMode replay',
    );
    await act(async () => {
      (buttons[1] as HTMLButtonElement).click();
    });
    const mutedCount = starts.length;
    audio.play('boot');
    check(starts.length === mutedCount, 'mute leaked playback');
    await act(async () => {
      (buttons[1] as HTMLButtonElement).click();
    });
    check(starts.filter(Boolean).length === 2, 'unmute failed');
    session.event({
      type: 'joined',
      payload: {
        playerId: 'p',
        lobby: { roomCode: 'ABCDEF', hostId: 'p', players: [] },
      },
    });
    const snapshot = (cooldown: number) => ({
      matchId: 'm',
      phase: 'playing' as const,
      role: 'thief' as const,
      remainingMs: 1000,
      view: { kind: 'thief' as const, cells: [], moveCooldownMs: cooldown },
    });
    session.event({ type: 'match', payload: snapshot(0) });
    const baseline = starts.length;
    await session.action('move', async () => ({ ok: true }));
    check(starts.length === baseline, 'ACK played effect');
    session.event({ type: 'match', payload: snapshot(1000) });
    check(
      starts.length === baseline + 1 && starts.at(-1) === false,
      'gameplay cue missing',
    );
    session.event({
      type: 'match',
      payload: {
        matchId: 'm',
        phase: 'playing',
        role: 'thief',
        view: { kind: 'locked' },
      },
    });
    const locked = starts.length;
    audio.play('midnight-dispatch');
    check(starts.length === locked, 'locked music resumed');
    session.event({
      type: 'finished',
      payload: { matchId: 'm', winner: 'saboteur', reason: 'time_expired' },
    });
    check(starts.length === locked + 1, 'locked result missing');
    await act(async () => root.unmount());
    // Reinitialize the singleton while old context.close() is still unresolved.
    audio.mount();
    await audio.enable();
    const newContext = contexts.at(-1)!;
    for (const close of closes.splice(0)) close();
    await Promise.resolve();
    check(!newContext.closed, 'old cleanup closed new context');
    const before = starts.length;
    audio.play('boot');
    check(
      starts.length === before + 1,
      'new context invalidated by old cleanup',
    );
    audio.destroy();
    for (const close of closes.splice(0)) close();
    return { cycles, contexts: contexts.length, status: 'PASS' };
  } finally {
    window.fetch = originalFetch;
    element.remove();
  }
};
void run().then(
  (result) => {
    (window as unknown as { audioTest: unknown }).audioTest = result;
  },
  (error) => {
    (window as unknown as { audioTest: unknown }).audioTest = {
      error: String(error),
    };
  },
);
