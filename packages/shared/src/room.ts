import type { PlayerId, RoomCode } from './common.js';
export interface LobbyPlayer {
  readonly playerId: PlayerId;
  readonly displayName: string;
}
export interface LobbyState {
  readonly roomCode: RoomCode;
  readonly hostId: PlayerId;
  readonly players: readonly LobbyPlayer[];
}
export interface RoomJoined {
  readonly playerId: PlayerId;
  readonly lobby: LobbyState;
}
export interface RoomClosed {
  readonly reason: 'player_disconnected' | 'player_left';
}
