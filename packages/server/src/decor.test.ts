import { expect, test } from 'vitest';
import type { Tile } from '@nsmc/shared';
import { wallDecorations } from './decor.js';
import { MAZE_ROWS } from './maze.js';

test.each(Array.from({ length: 16 }, (_, mask) => mask))(
  'decoration eligibility rejects nonhorizontal mask %i',
  (mask) => {
    const tiles: Tile[][] = Array.from({ length: 5 }, () =>
      Array<Tile>(7).fill('floor'),
    );
    tiles[2][3] = 'wall';
    for (const [bit, x, y] of [
      [1, 3, 1],
      [2, 4, 2],
      [4, 3, 3],
      [8, 2, 2],
    ])
      if (mask & bit) tiles[y][x] = 'wall';
    expect(wallDecorations(tiles).some((p) => p.x === 3 && p.y === 2)).toBe(
      mask === 10,
    );
    tiles[3][3] = 'door';
    if (mask === 10)
      expect(wallDecorations(tiles).some((p) => p.x === 3 && p.y === 2)).toBe(
        true,
      );
    expect(wallDecorations(tiles.slice(0, 3)).some((p) => p.y === 2)).toBe(
      false,
    );
  },
);

test('36 fixed placements repeat seven motifs across regions on the unchanged authored map', () => {
  const tiles: Tile[][] = MAZE_ROWS.map((row) =>
    Array.from(row, (c) => (c === '#' ? 'wall' : c === 'D' ? 'door' : 'floor')),
  );
  const original = JSON.stringify(tiles);
  const list = wallDecorations(tiles);
  expect(list).toHaveLength(36);
  expect(wallDecorations(structuredClone(tiles))).toEqual(list);
  expect(new Set(list.map((p) => `${p.x},${p.y}`)).size).toBe(36);
  expect(new Set(list.filter((p) => p.y < 10).map((p) => p.decor)).size).toBe(
    7,
  );
  expect(new Set(list.filter((p) => p.y > 10).map((p) => p.decor)).size).toBe(
    7,
  );
  for (const { x, y } of list) {
    expect(y).toBeLessThan(tiles.length - 1);
    expect(tiles[y][x - 1]).toBe('wall');
    expect(tiles[y][x + 1]).toBe('wall');
    expect(tiles[y - 1]?.[x]).not.toBe('wall');
    expect(tiles[y + 1][x]).not.toBe('wall');
  }
  expect(JSON.stringify(tiles)).toBe(original);
});
