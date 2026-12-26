import * as crypto from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { initializeMatch, projectState, moveThief } from './match.js';
import { useAbility } from './abilities.js';
import { createTestHarness } from './testing/bots.js';
vi.mock('./match.js', async (original) => {
  const actual = await original<typeof import('./match.js')>();
  return { ...actual, initializeMatch: vi.fn(actual.initializeMatch) };
});
vi.mock('node:crypto', async (original) => {
  const actual = await original<typeof import('node:crypto')>();
  return { ...actual, randomUUID: vi.fn(actual.randomUUID) };
});
let h: Awaited<ReturnType<typeof createTestHarness>> | undefined;
afterEach(async () => {
  await h?.close();
  h = undefined;
  vi.mocked(initializeMatch).mockClear();
  vi.mocked(crypto.randomUUID).mockReset();
});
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
      x > 0 && x < 7 && y > 0 && y < 7 ? 'floor' : 'wall',
    ),
  );
  m.map.doors = [{ id: 'd', x: 3, y: 2 }];
  m.map.tiles[2]![3] = 'door';
  m.map.gift = { x: 6, y: 6 };
  m.thief = { x: 2, y: 2 };
  m.traps = [];
  return m;
}
function scan(m: ReturnType<typeof fixture>, time: number) {
  const state = projectState(m, 'o', time);
  if (state.view.kind !== 'operator') throw Error();
  return state.view;
}
function lock(m: ReturnType<typeof fixture>, time = 0) {
  return useAbility(m, 's', { kind: 'lock-door', doorId: 'd' }, time);
}
function unlock(m: ReturnType<typeof fixture>, token: string, time: number) {
  return useAbility(
    m,
    'o',
    { kind: 'unlock-door', direction: 'E', scanToken: token },
    time,
  );
}
test('permanent locks, shared cooldown, five-second relock protection and version-safe stale selection', () => {
  const m = fixture();
  const nav = projectState(m, 'n', 0);
  expect(lock(m)).toEqual({});
  expect(m.doorLockReadyAt).toBe(15000);
  expect(moveThief(m, 't', 'east', 6000)).toEqual({ error: 'ACTION_REJECTED' });
  const selection = scan(m, 15000);
  expect(selection.lockedDoorDirections).toEqual(['E']);
  expect(selection.trapDirections).toEqual([]);
  expect(unlock(m, selection.scanToken, 15000)).toEqual({});
  expect(m.operatorReadyAt).toBe(25000);
  expect(m.lockedDoors.size).toBe(0);
  expect(lock(m, 19999)).toEqual({ error: 'ACTION_REJECTED' });
  expect(m.doorLockReadyAt).toBe(15000);
  expect(lock(m, 20000)).toEqual({});
  expect(m.doorLockReadyAt).toBe(35000);
  expect(projectState(m, 'n', 20000).view).toEqual(nav.view);
  const captured = scan(m, 25000);
  m.lockedDoors.set('d', 'replacement-version');
  expect(unlock(m, captured.scanToken, 25000)).toEqual({});
  expect(m.lockedDoors.get('d')).toBe('replacement-version');
  expect(m.operatorReadyAt).toBe(35000);
});
test.each([4999, 5000])(
  'unlock TTL equality %i preserves state on expired selection',
  (age) => {
    const m = fixture();
    lock(m);
    const token = scan(m, 0).scanToken;
    expect(unlock(m, token, age)).toEqual(
      age === 4999 ? {} : { error: 'ACTION_REJECTED' },
    );
    expect(m.lockedDoors.has('d')).toBe(age === 5000);
    expect(m.operatorReadyAt).toBe(age === 4999 ? 14999 : 0);
  },
);
test('wrong targets/role, lockdown and trap selection cannot bypass authorization; final route may lock', () => {
  const m = fixture();
  m.traps = [{ id: 'trap', x: 2, y: 3 }];
  lock(m);
  const token = scan(m, 0).scanToken;
  expect(
    useAbility(
      m,
      't',
      { kind: 'unlock-door', direction: 'E', scanToken: token },
      0,
    ),
  ).toEqual({ error: 'FORBIDDEN' });
  m.lockdownUntil = 10000;
  expect(unlock(m, token, 0)).toEqual({ error: 'LOCKDOWN' });
  m.lockdownUntil = 0;
  expect(
    useAbility(
      m,
      'o',
      { kind: 'unlock-door', direction: 'S', scanToken: token },
      0,
    ),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(
    useAbility(
      m,
      'o',
      { kind: 'disable', direction: 'E', scanToken: token },
      0,
    ),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(m.operatorReadyAt).toBe(0);
  expect(unlock(m, token, 0)).toEqual({});
  expect(
    useAbility(
      m,
      'o',
      { kind: 'disable', direction: 'S', scanToken: scan(m, 1).scanToken },
      1,
    ),
  ).toEqual({ error: 'COOLDOWN' });
  const corridor = fixture();
  corridor.map.tiles = Array.from({ length: 21 }, () =>
    Array.from({ length: 21 }, () => 'wall'),
  );
  for (let x = 2; x <= 6; x++) corridor.map.tiles[2]![x] = 'floor';
  corridor.map.tiles[2]![3] = 'door';
  corridor.map.gift = { x: 6, y: 2 };
  expect(lock(corridor)).toEqual({});
  expect(corridor.lockedDoors.size).toBe(1);
});
test('real Socket.IO unlock uses strict ACK, role, token and fixed-cadence projection rules', async () => {
  h = await createTestHarness();
  const room = await h.room();
  const result = vi.mocked(initializeMatch).mock.results[0];
  if (result?.type !== 'return') throw Error();
  const m = result.value as ReturnType<typeof initializeMatch>;
  const base = fixture();
  m.map = base.map;
  m.thief = base.thief;
  m.traps = [];
  const sb = room.role('saboteur'),
    op = room.role('operator'),
    th = room.role('thief'),
    nav = room.role('navigator');
  expect(await sb.request('saboteur:lock-door', { doorId: 'd' })).toMatchObject(
    { ok: true },
  );
  await h.tick(1000);
  const view = op.latest().view;
  if (view.kind !== 'operator') throw Error();
  expect(view.lockedDoorDirections).toEqual(['E']);
  const payload = { direction: 'E', scanToken: view.scanToken };
  expect(await th.request('operator:unlock-door', payload)).toMatchObject({
    code: 'FORBIDDEN',
  });
  expect(
    await op.request('operator:unlock-door', { ...payload, doorId: 'd' }),
  ).toMatchObject({ code: 'INVALID_REQUEST' });
  expect(
    await op.request('operator:unlock-door', {
      ...payload,
      scanToken: '00000000-0000-4000-8000-000000000001',
    }),
  ).toMatchObject({ code: 'ACTION_REJECTED' });
  const counts = room.group.map((b) => b.events.length);
  expect(await op.request('operator:unlock-door', payload)).toMatchObject({
    ok: true,
  });
  expect(room.group.map((b) => b.events.length)).toEqual(counts);
  await h.tick(1100);
  const after = sb.latest().view;
  if (after.kind !== 'saboteur') throw Error();
  expect(after.doors).toEqual([
    { id: 'd', locked: false, relockProtectedRemainingMs: 4900 },
  ]);
  expect(nav.latest().view).not.toHaveProperty('doors');
  expect(await op.request('operator:unlock-door', payload)).toMatchObject({
    code: 'COOLDOWN',
  });
  for (const bot of room.group) bot.validate();
});

test('real clients traverse the last route using Operator unlock and selected trap disable', async () => {
  h = await createTestHarness();
  const room = await h.room();
  const result = vi.mocked(initializeMatch).mock.results[0];
  if (result?.type !== 'return') throw Error();
  const m = result.value as ReturnType<typeof initializeMatch>;
  const base = fixture();
  m.map = base.map;
  m.map.tiles = Array.from({ length: 21 }, () =>
    Array.from({ length: 21 }, () => 'wall'),
  );
  for (let x = 2; x <= 6; x++) m.map.tiles[2]![x] = 'floor';
  m.map.tiles[2]![3] = 'door';
  m.map.gift = { x: 6, y: 2 };
  m.thief = base.thief;
  m.traps = [];
  const sb = room.role('saboteur'),
    op = room.role('operator'),
    th = room.role('thief');
  expect(await sb.request('saboteur:lock-door', { doorId: 'd' })).toMatchObject(
    { ok: true },
  );
  expect(
    await sb.request('saboteur:place-trap', { position: { x: 4, y: 2 } }),
  ).toMatchObject({ ok: true });
  await h.tick(100);
  let view = op.latest().view;
  if (view.kind !== 'operator') throw Error();
  expect(
    await op.request('operator:unlock-door', {
      direction: 'E',
      scanToken: view.scanToken,
    }),
  ).toMatchObject({ ok: true });
  expect(await th.request('thief:move', { direction: 'east' })).toMatchObject({
    ok: true,
  });
  await h.tick(10100);
  view = op.latest().view;
  if (view.kind !== 'operator') throw Error();
  expect(
    await op.request('operator:disable', {
      direction: 'E',
      scanToken: view.scanToken,
    }),
  ).toMatchObject({ ok: true });
  expect(await th.request('thief:move', { direction: 'east' })).toMatchObject({
    ok: true,
  });
  expect(m.thief).toEqual({ x: 4, y: 2 });
  expect(m.lockdownUntil).toBe(0);
  await h.tick(11100);
  expect(await th.request('thief:move', { direction: 'east' })).toMatchObject({
    ok: true,
  });
  await h.tick(12100);
  const finished = th.next('match:finished');
  expect(await th.request('thief:move', { direction: 'east' })).toMatchObject({
    ok: true,
  });
  expect(await finished).toMatchObject({
    winner: 'heist',
    reason: 'gift_reached',
  });
  for (const bot of room.group) bot.validate();
});

test.each(['moved', 'opened', 'relocked'] as const)(
  'stale %s selection succeeds without effect and consumes shared cooldown',
  (change) => {
    const m = fixture();
    lock(m);
    const token = scan(m, 0).scanToken;
    if (change === 'moved') m.thief = { x: 2, y: 3 };
    else if (change === 'opened') m.lockedDoors.delete('d');
    else m.lockedDoors.set('d', 'new-version');
    const locks = structuredClone(m.lockedDoors);
    expect(unlock(m, token, 100)).toEqual({});
    expect(m.lockedDoors).toEqual(locks);
    expect(m.doorUnlockProtectedUntil.size).toBe(0);
    expect(m.operatorReadyAt).toBe(10100);
  },
);
test('lock versions and relock protection cannot leak to Operator/Navigator; authorized scanner change is visible', () => {
  const a = fixture();
  lock(a);
  const b = structuredClone(a);
  b.lockedDoors.set('d', 'different-private-version');
  b.doorUnlockProtectedUntil.set('unrelated', 7777);
  b.doorLockReadyAt = 1234;
  vi.mocked(crypto.randomUUID).mockReturnValue(
    '00000000-0000-4000-8000-000000000001',
  );
  expect(projectState(a, 'n', 100)).toEqual(projectState(b, 'n', 100));
  expect(scan(a, 100)).toEqual(scan(b, 100));
  b.lockedDoors.delete('d');
  expect(scan(a, 100).lockedDoorDirections).not.toEqual(
    scan(b, 100).lockedDoorDirections,
  );
});

test.each([
  [2, 2, 'east'],
  [4, 2, 'west'],
  [3, 1, 'south'],
  [3, 3, 'north'],
] as const)(
  'locked tile blocks approach from (%i,%i) via %s indefinitely',
  (x, y, direction) => {
    const m = fixture();
    m.thief = { x, y };
    m.lockedDoors.set('d', 'version');
    expect(moveThief(m, 't', direction, 100000)).toEqual({
      error: 'ACTION_REJECTED',
    });
    expect(m.thief).toEqual({ x, y });
  },
);
test('foreign-owner scan rejects without mutation and deadline wins once before unlock', () => {
  const m = fixture();
  lock(m);
  const token = scan(m, 0).scanToken;
  const entry = m.operatorScans.get(token)!;
  entry.playerId = 'foreign';
  expect(unlock(m, token, 0)).toEqual({ error: 'ACTION_REJECTED' });
  expect(m.operatorReadyAt).toBe(0);
  entry.playerId = 'o';
  m.deadline = 100;
  expect(unlock(m, token, 100).result).toMatchObject({
    winner: 'saboteur',
    reason: 'time_expired',
  });
  expect(m.lockedDoors.has('d')).toBe(true);
  expect(m.operatorScans.size).toBe(0);
  expect(unlock(m, token, 100)).toEqual({ error: 'WRONG_PHASE' });
});
