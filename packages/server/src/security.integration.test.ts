import * as crypto from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import type { Role } from '@nsmc/shared';
import { initializeMatch } from './match.js';
import { createTestHarness, type TestBot } from './testing/bots.js';
import { ackSchema, matchSchema, validateEvent } from './testing/wire.js';

// Existing test pattern: observe private fixtures without a production test endpoint.
vi.mock('./match.js', async (original) => {
  const actual = await original<typeof import('./match.js')>();
  return { ...actual, initializeMatch: vi.fn(actual.initializeMatch) };
});
vi.mock('node:crypto', async (original) => {
  const actual = await original<typeof import('node:crypto')>();
  return { ...actual, randomUUID: vi.fn(actual.randomUUID) };
});
let harness: Awaited<ReturnType<typeof createTestHarness>>;
afterEach(async () => {
  if (harness) await harness.close();
  vi.mocked(initializeMatch).mockClear();
  vi.mocked(crypto.randomUUID).mockReset();
});
const nonce = '00000000-0000-4000-8000-000000000001';
function canonical(index = 0) {
  const result = vi.mocked(initializeMatch).mock.results[index];
  if (result?.type !== 'return') throw new Error('No initialized match');
  return result.value as ReturnType<typeof initializeMatch>;
}
function validateAll() {
  for (const bot of harness.bots) bot.validate();
}
function saboteurView(bot: TestBot) {
  const view = bot.latest().view;
  if (view.kind !== 'saboteur') throw new Error('Wrong role');
  return view;
}

test('delivery barriers after disconnect cannot recreate membership or revive snapshots', async () => {
  harness = await createTestHarness();
  const room = await harness.room();
  const match = canonical();
  const survivors = room.group.slice(1);
  const closed = survivors.map((bot) => bot.next('room:closed'));
  room.group[0]!.socket.disconnect();
  expect(await Promise.all(closed)).toEqual(
    survivors.map(() => ({ reason: 'player_disconnected' })),
  );
  expect(match.operatorScans.size).toBe(0);
  expect(harness.ticks.size).toBe(0);
  expect(harness.deadlines.size).toBe(0);
  const counts = survivors.map((bot) => bot.events.length);
  await harness.tick(1000);
  for (const bot of survivors)
    expect(
      await bot.request('thief:move', { direction: 'east' }),
    ).toMatchObject({ code: 'NOT_IN_ROOM' });
  expect(survivors.map((bot) => bot.events.length)).toEqual(counts);
  validateAll();
});

test('four real bots audit every event/ACK recursively across two isolated rooms and adversarial requests', async () => {
  harness = await createTestHarness();
  const first = await harness.room();
  const second = await harness.room();
  for (const room of [first, second]) {
    expect(new Set(room.group.map((b) => b.latest().role)).size).toBe(4);
    expect(room.group[0]!.order.indexOf('ack:match:start')).toBeLessThan(
      room.group[0]!.order.indexOf('match:state'),
    );
    expect(saboteurView(room.role('saboteur')).traps).toHaveLength(10);
    expect(saboteurView(room.role('saboteur')).maxTraps).toBe(15);
  }
  const thief = first.role('thief'),
    saboteur = first.role('saboteur');
  const target = saboteurView(second.role('saboteur')).traps[0]!;
  const before = structuredClone(canonical());
  const otherBefore = structuredClone(canonical(1));
  const attempts: [TestBot, string, Record<string, unknown>, string][] = [
    [
      thief,
      'thief:move',
      { direction: 'east', roomCode: second.code },
      'INVALID_REQUEST',
    ],
    [
      thief,
      'thief:move',
      { direction: 'east', role: 'thief', playerId: 'forged' },
      'INVALID_REQUEST',
    ],
    [
      saboteur,
      'saboteur:place-trap',
      { position: { x: 2, y: 2, hidden: true } },
      'INVALID_REQUEST',
    ],
    [thief, 'saboteur:remove-trap', { trapId: target.id }, 'FORBIDDEN'],
    [
      saboteur,
      'saboteur:remove-trap',
      { trapId: target.id },
      'ACTION_REJECTED',
    ],
    [
      first.role('operator'),
      'operator:disable',
      { direction: 'E', scanToken: nonce },
      'ACTION_REJECTED',
    ],
  ];
  for (const [bot, event, payload, code] of attempts)
    expect(await bot.request(event, payload)).toMatchObject({
      ok: false,
      code,
    });
  // Ignored ACK-less and unknown packets cannot acquire authority or mutate rooms.
  thief.socket.emit('thief:move', { requestId: 999, direction: 'east' });
  thief.socket.emit('invented:action', {
    roomCode: second.code,
    winner: 'heist',
  });
  await harness.flush();
  expect(canonical()).toEqual(before);
  expect(canonical(1)).toEqual(otherBefore);
  // A valid action is the positive control: the harness cannot pass by rejecting everything.
  expect(
    await thief.request('thief:move', { direction: 'east' }),
  ).toMatchObject({ ok: true });
  expect(canonical().thief).not.toEqual(before.thief);
  expect(canonical(1)).toEqual(otherBefore);
  harness.setTime(1000);
  for (let i = 0; i < 20; i++)
    await saboteur.request('saboteur:remove-trap', { trapId: target.id });
  expect(
    await saboteur.request('saboteur:remove-trap', { trapId: target.id }),
  ).toMatchObject({ code: 'RATE_LIMITED' });
  validateAll();
});

