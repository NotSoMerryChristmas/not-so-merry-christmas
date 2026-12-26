import * as crypto from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { FOUR_PLAYER_RULES } from '@nsmc/shared';
import {
  initializeMatch,
  projectState,
  moveThief,
  finishMatch,
} from './match.js';
import { useAbility, type Ability } from './abilities.js';
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return { ...actual, randomUUID: vi.fn(actual.randomUUID) };
});

afterEach(() => vi.mocked(crypto.randomUUID).mockReset());
function fixture() {
  const match = initializeMatch(['t', 'n', 'o', 's'], 0, { pick: () => 0 });
  match.roles = new Map([
    ['t', 'thief'],
    ['n', 'navigator'],
    ['o', 'operator'],
    ['s', 'saboteur'],
  ]);
  match.thief = { x: 5, y: 5 };
  match.traps = [{ id: 'target', x: 6, y: 5 }];
  for (let y = 3; y <= 8; y++)
    for (let x = 3; x <= 8; x++) match.map.tiles[y]![x] = 'floor';
  return match;
}
function scan(match: ReturnType<typeof fixture>, time = 0) {
  const state = projectState(match, 'o', time);
  if (state.view.kind !== 'operator') throw new Error('Wrong role');
  return state.view;
}
const selected = (scanToken: string): Ability => ({
  kind: 'disable',
  direction: 'E',
  scanToken,
});

test.each([
  ['N', 0, -1],
  ['NE', 1, -1],
  ['E', 1, 0],
  ['SE', 1, 1],
  ['S', 0, 1],
  ['SW', -1, 1],
  ['W', -1, 0],
  ['NW', -1, -1],
] as const)(
  'selection %s disables exactly its original trap',
  (direction, dx, dy) => {
    const match = fixture();
    match.traps = Array.from({ length: 3 }, (_, y) =>
      Array.from({ length: 3 }, (_, x) => ({
        id: `${x},${y}`,
        x: 4 + x,
        y: 4 + y,
      })),
    ).flat();
    const view = scan(match);
    expect(view.trapDirections).toEqual([
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SW',
      'W',
      'NW',
    ]);
    expect(
      useAbility(
        match,
        'o',
        { kind: 'disable', direction, scanToken: view.scanToken },
        0,
      ),
    ).toEqual({});
    expect(
      match.traps
        .filter((t) => t.disabledUntil === 5000)
        .map((t) => ({ x: t.x, y: t.y })),
    ).toEqual([{ x: 5 + dx, y: 5 + dy }]);
  },
);

test.each([4999, 5000])('selection TTL boundary at %i ms', (time) => {
  const match = fixture();
  const view = scan(match);
  expect(useAbility(match, 'o', selected(view.scanToken), time)).toEqual(
    time === 4999 ? {} : { error: 'ACTION_REJECTED' },
  );
  expect(match.operatorReadyAt).toBe(time === 4999 ? time + 10000 : 0);
  expect(match.traps[0]!.disabledUntil).toBe(
    time === 4999 ? time + 5000 : undefined,
  );
  expect(match.operatorScans.size).toBe(0);
});

test('cache bounds age and count, evicts oldest equal-time issuance, and emits opaque empty scans', () => {
  const match = fixture();
  match.traps = [];
  const tokens = Array.from({ length: 60 }, () => scan(match).scanToken);
  expect(new Set(tokens).size).toBe(60);
  expect(match.operatorScans.size).toBe(51);
  expect([...match.operatorScans.keys()]).toEqual(tokens.slice(-51));
  for (const token of tokens)
    expect(token).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  const fresh = scan(match, 5000);
  expect(fresh.trapDirections).toEqual([]);
  expect([...match.operatorScans.keys()]).toEqual([fresh.scanToken]);
});

