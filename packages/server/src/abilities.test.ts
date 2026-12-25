import { expect, test } from 'vitest';
import {
  initializeMatch,
  projectState,
  moveThief,
  finishMatch,
} from './match.js';
import { useAbility, type Ability } from './abilities.js';

function fixture() {
  const m = initializeMatch(['t', 'n', 'o', 's'], 0, { pick: () => 0 });
  m.roles = new Map([
    ['t', 'thief'],
    ['n', 'navigator'],
    ['o', 'operator'],
    ['s', 'saboteur'],
  ]);
  m.map.tiles = Array.from({ length: 21 }, (_, y) =>
    Array.from({ length: 21 }, (_, x) =>
      x >= 1 && x <= 6 && y >= 1 && y <= 6 ? 'floor' : 'wall',
    ),
  );
  m.map.gift = { x: 6, y: 6 };
  m.thief = { x: 2, y: 2 };
  m.traps = [];
  m.map.doors = [{ id: 'door', x: 3, y: 2 }];
  m.map.tiles[2]![3] = 'door';
  return m;
}
test('Operator disables only the selected active trap and rejects empty scans without cooldown', () => {
  const m = fixture();
  m.traps = [
    { id: 'near', x: 1, y: 1 },
    { id: 'other', x: 3, y: 3 },
    { id: 'far', x: 4, y: 2 },
    { id: 'center', x: 2, y: 2 },
    { id: 'long', x: 2, y: 3, disabledUntil: 20000 },
  ];
  const state = projectState(m, 'o', 0);
  if (state.view.kind !== 'operator') throw new Error('Wrong role');
  const action: Ability = {
    kind: 'disable',
    direction: 'NW',
    scanToken: state.view.scanToken,
  };
  expect(useAbility(m, 'o', action, 0)).toEqual({});
  expect(m.traps.map((t) => t.disabledUntil ?? 0)).toEqual([
    5000, 0, 0, 0, 20000,
  ]);
  expect(m.operatorReadyAt).toBe(10000);
  expect(useAbility(m, 'o', action, 9999)).toEqual({ error: 'COOLDOWN' });
  const fresh = projectState(m, 'o', 10000);
  if (fresh.view.kind !== 'operator') throw new Error('Wrong role');
  expect(
    useAbility(m, 'o', { ...action, scanToken: fresh.view.scanToken }, 10000),
  ).toEqual({});
  expect(m.traps[0]!.disabledUntil).toBe(15000);
  const empty = fixture();
  const scan = projectState(empty, 'o', 0);
  if (scan.view.kind !== 'operator') throw new Error('Wrong role');
  expect(
    useAbility(empty, 'o', { ...action, scanToken: scan.view.scanToken }, 0),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(empty.operatorReadyAt).toBe(0);
});

test('placement respects capacity including disabled traps, duration equality and rejected-state atomicity', () => {
  const m = fixture();
  m.balance = { ...m.balance, maxTraps: 3 };
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 4, y: 4 } }, 0),
  ).toEqual({});
  expect(m.trapPlacementReadyAt).toBe(10000);
  const before = structuredClone(m);
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 5, y: 4 } }, 9999),
  ).toEqual({ error: 'COOLDOWN' });
  expect(m).toEqual(before);
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 5, y: 4 } }, 10000),
  ).toEqual({});
  m.traps.push({ id: 'disabled', x: 1, y: 1, disabledUntil: 99999 });
  m.trapPlacementReadyAt = 0;
  const full = structuredClone(m);
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 5, y: 5 } }, 20000),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(m).toEqual(full);
});
test.each([
  { x: 0, y: 0 },
  { x: 21, y: 2 },
  { x: 2, y: 2 },
  { x: 6, y: 6 },
  { x: 3, y: 2 },
])('illegal trap target %j changes no state or cooldown', (position) => {
  const m = fixture();
  const before = structuredClone(m);
  expect(useAbility(m, 's', { kind: 'place-trap', position }, 0)).toEqual({
    error: 'ACTION_REJECTED',
  });
  expect(m).toEqual(before);
});
test('locks persist until Operator unlock, preserves Navigator and respects cooldown/occupied/unknown targets', () => {
  const m = fixture();
  const nav = projectState(m, 'n', 0);
  expect(useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 0)).toEqual(
    {},
  );
  expect(m.lockedDoors.has('door')).toBe(true);
  expect(m.doorLockReadyAt).toBe(15000);
  expect(projectState(m, 'n', 0)).toEqual(nav);
  expect(moveThief(m, 't', 'east', 4999)).toEqual({ error: 'ACTION_REJECTED' });
  expect(moveThief(m, 't', 'east', 5000)).toEqual({ error: 'ACTION_REJECTED' });
  const scan = projectState(m, 'o', 5000);
  if (scan.view.kind !== 'operator') throw Error();
  expect(
    useAbility(
      m,
      'o',
      { kind: 'unlock-door', direction: 'E', scanToken: scan.view.scanToken },
      5000,
    ),
  ).toEqual({});
  expect(moveThief(m, 't', 'east', 5000)).toEqual({});
  const before = structuredClone(m);
  expect(
    useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 14999),
  ).toEqual({ error: 'COOLDOWN' });
  expect(m).toEqual(before);
  expect(
    useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 15000),
  ).toEqual({ error: 'ACTION_REJECTED' }); // occupied door
  m.thief = { x: 2, y: 2 };
  expect(
    useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 15000),
  ).toEqual({});
  m.doorLockReadyAt = 0;
  const locked = structuredClone(m);
  expect(
    useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 15001),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(m).toEqual(locked);
  expect(
    useAbility(m, 's', { kind: 'lock-door', doorId: 'unknown' }, 15001),
  ).toEqual({ error: 'ACTION_REJECTED' });
});
test('safe route treats disabled traps and locked doors as blocked; refuses final route closure', () => {
  const m = fixture();
  m.map.tiles = Array.from({ length: 21 }, () =>
    Array.from({ length: 21 }, () => 'wall' as const),
  );
  for (let x = 2; x <= 6; x++) m.map.tiles[2]![x] = 'floor';
  m.map.tiles[2]![3] = 'door';
  m.map.gift = { x: 6, y: 2 };
  for (const action of [
    { kind: 'lock-door', doorId: 'door' },
    { kind: 'place-trap', position: { x: 4, y: 2 } },
  ] as Ability[]) {
    const before = structuredClone(m);
    expect(useAbility(m, 's', action, 0)).toEqual({ error: 'ACTION_REJECTED' });
    expect(m).toEqual(before);
  }
  // Two parallel exits; disabled trap on one must prevent locking the other.
  m.map.tiles[3]![2] = 'floor';
  m.map.tiles[3]![3] = 'floor';
  m.map.tiles[3]![4] = 'floor';
  m.traps = [{ id: 'disabled', x: 3, y: 3, disabledUntil: 100000 }];
  expect(useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 0)).toEqual({
    error: 'ACTION_REJECTED',
  });
  m.traps = [];
  expect(useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 0)).toEqual(
    {},
  );
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 3, y: 3 } }, 0),
  ).toEqual({ error: 'ACTION_REJECTED' });
});
test('role and lockdown checks precede targets; Saboteur active during lockdown and deadline precedes all abilities', () => {
  for (const action of [
    { kind: 'disable', direction: 'N', scanToken: 'unknown' },
    { kind: 'place-trap', position: { x: 5, y: 4 } },
    { kind: 'lock-door', doorId: 'door' },
  ] as Ability[]) {
    const m = fixture();
    const before = structuredClone(m);
    expect(useAbility(m, 't', action, 0)).toEqual({ error: 'FORBIDDEN' });
    expect(m).toEqual(before);
    m.lockdownUntil = 10000;
    if (action.kind === 'disable')
      expect(useAbility(m, 'o', action, 0)).toEqual({ error: 'LOCKDOWN' });
    else expect(useAbility(m, 's', action, 0)).toEqual({});
    m.deadline = 100;
    expect(useAbility(m, 'n', action, 100).result).toEqual({
      matchId: m.id,
      winner: 'saboteur',
      reason: 'time_expired',
    });
    expect(finishMatch(m, 'gift_reached')).toBeUndefined();
  }
});
