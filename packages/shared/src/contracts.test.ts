import { describe, expect, expectTypeOf, test } from 'vitest';
import {
  DEFAULT_BALANCE,
  FOUR_PLAYER_RULES,
  type ActionAck,
  type OperatorDisableRequest,
  type RemoveTrapRequest,
  type PhaserCallbacks,
  type Acknowledge,
  type ActiveMatchState,
  type ClientToServerEvents,
  type LockedMatchState,
  type LocalCell,
  type MapDto,
  type MatchFinished,
  type MatchState,
  type MoveRequest,
  type NavigatorView,
  type OperatorView,
  type PhaserAdapter,
  type RenderView,
  type Role,
  type ServerToClientEvents,
  type SaboteurView,
  type ThiefView,
} from './index.js';

type ActiveFor<R extends Role> = Extract<ActiveMatchState, { role: R }>;
type ActiveKeys = 'matchId' | 'phase' | 'remainingMs' | 'role' | 'view';
type Envelope<R extends Role> = {
  readonly matchId: string;
  readonly phase: 'playing';
  readonly remainingMs: number;
  readonly role: R;
};

describe('every active role envelope', () => {
  test('thief has only its exact envelope and thief view', () => {
    expectTypeOf<keyof ActiveFor<'thief'>>().toEqualTypeOf<ActiveKeys>();
    expectTypeOf<Omit<ActiveFor<'thief'>, 'view'>>().toEqualTypeOf<
      Envelope<'thief'>
    >();
    expectTypeOf<ActiveFor<'thief'>['view']>().toEqualTypeOf<ThiefView>();
    expectTypeOf<
      Omit<ActiveFor<'thief'>, 'view'> & { view: NavigatorView }
    >().not.toExtend<ActiveMatchState>();
  });
  test('navigator has only its exact envelope and navigator view', () => {
    expectTypeOf<keyof ActiveFor<'navigator'>>().toEqualTypeOf<ActiveKeys>();
    expectTypeOf<Omit<ActiveFor<'navigator'>, 'view'>>().toEqualTypeOf<
      Envelope<'navigator'>
    >();
    expectTypeOf<
      ActiveFor<'navigator'>['view']
    >().toEqualTypeOf<NavigatorView>();
    expectTypeOf<
      Omit<ActiveFor<'navigator'>, 'view'> & { view: ThiefView }
    >().not.toExtend<ActiveMatchState>();
  });
  test('operator has only its exact envelope and operator view', () => {
    expectTypeOf<keyof ActiveFor<'operator'>>().toEqualTypeOf<ActiveKeys>();
    expectTypeOf<Omit<ActiveFor<'operator'>, 'view'>>().toEqualTypeOf<
      Envelope<'operator'>
    >();
    expectTypeOf<ActiveFor<'operator'>['view']>().toEqualTypeOf<OperatorView>();
    expectTypeOf<
      Omit<ActiveFor<'operator'>, 'view'> & { view: SaboteurView }
    >().not.toExtend<ActiveMatchState>();
  });
  test('saboteur has only its exact envelope and saboteur view', () => {
    expectTypeOf<keyof ActiveFor<'saboteur'>>().toEqualTypeOf<ActiveKeys>();
    expectTypeOf<Omit<ActiveFor<'saboteur'>, 'view'>>().toEqualTypeOf<
      Envelope<'saboteur'>
    >();
    expectTypeOf<ActiveFor<'saboteur'>['view']>().toEqualTypeOf<SaboteurView>();
    expectTypeOf<keyof SaboteurView>().toEqualTypeOf<
      | 'kind'
      | 'map'
      | 'gift'
      | 'thiefPosition'
      | 'traps'
      | 'doors'
      | 'trapPlacementCooldownMs'
      | 'doorLockCooldownMs'
      | 'maxTraps'
    >();
    expectTypeOf<
      Omit<ActiveFor<'saboteur'>, 'view'> & { view: OperatorView }
    >().not.toExtend<ActiveMatchState>();
  });
});

