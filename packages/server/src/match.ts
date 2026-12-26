import { randomInt, randomUUID } from 'node:crypto';
import {
  DEFAULT_BALANCE,
  type GameplayBalance,
  type Position,
  type Role,
  type Tile,
  type MapDto,
  type ActiveMatchState,
  type LocalCell,
  FOUR_PLAYER_RULES,
  type MatchState,
  type MatchFinished,
  type Direction,
  type ErrorCode,
} from '@nsmc/shared';
import { wallDecorations } from './decor.js';
import { MAZE_ROWS } from './maze.js';
import { issueScan, type OperatorScan } from './operator-scans.js';

const key = ({ x, y }: Position) => `${x},${y}`;
const steps = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
export interface PrivateMap {
  tiles: Tile[][];
  doors: { id: string; x: number; y: number }[];
  gift: Position;
}
export interface CanonicalMatch {
  operatorScans: Map<string, OperatorScan>;
  id: string;
  startedAt: number;
  deadline: number;
  balance: GameplayBalance;
  map: PrivateMap;
  thief: Position;
  traps: { id: string; x: number; y: number; disabledUntil?: number }[];
  roles: Map<string, Role>;
  moveReadyAt: number;
  lockdownUntil: number;
  operatorReadyAt: number;
  trapPlacementReadyAt: number;
  doorLockReadyAt: number;
  lockedDoors: Map<string, string>;
  doorUnlockProtectedUntil: Map<string, number>;
  result?: MatchFinished;
}
export interface MatchOptions {
  rows?: readonly string[];
  balance?: GameplayBalance;
  pick?: (length: number) => number;
}

