import type { Direction, DoorId, Position, TrapId } from './common.js';
import type { NavigatorView, SaboteurView, ThiefView } from './match.js';
/** Only already-authorized world views; Operator uses React, not a scene. */
export type RenderView = ThiefView | NavigatorView | SaboteurView;
export interface PhaserCallbacks {
  readonly onMove: (direction: Direction) => void;
  readonly onPlaceTrap: (position: Position) => void;
  readonly onLockDoor: (doorId: DoorId) => void;
  readonly onRemoveTrap: (trapId: TrapId) => void;
}
export interface PhaserAdapter {
  setNavigatorTool(tool: 'guess' | 'path' | null): void;
  clearNavigatorGuess(): void;
  clearNavigatorPath(): void;
  /** Full replacement, never a merge. null clears world, caches, input and animations. */
  setView(view: RenderView | null): void;
  /** Idempotently dispose canvas, listeners and resources. */
  destroy(): void;
}
