import type { Direction, DoorId, Position } from './common.js';
import type { NavigatorView, SaboteurView, ThiefView } from './match.js';
/** Only already-authorized world views; Operator uses React, not a scene. */
export type RenderView = ThiefView | NavigatorView | SaboteurView;
export interface PhaserCallbacks {
  readonly onMove: (direction: Direction) => void;
  readonly onPlaceTrap: (position: Position) => void;
  readonly onLockDoor: (doorId: DoorId) => void;
}
export interface PhaserAdapter {
  /** Full replacement, never a merge. null clears world, caches, input and animations. */
  setView(view: RenderView | null): void;
  /** Idempotently dispose canvas, listeners and resources. */
  destroy(): void;
}
