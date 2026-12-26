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
function corridor() {
  const m = fixture();
  m.map.tiles = Array.from({ length: 21 }, () =>
    Array.from({ length: 21 }, () => 'wall' as const),
  );
  for (let x = 2; x <= 6; x++) m.map.tiles[2]![x] = 'floor';
  m.map.tiles[2]![3] = 'door';
  m.map.gift = { x: 6, y: 2 };
  return m;
}

test('last route accepts a lock and consecutive traps that Operator can clear without lockdown', () => {
  const m = corridor();
  expect(useAbility(m, 's', { kind: 'lock-door', doorId: 'door' }, 0)).toEqual(
    {},
  );
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 4, y: 2 } }, 0),
  ).toEqual({});
  expect(
    useAbility(m, 's', { kind: 'place-trap', position: { x: 5, y: 2 } }, 10000),
  ).toEqual({});
  const act = (kind: 'disable' | 'unlock-door', now: number) => {
    const state = projectState(m, 'o', now);
    if (state.view.kind !== 'operator') throw Error('Wrong role');
    expect(
      useAbility(
        m,
        'o',
        { kind, direction: 'E', scanToken: state.view.scanToken },
        now,
      ),
    ).toEqual({});
  };
  act('unlock-door', 10000);
  expect(moveThief(m, 't', 'east', 10000)).toEqual({});
  act('disable', 20000);
  expect(moveThief(m, 't', 'east', 20000)).toEqual({});
  // A trap reactivating under a stationary Thief does not trigger on occupancy.
  // Wait out the shared cooldown, then disable the next original target.
  expect(m.traps[0]!.disabledUntil ?? 0).toBe(25000);
  act('disable', 30000);
  expect(moveThief(m, 't', 'east', 30000)).toEqual({});
  expect(m.lockdownUntil).toBe(0);
  expect(moveThief(m, 't', 'east', 31000).result?.reason).toBe('gift_reached');
});

test('structurally disconnected gift rejects trap placement and locking atomically', () => {
  const m = corridor();
  m.map.tiles[2]![5] = 'wall';
  for (const action of [
    { kind: 'lock-door', doorId: 'door' },
    { kind: 'place-trap', position: { x: 4, y: 2 } },
  ] as Ability[]) {
    const before = structuredClone(m);
    expect(useAbility(m, 's', action, 0)).toEqual({ error: 'ACTION_REJECTED' });
    expect(m).toEqual(before);
  }
});

test('unrecoverable final-route obstacles reject without state or cooldown changes', () => {
  for (const failure of ['no-operator', 'range', 'duration'] as const) {
    const m = corridor();
    if (failure === 'no-operator') m.roles.delete('o');
    if (failure === 'range')
      m.balance = { ...m.balance, operatorRangeTiles: 0 };
    if (failure === 'duration')
      m.balance = { ...m.balance, operatorDisableDurationMs: 0 };
    const before = structuredClone(m);
    expect(
      useAbility(m, 's', { kind: 'place-trap', position: { x: 4, y: 2 } }, 0),
    ).toEqual({ error: 'ACTION_REJECTED' });
    expect(m).toEqual(before);
    // An existing alternative clear path remains legal, even without Operator.
    for (let x = 2; x <= 6; x++) m.map.tiles[3]![x] = 'floor';
    expect(
      useAbility(m, 's', { kind: 'place-trap', position: { x: 4, y: 2 } }, 0),
    ).toEqual({});
  }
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