describe('public defaults', () => {
  test('keeps the confirmed lockdown and corrected door timing', () => {
    expect(FOUR_PLAYER_RULES.capacity).toBe(4);
    expect(FOUR_PLAYER_RULES.lockdownDurationMs).toBe(10_000);
    expect(DEFAULT_BALANCE.doorRelockProtectionMs).toBe(5_000);
    expect(DEFAULT_BALANCE.doorLockCooldownMs).toBe(15_000);
    expect(DEFAULT_BALANCE.doorLockCooldownMs).toBeGreaterThan(
      DEFAULT_BALANCE.doorRelockProtectionMs,
    );
  });

  test('provides immutable finite positive settings and a valid trap budget', () => {
    expect(Object.isFrozen(DEFAULT_BALANCE)).toBe(true);
    for (const value of Object.values(DEFAULT_BALANCE)) {
      expect(Number.isSafeInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    expect(DEFAULT_BALANCE.initialTrapCount).toBeLessThanOrEqual(
      DEFAULT_BALANCE.maxTraps,
    );
  });
});

describe('compile-time wire boundaries', () => {
  test('correlates each role with its view and keeps locked state separate', () => {
    expectTypeOf<
      Extract<MatchState, { role: 'saboteur' }>['view']['kind']
    >().toEqualTypeOf<'saboteur'>();
    expectTypeOf<keyof LockedMatchState>().toEqualTypeOf<
      'matchId' | 'phase' | 'role' | 'view'
    >();
    expectTypeOf<keyof LockedMatchState['view']>().toEqualTypeOf<'kind'>();
    expectTypeOf<keyof ThiefView>().toEqualTypeOf<
      'kind' | 'cells' | 'moveCooldownMs'
    >();
    expectTypeOf<keyof NavigatorView>().toEqualTypeOf<
      'kind' | 'map' | 'gift'
    >();
    expectTypeOf<keyof OperatorView>().toEqualTypeOf<
      | 'kind'
      | 'lockedDoorDirections'
      | 'trapDirections'
      | 'abilityCooldownMs'
      | 'scanToken'
    >();
    expectTypeOf<LockedMatchState['role']>().toEqualTypeOf<
      'thief' | 'navigator' | 'operator'
    >();
  });

  test('does not accept client-owned positions or contradictory outcomes', () => {
    const valid: MoveRequest = { requestId: 1, direction: 'north' };
    expect(valid.direction).toBe('north');
    expectTypeOf<keyof MoveRequest>().toEqualTypeOf<
      'requestId' | 'direction'
    >();
    expectTypeOf<
      Extract<MatchFinished, { winner: 'heist' }>['reason']
    >().toEqualTypeOf<'gift_reached'>();
    expectTypeOf<
      Extract<MatchFinished, { winner: 'saboteur' }>['reason']
    >().toEqualTypeOf<'time_expired'>();
    expectTypeOf<Extract<ActionAck, { ok: true }>>().toEqualTypeOf<{
      readonly ok: true;
      readonly requestId: number;
    }>();
    expectTypeOf<keyof Extract<ActionAck, { ok: false }>>().toEqualTypeOf<
      'ok' | 'requestId' | 'code'
    >();
  });

  test('defines only four-player roles and the exact transport event surface', () => {
    expectTypeOf<Role>().toEqualTypeOf<
      'thief' | 'navigator' | 'operator' | 'saboteur'
    >();
    expectTypeOf<keyof ClientToServerEvents>().toEqualTypeOf<
      | 'room:create'
      | 'room:join'
      | 'room:leave'
      | 'match:start'
      | 'thief:move'
      | 'operator:disable'
      | 'operator:unlock-door'
      | 'saboteur:place-trap'
      | 'saboteur:remove-trap'
      | 'saboteur:lock-door'
    >();
    expectTypeOf<keyof ServerToClientEvents>().toEqualTypeOf<
      | 'room:joined'
      | 'lobby:state'
      | 'match:state'
      | 'match:finished'
      | 'room:closed'
    >();
    expectTypeOf<
      Parameters<PhaserAdapter['setView']>[0]
    >().toEqualTypeOf<RenderView | null>();
  });

  test('binds event requests and callbacks without authoritative state fields', () => {
    expectTypeOf<
      Parameters<ClientToServerEvents['thief:move']>
    >().toEqualTypeOf<[request: MoveRequest, ack: Acknowledge]>();
    expectTypeOf<
      Parameters<ClientToServerEvents['operator:disable']>
    >().toEqualTypeOf<[request: OperatorDisableRequest, ack: Acknowledge]>();
    expectTypeOf<
      Parameters<ServerToClientEvents['match:state']>
    >().toEqualTypeOf<[payload: MatchState]>();
    expectTypeOf<keyof LocalCell>().toEqualTypeOf<
      'dx' | 'dy' | 'terrain' | 'decor'
    >();
    expectTypeOf<{
      requestId: number;
      direction: 'diagonal';
    }>().not.toExtend<MoveRequest>();
    expectTypeOf<{
      matchId: string;
      winner: 'heist';
      reason: 'time_expired';
    }>().not.toExtend<MatchFinished>();
  });
});

test('represents a static authorized map without private runtime fields', () => {
  // Synthetic DTO fixture, not the gameplay map or a server projector.
  const map: MapDto = {
    width: 2,
    height: 2,
    tiles: [
      ['wall', 'wall'],
      ['floor', 'door'],
    ],
    doors: [{ id: 'fixture-door', x: 1, y: 1 }],
  };
  expectTypeOf<keyof MapDto>().toEqualTypeOf<
    'width' | 'height' | 'tiles' | 'doors' | 'decorations'
  >();
  const encoded = JSON.parse(JSON.stringify(map)) as MapDto;
  expect(encoded.tiles[1]?.[1]).toBe('door');
  expect(encoded.doors[0]).toEqual({ id: 'fixture-door', x: 1, y: 1 });
});

test('migration has exact request and local adapter boundaries', () => {
  expect(DEFAULT_BALANCE.initialTrapCount).toBe(10);
  expect(DEFAULT_BALANCE.minSpawnDistanceMoves).toBe(35);
  expect(DEFAULT_BALANCE.maxTraps).toBe(15);
  expect(FOUR_PLAYER_RULES.operatorScanTtlMs).toBe(5000);
  expect(FOUR_PLAYER_RULES.operatorScanCacheLimit).toBe(51);
  expectTypeOf<keyof OperatorDisableRequest>().toEqualTypeOf<
    'requestId' | 'direction' | 'scanToken'
  >();
  expectTypeOf<keyof RemoveTrapRequest>().toEqualTypeOf<
    'requestId' | 'trapId'
  >();
  expectTypeOf<
    Parameters<ClientToServerEvents['saboteur:remove-trap']>
  >().toEqualTypeOf<[request: RemoveTrapRequest, ack: Acknowledge]>();
  expectTypeOf<Parameters<PhaserCallbacks['onRemoveTrap']>>().toEqualTypeOf<
    [trapId: string]
  >();
  expectTypeOf<keyof PhaserAdapter>().toEqualTypeOf<
    | 'setView'
    | 'destroy'
    | 'setNavigatorTool'
    | 'clearNavigatorGuess'
    | 'clearNavigatorPath'
  >();
  expectTypeOf<Parameters<PhaserAdapter['setNavigatorTool']>>().toEqualTypeOf<
    [tool: 'guess' | 'path' | null]
  >();
  expectTypeOf<
    Parameters<PhaserAdapter['clearNavigatorGuess']>
  >().toEqualTypeOf<[]>();
  expectTypeOf<Parameters<PhaserAdapter['clearNavigatorPath']>>().toEqualTypeOf<
    []
  >();
  expectTypeOf<{ requestId: number }>().not.toExtend<OperatorDisableRequest>();
  expectTypeOf<{
    requestId: number;
    direction: 'north';
    scanToken: string;
  }>().not.toExtend<OperatorDisableRequest>();
});