export function parseMap(rows: readonly string[]): PrivateMap {
  if (!Array.isArray(rows) || rows.length !== 21)
    throw new Error('Invalid map');
  // Array iteration methods skip holes; validate every required own index first.
  for (let y = 0; y < 21; y++) {
    const row = rows[y];
    if (
      !Object.hasOwn(rows, y) ||
      typeof row !== 'string' ||
      row.length !== 21 ||
      /[^#.DG]/u.test(row)
    )
      throw new Error('Invalid map');
  }
  const doors: PrivateMap['doors'] = [];
  const gifts: Position[] = [];
  const tiles = rows.map((row, y) =>
    [...row].map((cell, x): Tile => {
      if ((x === 0 || y === 0 || x === 20 || y === 20) && cell !== '#')
        throw new Error('Open border');
      if (cell === 'G') gifts.push({ x, y });
      if (cell === 'D') {
        doors.push({ id: `door-${x}-${y}`, x, y });
        return 'door';
      }
      return cell === '#' ? 'wall' : 'floor';
    }),
  );
  if (gifts.length !== 1) throw new Error('Invalid gift');
  const map = { tiles, doors, gift: gifts[0]! };
  const reachable = reachablePaths(map, map.gift);
  if (tiles.flat().filter((t) => t !== 'wall').length !== reachable.size)
    throw new Error('Disconnected map');
  return map;
}
// BFS iteration order makes equal-length paths deterministic (N,E,S,W).
export function reachablePaths(
  map: PrivateMap,
  from: Position,
  blocked = new Set<string>(),
): Map<string, Position[]> {
  const paths = new Map<string, Position[]>();
  if (blocked.has(key(from))) return paths;
  paths.set(key(from), [from]);
  const queue = [from];
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index]!;
    for (const [dx, dy] of steps) {
      const next = { x: point.x + dx, y: point.y + dy };
      const id = key(next);
      const tile = map.tiles[next.y]?.[next.x];
      if (!tile || tile === 'wall' || blocked.has(id) || paths.has(id))
        continue;
      paths.set(id, [...paths.get(key(point))!, next]);
      queue.push(next);
    }
  }
  return paths;
}
export function initializeMatch(
  playerIds: readonly string[],
  now: number,
  options: MatchOptions = {},
): CanonicalMatch {
  const balance = { ...DEFAULT_BALANCE, ...options.balance };
  if (
    Object.values(balance).some(
      (value) => !Number.isSafeInteger(value) || value <= 0,
    ) ||
    balance.initialTrapCount > balance.maxTraps ||
    playerIds.length !== 4 ||
    new Set(playerIds).size !== 4
  )
    throw new Error('Invalid configuration');
  const map = parseMap(options.rows ?? MAZE_ROWS);
  const pick = (length: number) => {
    const result = (options.pick ?? randomInt)(length);
    if (!Number.isInteger(result) || result < 0 || result >= length)
      throw new Error('Invalid random selection');
    return result;
  };
  const floors: Position[] = [];
  map.tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      if (tile === 'floor' && key({ x, y }) !== key(map.gift))
        floors.push({ x, y });
    }),
  );
  // Static BFS counts cardinal edges, with doors open and no dynamic obstacles.
  // This private distance filter never enters role projections.
  const giftPaths = reachablePaths(map, map.gift);
  const candidates = floors.flatMap((spawn) => {
    const distance = (giftPaths.get(key(spawn))?.length ?? 0) - 1;
    if (distance < balance.minSpawnDistanceMoves) return [];
    const path = reachablePaths(map, spawn).get(key(map.gift));
    if (!path) return [];
    const reserved = new Set(path.map(key));
    const pool = floors.filter(
      (point) =>
        !reserved.has(key(point)) &&
        Math.max(Math.abs(point.x - spawn.x), Math.abs(point.y - spawn.y)) > 1,
    );
    return pool.length >= balance.initialTrapCount ? [{ spawn, pool }] : [];
  });
  if (!candidates.length) throw new Error('No valid spawn');
  const { spawn, pool } = candidates[pick(candidates.length)]!;
  const traps = [];
  for (let i = 0; i < balance.initialTrapCount; i++)
    traps.push({ ...pool.splice(pick(pool.length), 1)[0]!, id: randomUUID() });
  if (!reachablePaths(map, spawn, new Set(traps.map(key))).has(key(map.gift)))
    throw new Error('Unsafe route');
  const roles: Role[] = ['thief', 'navigator', 'operator', 'saboteur'];
  for (let i = roles.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [roles[i], roles[j]] = [roles[j]!, roles[i]!];
  }
  return {
    operatorScans: new Map(),
    id: randomUUID(),
    startedAt: now,
    deadline: now + balance.matchDurationMs,
    balance,
    map,
    thief: { ...spawn },
    traps,
    roles: new Map(playerIds.map((id, i) => [id, roles[i]!])),
    moveReadyAt: 0,
    lockdownUntil: 0,
    operatorReadyAt: 0,
    trapPlacementReadyAt: 0,
    doorLockReadyAt: 0,
    lockedDoors: new Map(),
    doorUnlockProtectedUntil: new Map(),
  };
}
function publicMap(map: PrivateMap): MapDto {
  return {
    decorations: wallDecorations(map.tiles).map(({ x, y, decor }) => ({
      x,
      y,
      decor,
    })),
    width: 21,
    height: 21,
    tiles: map.tiles.map((row) => [...row]),
    doors: map.doors.map(({ id, x, y }) => ({ id, x, y })),
  };
}
/** Compatibility entry for the atomic initial snapshots. */
export function initialState(
  match: CanonicalMatch,
  playerId: string,
): ActiveMatchState {
  return activeState(match, playerId, match.startedAt);
}
const remaining = (until: number, now: number) =>
  Math.max(0, Math.ceil(until - now));
