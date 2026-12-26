import { expect, test } from 'vitest';
import type { Tile } from '@nsmc/shared';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { wall, wallShape } from './walls.js';
import { sources, type Textures } from './textures.js';

const expected = [
  ['wall', 0],
  ['wallEnd', 1],
  ['wallEnd', 2],
  ['wallCorner', 3],
  ['wallEnd', 3],
  ['wallVertical', 0],
  ['wallCorner', 0],
  ['wallT', 3],
  ['wallEnd', 0],
  ['wallCorner', 2],
  ['wallHorizontal', 0],
  ['wallT', 2],
  ['wallCorner', 1],
  ['wallT', 1],
  ['wallT', 0],
  ['wallCross', 0],
] as const;

function tiles(mask: number): Tile[][] {
  const grid: Tile[][] = Array.from({ length: 3 }, () =>
    Array<Tile>(3).fill('floor'),
  );
  grid[1][1] = 'wall';
  for (const [bit, x, y] of [
    [1, 1, 0],
    [2, 2, 1],
    [4, 1, 2],
    [8, 0, 1],
  ])
    if (mask & bit) grid[y][x] = 'wall';
  return grid;
}

test.each(expected.map(([texture, turns], mask) => ({ mask, texture, turns })))(
  'wall mask $mask selects $texture with $turns clockwise quarter turns',
  ({ mask, texture, turns }) => {
    expect(wallShape(tiles(mask), 1, 1)).toEqual({ texture, turns });
    const calls: unknown[][] = [];
    const c = {
      save: () => calls.push(['save']),
      restore: () => calls.push(['restore']),
      translate: (...v: number[]) => calls.push(['translate', ...v]),
      rotate: (r: number) => calls.push(['rotate', r]),
      drawImage: (image: unknown, ...v: number[]) =>
        calls.push(['image', image, ...v]),
      imageSmoothingEnabled: true,
    };
    const textures = Object.fromEntries(
      Object.keys(sources).map((name) => [name, name]),
    ) as unknown as Textures;
    wall(c as unknown as CanvasRenderingContext2D, textures, tiles(mask), 1, 1);
    expect(calls).toEqual(
      turns === 0
        ? [['image', texture, 0, 0, 32, 32]]
        : [
            ['save'],
            ['translate', 16, 16],
            ['rotate', (turns * Math.PI) / 2],
            ['translate', -16, -16],
            ['image', texture, 0, 0, 32, 32],
            ['restore'],
          ],
    );
    expect(c.imageSmoothingEnabled).toBe(false);
    for (const [x, y] of [
      [0, 0],
      [32, 0],
      [0, 32],
      [32, 32],
    ]) {
      const angle = (turns * Math.PI) / 2;
      const rx = Math.round(
        16 + (x - 16) * Math.cos(angle) - (y - 16) * Math.sin(angle),
      );
      const ry = Math.round(
        16 + (x - 16) * Math.sin(angle) + (y - 16) * Math.cos(angle),
      );
      expect([0, 32]).toContain(rx);
      expect([0, 32]).toContain(ry);
    }
  },
);

test('map edges and doors do not invent wall links', () => {
  expect(wallShape([['wall', 'wall']], 0, 0)).toEqual({
    texture: 'wallEnd',
    turns: 2,
  });
  const grid = tiles(10);
  grid[0][1] = 'door';
  grid[2][1] = 'door';
  expect(wallShape(grid, 1, 1)).toEqual({
    texture: 'wallHorizontal',
    turns: 0,
  });
});

test('horizontal pack texture preserves the existing neutral Thief panel bytes', () => {
  expect(
    readFileSync(
      new URL(
        '../assets/issue73/walls/wall-horizontal-64.png',
        import.meta.url,
      ),
    ),
  ).toEqual(
    readFileSync(
      new URL(
        '../assets/issue42/environment/wall-panel-64.png',
        import.meta.url,
      ),
    ),
  );
});

test('all six supplied wall PNGs retain their recorded checksums and 64x64 RGB dimensions', () => {
  const base = new URL('../assets/issue73/walls/', import.meta.url);
  const manifest = JSON.parse(
    readFileSync(new URL('manifest.json', base), 'utf8'),
  ) as {
    logicalTileSize: number;
    assets: {
      path: string;
      width: number;
      height: number;
      mode: string;
      sha256: string;
    }[];
  };
  expect(manifest.logicalTileSize).toBe(32);
  expect(manifest.assets).toHaveLength(6);
  for (const asset of manifest.assets) {
    const bytes = readFileSync(new URL(asset.path, base));
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[25]]).toEqual(
      [64, 64, 2],
    );
    expect([asset.width, asset.height, asset.mode]).toEqual([64, 64, 'RGB']);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
  }
});