test('selects deterministic nearest target per direction without exposing tie breaks', () => {
  const match = fixture();
  match.balance = { ...match.balance, operatorRangeTiles: 4 };
  match.traps = [
    { id: 'far', x: 8, y: 5 },
    { id: 'near', x: 6, y: 5 },
    { id: 'diagonal', x: 7, y: 3 },
    { id: 'manhattan', x: 6, y: 3 },
    { id: 'tie-y', x: 7, y: 4 },
    { id: 'disabled', x: 5, y: 4, disabledUntil: 100 },
    { id: 'center', x: 5, y: 5 },
  ];
  const view = scan(match);
  expect(view.trapDirections).toEqual(['NE', 'E']);
  expect([
    ...match.operatorScans.get(view.scanToken)!.targets.entries(),
  ]).toEqual([
    ['E', 'near'],
    ['NE', 'manhattan'],
  ]);
  expect(Object.keys(view).sort()).toEqual([
    'abilityCooldownMs',
    'kind',
    'lockedDoorDirections',
    'scanToken',
    'trapDirections',
  ]);
  useAbility(match, 'o', selected(view.scanToken), 0);
  expect(
    match.traps.filter((t) => t.disabledUntil === 5000).map((t) => t.id),
  ).toEqual(['near']);
});

test.each([
  'removed',
  'replacement',
  'disabled',
  'moved-near',
  'moved-far',
  'target-direction',
])(
  'valid stale %s selection has identical no-effect success and cooldown',
  (change) => {
    const match = fixture();
    const view = scan(match);
    if (change === 'removed') match.traps = [];
    if (change === 'replacement')
      match.traps = [{ id: 'replacement', x: 6, y: 5 }];
    if (change === 'disabled') match.traps[0]!.disabledUntil = 20000;
    if (change === 'moved-near') match.thief = { x: 5, y: 6 };
    if (change === 'moved-far') match.thief = { x: 10, y: 10 };
    if (change === 'target-direction') match.traps[0]!.x = 4;
    const before = structuredClone(match.traps);
    expect(useAbility(match, 'o', selected(view.scanToken), 100)).toEqual({});
    expect(match.traps).toEqual(before);
    expect(match.operatorReadyAt).toBe(10100);
    expect(match.operatorScans.has(view.scanToken)).toBe(false);
  },
);

test('unknown, foreign-owner, absent-direction and consumed scans do not mutate gameplay or consume cooldown', () => {
  const match = fixture();
  const view = scan(match);
  const other = fixture();
  const foreign = scan(other);
  const before = structuredClone(match.traps);
  for (const token of ['unknown', foreign.scanToken])
    expect(useAbility(match, 'o', selected(token), 0)).toEqual({
      error: 'ACTION_REJECTED',
    });
  expect(
    useAbility(
      match,
      'o',
      { ...selected(view.scanToken), direction: 'N' } as Ability,
      0,
    ),
  ).toEqual({ error: 'ACTION_REJECTED' });
  const entry = match.operatorScans.get(view.scanToken)!;
  entry.playerId = 'other-connection';
  expect(useAbility(match, 'o', selected(view.scanToken), 0)).toEqual({
    error: 'ACTION_REJECTED',
  });
  expect(match.operatorReadyAt).toBe(0);
  expect(match.traps).toEqual(before);
  entry.playerId = 'o';
  expect(useAbility(match, 'o', selected(view.scanToken), 0)).toEqual({});
  // A short test-only cooldown exposes consumed-token rejection before TTL expiry.
  match.operatorReadyAt = 0;
  expect(useAbility(match, 'o', selected(view.scanToken), 1)).toEqual({
    error: 'ACTION_REJECTED',
  });
  expect(match.operatorReadyAt).toBe(0);
});

test('cooldown and disable duration equality allow a fresh selection, not an old replay', () => {
  const match = fixture();
  const first = scan(match);
  useAbility(match, 'o', selected(first.scanToken), 0);
  expect(scan(match, 4999).trapDirections).toEqual([]);
  expect(scan(match, 5000).trapDirections).toEqual(['E']);
  const fresh = scan(match, 9999);
  expect(useAbility(match, 'o', selected(fresh.scanToken), 9999)).toEqual({
    error: 'COOLDOWN',
  });
  expect(useAbility(match, 'o', selected(fresh.scanToken), 10000)).toEqual({});
  expect(match.traps[0]!.disabledUntil).toBe(15000);
});

