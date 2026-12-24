import { afterEach, expect, test, vi } from 'vitest';
import { mountMaze } from './MazePreview.js';

const games = vi.hoisted(() => new Set<object>());
vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Game: class {
      constructor() {
        games.add(this);
      }
      destroy(removeCanvas: boolean) {
        expect(removeCanvas).toBe(true);
        expect(games.delete(this)).toBe(true);
      }
    },
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  games.clear();
});

test('cancels early mounts and disposes each started game once', () => {
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
  const host = {} as HTMLDivElement;
  mountMaze(host)!();
  expect(frames.size).toBe(0);
  expect(games.size).toBe(0);

  for (let i = 0; i < 3; i++) {
    const dispose = mountMaze(host)!;
    expect(frames.size).toBe(1);
    frames.get(id)!(0);
    frames.clear();
    expect(games.size).toBe(1);
    dispose();
    dispose();
    expect(games.size).toBe(0);
  }
});
