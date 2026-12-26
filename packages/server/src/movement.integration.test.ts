import { once as nodeOnce } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import {
  DEFAULT_BALANCE,
  type MatchState,
  type RoomJoined,
  type Direction,
  type Position,
} from '@nsmc/shared';
import { createLobbyServer } from './lobby.js';
import { reachablePaths, parseMap, initializeMatch } from './match.js';
import { MAZE_ROWS } from './maze.js';
import type { MatchOptions } from './match.js';
import { ackSchema, validateEvent } from './testing/wire.js';
// Observe server-private lifecycle state without adding production inspection endpoints.
vi.mock('./match.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./match.js')>();
  return { ...actual, initializeMatch: vi.fn(actual.initializeMatch) };
});

let clock = 0;
let server: ReturnType<typeof createLobbyServer>;
const clients: Socket[] = [];
const ticks = new Set<() => void>();
const states = new Map<Socket, MatchState[]>();
const counters = new Map<Socket, number>();
const wire: { event: string; args: unknown[] }[] = [];
afterEach(async () => {
  for (const c of clients) c.disconnect();
  clients.length = 0;
  if (server?.http.listening) await server.close();
  ticks.clear();
  states.clear();
  counters.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  clock = 0;
  for (const record of wire.splice(0)) validateEvent(record.event, record.args);
});
function event<T>(client: Socket, name: string): Promise<T> {
  return new Promise((resolve) => client.once(name, resolve));
}
async function connect() {
  const c = io(
    `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`,
    { reconnection: false, forceNew: true },
  );
  clients.push(c);
  c.onAny((event: string, ...args: unknown[]) => wire.push({ event, args }));
  states.set(c, []);
  c.on('match:state', (s) => states.get(c)!.push(s));
  await event(c, 'connect');
  return c;
}
async function request(
  c: Socket,
  name: string,
  payload: Record<string, unknown> = {},
) {
  const id = (counters.get(c) ?? 0) + 1;
  counters.set(c, id);
  const ack = await c
    .timeout(2000)
    .emitWithAck(name, { requestId: id, ...payload });
  ackSchema.parse(ack);
  return ack;
}
async function setup(
  realSchedule = false,
  options: MatchOptions = {},
  deadlineSchedule?: (expire: () => void, delay: number) => () => void,
) {
  server = createLobbyServer(
    () => clock,
    { pick: () => 0, ...options },
    realSchedule
      ? undefined
      : (tick) => {
          ticks.add(tick);
          return () => ticks.delete(tick);
        },
    deadlineSchedule,
  );
  server.http.listen(0, '127.0.0.1');
  await nodeOnce(server.http, 'listening');
  const host = await connect();
  const joined = event<RoomJoined>(host, 'room:joined');
  await request(host, 'room:create', { displayName: 'Host' });
  const room = await joined;
  for (let i = 0; i < 3; i++) {
    const c = await connect();
    const lobby = event(c, 'lobby:state');
    await request(c, 'room:join', {
      roomCode: room.lobby.roomCode,
      displayName: `P${i}`,
    });
    await lobby;
  }
  const starts = clients.map((c) => event<MatchState>(c, 'match:state'));
  await request(host, 'match:start');
  await Promise.all(starts);
  const thief = clients.find((c) => states.get(c)![0]!.role === 'thief')!;
  const saboteur = clients.find((c) => states.get(c)![0]!.role === 'saboteur')!;
  const view = states.get(saboteur)![0]!.view;
  if (view.kind !== 'saboteur') throw new Error('Wrong role');
  return { host, thief, saboteur, view };
}
async function barrier() {
  for (const c of clients.filter((c) => c.connected))
    await request(c, 'room:create', { displayName: 'Existing' });
}
async function tick(time: number) {
  clock = time;
  for (const fn of ticks) fn();
  await barrier();
}
function latest(c: Socket) {
  return states.get(c)!.at(-1)!;
}
function direction(from: Position, to: Position): Direction {
  return to.x > from.x
    ? 'east'
    : to.x < from.x
      ? 'west'
      : to.y > from.y
        ? 'south'
        : 'north';
}
test('real Thief connection moves exactly one tile in all four cardinal directions', async () => {
  const { thief, saboteur, view } = await setup();
  const start = view.thiefPosition;
  const moves: [Direction, Position][] = [
    ['east', { x: start.x + 1, y: start.y }],
    ['west', start],
    ['south', { x: start.x, y: start.y + 1 }],
    ['north', start],
  ];
  for (let index = 0; index < moves.length; index++) {
    clock = index * 1000;
    const [move, position] = moves[index]!;
    expect((await request(thief, 'thief:move', { direction: move })).ok).toBe(
      true,
    );
    await tick(clock);
    const state = latest(saboteur);
    if (state.view.kind !== 'saboteur') throw new Error('Wrong role');
    expect(state.view.thiefPosition).toEqual(position);
  }
});
test('movement uses shared request validation/role/phase/ID rules and live projections replace views', async () => {
  const { host, thief, saboteur, view } = await setup();
  const beforeRejected = structuredClone(latest(saboteur));
  expect(
    (await request(thief, 'thief:move', { direction: 'north' })).code,
  ).toBe('ACTION_REJECTED');
  await tick(0);
  expect(latest(saboteur)).toEqual(beforeRejected);
  const other = clients.find((c) => c !== thief)!;
  expect((await request(other, 'thief:move', { direction: 'east' })).code).toBe(
    'FORBIDDEN',
  );
  expect(
    (await request(thief, 'thief:move', { direction: 'diagonal' })).code,
  ).toBe('INVALID_REQUEST');
  expect(
    (
      await request(thief, 'thief:move', {
        direction: 'east',
        x: 2,
        role: 'thief',
      })
    ).code,
  ).toBe('INVALID_REQUEST');
  const same = counters.get(thief)!;
  expect(
    (
      await thief
        .timeout(2000)
        .emitWithAck('thief:move', { requestId: same, direction: 'east' })
    ).code,
  ).toBe('STALE_REQUEST');
  const outsider = await connect();
  expect(
    (await request(outsider, 'thief:move', { direction: 'east' })).code,
  ).toBe('NOT_IN_ROOM');
  await request(outsider, 'room:create', { displayName: 'Own' });
  expect(
    (await request(outsider, 'thief:move', { direction: 'east' })).code,
  ).toBe('WRONG_PHASE');
  const map = parseMap(MAZE_ROWS);
  const path = reachablePaths(map, view.thiefPosition).get(
    `${view.gift.x},${view.gift.y}`,
  )!;
  const navigator = clients.find((c) => latest(c)?.role === 'navigator')!;
  const before = structuredClone(latest(navigator));
  const order: string[] = [];
  thief.on('match:state', () => order.push('state'));
  const pending = new Promise<void>((resolve) =>
    thief.emit(
      'thief:move',
      {
        requestId: (counters.get(thief) ?? 0) + 1,
        direction: direction(path[0]!, path[1]!),
      },
      () => {
        order.push('ack');
        resolve();
      },
    ),
  );
  counters.set(thief, (counters.get(thief) ?? 0) + 1);
  await pending;
  expect(order).toEqual(['ack']);
  await tick(100);
  expect(order).toEqual(['ack', 'state']);
  const after = latest(saboteur);
  if (after.view.kind !== 'saboteur') throw new Error('Wrong role');
  expect(after.view.thiefPosition).toEqual(path[1]);
  const navAfter = latest(navigator);
  expect({ ...navAfter, remainingMs: 420000 }).toEqual(before);
  expect(
    (
      await request(thief, 'thief:move', {
        direction: direction(path[1]!, path[0]!),
      })
    ).code,
  ).toBe('COOLDOWN');
  clock = 1000;
  expect(
    (
      await request(thief, 'thief:move', {
        direction: direction(path[1]!, path[0]!),
      })
    ).ok,
  ).toBe(true);
  await request(host, 'room:leave');
  expect(ticks.size).toBe(0);
  const count = states.get(thief)!.length;
  await tick(2000);
  expect(states.get(thief)).toHaveLength(count);
});
test('real default scheduler sends at 100ms cadence and is cleared on server close', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const { thief } = await setup(true);
  const count = states.get(thief)!.length;
  clock = 99;
  vi.advanceTimersByTime(99);
  await barrier();
  expect(states.get(thief)).toHaveLength(count);
  clock = 100;
  vi.advanceTimersByTime(1);
  await barrier();
  expect(states.get(thief)).toHaveLength(count + 1);
  clock = 200;
  vi.advanceTimersByTime(100);
  await barrier(); // Let the healthy transport drain between simulated cadence ticks.
  clock = 300;
  vi.advanceTimersByTime(100);
  await barrier();
  expect(states.get(thief)).toHaveLength(count + 3);
  await server.close();
  expect(vi.getTimerCount()).toBe(0);
});
test('trap entry locks every heist view, recovery is fresh, gift emits one terminal result and stops snapshots', async () => {
  let expire: (() => void) | undefined;
  const { thief, saboteur, view } = await setup(false, {}, (callback) => {
    expire = callback;
    return () => {};
  });
  const map = parseMap(MAZE_ROWS);
  let position = { ...view.thiefPosition };
  let time = 0;
  const trap = view.traps[0]!;
  const trapPath = reachablePaths(
    map,
    position,
    new Set([
      `${view.gift.x},${view.gift.y}`,
      ...view.traps.slice(1).map((p) => `${p.x},${p.y}`),
    ]),
  ).get(`${trap.x},${trap.y}`)!;
  expect(trapPath).toBeDefined();
  for (const point of trapPath.slice(1)) {
    clock = time;
    expect(
      (
        await request(thief, 'thief:move', {
          direction: direction(position, point),
        })
      ).ok,
    ).toBe(true);
    position = point;
    time += 1000;
  }
  await barrier();
  const triggerAt = time - 1000;
  for (const c of clients) {
    const s = latest(c);
    if (s.role !== 'saboteur')
      expect(s).toEqual({
        matchId: s.matchId,
        phase: 'playing',
        role: s.role,
        view: { kind: 'locked' },
      });
  }
  const sab = latest(saboteur);
  if (sab.view.kind !== 'saboteur') throw new Error('Wrong role');
  expect(sab.view.traps).toHaveLength(DEFAULT_BALANCE.initialTrapCount - 1);
  clock = triggerAt + 9999;
  expect(
    (await request(thief, 'thief:move', { direction: 'north' })).code,
  ).toBe('LOCKDOWN');
  await tick(triggerAt + 10000);
  expect(latest(thief).view.kind).toBe('thief');
  time = clock;
  const giftPath = reachablePaths(
    map,
    position,
    new Set(view.traps.slice(1).map((p) => `${p.x},${p.y}`)),
  ).get(`${view.gift.x},${view.gift.y}`)!;
  const results: unknown[] = [];
  for (const c of clients) c.on('match:finished', (r) => results.push(r));
  const order: string[] = [];
  thief.on('match:finished', () => order.push('finish'));
  for (const point of giftPath.slice(1)) {
    clock = time;
    const id = (counters.get(thief) ?? 0) + 1;
    counters.set(thief, id);
    await new Promise<void>((resolve) =>
      thief.emit(
        'thief:move',
        { requestId: id, direction: direction(position, point) },
        () => {
          order.push('ack');
          resolve();
        },
      ),
    );
    position = point;
    time += 1000;
  }
  await barrier();
  expect(results).toHaveLength(4);
  expect(order.slice(-2)).toEqual(['ack', 'finish']);
  expect(results[0]).toMatchObject({ winner: 'heist', reason: 'gift_reached' });
  expect(ticks.size).toBe(0);
  const count = states.get(thief)!.length;
  await tick(time + 1000);
  expect(states.get(thief)).toHaveLength(count);
  await request(clients[0]!, 'room:leave');
  await barrier();
  expect(results).toHaveLength(4);
  clock = DEFAULT_BALANCE.matchDurationMs;
  expire!();
  await barrier();
  expect(results).toHaveLength(4);
});
test('movement at deadline resolves timeout before role/action and shares single result with departure', async () => {
  const { host, thief } = await setup();
  clock = DEFAULT_BALANCE.matchDurationMs;
  const results: unknown[] = [];
  for (const c of clients) c.on('match:finished', (r) => results.push(r));
  const order: string[] = [];
  host.on('match:finished', () => order.push('finish'));
  const response = await new Promise<{ code: string }>((resolve) =>
    host.emit(
      'thief:move',
      { requestId: (counters.get(host) ?? 0) + 1, direction: 'east' },
      (value: { code: string }) => {
        order.push('ack');
        resolve(value);
      },
    ),
  );
  counters.set(host, (counters.get(host) ?? 0) + 1);
  expect(response.code).toBe('WRONG_PHASE');
  await barrier();
  expect(order).toEqual(['ack', 'finish']);
  expect(results).toHaveLength(4);
  expect(results[0]).toMatchObject({
    winner: 'saboteur',
    reason: 'time_expired',
  });
  expect(ticks.size).toBe(0);
  await request(thief, 'room:leave');
  await barrier();
  expect(results).toHaveLength(4);
});