test('lockdown clears every scan, recovery issues fresh tokens, and terminal completion is idempotent', () => {
  const match = fixture();
  const before = scan(match);
  expect(moveThief(match, 't', 'east', 0)).toEqual({ lockdown: true });
  expect(match.operatorScans.size).toBe(0);
  expect(projectState(match, 'o', 9999).view).toEqual({ kind: 'locked' });
  expect(match.operatorScans.size).toBe(0);
  const recovered = scan(match, 10000);
  expect(recovered.scanToken).not.toBe(before.scanToken);
  expect(match.operatorScans.size).toBe(1);
  expect(finishMatch(match, 'time_expired')).toBeDefined();
  expect(match.operatorScans.size).toBe(0);
  expect(finishMatch(match, 'gift_reached')).toBeUndefined();
  expect(() => projectState(match, 'o', 10000)).toThrow('Finished match');
});

test('paired hidden states preserve complete Operator payloads under coupled nonce randomness', () => {
  const match = fixture();
  const changed = structuredClone(match);
  changed.traps = [
    { id: 'other-secret-id', x: 6, y: 5 },
    { id: 'far-secret', x: 15, y: 15 },
  ];
  changed.lockedDoors.set('secret', 'fixture-lock');
  changed.trapPlacementReadyAt = 123;
  const nonce = vi
    .mocked(crypto.randomUUID)
    .mockClear()
    .mockReturnValue('00000000-0000-4000-8000-000000000001');
  const left = projectState(match, 'o', 100),
    right = projectState(changed, 'o', 100);
  expect(left).toEqual(right);
  expect(nonce).toHaveBeenCalledTimes(2);
  nonce.mockReset();
  // Positive control distinguishes an authorized scanner change, not just a new nonce.
  changed.traps = [];
  expect(scan(changed, 200).trapDirections).not.toEqual(
    scan(match, 200).trapDirections,
  );
});

test.each(['active', 'disabled', 'occupied'])(
  'removes %s installed trap without cooldown refund or capacity ambiguity',
  (state) => {
    const match = fixture();
    if (state === 'disabled' || state === 'occupied')
      match.traps[0]!.disabledUntil = 20000;
    if (state === 'occupied') match.thief = { x: 6, y: 5 };
    match.trapPlacementReadyAt = 9000;
    match.lockdownUntil = 10000;
    expect(
      useAbility(match, 's', { kind: 'remove-trap', trapId: 'target' }, 100),
    ).toEqual({});
    expect(match.traps).toEqual([]);
    expect(match.trapPlacementReadyAt).toBe(9000);
    expect(
      useAbility(match, 's', { kind: 'remove-trap', trapId: 'target' }, 101),
    ).toEqual({ error: 'ACTION_REJECTED' });
    expect(
      useAbility(
        match,
        's',
        { kind: 'place-trap', position: { x: 7, y: 7 } },
        101,
      ),
    ).toEqual({ error: 'COOLDOWN' });
    const stateView = projectState(match, 's', 101).view;
    if (stateView.kind !== 'saboteur') throw new Error('Wrong role');
    expect(stateView.maxTraps).toBe(15);
    expect(stateView.traps).toHaveLength(0);
    expect(stateView.trapPlacementCooldownMs).toBe(8899);
  },
);

