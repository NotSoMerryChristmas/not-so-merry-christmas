import type { DoorId, Milliseconds, Position, TrapId } from './common.js';
export type Tile = 'wall' | 'floor' | 'door';
export type WallDecor =
  'bell' | 'candy' | 'control' | 'lamp' | 'sign' | 'vent' | 'wreath';
export interface DecorPlacement extends Position {
  readonly decor: WallDecor;
}
export interface MapDoor extends Position {
  readonly id: DoorId;
}
/** Projection DTO, not the canonical map or a bundled gameplay asset. */
export interface MapDto {
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly (readonly Tile[])[];
  readonly decorations?: readonly DecorPlacement[];
  readonly doors: readonly MapDoor[];
}
export interface LocalCell {
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
  readonly decor?: WallDecor;
  readonly terrain: 'blocked' | 'walkable';
}
export interface TrapDto extends Position {
  readonly id: TrapId;
  readonly disabledRemainingMs: Milliseconds;
}
export interface DoorState {
  readonly id: DoorId;
  readonly locked: boolean;
  readonly relockProtectedRemainingMs: Milliseconds;
}
