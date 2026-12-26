import { expect, test } from 'vitest';
import { DEFAULT_BALANCE } from '@nsmc/shared';
import {
  initializeMatch,
  initialState,
  parseMap,
  reachablePaths,
} from './match.js';
import { wallDecorations } from './decor.js';
import { MAZE_ROWS } from './maze.js';
const ids = ['a', 'b', 'c', 'd'];
const key = ({ x, y }: { x: number; y: number }) => `${x},${y}`;

test.each(Array.from({ length: 21 }, (_, index) => index))(
  'rejects sparse map row %i',
  (index) => {
    const rows: string[] = [...MAZE_ROWS];
    delete rows[index];
    expect(() => parseMap(rows)).toThrow('Invalid map');
  },
);

test.each([
  undefined,
  null,
  '',
  123,
  '#'.repeat(20),
  '#'.repeat(22),
  '?'.repeat(21),
])('rejects invalid row %s', (row) => {
  const rows = [...MAZE_ROWS] as unknown[];
  rows[0] = row;
  expect(() => parseMap(rows as string[])).toThrow('Invalid map');
});
test('authored map has nine valid unique doors and remains connected/server-owned', () => {
  const map = parseMap(MAZE_ROWS);
  expect(map.tiles).toHaveLength(21);
  expect(
    map.tiles.flat().filter((tile) => tile === 'wall').length,
  ).toBeGreaterThan(200);
  expect(map.doors).toHaveLength(9);
  expect(new Set(map.doors.map(key)).size).toBe(9);
  expect(map.doors.map(({ x, y }) => [x, y])).toEqual([
    [15, 1],
    [3, 5],
    [17, 5],
    [19, 9],
    [4, 11],
    [15, 11],
    [1, 15],
    [5, 19],
    [12, 19],
  ]);
  expect(map.gift).toEqual({ x: 19, y: 19 });
  for (const door of map.doors) {
    expect(door.x).toBeGreaterThan(0);
    expect(door.x).toBeLessThan(20);
    expect(door.y).toBeGreaterThan(0);
    expect(door.y).toBeLessThan(20);
    expect(map.tiles[door.y]![door.x]).toBe('door');
  }
});
test('default match duration is seven minutes and anchored to the server start', () => {
  expect(DEFAULT_BALANCE.matchDurationMs).toBe(420_000);
  expect(initializeMatch(ids, 123).deadline).toBe(420_123);
});
test('sampled random spawns preserves protected neighborhood and a trap-free route', () => {
  // Deterministic selections exercise distant candidate indices.
  const spawns = new Set<string>();
  for (let index = 0; index < 16; index++) {
    let first = true;
    const match = initializeMatch(ids, 100, {
      pick: (length) => {
        if (first) {
          first = false;
          return (index * 13) % length;
        }
        return 0;
      },
    });
    spawns.add(key(match.thief));
    expect(match.map.tiles[match.thief.y]![match.thief.x]).toBe('floor');
    expect(key(match.thief)).not.toBe(key(match.map.gift));
    expect(new Set(match.traps.map(key)).size).toBe(10);
    const path = reachablePaths(match.map, match.thief).get(
      key(match.map.gift),
    )!;
    for (const trap of match.traps) {
      expect(match.map.tiles[trap.y]![trap.x]).toBe('floor');
      expect(key(trap)).not.toBe(key(match.map.gift));
      expect(path.some((p) => key(p) === key(trap))).toBe(false);
      expect(
        Math.max(
          Math.abs(trap.x - match.thief.x),
          Math.abs(trap.y - match.thief.y),
        ),
      ).toBeGreaterThan(1);
    }
    expect(
      reachablePaths(match.map, match.thief, new Set(match.traps.map(key))).has(
        key(match.map.gift),
      ),
    ).toBe(true);
    expect(new Set(match.roles.values()).size).toBe(4);
    expect(match.deadline).toBe(100 + DEFAULT_BALANCE.matchDurationMs);
  }
  expect(spawns.size).toBeGreaterThan(8);
});
test('invalid map, disconnected floor, insufficient pool and invalid configuration fail', () => {
  for (const rows of [
    [],
    MAZE_ROWS.slice(1),
    MAZE_ROWS.map((row, i) => (i === 0 ? '.' + row.slice(1) : row)),
    MAZE_ROWS.map((row) => row.replace('G', '.')),
    MAZE_ROWS.map((row, i) => (i === 0 ? row.slice(0, -1) : row)),
  ])
    expect(() => parseMap(rows)).toThrow();
  const isolated = Array.from({ length: 21 }, (_, y) =>
    Array.from({ length: 21 }, (_, x) =>
      y === 1 && x === 1 ? 'G' : y === 19 && x === 19 ? '.' : '#',
    ).join(''),
  );
  expect(() => parseMap(isolated)).toThrow('Disconnected');
  const tiny = Array.from({ length: 21 }, (_, y) =>
    Array.from({ length: 21 }, (_, x) =>
      y === 1 && x === 1 ? 'G' : y === 1 && x === 2 ? '.' : '#',
    ).join(''),
  );
  expect(() => initializeMatch(ids, 0, { rows: tiny })).toThrow(
    'No valid spawn',
  );
  for (const value of [0, -1, Infinity, 1.5])
    expect(() =>
      initializeMatch(ids, 0, {
        balance: { ...DEFAULT_BALANCE, matchDurationMs: value },
      }),
    ).toThrow();
  expect(() =>
    initializeMatch(ids, 0, {
      balance: { ...DEFAULT_BALANCE, initialTrapCount: 16 },
    }),
  ).toThrow();
});
test('initial projections have exact allowlists and no canonical references', () => {
  const match = initializeMatch(ids, 0);
  const viewKeys = {
    thief: ['kind', 'cells', 'moveCooldownMs'],
    navigator: ['kind', 'map', 'gift'],
    operator: [
      'kind',
      'trapDirections',
      'lockedDoorDirections',
      'abilityCooldownMs',
      'scanToken',
    ],
    saboteur: [
      'kind',
      'map',
      'gift',
      'thiefPosition',
      'traps',
      'doors',
      'trapPlacementCooldownMs',
      'doorLockCooldownMs',
      'maxTraps',
    ],
  };
  for (const id of ids) {
    const state = initialState(match, id);
    expect(Object.keys(state).sort()).toEqual([
      'matchId',
      'phase',
      'remainingMs',
      'role',
      'view',
    ]);
    expect(Object.keys(state.view).sort()).toEqual(
      [...viewKeys[state.role]].sort(),
    );
    if (state.role === 'thief') {
      expect(state.view.cells).toHaveLength(9);
      for (const cell of state.view.cells)
        expect(Object.keys(cell).sort()).toEqual(
          cell.decor
            ? ['decor', 'dx', 'dy', 'terrain']
            : ['dx', 'dy', 'terrain'],
        );
    }
    if (state.role === 'navigator' || state.role === 'saboteur') {
      expect(state.view.map.tiles).not.toBe(match.map.tiles);
      expect(state.view.map.doors).not.toBe(match.map.doors);
      expect(state.view.gift).not.toBe(match.map.gift);
    }
    if (state.role === 'operator')
      expect(state.view.trapDirections).toEqual([]);
  }
});