test.each<Role>(['thief', 'navigator', 'operator', 'saboteur'])(
  '%s complete wire projection is unchanged by hidden state, with an authorized positive control',
  async (role) => {
    harness = await createTestHarness();
    const room = await harness.room();
    const match = canonical();
    const recipient = room.role(role);
    // Couple only test nonce randomness; compare complete payloads, including scanToken.
    vi.mocked(crypto.randomUUID).mockReturnValue(nonce);
    const baselineFrom = recipient.events.length;
    await harness.tick(1000);
    const before = structuredClone(recipient.latest());
    const baselineEvents = structuredClone(
      recipient.events.slice(baselineFrom),
    );
    const count = recipient.events.filter(
      (e) => e.event === 'match:state',
    ).length;
    if (role === 'saboteur') {
      match.startedAt = -123;
      const n = [...match.roles].find(([, r]) => r === 'navigator')![0];
      const o = [...match.roles].find(([, r]) => r === 'operator')![0];
      match.roles.set(n, 'operator');
      match.roles.set(o, 'navigator');
    } else {
      match.traps = match.traps.map((t) => ({
        ...t,
        disabledUntil: 4000,
      }));
      match.trapPlacementReadyAt = 4567;
      match.doorLockReadyAt = 7654;
      match.lockedDoors.set(match.map.doors[0]!.id, 'fixture-lock');
      if (role !== 'navigator') match.map.tiles[19]![10] = 'wall';
      if (role === 'navigator') match.thief = { x: 2, y: 1 };
    }
    const nonceCalls = vi.mocked(crypto.randomUUID).mock.calls.length;
    const hiddenFrom = recipient.events.length;
    await harness.tick(1000);
    expect(recipient.latest()).toEqual(before);
    expect(recipient.events.slice(hiddenFrom)).toEqual(baselineEvents);
    expect(
      recipient.events.filter((e) => e.event === 'match:state'),
    ).toHaveLength(count + 1);
    expect(vi.mocked(crypto.randomUUID).mock.calls.length - nonceCalls).toBe(1);
    if (role === 'thief')
      match.map.tiles[match.thief.y]![match.thief.x + 1] = 'wall';
    if (role === 'navigator') match.map.gift = { x: 1, y: 2 };
    if (role === 'operator')
      match.traps.push({ id: nonce, x: match.thief.x + 1, y: match.thief.y });
    if (role === 'saboteur') match.thief = { x: 2, y: 1 };
    await harness.tick(1000);
    expect(recipient.latest()).not.toEqual(before);
    validateAll();
  },
);