const abilityRows = Array.from({ length: 21 }, (_, y) =>
  Array.from({ length: 21 }, (_, x) =>
    x === 0 || x === 20 || y === 0 || y === 20
      ? '#'
      : x === 19 && y === 19
        ? 'G'
        : x === 3 && y === 1
          ? 'D'
          : '.',
  ).join(''),
);

function operatorSelection(operator: Socket, direction = 'E') {
  const view = latest(operator).view;
  if (view.kind !== 'operator') throw new Error('Wrong role');
  return { direction, scanToken: view.scanToken };
}
function canonical() {
  const result = vi.mocked(initializeMatch).mock.results.at(-1)!;
  if (result.type !== 'return') throw new Error('Initialization failed');
  return result.value;
}

test('new ability handlers preserve shared rate limits without mutating gameplay on rejected requests', async () => {
  await setup(false, { rows: abilityRows });
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  const selection = {
    direction: 'E',
    scanToken: '00000000-0000-4000-8000-000000000000',
  };
  const before = structuredClone(canonical().traps);
  clock = 1000;
  for (let i = 0; i < 20; i++)
    expect((await request(operator, 'operator:disable', selection)).code).toBe(
      'ACTION_REJECTED',
    );
  const limited = await request(operator, 'operator:disable', selection);
  expect(limited).toEqual({
    ok: false,
    requestId: counters.get(operator),
    code: 'RATE_LIMITED',
  });
  expect(canonical().operatorReadyAt).toBe(0);
  expect(canonical().traps).toEqual(before);
  clock = 2000;
  expect(
    (
      await operator.timeout(2000).emitWithAck('operator:disable', {
        requestId: counters.get(operator),
        ...selection,
      })
    ).code,
  ).toBe('STALE_REQUEST');
});
async function approachTrap(thief: Socket) {
  clock = 1000;
  await request(thief, 'thief:move', { direction: 'south' });
  clock = 2000;
  await request(thief, 'thief:move', { direction: 'east' });
  await tick(2000);
}