function isLockedDoor(match: CanonicalMatch, x: number, y: number): boolean {
  const door = match.map.doors.find((door) => door.x === x && door.y === y);
  return !!door && match.lockedDoors.has(door.id);
}
export function projectState(
  match: CanonicalMatch,
  playerId: string,
  now: number,
): MatchState {
  const role = match.roles.get(playerId);
  if (!role) throw new Error('Unknown member');
  if (match.result) throw new Error('Finished match');
  if (role !== 'saboteur' && now < match.lockdownUntil) {
    match.operatorScans.clear();
    return {
      matchId: match.id,
      phase: 'playing',
      role,
      view: { kind: 'locked' },
    };
  }
  return activeState(match, playerId, now);
}
function activeState(
  match: CanonicalMatch,
  playerId: string,
  now: number,
): ActiveMatchState {
  const envelope = {
    matchId: match.id,
    phase: 'playing' as const,
    remainingMs: remaining(match.deadline, now),
  };
  const role = match.roles.get(playerId);
  switch (role) {
    case 'thief': {
      const cells: LocalCell[] = [];
      const decorations = wallDecorations(match.map.tiles);
      for (const dy of [-1, 0, 1] as const)
        for (const dx of [-1, 0, 1] as const) {
          const x = match.thief.x + dx;
          const y = match.thief.y + dy;
          const tile = match.map.tiles[y]?.[x];
          const decor = decorations.find((p) => p.x === x && p.y === y)?.decor;
          cells.push({
            dx,
            dy,
            ...(decor ? { decor } : {}),
            terrain:
              tile && tile !== 'wall' && !isLockedDoor(match, x, y)
                ? 'walkable'
                : 'blocked',
          });
        }
      return {
        ...envelope,
        role,
        view: {
          kind: role,
          cells,
          moveCooldownMs: remaining(match.moveReadyAt, now),
        },
      };
    }
    case 'navigator':
      return {
        ...envelope,
        role,
        view: {
          kind: role,
          map: publicMap(match.map),
          gift: { ...match.map.gift },
        },
      };
    case 'operator': {
      return {
        ...envelope,
        role,
        view: {
          kind: role,
          ...issueScan(match, playerId, now),
          abilityCooldownMs: remaining(match.operatorReadyAt, now),
        },
      };
    }
    case 'saboteur':
      return {
        ...envelope,
        role,
        view: {
          kind: role,
          maxTraps: match.balance.maxTraps,
          map: publicMap(match.map),
          gift: { ...match.map.gift },
          thiefPosition: { ...match.thief },
          traps: match.traps.map(({ id, x, y, disabledUntil }) => ({
            id,
            x,
            y,
            disabledRemainingMs: remaining(disabledUntil ?? 0, now),
          })),
          doors: match.map.doors.map(({ id }) => ({
            id,
            locked: match.lockedDoors.has(id),
            relockProtectedRemainingMs: remaining(
              match.doorUnlockProtectedUntil.get(id) ?? 0,
              now,
            ),
          })),
          trapPlacementCooldownMs: remaining(match.trapPlacementReadyAt, now),
          doorLockCooldownMs: remaining(match.doorLockReadyAt, now),
        },
      };
    default:
      throw new Error('Unknown member');
  }
}
/** All callers use this idempotent terminal transition, then enqueue its result after ACK. */
export function finishMatch(
  match: CanonicalMatch,
  reason: 'time_expired' | 'gift_reached',
): MatchFinished | undefined {
  if (match.result) return;
  match.operatorScans.clear();
  match.result =
    reason === 'time_expired'
      ? { matchId: match.id, winner: 'saboteur', reason }
      : { matchId: match.id, winner: 'heist', reason };
  return match.result;
}
export function moveThief(
  match: CanonicalMatch,
  playerId: string,
  direction: Direction,
  now: number,
): { error?: ErrorCode; result?: MatchFinished; lockdown?: true } {
  if (match.result) return { error: 'WRONG_PHASE' };
  if (now >= match.deadline)
    return { error: 'WRONG_PHASE', result: finishMatch(match, 'time_expired') };
  if (match.roles.get(playerId) !== 'thief') return { error: 'FORBIDDEN' };
  if (now < match.lockdownUntil) return { error: 'LOCKDOWN' };
  if (now < match.moveReadyAt) return { error: 'COOLDOWN' };
  const [dx, dy] =
    steps[['north', 'east', 'south', 'west'].indexOf(direction)]!;
  const next = { x: match.thief.x + dx, y: match.thief.y + dy };
  const tile = match.map.tiles[next.y]?.[next.x];
  if (!tile || tile === 'wall' || isLockedDoor(match, next.x, next.y))
    return { error: 'ACTION_REJECTED' };
  match.thief = next;
  match.moveReadyAt = now + match.balance.movementCooldownMs;
  if (key(next) === key(match.map.gift))
    return { result: finishMatch(match, 'gift_reached') };
  const trap = match.traps.findIndex(
    (trap) => key(trap) === key(next) && (trap.disabledUntil ?? 0) <= now,
  );
  if (trap !== -1) {
    match.traps.splice(trap, 1);
    match.lockdownUntil = now + FOUR_PLAYER_RULES.lockdownDurationMs;
    match.operatorScans.clear();
    return { lockdown: true };
  }
  return {};
}
