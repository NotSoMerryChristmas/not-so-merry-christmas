import { sources, type Textures } from '../factory/textures.js';
const textures = Object.fromEntries(
  Object.keys(sources).map((name) => [name, { name }]),
) as unknown as Textures;
import { expect, test } from 'vitest';
import { dimensions, paint, stepped } from '../factory/frame.js';
import { size } from '../factory/art.js';
import { extendPath, pickTile } from '../factory/planning.js';
import type { RenderView } from '@nsmc/shared';
import { fixture, previewSnapshot } from './maze.js';

const thief = fixture('thief', false)!;
const nav = fixture('navigator', false)!;
const sab = fixture('saboteur', false)!;

test('lockdown replaces heist data and keeps the Saboteur projection', () => {
  for (const role of ['navigator', 'thief'] as const) {
    expect(previewSnapshot(role, true, 'locked')).toEqual({ kind: 'locked' });
  }
  expect(previewSnapshot('saboteur', true, 'locked')).toEqual(
    fixture('saboteur', true),
  );
});

test.each(['disconnected', 'closed', 'finished'] as const)(
  '%s discards every world view',
  (state) => {
    for (const role of ['navigator', 'thief', 'saboteur'] as const) {
      expect(previewSnapshot(role, true, state)).toBeNull();
    }
  },
);

test('scaled picking rejects walls and edges, paths reject skips and diagonals', () => {
  if (nav.kind !== 'navigator') throw Error();
  const pick = (clientX: number, clientY: number) =>
    pickTile(
      nav.map,
      { left: 20, top: 30, width: 270, height: 210 } as DOMRect,
      { clientX, clientY } as PointerEvent,
    );
  expect(pick(19, 70)).toBeNull();
  expect(pick(290, 70)).toBeNull();
  expect(pick(20, 30)).toBeNull();
  expect(pick(170, 120)).toEqual({ x: 5, y: 3 });
  const path = [{ x: 4, y: 3 }];
  extendPath(path, { x: 6, y: 3 });
  extendPath(path, { x: 5, y: 4 });
  extendPath(path, { x: 4, y: 3 });
  expect(path).toHaveLength(1);
  extendPath(path, { x: 5, y: 3 });
  expect(path).toHaveLength(2);
  extendPath(path, { x: 4, y: 3 });
  expect(path).toEqual([{ x: 4, y: 3 }]);
});

function pixels(view: RenderView, time = 0, step = 0) {
  const commands: unknown[] = [];
  const context = {
    fillStyle: '',
    drawImage(image: { name: string }, ...args: number[]) {
      commands.push([image.name, ...args]);
    },
    fillRect(...args: number[]) {
      commands.push([this.fillStyle, ...args]);
    },
    setTransform(...args: number[]) {
      commands.push(['tile', ...args]);
    },
    save() {},
    restore() {},
    rotate() {},
    translate() {},
  };
  paint(
    context as unknown as CanvasRenderingContext2D,
    view,
    time,
    step,
    textures,
  );
  return commands;
}

test('an occupied trap stays legible above the Saboteur character only', () => {
  const occupied = fixture('saboteur', true);
  if (occupied?.kind !== 'saboteur') throw Error();
  const badge = ['occupiedDisabled', 0, 0, 32, 32];
  expect(pixels(occupied)).toContainEqual(badge);
  expect(pixels({ ...occupied, traps: [] })).not.toContainEqual(badge);
  for (const view of [nav, thief])
    expect(pixels(view)).not.toContainEqual(badge);
});

test('movement frames stay local and stationary Thief pixels do not pulse', () => {
  expect(pixels(thief, 0, 1)).not.toEqual(pixels(thief, 0, 2));
  expect(pixels(thief, 0)).toEqual(pixels(thief, 500));
  expect(pixels(nav, 0, 1)).toEqual(pixels(nav, 0, 2));
  expect(pixels(sab, 0)).toEqual(pixels(sab, 500));
});

test('removed traps disappear only on the new Saboteur snapshot', () => {
  const next = fixture('saboteur', true);
  if (next?.kind !== 'saboteur' || sab.kind !== 'saboteur') throw Error();
  expect(next.maxTraps).toBe(15);
  expect(next.traps.map((t) => t.id)).toEqual(['a']);
  expect(pixels(next)).not.toEqual(
    pixels({ ...next, traps: [...next.traps, sab.traps[1]] }),
  );
});

test('same authorized geometry and logical dimensions for full-map roles', () => {
  if (nav.kind !== 'navigator' || sab.kind !== 'saboteur') throw Error();
  expect(nav.map).toEqual(sab.map);
  expect(dimensions(nav)).toEqual({ width: 9 * size, height: 7 * size });
  expect(pixels(nav)).not.toEqual(pixels(sab));
});

test('only Saboteur draws live positions, locks and trap states', () => {
  if (sab.kind !== 'saboteur') throw Error();
  for (const changes of [
    { doors: [] },
    { traps: [] },
    { thiefPosition: { x: 2, y: 1 } },
  ]) {
    expect(pixels({ ...sab, ...changes })).not.toEqual(pixels(sab));
  }
  expect(pixels(nav)).toEqual(pixels(fixture('navigator', true)!));
});

test('local cells stay on a three by three board, foreign fields cannot influence drawing', () => {
  expect(dimensions(thief)).toEqual({ width: 3 * size, height: 3 * size });
  for (const role of [thief, nav]) {
    if (role.kind === 'saboteur') throw Error('Unexpected live map');
    const extra = {
      ...role,
      get traps() {
        throw Error();
      },
      get doors() {
        throw Error();
      },
      get thiefPosition() {
        throw Error();
      },
    };
    expect(pixels(extra)).toEqual(pixels(role));
  }
  if (thief.kind !== 'thief') throw Error();
  const local = {
    ...thief,
    get map() {
      throw Error();
    },
  };
  expect(pixels(local)).toEqual(pixels(thief));
  expect(pixels(local)).not.toEqual(pixels(fixture('thief', true)!));
});

test('snapshots trigger a step only on authorized movement signals', () => {
  for (const v of [nav, sab, thief]) {
    expect(stepped(null, v)).toBe(false);
    expect(stepped(v, v)).toBe(false);
    expect(stepped(v, fixture(v.kind, true)!)).toBe(v.kind !== 'navigator');
  }
  expect(stepped(sab, thief)).toBe(false);
  expect(stepped(fixture('thief', true), thief)).toBe(false);
});
