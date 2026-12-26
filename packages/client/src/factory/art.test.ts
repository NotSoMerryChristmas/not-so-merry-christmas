import { afterEach, expect, test, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { size, backingScale, thief, tile } from './art.js';
import { sources, loadTextures, type Textures } from './textures.js';
import { paint, dimensions, projectedFacing } from './frame.js';
import { fixture } from '../dev/maze.js';
const textures = Object.fromEntries(
  Object.keys(sources).map((name) => [name, { name }]),
) as unknown as Textures;
afterEach(() => vi.unstubAllGlobals());
function commands(draw: (c: CanvasRenderingContext2D) => void) {
  const out: unknown[][] = [];
  const c = {
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    translate(...v: number[]) {
      out.push(['translate', ...v]);
    },
    rotate(r: number) {
      out.push(['rotate', r]);
    },
    drawImage(image: { name: string }, ...args: number[]) {
      const dest = args.length === 8 ? args.slice(4) : args;
      expect(dest).toEqual([0, 0, 32, 32]);
      out.push([image.name, ...args]);
    },
    setTransform(...args: number[]) {
      out.push(['at', ...args]);
    },
  };
  draw(c as unknown as CanvasRenderingContext2D);
  expect(c.imageSmoothingEnabled).toBe(false);
  return out;
}
test('all supplied PNGs retain manifest checksums, modes and exact dimensions', () => {
  const base = new URL('../assets/issue42/', import.meta.url);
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
  expect(manifest.assets).toHaveLength(19);
  for (const asset of manifest.assets) {
    const png = readFileSync(new URL(asset.path, base));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(asset.width);
    expect(png.readUInt32BE(20)).toBe(asset.height);
    expect(png[25]).toBe(asset.mode === 'RGBA' ? 6 : 2);
    expect(createHash('sha256').update(png).digest('hex')).toBe(asset.sha256);
  }
});
test.each(['right', 'left'] as const)(
  'Thief %s row maps idle/A/B frames without scaling drift',
  (facing) => {
    for (const step of [0, 1, 2])
      expect(commands((c) => thief(c, textures, step, facing))).toEqual([
        ['thief', step * 64, facing === 'left' ? 64 : 0, 64, 64, 0, 0, 32, 32],
      ]);
    expect(size).toBe(32);
    expect(backingScale).toBe(2);
  },
);
test('every texture stays within a tile and contains no coordinate-derived variants', () => {
  for (const name of Object.keys(sources) as (keyof typeof sources)[])
    if (name !== 'thief') commands((c) => tile(c, textures, name));
  expect(Object.keys(sources)).not.toContain('decor');
  expect(sources.floor).toContain('floor-metal-1-64.png');
});
test.each([
  [5, 3],
  [1, 4],
  [4, 11],
  [12, 19],
])('open/locked/neutral gate at (%i,%i) remains tile-wide', (x, y) => {
  const view = fixture('saboteur', false);
  if (view?.kind !== 'saboteur') throw Error();
  const tiles = Array.from({ length: 21 }, () => Array(21).fill('wall'));
  tiles[y][x] = 'door';
  const steps =
    x === 1
      ? [
          [0, -1],
          [0, 1],
        ]
      : [[-1, 0], [1, 0], ...(x === 5 ? [[0, 1]] : [])];
  for (const [dx, dy] of steps) tiles[y + dy][x + dx] = 'floor';
  const map = { width: 21, height: 21, tiles, doors: [{ id: 'gate', x, y }] };
  const locked = {
    ...view,
    map,
    doors: [{ id: 'gate', locked: true, relockProtectedRemainingMs: 0 }],
  };
  const closed = commands((c) => paint(c, locked, 0, 0, textures));
  const open = commands((c) =>
    paint(c, { ...locked, doors: [] }, 0, 0, textures),
  );
  expect(closed).toContainEqual(['locked', 0, 0, 32, 32]);
  expect(open).toContainEqual(['open', 0, 0, 32, 32]);
  const neutral = {
    kind: 'navigator' as const,
    map,
    gift: view.gift,
    get doors() {
      throw Error('No live state');
    },
  };
  const nav = commands((c) => paint(c, neutral, 0, 0, textures));
  expect(nav).toContainEqual(['neutral', 0, 0, 32, 32]);
  expect(
    nav.some((a) => a[0] === 'locked' || a[0] === 'active' || a[0] === 'thief'),
  ).toBe(false);
  expect(closed).toContainEqual(['at', 2, 0, 0, 2, x * 64, y * 64]);
});
test('Thief draws exactly nine local surfaces without global layout, gate, trap or gift information', () => {
  const v = fixture('thief', false);
  if (v?.kind !== 'thief') throw Error();
  const poisoned = {
    ...v,
    get map() {
      throw Error();
    },
    get doors() {
      throw Error();
    },
    get traps() {
      throw Error();
    },
    get thiefPosition() {
      throw Error();
    },
  };
  const out = commands((c) => paint(c, poisoned, 100, 0, textures));
  expect(
    out.some((a) => String(a[0]).startsWith('wall') && a[0] !== 'wall'),
  ).toBe(false);
  // Paired unauthorized metadata is never consulted for local wall rendering.
  const paired = {
    ...v,
    cells: [...v.cells],
    get map() {
      throw Error('Other hidden geometry');
    },
  };
  expect(commands((c) => paint(c, paired, 100, 0, textures))).toEqual(out);
  expect(
    commands((c) =>
      paint(
        c,
        {
          ...v,
          cells: v.cells.map((cell, i) =>
            i === 0
              ? { dx: cell.dx, dy: cell.dy, terrain: 'walkable' as const }
              : cell,
          ),
        },
        100,
        0,
        textures,
      ),
    ),
  ).not.toEqual(out);
  expect(out.filter((a) => a[0] === 'wall' || a[0] === 'floor')).toHaveLength(
    9,
  );
  expect(out.filter((a) => a[0] === 'thief')).toHaveLength(1);
  expect(dimensions(v)).toEqual({ width: 96, height: 96 });
  expect(
    out
      .filter((a) => a[0] === 'at')
      .every((a) => Number(a[5]) <= 128 && Number(a[6]) <= 128),
  ).toBe(true);
});
test('Saboteur facing uses authorized horizontal deltas and retains facing during vertical movement', () => {
  const v = fixture('saboteur', false);
  if (v?.kind !== 'saboteur') throw Error();
  expect(
    projectedFacing(v, { ...v, thiefPosition: { x: 0, y: 1 } }, 'right'),
  ).toBe('left');
  expect(
    projectedFacing(v, { ...v, thiefPosition: { x: 2, y: 1 } }, 'left'),
  ).toBe('right');
  expect(
    projectedFacing(v, { ...v, thiefPosition: { x: 1, y: 2 } }, 'left'),
  ).toBe('left');
  expect(projectedFacing(null, fixture('thief', false)!, 'right')).toBe(
    'right',
  );
});
function imageHarness() {
  const images: MockImage[] = [];
  class MockImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    src = '';
    get naturalWidth() {
      return this.src === sources.thief
        ? 192
        : this.src.includes('/traps/')
          ? 32
          : 64;
    }
    get naturalHeight() {
      return this.src === sources.thief
        ? 128
        : this.src.includes('/traps/')
          ? 32
          : 64;
    }
    constructor() {
      images.push(this);
    }
  }
  vi.stubGlobal('Image', MockImage);
  return images;
}
test('loading waits for every texture, clears handlers and is safe to cancel repeatedly', () => {
  const images = imageHarness(),
    ready = vi.fn(),
    failed = vi.fn();
  const cancel = loadTextures(ready, failed);
  for (const image of images.slice(1)) image.onload!();
  expect(ready).not.toHaveBeenCalled();
  images[0].onload!();
  expect(ready).toHaveBeenCalledTimes(1);
  expect(failed).not.toHaveBeenCalled();
  expect(images.every((i) => i.onload === null && i.onerror === null)).toBe(
    true,
  );
  cancel();
  cancel();
});
test('cancelled and failed loads never publish assets or restore an old scene', () => {
  const images = imageHarness(),
    ready = vi.fn(),
    failed = vi.fn();
  const cancel = loadTextures(ready, failed);
  const late = images[0].onload!;
  cancel();
  late();
  expect(ready).not.toHaveBeenCalled();
  const failedImages = imageHarness();
  loadTextures(ready, failed);
  const delayed = failedImages[1].onload!;
  failedImages[0].onerror!();
  delayed();
  expect(failed).toHaveBeenCalledTimes(1);
  expect(ready).not.toHaveBeenCalled();
});