test('all walkable viewpoints show only the same nearby wall motifs as both full maps', () => {
  const match = initializeMatch(ids, 0);
  match.roles = new Map([
    ['a', 'navigator'],
    ['b', 'saboteur'],
    ['c', 'thief'],
    ['d', 'operator'],
  ]);
  const nav = initialState(match, 'a').view;
  const sab = initialState(match, 'b').view;
  if (nav.kind !== 'navigator' || sab.kind !== 'saboteur') throw Error();
  const list = nav.map.decorations!;
  expect(list).toHaveLength(36);
  // Make each candidate row the bottom edge in turn to exercise the guard.
  for (const y of new Set(list.map((p) => p.y))) {
    expect(
      wallDecorations(match.map.tiles.slice(0, y + 1)).some((p) => p.y === y),
    ).toBe(false);
  }
  expect(sab.map.decorations).toEqual(list);
  expect(new Set(list.map(key)).size).toBe(list.length);
  const bottom = nav.map.height - 1;
  for (const { x, y } of list) {
    expect(y).toBeLessThan(bottom);
    expect(nav.map.tiles[y][x]).toBe('wall');
  }
  for (const decor of [
    'bell',
    'candy',
    'control',
    'lamp',
    'sign',
    'vent',
    'wreath',
  ]) {
    const copies = list.filter((p) => p.decor === decor);
    expect(copies.some((p) => p.y < bottom / 2)).toBe(true);
    expect(copies.some((p) => p.y > bottom / 2)).toBe(true);
  }
  const seen = new Set<string>();
  match.map.tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      if (tile === 'wall') return;
      match.thief = { x, y };
      const v = initialState(match, 'c').view;
      if (v.kind !== 'thief') throw Error();
      const visible = list.filter(
        (p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1,
      );
      expect(visible.length).toBeLessThanOrEqual(4);
      expect(v.cells.filter((c) => c.decor)).toEqual(
        visible.map((p) => ({
          dx: p.x - x,
          dy: p.y - y,
          terrain: 'blocked',
          decor: p.decor,
        })),
      );
      for (const p of visible) seen.add(key(p));
      for (const c of v.cells)
        if (y + c.dy === bottom) expect(c).not.toHaveProperty('decor');
    }),
  );
  expect(seen.size).toBe(list.length);
  expect(initialState(match, 'd').view).not.toHaveProperty('map');
});
