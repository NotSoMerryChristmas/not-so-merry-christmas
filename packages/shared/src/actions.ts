import type {
  Direction,
  DoorId,
  Position,
  RequestId,
  RoomCode,
  TrapDirection,
  TrapId,
} from './common.js';
import type { ErrorCode } from './errors.js';
export interface ActionRequest {
  readonly requestId: RequestId;
}
export interface CreateRoomRequest extends ActionRequest {
  readonly displayName: string;
}
export interface JoinRoomRequest extends CreateRoomRequest {
  readonly roomCode: RoomCode;
}
export interface MoveRequest extends ActionRequest {
  readonly direction: Direction;
}
export interface PlaceTrapRequest extends ActionRequest {
  readonly position: Position;
}
export interface LockDoorRequest extends ActionRequest {
  readonly doorId: DoorId;
}
export interface OperatorDisableRequest extends ActionRequest {
  readonly direction: TrapDirection;
  readonly scanToken: string;
}
export interface RemoveTrapRequest extends ActionRequest {
  readonly trapId: TrapId;
}
export type OperatorUnlockRequest = OperatorDisableRequest;
export type ActionAck =
  | { readonly ok: true; readonly requestId: RequestId }
  | {
      readonly ok: false;
      readonly requestId: RequestId | null;
      readonly code: ErrorCode;
    };
export type Acknowledge = (response: ActionAck) => void;
