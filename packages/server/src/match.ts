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
} from '@nsmc/shared';
import { MAZE_ROWS } from './maze.js';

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
  id: string;
  startedAt: number;
  deadline: number;
  balance: GameplayBalance;
  map: PrivateMap;
  thief: Position;
  traps: { id: string; x: number; y: number }[];
  roles: Map<string, Role>;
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
  const candidates = floors.flatMap((spawn) => {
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
    id: randomUUID(),
    startedAt: now,
    deadline: now + balance.matchDurationMs,
    balance,
    map,
    thief: { ...spawn },
    traps,
    roles: new Map(playerIds.map((id, i) => [id, roles[i]!])),
  };
}
function publicMap(map: PrivateMap): MapDto {
  return {
    width: 21,
    height: 21,
    tiles: map.tiles.map((row) => [...row]),
    doors: map.doors.map(({ id, x, y }) => ({ id, x, y })),
  };
}
/** Initial snapshots only. Live projections/cooldowns belong to #11/#12. */
export function initialState(
  match: CanonicalMatch,
  playerId: string,
): ActiveMatchState {
  const envelope = {
    matchId: match.id,
    phase: 'playing' as const,
    remainingMs: match.balance.matchDurationMs,
  };
  const role = match.roles.get(playerId);
  switch (role) {
    case 'thief': {
      const cells: LocalCell[] = [];
      for (const dy of [-1, 0, 1] as const)
        for (const dx of [-1, 0, 1] as const) {
          const tile =
            match.map.tiles[match.thief.y + dy]?.[match.thief.x + dx];
          cells.push({
            dx,
            dy,
            terrain: tile && tile !== 'wall' ? 'walkable' : 'blocked',
          });
        }
      return {
        ...envelope,
        role,
        view: { kind: role, cells, moveCooldownMs: 0 },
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
    // Initial traps are outside the protected 3x3. Larger configured ranges still need correct detection.
    case 'operator': {
      const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
      const vectors = [
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
      ];
      const trapDirections = directions.filter((_, i) =>
        match.traps.some((t) => {
          const dx = t.x - match.thief.x,
            dy = t.y - match.thief.y;
          return (
            Math.max(Math.abs(dx), Math.abs(dy)) <=
              match.balance.operatorRangeTiles &&
            Math.sign(dx) === vectors[i]![0] &&
            Math.sign(dy) === vectors[i]![1]
          );
        }),
      );
      return {
        ...envelope,
        role,
        view: { kind: role, trapDirections, abilityCooldownMs: 0 },
      };
    }
    case 'saboteur':
      return {
        ...envelope,
        role,
        view: {
          kind: role,
          map: publicMap(match.map),
          gift: { ...match.map.gift },
          thiefPosition: { ...match.thief },
          traps: match.traps.map(({ id, x, y }) => ({
            id,
            x,
            y,
            disabledRemainingMs: 0,
          })),
          doors: match.map.doors.map(({ id }) => ({
            id,
            lockedRemainingMs: 0,
          })),
          trapPlacementCooldownMs: 0,
          doorLockCooldownMs: 0,
        },
      };
    default:
      throw new Error('Unknown member');
  }
}
