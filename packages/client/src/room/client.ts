import type {
  ErrorCode,
  LobbyState,
  RoomClosed,
  RoomJoined,
} from '@nsmc/shared';

export type RoomResult =
  { readonly ok: true } | { readonly ok: false; readonly code: ErrorCode };

export type RoomEvent =
  | { readonly type: 'joined'; readonly payload: RoomJoined }
  | { readonly type: 'lobby'; readonly payload: LobbyState }
  | { readonly type: 'closed'; readonly payload: RoomClosed }
  | { readonly type: 'disconnected' };

/**
 * UI-side boundary for room operations. The mock implements it today; a
 * Socket.IO client can replace it later and own request IDs and event names.
 * A successful result only means the request was processed: the screen changes
 * when the matching event arrives.
 */
export interface RoomClient {
  createRoom(displayName: string): Promise<RoomResult>;
  joinRoom(roomCode: string, displayName: string): Promise<RoomResult>;
  leaveRoom(): Promise<RoomResult>;
  subscribe(listener: (event: RoomEvent) => void): () => void;
}
