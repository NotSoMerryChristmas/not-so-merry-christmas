import type {
  Direction,
  DoorId,
  ErrorCode,
  LobbyState,
  MatchFinished,
  MatchState,
  Position,
  RoomClosed,
  RoomJoined,
  TrapDirection,
  TrapId,
} from '@nsmc/shared';

export type RoomResult =
  { readonly ok: true } | { readonly ok: false; readonly code: ErrorCode };

export type RoomEvent =
  | { readonly type: 'joined'; readonly payload: RoomJoined }
  | { readonly type: 'lobby'; readonly payload: LobbyState }
  | { readonly type: 'match'; readonly payload: MatchState }
  | { readonly type: 'finished'; readonly payload: MatchFinished }
  | { readonly type: 'closed'; readonly payload: RoomClosed }
  | { readonly type: 'disconnected' };

/**
 * UI-side boundary for room and match requests. The Socket.IO client owns
 * request IDs and event names; tests use the mock. A successful result only
 * means the request was processed: the screen changes when the matching event
 * arrives.
 */
export interface RoomClient {
  createRoom(displayName: string): Promise<RoomResult>;
  joinRoom(roomCode: string, displayName: string): Promise<RoomResult>;
  leaveRoom(): Promise<RoomResult>;
  startMatch(): Promise<RoomResult>;
  move(direction: Direction): Promise<RoomResult>;
  placeTrap(position: Position): Promise<RoomResult>;
  lockDoor(doorId: DoorId): Promise<RoomResult>;
  /** Operator disable for a direction of the scan that issued scanToken. */
  disable(direction: TrapDirection, scanToken: string): Promise<RoomResult>;
  unlockDoor(direction: TrapDirection, scanToken: string): Promise<RoomResult>;
  removeTrap(trapId: TrapId): Promise<RoomResult>;
  subscribe(listener: (event: RoomEvent) => void): () => void;
}
