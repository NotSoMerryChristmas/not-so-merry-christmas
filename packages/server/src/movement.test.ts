import { expect, test } from 'vitest';
import { FOUR_PLAYER_RULES, type Direction } from '@nsmc/shared';
import {
  initializeMatch,
  moveThief,
  projectState,
  finishMatch,
} from './match.js';

function fixture() {
  const match = initializeMatch(['t', 'n', 'o', 's'], 0, { pick: () => 0 });
  match.roles = new Map([
    ['t', 'thief'],
    ['n', 'navigator'],
    ['o', 'operator'],
    ['s', 'saboteur'],
  ]);
  match.traps = [];
  // Synthetic private state fixtures never modify the authored asset.
  for (let y = 4; y <= 6; y++)
    for (let x = 4; x <= 6; x++) match.map.tiles[y]![x] = 'floor';
  match.thief = { x: 5, y: 5 };
  return match;
}
test.each<[Direction, number, number]>([
  ['north', 5, 4],
  ['east', 6, 5],
  ['south', 5, 6],
  ['west', 4, 5],
])('moves one cardinal tile %s', (direction, x, y) => {
  const match = fixture();
  expect(moveThief(match, 't', direction, 0)).toEqual({});
  expect(match.thief).toEqual({ x, y });
  expect(match.moveReadyAt).toBe(1000);
});
test('rejections preserve canonical state, cooldown equality succeeds and failed targets do not consume it', () => {
  const match = fixture();
  for (const [time, id, error] of [
    [0, 'n', 'FORBIDDEN'],
    [0, 's', 'FORBIDDEN'],
  ] as const) {
    const before = structuredClone(match);
    expect(moveThief(match, id, 'north', time)).toEqual({ error });
    expect(match).toEqual(before);
  }
  moveThief(match, 't', 'east', 0);
  const before = structuredClone(match);
  expect(moveThief(match, 't', 'west', 999)).toEqual({ error: 'COOLDOWN' });
  expect(match).toEqual(before);
  expect(moveThief(match, 't', 'west', 1000)).toEqual({});
  match.moveReadyAt = 0;
  match.map.tiles[4]![5] = 'wall';
  const wall = structuredClone(match);
  expect(moveThief(match, 't', 'north', 1001)).toEqual({
    error: 'ACTION_REJECTED',
  });
  expect(match).toEqual(wall);
  match.thief = { x: 0, y: 0 };
  expect(moveThief(match, 't', 'west', 1001)).toEqual({
    error: 'ACTION_REJECTED',
  });
});
test('locked door never expires automatically and updates only authorized terrain/door projection', () => {
  const match = fixture();
  match.map.tiles[5]![6] = 'door';
  match.map.doors.push({ id: 'test-door', x: 6, y: 5 });
  match.lockedDoors.set('test-door', 'fixture-lock');
  const navigator = projectState(match, 'n', 0);
  expect(moveThief(match, 't', 'east', 99)).toEqual({
    error: 'ACTION_REJECTED',
  });
  const thief = projectState(match, 't', 99);
  if (thief.view.kind !== 'thief') throw new Error('Wrong role');
  expect(
    thief.view.cells.find((cell) => cell.dx === 1 && cell.dy === 0)?.terrain,
  ).toBe('blocked');
  expect(projectState(match, 'n', 0)).toEqual(navigator);
  expect(moveThief(match, 't', 'east', 100)).toEqual({
    error: 'ACTION_REJECTED',
  });
});
test('active trap is consumed; lockdown never refreshes and fresh recovery replaces every locked heist view', () => {
  const match = fixture();
  match.traps = [{ id: 'trap', x: 6, y: 5 }];
  expect(moveThief(match, 't', 'east', 10)).toEqual({ lockdown: true });
  expect(match.traps).toEqual([]);
  const until = 10 + FOUR_PLAYER_RULES.lockdownDurationMs;
  for (const [id, role] of [
    ['t', 'thief'],
    ['n', 'navigator'],
    ['o', 'operator'],
  ])
    expect(projectState(match, id!, until - 1)).toEqual({
      matchId: match.id,
      phase: 'playing',
      role,
      view: { kind: 'locked' },
    });
  expect(projectState(match, 's', until - 1).view.kind).toBe('saboteur');
  expect(moveThief(match, 't', 'west', until - 1)).toEqual({
    error: 'LOCKDOWN',
  });
  expect(match.lockdownUntil).toBe(until);
  expect(projectState(match, 't', until).view.kind).toBe('thief');
  expect(moveThief(match, 't', 'west', until)).toEqual({});
});
test('disabled trap is traversed without trigger or consumption, active again at equality', () => {
  const match = fixture();
  match.traps = [{ id: 'disabled', x: 6, y: 5, disabledUntil: 2000 }];
  expect(moveThief(match, 't', 'east', 0)).toEqual({});
  expect(match.traps).toHaveLength(1);
  moveThief(match, 't', 'west', 1000);
  expect(moveThief(match, 't', 'east', 2000)).toEqual({ lockdown: true });
});
test('gift before deadline wins once; equality timeout takes precedence even during lockdown', () => {
  const match = fixture();
  match.map.gift = { x: 6, y: 5 };
  match.deadline = 100;
  expect(moveThief(match, 't', 'east', 99).result).toEqual({
    matchId: match.id,
    winner: 'heist',
    reason: 'gift_reached',
  });
  expect(finishMatch(match, 'time_expired')).toBeUndefined();
  expect(moveThief(match, 't', 'west', 100)).toEqual({ error: 'WRONG_PHASE' });
  const expired = fixture();
  expired.deadline = 100;
  expired.lockdownUntil = 10000;
  const position = { ...expired.thief };
  expect(moveThief(expired, 'n', 'east', 100)).toEqual({
    error: 'WRONG_PHASE',
    result: { matchId: expired.id, winner: 'saboteur', reason: 'time_expired' },
  });
  expect(expired.thief).toEqual(position);
});
test('paired hidden changes cannot alter unauthorized output; positive controls expose permitted changes', () => {
  const match = fixture();
  const changed = structuredClone(match);
  changed.traps = [{ id: 'secret', x: 6, y: 5 }];
  changed.doorLockReadyAt = 999;
  changed.trapPlacementReadyAt = 1234;
  for (const id of ['t', 'n'])
    expect(projectState(changed, id, 10)).toEqual(projectState(match, id, 10));
  const changedOperator = projectState(changed, 'o', 10).view;
  const operator = projectState(match, 'o', 10).view;
  if (changedOperator.kind !== 'operator' || operator.kind !== 'operator')
    throw new Error('Wrong role');
  // A fresh nonce alone must not satisfy this authorized-information positive control.
  expect(changedOperator.trapDirections).not.toEqual(operator.trapDirections);
  expect(projectState(changed, 's', 10)).not.toEqual(
    projectState(match, 's', 10),
  );
  const navigator = projectState(match, 'n', 20);
  changed.thief = { x: 6, y: 5 };
  expect(projectState(changed, 'n', 20)).toEqual(navigator);
  match.lockdownUntil = 100;
  changed.lockdownUntil = 100;
  for (const id of ['t', 'n', 'o'])
    expect(projectState(changed, id, 20)).toEqual(projectState(match, id, 20));
  const live = fixture();
  const state = projectState(live, 't', 1);
  if (state.view.kind !== 'thief') throw new Error('Wrong role');
  expect(Object.keys(state).sort()).toEqual([
    'matchId',
    'phase',
    'remainingMs',
    'role',
    'view',
  ]);
  for (const cell of state.view.cells)
    expect(Object.keys(cell).sort()).toEqual(
      cell.decor ? ['decor', 'dx', 'dy', 'terrain'] : ['dx', 'dy', 'terrain'],
    );
  expect(state.view.cells).toHaveLength(9);
});

