import { afterEach, expect, test, vi } from 'vitest';
import { createPhaserAdapter } from '../factory/adapter.js';
import { fixture } from './maze.js';
import { paint } from '../factory/frame.js';

const destroy = vi.fn();
const frames = new Set<() => void>();
vi.mock('../factory/frame.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../factory/frame.js')>()),
  paint: vi.fn(),
}));
vi.mock('phaser', () => ({
  default: {
    Core: { Events: { POST_RENDER: 'postrender' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    Scene: class {},
    Game: class {
      isRunning = true;
      scale = { resize: vi.fn() };
      events = {
        on: (_: string, fn: () => void) => frames.add(fn),
        off: (_: string, fn: () => void) => frames.delete(fn),
      };
      destroy = destroy;
      constructor({ scene }: { scene: new () => { create(): void } }) {
        Object.assign(new scene(), {
          game: this,
          events: { once: vi.fn() },
        }).create();
      }
    },
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  frames.clear();
});

test('early cleanup, replacement, synchronous clear and repeated teardown', () => {
  let start: FrameRequestCallback;
  const cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    start = fn;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', cancel);
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    resetTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn(),
    fillRect: vi.fn(),
  };
  const canvas = Object.assign(new EventTarget(), {
    width: 96,
    height: 96,
    style: { visibility: '' },
    getContext: () => context,
    remove: vi.fn(),
    getBoundingClientRect: () => ({
      left: 10,
      top: 20,
      width: 450,
      height: 350,
    }),
  });
  vi.stubGlobal('document', { createElement: () => canvas });
  const callbacks = {
    onMove: vi.fn(),
    onLockDoor: vi.fn(),
    onPlaceTrap: vi.fn(),
    onRemoveTrap: vi.fn(),
  };
  const mount = () => createPhaserAdapter({} as HTMLElement, callbacks);
  const early = mount();
  early.setView(fixture('navigator', false));
  early.destroy();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(destroy).not.toHaveBeenCalled();
  for (let i = 1; i <= 3; i++) {
    const adapter = mount();
    adapter.setView(fixture('saboteur', false));
    adapter.setView(null);
    start!(0);
    expect(frames.size).toBe(1);
    frames.forEach((draw) => draw());
    expect(paint).not.toHaveBeenCalled();
    const click = (x: number, y: number) =>
      canvas.dispatchEvent(
        Object.assign(new Event('pointerdown'), {
          clientX: 10 + 50 * x + 25,
          clientY: 20 + 50 * y + 25,
          isPrimary: true,
          button: 0,
          pointerId: 1,
        }),
      );
    adapter.setNavigatorTool('guess');
    adapter.setView(fixture('navigator', false));
    click(1, 1);
    expect(context.translate).not.toHaveBeenCalled();
    adapter.setNavigatorTool('guess');
    click(1, 1);
    click(3, 1);
    adapter.setNavigatorTool('path');
    click(4, 3);
    click(5, 3);
    click(6, 3);
    context.translate.mockClear();
    context.fillRect.mockClear();
    adapter.setView(fixture('navigator', true));
    expect(context.translate.mock.calls).toEqual([[96, 32]]);
    expect(context.fillRect).toHaveBeenCalledWith(142, 110, 36, 4);
    context.translate.mockClear();
    adapter.clearNavigatorGuess();
    expect(context.translate).not.toHaveBeenCalled();
    context.fillRect.mockClear();
    adapter.clearNavigatorPath();
    expect(context.fillRect).not.toHaveBeenCalled();
    for (const transition of [
      null,
      fixture('thief', false),
      fixture('saboteur', false),
    ]) {
      adapter.setNavigatorTool('guess');
      click(1, 1);
      adapter.setNavigatorTool('path');
      click(3, 1);
      context.fillRect.mockClear();
      context.translate.mockClear();
      adapter.setView(transition);
      adapter.setView(fixture('navigator', false));
      click(1, 1);
      expect(context.fillRect).not.toHaveBeenCalled();
      expect(context.translate).not.toHaveBeenCalled();
    }
    adapter.setView(fixture('saboteur', false));
    const thief = fixture('thief', false);
    adapter.setView(thief);
    expect(paint).toHaveBeenLastCalledWith(
      context,
      thief,
      expect.any(Number),
      0,
    );
    context.clearRect.mockClear();
    adapter.setView(null);
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 96, 96);
    expect(canvas.style.visibility).toBe('hidden');
    vi.mocked(paint).mockClear();
    frames.forEach((draw) => draw());
    adapter.destroy();
    adapter.destroy();
    adapter.setNavigatorTool('guess');
    click(1, 1);
    adapter.setView(thief);
    expect(frames.size).toBe(0);
    expect(destroy).toHaveBeenCalledTimes(i);
    expect(paint).not.toHaveBeenCalled();
  }
  for (const callback of Object.values(callbacks))
    expect(callback).not.toHaveBeenCalled();
});
