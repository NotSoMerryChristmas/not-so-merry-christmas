import { expect, test } from 'vitest';
import { DEFAULT_BALANCE } from '@nsmc/shared';
import { initializeMatch, parseMap, reachablePaths } from './match.js';
import { MAZE_ROWS } from './maze.js';
import { useAbility } from './abilities.js';

const ids = ['t', 'n', 'o', 's'];
const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;

// Independent distance oracle: counts edges, never reads traps/locks or production BFS paths.
function distances() {
  const map = parseMap(MAZE_ROWS);
  const result = new Map([[key(map.gift), 0]]);
  const queue = [map.gift];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = { x: p.x + dx, y: p.y + dy };
      const tile = map.tiles[next.y]?.[next.x];
      if (!tile || tile === 'wall' || result.has(key(next))) continue;
      result.set(key(next), result.get(key(p))! + 1);
      queue.push(next);
    }
  }
  return { map, result };
}

test('authored-map static BFS has 198 floor spawns and exactly 20 candidates at 35–42 moves', () => {
  const { map, result } = distances();
  const floors = map.tiles.flatMap((row, y) =>
    row.flatMap((tile, x) =>
      tile === 'floor' && key({ x, y }) !== key(map.gift) ? [{ x, y }] : [],
    ),
  );
  const eligible = floors.filter((p) => result.get(key(p))! >= 35);
  expect(floors).toHaveLength(198);
  expect(eligible).toHaveLength(20);
  expect(Math.min(...eligible.map((p) => result.get(key(p))!))).toBe(35);
  expect(Math.max(...eligible.map((p) => result.get(key(p))!))).toBe(42);
  expect(
    eligible.some(
      (p) =>
        result.get(key(p))! >
        Math.abs(p.x - map.gift.x) + Math.abs(p.y - map.gift.y),
    ),
  ).toBe(true);
});

test('all 20 spawn choices work with ten random traps, protected spawn and reserved safe route', () => {
  const { result } = distances();
  const spawns = new Set<string>(),
    layouts = new Set<string>();
  // Exercise every spawn index with three deterministic random trap/role streams.
  for (let seed = 1; seed <= 60; seed++) {
    let first = true,
      state = seed;
    const match = initializeMatch(ids, 0, {
      pick: (length) => {
        if (first) {
          first = false;
          expect(length).toBe(20);
          return (seed - 1) % 20;
        }
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state % length;
      },
    });
    spawns.add(key(match.thief));
    layouts.add(match.traps.map(key).sort().join(';'));
    expect(result.get(key(match.thief))).toBeGreaterThanOrEqual(35);
    expect(match.traps).toHaveLength(10);
    expect(new Set(match.traps.map(key)).size).toBe(10);
    expect(match.balance.maxTraps - match.traps.length).toBe(5);
    const route = reachablePaths(match.map, match.thief).get(
      key(match.map.gift),
    )!;
    for (const trap of match.traps) {
      expect(match.map.tiles[trap.y][trap.x]).toBe('floor');
      expect(key(trap)).not.toBe(key(match.map.gift));
      expect(
        Math.max(
          Math.abs(trap.x - match.thief.x),
          Math.abs(trap.y - match.thief.y),
        ),
      ).toBeGreaterThan(1);
      expect(route.some((p) => key(p) === key(trap))).toBe(false);
    }
    expect(
      reachablePaths(match.map, match.thief, new Set(match.traps.map(key))).has(
        key(match.map.gift),
      ),
    ).toBe(true);
    expect(match.map.doors).toHaveLength(9);
    expect(match.deadline).toBe(300_000);
  }
  expect(spawns.size).toBe(20);
  expect(layouts.size).toBeGreaterThan(40);
});

test('distance equality is accepted and unavailable thresholds never fall back', () => {
  const { result } = distances();
  const match = initializeMatch(ids, 0, {
    balance: { ...DEFAULT_BALANCE, minSpawnDistanceMoves: 42 },
  });
  expect(result.get(key(match.thief))).toBe(42);
  for (const minSpawnDistanceMoves of [43, 50])
    expect(() =>
      initializeMatch(ids, 0, {
        balance: { ...DEFAULT_BALANCE, minSpawnDistanceMoves },
      }),
    ).toThrow('No valid spawn');
  expect(() =>
    initializeMatch(ids, 0, {
      balance: { ...DEFAULT_BALANCE, minSpawnDistanceMoves: 0 },
    }),
  ).toThrow('Invalid configuration');
});

test('five additional safe placements reach fifteen installed traps; removal preserves cooldown', () => {
  const match = initializeMatch(ids, 0, { pick: () => 0 });
  const saboteur = [...match.roles].find(([, role]) => role === 'saboteur')![0];
  const safeTile = () => {
    const blocked = new Set(match.traps.map(key));
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) {
        const p = { x, y };
        if (
          match.map.tiles[y][x] !== 'floor' ||
          blocked.has(key(p)) ||
          key(p) === key(match.thief) ||
          key(p) === key(match.map.gift)
        )
          continue;
        if (
          reachablePaths(
            match.map,
            match.thief,
            new Set([...blocked, key(p)]),
          ).has(key(match.map.gift))
        )
          return p;
      }
    throw Error('No safe test target');
  };
  // Disabled initial traps still consume installed capacity.
  match.traps[0].disabledUntil = 100_000;
  for (let i = 0; i < 5; i++)
    expect(
      useAbility(
        match,
        saboteur,
        { kind: 'place-trap', position: safeTile() },
        i * 10_000,
      ),
    ).toEqual({});
  expect(match.traps).toHaveLength(15);
  const rejectedTarget = safeTile();
  expect(
    useAbility(
      structuredClone(match),
      saboteur,
      { kind: 'place-trap', position: rejectedTarget },
      50_000,
    ),
  ).toEqual({ error: 'ACTION_REJECTED' });
  const readyAt = match.trapPlacementReadyAt;
  expect(
    useAbility(
      match,
      saboteur,
      { kind: 'remove-trap', trapId: match.traps[0].id },
      40_001,
    ),
  ).toEqual({});
  expect(match.traps).toHaveLength(14);
  expect(match.trapPlacementReadyAt).toBe(readyAt);
  expect(
    useAbility(
      match,
      saboteur,
      { kind: 'place-trap', position: rejectedTarget },
      readyAt - 1,
    ),
  ).toEqual({ error: 'COOLDOWN' });
  expect(
    useAbility(
      match,
      saboteur,
      { kind: 'place-trap', position: rejectedTarget },
      readyAt,
    ),
  ).toEqual({});
  expect(match.traps).toHaveLength(15);
});
