import type {
  HeistRole,
  MatchId,
  Milliseconds,
  Position,
  TrapDirection,
} from './common.js';
import type { DoorState, LocalCell, MapDto, TrapDto } from './map.js';
export interface LockedView {
  readonly kind: 'locked';
}
export interface ThiefView {
  readonly kind: 'thief';
  readonly cells: readonly LocalCell[];
  readonly moveCooldownMs: Milliseconds;
}
export interface NavigatorView {
  readonly kind: 'navigator';
  readonly map: MapDto;
  readonly gift: Position;
}
export interface OperatorView {
  readonly scanToken: string;
  readonly kind: 'operator';
  readonly trapDirections: readonly TrapDirection[];
  readonly lockedDoorDirections: readonly TrapDirection[];
  readonly abilityCooldownMs: Milliseconds;
}
export interface SaboteurView {
  readonly maxTraps: number;
  readonly kind: 'saboteur';
  readonly map: MapDto;
  readonly gift: Position;
  readonly thiefPosition: Position;
  readonly traps: readonly TrapDto[];
  readonly doors: readonly DoorState[];
  readonly trapPlacementCooldownMs: Milliseconds;
  readonly doorLockCooldownMs: Milliseconds;
}
interface ActiveEnvelope {
  readonly matchId: MatchId;
  readonly phase: 'playing';
  readonly remainingMs: Milliseconds;
}
export type ActiveMatchState =
  | (ActiveEnvelope & { readonly role: 'thief'; readonly view: ThiefView })
  | (ActiveEnvelope & {
      readonly role: 'navigator';
      readonly view: NavigatorView;
    })
  | (ActiveEnvelope & {
      readonly role: 'operator';
      readonly view: OperatorView;
    })
  | (ActiveEnvelope & {
      readonly role: 'saboteur';
      readonly view: SaboteurView;
    });
/** Replaces the entire active state; no timer, map, cooldown or prior view. */
export interface LockedMatchState {
  readonly matchId: MatchId;
  readonly phase: 'playing';
  readonly role: HeistRole;
  readonly view: LockedView;
}
export type MatchState = ActiveMatchState | LockedMatchState;
export type MatchFinished =
  | {
      readonly matchId: MatchId;
      readonly winner: 'heist';
      readonly reason: 'gift_reached';
    }
  | {
      readonly matchId: MatchId;
      readonly winner: 'saboteur';
      readonly reason: 'time_expired';
    };
