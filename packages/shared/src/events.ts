import type {
  ActionRequest,
  Acknowledge,
  CreateRoomRequest,
  JoinRoomRequest,
  LockDoorRequest,
  MoveRequest,
  PlaceTrapRequest,
  OperatorDisableRequest,
  OperatorUnlockRequest,
  RemoveTrapRequest,
} from './actions.js';
import type { MatchFinished, MatchState } from './match.js';
import type { LobbyState, RoomClosed, RoomJoined } from './room.js';
export interface ClientToServerEvents {
  'operator:unlock-door': (
    request: OperatorUnlockRequest,
    ack: Acknowledge,
  ) => void;
  'room:create': (request: CreateRoomRequest, ack: Acknowledge) => void;
  'room:join': (request: JoinRoomRequest, ack: Acknowledge) => void;
  'room:leave': (request: ActionRequest, ack: Acknowledge) => void;
  'match:start': (request: ActionRequest, ack: Acknowledge) => void;
  'thief:move': (request: MoveRequest, ack: Acknowledge) => void;
  'operator:disable': (
    request: OperatorDisableRequest,
    ack: Acknowledge,
  ) => void;
  'saboteur:remove-trap': (
    request: RemoveTrapRequest,
    ack: Acknowledge,
  ) => void;
  'saboteur:place-trap': (request: PlaceTrapRequest, ack: Acknowledge) => void;
  'saboteur:lock-door': (request: LockDoorRequest, ack: Acknowledge) => void;
}
export interface ServerToClientEvents {
  'room:joined': (payload: RoomJoined) => void;
  'lobby:state': (payload: LobbyState) => void;
  'match:state': (payload: MatchState) => void;
  'match:finished': (payload: MatchFinished) => void;
  'room:closed': (payload: RoomClosed) => void;
}
