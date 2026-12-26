import { randomUUID } from 'node:crypto';
import {
  FOUR_PLAYER_RULES,
  type Position,
  type TrapDirection,
} from '@nsmc/shared';
import type { CanonicalMatch } from './match.js';

/** Never serialized; membership IDs bind scans to their originating connection. */
export interface OperatorScan {
  playerId: string;
  issuedAt: number;
  thief: Position;
  targets: Map<TrapDirection, string>;
  doors: Map<TrapDirection, { id: string; version: string }>;
}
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
export function trapDirection(
  from: Position,
  to: Position,
): TrapDirection | undefined {
  return directions[
    vectors.findIndex(
      ([dx, dy]) =>
        Math.sign(to.x - from.x) === dx && Math.sign(to.y - from.y) === dy,
    )
  ];
}

export function purgeScans(match: CanonicalMatch, now: number) {
  for (const [token, scan] of match.operatorScans)
    if (
      now - scan.issuedAt >= FOUR_PLAYER_RULES.operatorScanTtlMs ||
      now < scan.issuedAt
    )
      match.operatorScans.delete(token);
}

/** Called only for the initial projection and fixed-cadence active Operator snapshots. */
export function issueScan(
  match: CanonicalMatch,
  playerId: string,
  now: number,
) {
  purgeScans(match, now);
  const targets = new Map<TrapDirection, string>();
  const doors = new Map<TrapDirection, { id: string; version: string }>();
  const distance = (p: Position) => {
    const dx = Math.abs(p.x - match.thief.x),
      dy = Math.abs(p.y - match.thief.y);
    return [Math.max(dx, dy), dx + dy];
  };
  const candidates = match.traps
    .filter((trap) => {
      const [d] = distance(trap);
      return (
        (trap.disabledUntil ?? 0) <= now &&
        d! > 0 &&
        d! <= match.balance.operatorRangeTiles
      );
    })
    .sort((a, b) => {
      const da = distance(a),
        db = distance(b);
      return da[0]! - db[0]! || da[1]! - db[1]! || a.y - b.y || a.x - b.x;
    });
  for (const trap of candidates) {
    const direction = trapDirection(match.thief, trap)!;
    if (!targets.has(direction)) targets.set(direction, trap.id);
  }
  for (const door of [...match.map.doors].sort((a, b) => {
    const da = distance(a),
      db = distance(b);
    return da[0]! - db[0]! || da[1]! - db[1]! || a.y - b.y || a.x - b.x;
  })) {
    const version = match.lockedDoors.get(door.id);
    const d = distance(door)[0]!;
    const direction = trapDirection(match.thief, door);
    if (
      version &&
      d > 0 &&
      d <= match.balance.operatorRangeTiles &&
      direction &&
      !doors.has(direction)
    )
      doors.set(direction, { id: door.id, version });
  }
  // Exactly one independent nonce per projection, including empty scans.
  const scanToken = randomUUID();
  match.operatorScans.set(scanToken, {
    playerId,
    issuedAt: now,
    thief: { ...match.thief },
    targets,
    doors,
  });
  while (match.operatorScans.size > FOUR_PLAYER_RULES.operatorScanCacheLimit)
    match.operatorScans.delete(match.operatorScans.keys().next().value!);
  return {
    scanToken,
    trapDirections: directions.filter((d) => targets.has(d)),
    lockedDoorDirections: directions.filter((d) => doors.has(d)),
  };
}