test('a decorated wall moves across local offsets and disappears without history', () => {
  const m = fixture();
  m.thief = { x: 1, y: 1 };
  function decorated(now: number) {
    const v = projectState(m, 't', now).view;
    if (v.kind !== 'thief') throw Error();
    return v.cells.filter((c) => c.decor);
  }
  const before = decorated(0);
  expect(before).toEqual([
    { dx: 1, dy: -1, terrain: 'blocked', decor: 'bell' },
  ]);
  const nav = projectState(m, 'n', 0).view;
  for (const [now, dx] of [
    [0, 0],
    [1000, -1],
    [2000, -2],
  ] as const) {
    expect(moveThief(m, 't', 'east', now)).toEqual({});
    expect(decorated(now).filter((c) => c.decor === 'bell')).toEqual(
      dx === -2 ? [] : [{ ...before[0], dx }],
    );
    expect(projectState(m, 'n', now).view).toEqual(nav);
  }
  m.thief = { x: 1, y: 1 };
  m.map.tiles[0][2] = 'door';
  m.map.doors.push({ id: 'test', x: 2, y: 0 });
  m.lockedDoors.set('test', 'fixture-lock');
  expect(decorated(3000)).toEqual([]);
  m.lockdownUntil = 5000;
  expect(projectState(m, 't', 3000).view).toEqual({ kind: 'locked' });
});
