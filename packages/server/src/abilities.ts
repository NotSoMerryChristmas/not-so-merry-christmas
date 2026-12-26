import { randomUUID } from 'node:crypto';
import type { ErrorCode, Position, TrapDirection } from '@nsmc/shared';
import type { CanonicalMatch } from './match.js';
import { finishMatch, reachablePaths } from './match.js';
import { purgeScans, trapDirection } from './operator-scans.js';

export type Ability =
  | { kind: 'disable'; direction: TrapDirection; scanToken: string }
  | { kind: 'unlock-door'; direction: TrapDirection; scanToken: string }
  | { kind: 'remove-trap'; trapId: string }
  | { kind: 'place-trap'; position: Position }
  | { kind: 'lock-door'; doorId: string };
const key = ({ x, y }: Position) => `${x},${y}`;
/** Reachability with cooperative Operator actions, not a deadline/win guarantee. */
function safeRoute(
  match: CanonicalMatch,
  extra: Position,
  kind: 'trap' | 'door',
): boolean {
  const canUnlock =
    [...match.roles.values()].includes('operator') &&
    match.balance.operatorRangeTiles >= 1;
  // Each cardinal obstacle can be scanned from its adjacent approach tile.
  // Wait for movement/shared ability cooldown before disabling, then enter
  // during the positive disable window. Reactivation under a waiting Thief
  // does not trigger a trap; consecutive obstacles can be cleared in turn.
  const canDisable = canUnlock && match.balance.operatorDisableDurationMs > 0;
  const blocked = new Set<string>();
  if (!canDisable) for (const trap of match.traps) blocked.add(key(trap));
  if (!canUnlock)
    for (const door of match.map.doors)
      if (match.lockedDoors.has(door.id)) blocked.add(key(door));
  if (!(kind === 'trap' ? canDisable : canUnlock)) blocked.add(key(extra));
  return reachablePaths(match.map, match.thief, blocked).has(
    key(match.map.gift),
  );
}
export function useAbility(
  match: CanonicalMatch,
  playerId: string,
  ability: Ability,
  now: number,
): { error?: ErrorCode; result?: ReturnType<typeof finishMatch> } {
  if (ability.kind === 'disable' || ability.kind === 'unlock-door')
    purgeScans(match, now);
  if (match.result) return { error: 'WRONG_PHASE' };
  if (now >= match.deadline)
    return { error: 'WRONG_PHASE', result: finishMatch(match, 'time_expired') };
  const required =
    ability.kind === 'disable' || ability.kind === 'unlock-door'
      ? 'operator'
      : 'saboteur';
  if (match.roles.get(playerId) !== required) return { error: 'FORBIDDEN' };
  if (required === 'operator' && now < match.lockdownUntil)
    return { error: 'LOCKDOWN' };
  if (ability.kind === 'remove-trap') {
    const index = match.traps.findIndex((trap) => trap.id === ability.trapId);
    if (index < 0) return { error: 'ACTION_REJECTED' };
    match.traps.splice(index, 1);
    return {};
  }
  const readyAt =
    ability.kind === 'disable' || ability.kind === 'unlock-door'
      ? match.operatorReadyAt
      : ability.kind === 'place-trap'
        ? match.trapPlacementReadyAt
        : match.doorLockReadyAt;
  if (now < readyAt) return { error: 'COOLDOWN' };
  if (ability.kind === 'unlock-door') {
    const scan = match.operatorScans.get(ability.scanToken);
    const target = scan?.doors.get(ability.direction);
    if (!scan || scan.playerId !== playerId || !target)
      return { error: 'ACTION_REJECTED' };
    match.operatorScans.delete(ability.scanToken);
    const door = match.map.doors.find((d) => d.id === target.id);
    if (
      door &&
      match.lockedDoors.get(target.id) === target.version &&
      scan.thief.x === match.thief.x &&
      scan.thief.y === match.thief.y &&
      Math.max(
        Math.abs(door.x - match.thief.x),
        Math.abs(door.y - match.thief.y),
      ) <= match.balance.operatorRangeTiles &&
      trapDirection(match.thief, door) === ability.direction
    ) {
      match.lockedDoors.delete(target.id);
      match.doorUnlockProtectedUntil.set(
        target.id,
        now + match.balance.doorRelockProtectionMs,
      );
    }
    match.operatorReadyAt = now + match.balance.operatorDisableCooldownMs;
    return {};
  }
  if (ability.kind === 'disable') {
    const scan = match.operatorScans.get(ability.scanToken);
    const trapId = scan?.targets.get(ability.direction);
    if (!scan || scan.playerId !== playerId || !trapId)
      return { error: 'ACTION_REJECTED' };
    match.operatorScans.delete(ability.scanToken);
    const trap = match.traps.find((trap) => trap.id === trapId);
    if (
      trap &&
      scan.thief.x === match.thief.x &&
      scan.thief.y === match.thief.y &&
      (trap.disabledUntil ?? 0) <= now
    ) {
      const distance = Math.max(
        Math.abs(trap.x - match.thief.x),
        Math.abs(trap.y - match.thief.y),
      );
      if (
        distance > 0 &&
        distance <= match.balance.operatorRangeTiles &&
        trapDirection(match.thief, trap) === ability.direction
      )
        trap.disabledUntil = now + match.balance.operatorDisableDurationMs;
    }
    match.operatorReadyAt = now + match.balance.operatorDisableCooldownMs;
    return {};
  }
  if (ability.kind === 'place-trap') {
    const p = ability.position;
    if (
      match.map.tiles[p.y]?.[p.x] !== 'floor' ||
      key(p) === key(match.thief) ||
      key(p) === key(match.map.gift) ||
      match.traps.some((t) => key(t) === key(p)) ||
      match.traps.length >= match.balance.maxTraps ||
      !safeRoute(match, p, 'trap')
    )
      return { error: 'ACTION_REJECTED' };
    match.traps.push({ id: randomUUID(), x: p.x, y: p.y });
    match.trapPlacementReadyAt = now + match.balance.trapPlacementCooldownMs;
    return {};
  }
  const door = match.map.doors.find((door) => door.id === ability.doorId);
  if (
    !door ||
    match.lockedDoors.has(door.id) ||
    (match.doorUnlockProtectedUntil.get(door.id) ?? 0) > now ||
    key(door) === key(match.thief) ||
    !safeRoute(match, door, 'door')
  )
    return { error: 'ACTION_REJECTED' };
  match.lockedDoors.set(door.id, randomUUID());
  match.doorLockReadyAt = now + match.balance.doorLockCooldownMs;
  return {};
}