test('wire oracle rejects injected nested secrets, mismatched roles, unknown events and expanded ACKs', async () => {
  harness = await createTestHarness();
  const room = await harness.room();
  for (const bot of room.group) {
    const state = bot.latest();
    expect(matchSchema.safeParse(state).success).toBe(true);
    expect(matchSchema.safeParse({ ...state, canonical: {} }).success).toBe(
      false,
    );
    expect(
      matchSchema.safeParse({ ...state, role: 'wrong-role' }).success,
    ).toBe(false);
    const other = room.group
      .find((b) => b.latest().role !== state.role)!
      .latest();
    expect(matchSchema.safeParse({ ...state, view: other.view }).success).toBe(
      false,
    );
    expect(
      matchSchema.safeParse({
        ...state,
        view: { ...state.view, secret: 'private' },
      }).success,
    ).toBe(false);
    if (state.role !== 'saboteur') {
      const locked = {
        matchId: state.matchId,
        phase: 'playing',
        role: state.role,
        view: { kind: 'locked' },
      };
      expect(matchSchema.safeParse(locked).success).toBe(true);
      expect(
        matchSchema.safeParse({ ...locked, remainingMs: 100 }).success,
      ).toBe(false);
      expect(
        matchSchema.safeParse({
          ...locked,
          view: { kind: 'locked', previous: state.view },
        }).success,
      ).toBe(false);
    }
  }
  const thief = room.role('thief').latest();
  if (thief.view.kind !== 'thief') throw new Error('Wrong role');
  expect(
    matchSchema.safeParse({
      ...thief,
      view: {
        ...thief.view,
        cells: thief.view.cells.map((c) => ({ ...c, x: 15 })),
      },
    }).success,
  ).toBe(false);
  const navigator = room.role('navigator').latest();
  if (navigator.view.kind !== 'navigator') throw new Error('Wrong role');
  const { decorations } = navigator.view.map;
  expect(decorations?.length).toBeGreaterThan(0);
  for (const state of [thief, room.role('operator').latest()]) {
    for (const extra of [
      { decorations },
      { map: navigator.view.map },
      { decor: 'bell' },
    ]) {
      expect(
        matchSchema.safeParse({ ...state, view: { ...state.view, ...extra } })
          .success,
      ).toBe(false);
    }
  }
  for (const extra of [
    { decor: 'bell-unique-1' },
    { decor: 'bell', id: 'private' },
    { decor: 'bell', terrain: 'walkable' },
    { decor: decorations },
  ]) {
    const cells = thief.view.cells.map((c, i) =>
      i === 0 ? { ...c, terrain: 'blocked', ...extra } : c,
    );
    expect(
      matchSchema.safeParse({ ...thief, view: { ...thief.view, cells } })
        .success,
    ).toBe(false);
  }
  for (const map of [
    { ...navigator.view.map, decorations: [{ x: 1, y: 20, decor: 'bell' }] },
    { ...navigator.view.map, decorations: [{ x: 1, y: 1, decor: 'bell' }] },
    { ...navigator.view.map, traps: [] },
    {
      ...navigator.view.map,
      doors: navigator.view.map.doors.map((d) => ({
        ...d,
        locked: true,
        relockProtectedRemainingMs: 0,
      })),
    },
  ])
    expect(
      matchSchema.safeParse({ ...navigator, view: { ...navigator.view, map } })
        .success,
    ).toBe(false);
  for (const bot of room.group)
    for (const ack of bot.acks)
      expect(
        ackSchema.safeParse({ ...(ack as object), targetCount: 1 }).success,
      ).toBe(false);
  expect(() => validateEvent('secret:state', [{}])).toThrow();
  expect(() => validateEvent('match:state', [thief, { secret: 1 }])).toThrow();
  expect(() =>
    validateEvent('room:joined', [
      { playerId: 'x', lobby: { ...navigator.view, players: [] } },
    ]),
  ).toThrow();
  validateAll();
});