test('actual initial traps are removable and replacement creates a fresh active ID at cooldown equality', () => {
  const match = initializeMatch(['t', 'n', 'o', 's'], 0, { pick: () => 0 });
  expect(match.traps).toHaveLength(10);
  const saboteur = [...match.roles].find(([, role]) => role === 'saboteur')![0];
  const trap = { ...match.traps[0]! };
  match.traps[0]!.disabledUntil = 50000;
  match.trapPlacementReadyAt = 1000;
  expect(
    useAbility(match, saboteur, { kind: 'remove-trap', trapId: trap.id }, 0),
  ).toEqual({});
  expect(match.traps).toHaveLength(9);
  expect(
    useAbility(match, saboteur, { kind: 'place-trap', position: trap }, 999),
  ).toEqual({ error: 'COOLDOWN' });
  expect(
    useAbility(match, saboteur, { kind: 'place-trap', position: trap }, 1000),
  ).toEqual({});
  const replacement = match.traps.find(
    (t) => t.x === trap.x && t.y === trap.y,
  )!;
  expect(replacement.id).not.toBe(trap.id);
  expect(replacement.disabledUntil).toBeUndefined();
  expect(match.trapPlacementReadyAt).toBe(11000);
});

test('Saboteur capacity projection uses effective configuration instead of a client default', () => {
  const match = fixture();
  match.balance = { ...match.balance, maxTraps: 7 };
  expect(projectState(match, 's', 0).view).toMatchObject({
    kind: 'saboteur',
    maxTraps: 7,
  });
});

test('removal rejection preserves canonical state and roles/deadline precede target lookup', () => {
  const match = fixture();
  for (const [id, target, error] of [
    ['t', 'target', 'FORBIDDEN'],
    ['s', 'unknown', 'ACTION_REJECTED'],
  ] as const) {
    const before = structuredClone(match);
    expect(
      useAbility(match, id, { kind: 'remove-trap', trapId: target }, 0),
    ).toEqual({ error });
    expect(match).toEqual(before);
  }
  scan(match);
  match.deadline = 100;
  expect(
    useAbility(match, 't', { kind: 'remove-trap', trapId: 'target' }, 100)
      .result?.reason,
  ).toBe('time_expired');
  expect(match.operatorScans.size).toBe(0);
  expect(match.traps).toHaveLength(1);
  expect(FOUR_PLAYER_RULES.lockdownDurationMs).toBe(10000);
});

test('fifteen installed traps include disabled traps; removal frees one slot without refunding a running placement cooldown', () => {
  const match = fixture();
  match.map.gift = { x: 8, y: 8 };
  match.traps[0]!.disabledUntil = 200000;
  const positions = [
    ...Array.from({ length: 5 }, (_, i) => ({ x: 3 + i, y: 3 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: 3 + i, y: 4 })),
    // Keep the southbound x=5 escape and the y=8 route to gift open.
    { x: 3, y: 7 },
    { x: 4, y: 7 },
    { x: 6, y: 7 },
    { x: 7, y: 7 },
    { x: 8, y: 3 },
  ];
  positions.forEach((position, index) =>
    expect(
      useAbility(match, 's', { kind: 'place-trap', position }, index * 10000),
    ).toEqual({}),
  );
  expect(match.traps).toHaveLength(15);
  expect(
    useAbility(
      match,
      's',
      { kind: 'remove-trap', trapId: match.traps[1]!.id },
      135000,
    ),
  ).toEqual({});
  expect(match.traps).toHaveLength(14);
  expect(match.trapPlacementReadyAt).toBe(140000);
  expect(
    useAbility(
      match,
      's',
      { kind: 'place-trap', position: { x: 3, y: 3 } },
      135000,
    ),
  ).toEqual({ error: 'COOLDOWN' });
  expect(
    useAbility(
      match,
      's',
      { kind: 'place-trap', position: { x: 3, y: 3 } },
      140000,
    ),
  ).toEqual({});
  expect(match.traps).toHaveLength(15);
  const before = structuredClone(match);
  expect(
    useAbility(
      match,
      's',
      { kind: 'place-trap', position: { x: 7, y: 4 } },
      150000,
    ),
  ).toEqual({ error: 'ACTION_REJECTED' });
  expect(match).toEqual(before);
});