test('directional protocol validates exact payloads/arity, consumes IDs and ignores packets without ACK', async () => {
  const { saboteur } = await setup(false, { rows: abilityRows });
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  const before = structuredClone(latest(saboteur).view);
  const valid = operatorSelection(operator);
  const malformed = [
    {},
    { direction: 'E' },
    { ...valid, direction: 'north' },
    { ...valid, scanToken: 7 },
    { ...valid, scanToken: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA' },
    { ...valid, scanToken: 'not-a-uuid' },
    { ...valid, trapId: 'forged' },
    { ...valid, position: { x: 1, y: 1 } },
  ];
  for (const payload of malformed) {
    expect((await request(operator, 'operator:disable', payload)).code).toBe(
      'INVALID_REQUEST',
    );
  }
  const consumed = counters.get(operator)!;
  expect(
    (
      await operator
        .timeout(2000)
        .emitWithAck('operator:disable', { requestId: consumed, ...valid })
    ).code,
  ).toBe('STALE_REQUEST');
  expect(await operator.timeout(2000).emitWithAck('operator:disable')).toEqual({
    ok: false,
    requestId: null,
    code: 'INVALID_REQUEST',
  });
  const extraId = consumed + 1;
  counters.set(operator, extraId);
  expect(
    (
      await operator
        .timeout(2000)
        .emitWithAck('operator:disable', { requestId: extraId, ...valid }, {})
    ).code,
  ).toBe('INVALID_REQUEST');
  expect(
    (
      await operator
        .timeout(2000)
        .emitWithAck('operator:disable', { requestId: extraId, ...valid })
    ).code,
  ).toBe('STALE_REQUEST');
  expect(
    await operator.timeout(2000).emitWithAck('operator:disable', null),
  ).toEqual({ ok: false, requestId: null, code: 'INVALID_REQUEST' });
  const trapId = canonical().traps[0]!.id;
  for (const payload of [
    {},
    { trapId: 0 },
    { trapId: 'unknown' },
    { trapId, position: { x: 1, y: 1 } },
    { trapId, role: 'saboteur' },
  ])
    expect(
      (await request(saboteur, 'saboteur:remove-trap', payload)).code,
    ).toBe('INVALID_REQUEST');
  const id = (counters.get(saboteur) ?? 0) + 1;
  saboteur.emit('saboteur:remove-trap', { requestId: id, trapId });
  expect(
    await saboteur
      .timeout(2000)
      .emitWithAck('room:create', { requestId: id, displayName: 'Existing' }),
  ).toEqual({ ok: false, requestId: id, code: 'ALREADY_IN_ROOM' });
  counters.set(saboteur, id);
  await tick(1000);
  const state = latest(saboteur).view;
  if (state.kind !== 'saboteur' || before.kind !== 'saboteur')
    throw new Error('Wrong role');
  expect(state.traps).toEqual(before.traps);
  expect(canonical().traps).toHaveLength(10);
  // The ACK-bearing control above proved the no-ACK packet did not consume id.
  expect(
    (
      await saboteur
        .timeout(2000)
        .emitWithAck('saboteur:remove-trap', { requestId: id, trapId })
    ).code,
  ).toBe('STALE_REQUEST');
});

test('real selected target disable, replay rejection and removal preserve ACK/cadence/privacy and placement cooldown', async () => {
  const { thief, saboteur } = await setup(false, { rows: abilityRows });
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  const navigator = clients.find((c) => latest(c).role === 'navigator')!;
  await approachTrap(thief);
  const selection = operatorSelection(operator);
  expect(latest(operator).view).toMatchObject({ trapDirections: ['E'] });
  const count = states.get(operator)!.length;
  const trap = canonical().traps.find((t) => t.x === 3 && t.y === 2)!;
  const navBefore = structuredClone(latest(navigator));
  if (!('remainingMs' in navBefore)) throw new Error('Unexpected locked view');
  const order: string[] = [];
  operator.on('match:state', () => order.push('state'));
  const ack = await new Promise((resolve) =>
    operator.emit(
      'operator:disable',
      { requestId: (counters.get(operator) ?? 0) + 1, ...selection },
      (result: unknown) => {
        order.push('ack');
        resolve(result);
      },
    ),
  );
  counters.set(operator, (counters.get(operator) ?? 0) + 1);
  expect(ack).toEqual({ ok: true, requestId: counters.get(operator) });
  expect(order).toEqual(['ack']);
  expect(states.get(operator)).toHaveLength(count);
  await tick(2100);
  expect(order).toEqual(['ack', 'state']);
  expect(
    canonical()
      .traps.filter((t) => (t.disabledUntil ?? 0) > 2100)
      .map((t) => t.id),
  ).toEqual([trap.id]);
  expect((await request(operator, 'operator:disable', selection)).code).toBe(
    'COOLDOWN',
  );
  expect((await request(navigator, 'operator:disable', selection)).code).toBe(
    'FORBIDDEN',
  );
  expect(
    (await request(operator, 'saboteur:remove-trap', { trapId: trap.id })).code,
  ).toBe('FORBIDDEN');
  const placement = canonical().trapPlacementReadyAt;
  const preRemoveCounts = clients.map((c) => states.get(c)!.length);
  expect(
    await request(saboteur, 'saboteur:remove-trap', { trapId: trap.id }),
  ).toEqual({ ok: true, requestId: counters.get(saboteur) });
  expect(canonical().trapPlacementReadyAt).toBe(placement);
  expect(clients.map((c) => states.get(c)!.length)).toEqual(preRemoveCounts);
  expect(
    (await request(saboteur, 'saboteur:remove-trap', { trapId: trap.id })).code,
  ).toBe('ACTION_REJECTED');
  await tick(2200);
  const sb = latest(saboteur).view;
  if (sb.kind !== 'saboteur') throw new Error('Wrong role');
  expect(sb.maxTraps).toBe(15);
  expect(sb.traps).toHaveLength(9);
  expect({ ...latest(navigator), remainingMs: navBefore.remainingMs }).toEqual(
    navBefore,
  );
  expect(canonical().operatorScans.has(selection.scanToken)).toBe(false);
});

test.each([4999, 5000])(
  'real Socket.IO selection TTL boundary at %i and forged tokens',
  async (age) => {
    const { thief, saboteur } = await setup(false, { rows: abilityRows });
    const operator = clients.find((c) => latest(c).role === 'operator')!;
    await approachTrap(thief);
    const selection = operatorSelection(operator);
    const traps = structuredClone(canonical().traps);
    const forged = {
      ...selection,
      scanToken: '00000000-0000-4000-8000-000000000000',
    };
    expect((await request(operator, 'operator:disable', forged)).code).toBe(
      'ACTION_REJECTED',
    );
    expect(canonical().operatorReadyAt).toBe(0);
    clock = 2000 + age;
    const ack = await request(operator, 'operator:disable', selection);
    expect(ack).toEqual(
      age === 4999
        ? { ok: true, requestId: counters.get(operator) }
        : {
            ok: false,
            requestId: counters.get(operator),
            code: 'ACTION_REJECTED',
          },
    );
    if (age === 5000) {
      expect(canonical().traps).toEqual(traps);
      expect(canonical().operatorReadyAt).toBe(0);
    }
    await tick(clock);
    expect(latest(saboteur).view.kind).toBe('saboteur');
  },
);

test.each([0, 4999, 5000])(
  'initial Operator scan token is issued at post-initialization time and enforces %i ms TTL age',
  async (age) => {
    const actual =
      await vi.importActual<typeof import('./match.js')>('./match.js');
    let initNow: number | undefined;
    let scheduledDelay: number | undefined;
    vi.mocked(initializeMatch).mockImplementationOnce(
      (playerIds, now, options) => {
        initNow = now;
        const prepared = actual.initializeMatch(playerIds, now, options);
        clock = 6000;
        return prepared;
      },
    );
    await setup(
      false,
      {
        rows: abilityRows,
        balance: { ...DEFAULT_BALANCE, operatorRangeTiles: 2 },
      },
      (_expire, delay) => {
        scheduledDelay = delay;
        return () => {};
      },
    );
    expect(initNow).toBe(0);
    expect(clock).toBe(6000);
    expect(canonical().startedAt).toBe(6000);
    expect(canonical().deadline).toBe(6000 + DEFAULT_BALANCE.matchDurationMs);
    expect(scheduledDelay).toBe(DEFAULT_BALANCE.matchDurationMs);
    for (const c of clients) {
      const initial = states.get(c)![0]!;
      expect('remainingMs' in initial ? initial.remainingMs : undefined).toBe(
        DEFAULT_BALANCE.matchDurationMs,
      );
    }
    const operator = clients.find((c) => latest(c).role === 'operator')!;
    const selection = operatorSelection(operator, 'SE');
    expect(latest(operator).view).toMatchObject({ trapDirections: ['SE'] });
    expect(canonical().operatorScans.get(selection.scanToken)?.issuedAt).toBe(
      6000,
    );
    const trapsBefore = structuredClone(canonical().traps);
    const target = canonical().traps.find((t) => t.x === 3 && t.y === 2)!;
    clock = 6000 + age;
    const ack = await request(operator, 'operator:disable', selection);
    if (age < 5000) {
      expect(ack).toEqual({ ok: true, requestId: counters.get(operator) });
      expect(canonical().operatorReadyAt).toBe(
        clock + DEFAULT_BALANCE.operatorDisableCooldownMs,
      );
      expect(
        canonical().traps.find((t) => t.id === target.id)?.disabledUntil,
      ).toBe(clock + DEFAULT_BALANCE.operatorDisableDurationMs);
    } else {
      expect(ack).toEqual({
        ok: false,
        requestId: counters.get(operator),
        code: 'ACTION_REJECTED',
      });
      expect(canonical().operatorReadyAt).toBe(0);
      expect(canonical().traps).toEqual(trapsBefore);
    }
    expect(canonical().operatorScans.has(selection.scanToken)).toBe(false);
  },
);

test.each(['removed', 'replaced', 'moved'])(
  'stale %s target has indistinguishable real ACK/cooldown and never retargets',
  async (change) => {
    const { thief, saboteur } = await setup(false, { rows: abilityRows });
    const operator = clients.find((c) => latest(c).role === 'operator')!;
    await approachTrap(thief);
    const selection = operatorSelection(operator);
    const target = canonical().traps.find((t) => t.x === 3 && t.y === 2)!;
    if (change === 'moved') {
      clock = 3000;
      await request(thief, 'thief:move', { direction: 'west' });
    } else {
      await request(saboteur, 'saboteur:remove-trap', { trapId: target.id });
      if (change === 'replaced')
        expect(
          (
            await request(saboteur, 'saboteur:place-trap', {
              position: { x: target.x, y: target.y },
            })
          ).ok,
        ).toBe(true);
    }
    const traps = structuredClone(canonical().traps);
    const counts = clients.map((c) => states.get(c)!.length);
    expect(await request(operator, 'operator:disable', selection)).toEqual({
      ok: true,
      requestId: counters.get(operator),
    });
    expect(canonical().operatorReadyAt).toBe(clock + 10000);
    expect(canonical().traps).toEqual(traps);
    expect(clients.map((c) => states.get(c)!.length)).toEqual(counts);
    expect((await request(operator, 'operator:disable', selection)).code).toBe(
      'COOLDOWN',
    );
  },
);

test('fixed-cadence empty scans stay bounded and clear on disconnect and shutdown', async () => {
  const { thief } = await setup(false, { rows: abilityRows });
  const match = canonical();
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  const first = operatorSelection(operator);
  const before = states.get(operator)!.length;
  for (let i = 1; i <= 60; i++) {
    clock = i * 100;
    for (const fn of ticks) fn();
    await barrier(); // Model a draining healthy client, not a synchronous burst.
  }
  await barrier();
  expect(states.get(operator)).toHaveLength(before + 60);
  expect(match.operatorScans.size).toBe(50);
  expect(match.operatorScans.has(first.scanToken)).toBe(false);
  expect(
    new Set(
      states
        .get(operator)!
        .map((s) => (s.view.kind === 'operator' ? s.view.scanToken : null)),
    ).size,
  ).toBe(before + 60);
  const closed = event(operator, 'room:closed');
  thief.disconnect();
  await closed;
  expect(match.operatorScans.size).toBe(0);
  expect(ticks.size).toBe(0);
  const oldCount = states.get(operator)!.length;
  await tick(7000);
  expect(states.get(operator)).toHaveLength(oldCount);
  await request(operator, 'room:create', { displayName: 'New membership' });
  expect((await request(operator, 'operator:disable', first)).code).toBe(
    'WRONG_PHASE',
  );
  await server.close();
  expect(match.operatorScans.size).toBe(0);
});

test.each(['leave', 'timeout', 'gift', 'shutdown', 'lockdown'])(
  'private cache is cleared on %s lifecycle boundary',
  async (boundary) => {
    let expire: (() => void) | undefined;
    const { host, thief } = await setup(
      false,
      { rows: abilityRows },
      (callback) => {
        expire = callback;
        return () => {};
      },
    );
    const match = canonical();
    expect(match.operatorScans.size).toBe(1);
    if (boundary === 'leave') await request(host, 'room:leave');
    else if (boundary === 'shutdown') await server.close();
    else if (boundary === 'lockdown') {
      await approachTrap(thief);
      await request(thief, 'thief:move', { direction: 'east' });
      // Previous move consumed its cooldown; retry at equality must trigger the trap.
      clock = 3000;
      const operator = clients.find((c) => latest(c).role === 'operator')!;
      const locked = event(operator, 'match:state');
      await request(thief, 'thief:move', { direction: 'east' });
      expect(((await locked) as MatchState).view).toEqual({ kind: 'locked' });
      expect(match.operatorScans.size).toBe(0);
      await tick(13000);
      expect(match.operatorScans.size).toBe(1);
      await server.close();
    } else if (boundary === 'timeout') {
      const done = event(thief, 'match:finished');
      clock = match.deadline;
      expire!();
      await done;
    } else {
      match.map.gift = { x: 2, y: 1 };
      const done = event(thief, 'match:finished');
      await request(thief, 'thief:move', { direction: 'east' });
      await done;
    }
    expect(match.operatorScans.size).toBe(0);
    expect(ticks.size).toBe(0);
  },
);

test('another live connection/match cannot use an Operator token, and reconnection inherits no identity/cache', async () => {
  const { thief } = await setup(false, { rows: abilityRows });
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  await approachTrap(thief);
  const stolen = operatorSelection(operator);
  const host = await connect();
  const joined = event<RoomJoined>(host, 'room:joined');
  await request(host, 'room:create', { displayName: 'Other room' });
  const room = await joined;
  const group = [host];
  for (let i = 0; i < 3; i++) {
    const c = await connect();
    const lobby = event(c, 'lobby:state');
    await request(c, 'room:join', {
      displayName: 'Other ' + i,
      roomCode: room.lobby.roomCode,
    });
    await lobby;
    group.push(c);
  }
  const started = group.map((c) => event(c, 'match:state'));
  await request(host, 'match:start');
  await Promise.all(started);
  const other = group.find((c) => latest(c).role === 'operator')!;
  expect((await request(other, 'operator:disable', stolen)).code).toBe(
    'ACTION_REJECTED',
  );
  expect(canonical().operatorReadyAt).toBe(0);
  const closed = event(thief, 'room:closed');
  operator.disconnect();
  await closed;
  const fresh = await connect();
  expect((await request(fresh, 'operator:disable', stolen)).code).toBe(
    'NOT_IN_ROOM',
  );
  expect(counters.get(fresh)).toBe(1);
});
test('real clients validate all abilities and project durations without extra notifications', async () => {
  let expire: (() => void) | undefined;
  const { thief, saboteur, view } = await setup(
    false,
    {
      rows: abilityRows,
      balance: { ...DEFAULT_BALANCE, initialTrapCount: 3, maxTraps: 3 },
    },
    (callback) => {
      expire = callback;
      return () => {};
    },
  );
  const operator = clients.find((c) => latest(c).role === 'operator')!;
  const navigator = clients.find((c) => latest(c).role === 'navigator')!;
  const outsider = await connect();
  await request(outsider, 'room:create', { displayName: 'Own' });
  for (const [name, payload] of [
    [
      'operator:disable',
      { direction: 'E', scanToken: '00000000-0000-4000-8000-000000000000' },
    ],
    ['saboteur:place-trap', { position: { x: 1, y: 1 } }],
    ['saboteur:lock-door', { doorId: 'door-3-1' }],
  ] as const) {
    expect((await request(outsider, name, payload)).code).toBe('WRONG_PHASE');
    expect((await request(navigator, name, payload)).code).toBe('FORBIDDEN');
    expect(
      (await request(saboteur, name, { ...payload, role: 'saboteur' })).code,
    ).toBe('INVALID_REQUEST');
  }
  expect(
    (
      await request(saboteur, 'saboteur:place-trap', {
        position: { x: 1.5, y: 2 },
      })
    ).code,
  ).toBe('INVALID_REQUEST');
  expect(
    (await request(saboteur, 'saboteur:lock-door', { doorId: '' })).code,
  ).toBe('INVALID_REQUEST');
  const scan = latest(operator).view;
  if (scan.kind !== 'operator') throw new Error('Wrong role');
  const selection = { direction: 'E', scanToken: scan.scanToken };
  const initialCounts = clients.map((c) => states.get(c)!.length);
  expect((await request(operator, 'operator:disable', selection)).code).toBe(
    'ACTION_REJECTED',
  ); // empty scan cannot select a target
  expect(
    (
      await request(saboteur, 'saboteur:place-trap', {
        position: { x: 2, y: 3 },
      })
    ).code,
  ).toBe('ACTION_REJECTED'); // full capacity
  expect(
    await request(saboteur, 'saboteur:lock-door', { doorId: 'door-3-1' }),
  ).toEqual({ ok: true, requestId: counters.get(saboteur) });
  expect(clients.map((c) => states.get(c)!.length)).toEqual(initialCounts);
  await tick(100);
  const sb = latest(saboteur);
  if (sb.view.kind !== 'saboteur') throw new Error('Wrong role');
  expect(sb.view.doors[0]!.locked).toBe(true);
  expect(latest(navigator).view).toEqual(
    view.kind === 'saboteur'
      ? { kind: 'navigator', map: view.map, gift: view.gift }
      : {},
  );
  await tick(5000);
  const opened = latest(saboteur);
  if (opened.view.kind !== 'saboteur') throw new Error('Wrong role');
  expect(opened.view.doors[0]!.locked).toBe(true);
  clock = 10000;
  expect((await request(thief, 'thief:move', { direction: 'south' })).ok).toBe(
    true,
  );
  clock = 11000;
  expect((await request(thief, 'thief:move', { direction: 'east' })).ok).toBe(
    true,
  );
  await tick(11000);
  const detection = latest(operator);
  if (detection.view.kind !== 'operator') throw new Error('Wrong role');
  expect(detection.view.trapDirections).toContain('E');
  expect(
    await request(operator, 'operator:disable', {
      direction: 'E',
      scanToken: detection.view.scanToken,
    }),
  ).toEqual({
    ok: true,
    requestId: counters.get(operator),
  });
  await tick(11100);
  const disabled = latest(saboteur);
  if (disabled.view.kind !== 'saboteur') throw new Error('Wrong role');
  expect(
    disabled.view.traps.find((t) => t.x === 3 && t.y === 2)
      ?.disabledRemainingMs,
  ).toBe(4900);
  clock = 12000;
  expect((await request(thief, 'thief:move', { direction: 'east' })).ok).toBe(
    true,
  );
  await tick(12000);
  expect(latest(thief).view.kind).toBe('thief');
  clock = 13000;
  await request(thief, 'thief:move', { direction: 'west' });
  clock = 16000;
  expect((await request(thief, 'thief:move', { direction: 'east' })).ok).toBe(
    true,
  );
  await barrier();
  expect(latest(operator).view).toEqual({ kind: 'locked' });
  expect((await request(operator, 'operator:disable', selection)).code).toBe(
    'LOCKDOWN',
  );
  expect(
    await request(saboteur, 'saboteur:place-trap', {
      position: { x: 1, y: 1 },
    }),
  ).toEqual({ ok: true, requestId: counters.get(saboteur) });
  expect(
    await request(saboteur, 'saboteur:lock-door', { doorId: 'door-3-1' }),
  ).toEqual({
    ok: false,
    requestId: counters.get(saboteur),
    code: 'ACTION_REJECTED',
  });
  await tick(16100);
  for (const c of [thief, operator, navigator])
    expect(latest(c).view).toEqual({ kind: 'locked' });
  const finished = clients
    .filter((c) => c !== outsider)
    .map((c) => event(c, 'match:finished'));
  clock = DEFAULT_BALANCE.matchDurationMs;
  expire!();
  for (const result of await Promise.all(finished))
    expect(result).toMatchObject({
      winner: 'saboteur',
      reason: 'time_expired',
    });
  expect(ticks.size).toBe(0);
});

test('automatic deadline fires without requests, cleans timers and ignores cancelled callbacks', async () => {
  const timers: { expire: () => void; delay: number; cancelled: boolean }[] =
    [];
  const { host, thief } = await setup(
    false,
    { balance: { ...DEFAULT_BALANCE, matchDurationMs: 51 } },
    (expire, delay) => {
      const timer = { expire, delay, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  );
  expect(timers[0]!.delay).toBe(51);
  const results = clients.map((c) => event(c, 'match:finished'));
  clock = 50;
  timers[0]!.expire();
  expect(timers[1]!.delay).toBe(1); // early delivery is re-armed against monotonic time
  clock = 51;
  timers[1]!.expire();
  for (const result of await Promise.all(results))
    expect(result).toMatchObject({
      winner: 'saboteur',
      reason: 'time_expired',
    });
  expect(timers[1]!.cancelled).toBe(true);
  expect(ticks.size).toBe(0);
  const count = states.get(thief)!.length;
  await tick(100);
  expect(states.get(thief)).toHaveLength(count);
  expect(
    (
      await request(thief, 'operator:disable', {
        direction: 'N',
        scanToken: '00000000-0000-4000-8000-000000000000',
      })
    ).code,
  ).toBe('WRONG_PHASE');
  await request(host, 'room:leave');
  timers[0]!.expire();
  timers[1]!.expire();
  await barrier();
  expect(states.get(thief)).toHaveLength(count);
});

test('deadline timer is cancelled on shutdown and cancellation; stale callback cannot end a new match', async () => {
  const timers: { expire: () => void; cancelled: boolean }[] = [];
  const { host } = await setup(false, {}, (expire) => {
    const timer = { expire, cancelled: false };
    timers.push(timer);
    return () => {
      timer.cancelled = true;
    };
  });
  await request(host, 'room:leave');
  expect(timers[0]!.cancelled).toBe(true);
  expect(ticks.size).toBe(0);
  const joined = event<RoomJoined>(host, 'room:joined');
  await request(host, 'room:create', { displayName: 'Again' });
  const room = await joined;
  for (const c of clients.slice(1)) {
    const lobby = event(c, 'lobby:state');
    await request(c, 'room:join', {
      displayName: 'Again',
      roomCode: room.lobby.roomCode,
    });
    await lobby;
  }
  clock = 100;
  const started = clients.map((c) => event(c, 'match:state'));
  await request(host, 'match:start');
  await Promise.all(started);
  const results: unknown[] = [];
  for (const c of clients) c.on('match:finished', (r) => results.push(r));
  clock = 100 + DEFAULT_BALANCE.matchDurationMs;
  timers[0]!.expire();
  await barrier();
  expect(results).toEqual([]);
  expect(ticks.size).toBe(1);
  await server.close();
  expect(timers[1]!.cancelled).toBe(true);
  expect(ticks.size).toBe(0);
});
test('actual default deadline scheduler registers the match duration and finishes idle clients', async () => {
  const spy = vi.spyOn(globalThis, 'setTimeout');
  await setup();
  const call = spy.mock.calls.find(
    (args) => args[1] === DEFAULT_BALANCE.matchDurationMs,
  );
  expect(call).toBeDefined();
  const finished = clients.map((c) => event(c, 'match:finished'));
  clock = DEFAULT_BALANCE.matchDurationMs;
  (call![0] as () => void)();
  for (const result of await Promise.all(finished))
    expect(result).toMatchObject({
      winner: 'saboteur',
      reason: 'time_expired',
    });
  expect(ticks.size).toBe(0);
});

test.each(['lockdown', 'terminal'])(
  'backpressure disconnect during %s emission preserves lifecycle and survivors',
  async (boundary) => {
    const { thief } = await setup(false, { rows: abilityRows });
    const match = canonical();
    const slowClient = clients.find((c) => latest(c).role === 'navigator')!;
    const slow = server.io.sockets.sockets.get(slowClient.id!)!;
    if (boundary === 'lockdown') await approachTrap(thief);
    slow.conn.transport.writable = false;
    for (let i = 0; i < 63; i++)
      slow.emit('lobby:state', {
        roomCode: 'TEST22',
        hostId: 'fixture',
        players: [],
      });
    const disconnected = event(slowClient, 'disconnect');
    const transcripts: string[] = [];
    thief.on('room:closed', () => transcripts.push('closed'));
    thief.on('match:state', () => transcripts.push('state'));
    thief.on('match:finished', () => transcripts.push('finish'));
    if (boundary === 'terminal') clock = match.deadline;
    else clock = 3000;
    const ack = await request(thief, 'thief:move', { direction: 'east' });
    expect(ack).toMatchObject(
      boundary === 'terminal'
        ? { ok: false, code: 'WRONG_PHASE' }
        : { ok: true },
    );
    await disconnected;
    for (const client of clients.filter((c) => c.connected))
      expect(
        (await request(client, 'room:create', { unexpected: true })).code,
      ).toBe('INVALID_REQUEST');
    expect(slow.connected).toBe(false);
    expect(ticks.size).toBe(0);
    expect(match.operatorScans.size).toBe(0);
    if (boundary === 'lockdown') {
      expect(transcripts).toEqual(['closed']);
      expect(
        (await request(thief, 'thief:move', { direction: 'east' })).code,
      ).toBe('NOT_IN_ROOM');
    } else {
      expect(transcripts).toEqual(['finish']);
      expect(match.result?.reason).toBe('time_expired');
      expect(
        (await request(thief, 'thief:move', { direction: 'east' })).code,
      ).toBe('WRONG_PHASE');
    }
    expect(thief.connected).toBe(true);
  },
);