test('a mismatched decoded image dimension fails the batch without a visual fallback', () => {
  const images = imageHarness(),
    ready = vi.fn(),
    failed = vi.fn();
  loadTextures(ready, failed);
  Object.defineProperty(images[0], 'naturalWidth', { value: 63 });
  images[0].onload!();
  expect(failed).toHaveBeenCalledTimes(1);
  expect(ready).not.toHaveBeenCalled();
});

test('all seven static overlays stay on wall panels in both map views and skip invalid cells', () => {
  for (const role of ['navigator', 'saboteur'] as const) {
    const v = fixture(role, false);
    if (!v || v.kind === 'thief') throw Error();
    const placements = v.map.decorations!;
    const map = {
      ...v.map,
      decorations: [
        ...placements,
        ...[
          { x: 0, y: 6 },
          { x: 1, y: 1 },
          { x: 5, y: 3 },
        ].map((p) => ({ ...p, decor: 'bell' as const })),
      ],
    };
    const out = commands((c) => paint(c, { ...v, map }, 0, 0, textures));
    const motifs = [
      'vent',
      'candy',
      'bell',
      'control',
      'lamp',
      'wreath',
      'sign',
    ];
    expect(
      out.filter((a) => motifs.includes(String(a[0]))).map((a) => a[0]),
    ).toEqual(motifs);
    for (const { x, y, decor } of placements) {
      const at = ['at', 2, 0, 0, 2, x * 64, y * 64];
      const i = out.findIndex((a) => a[0] === decor);
      expect(out[i - 1]).toEqual(at);
      expect(out.slice(0, i - 1)).toContainEqual(at);
      expect(v.map.tiles[y][x]).toBe('wall');
    }
  }
});
test('local movement shifts the same bell one cell and drops the vent immediately', () => {
  for (const next of [false, true]) {
    const v = fixture('thief', next)!;
    const out = commands((c) => paint(c, v, 500, 1, textures));
    const i = out.findIndex((a) => a[0] === 'bell');
    expect(out[i - 2]).toEqual(['at', 2, 0, 0, 2, next ? 64 : 128, 0]);
    expect(out[i - 1][0]).toBe('wall');
    expect(out.some((a) => a[0] === 'vent')).toBe(!next);
  }
});
