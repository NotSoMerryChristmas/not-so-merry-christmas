export type PlayerId = string;
export type MatchId = string;
export type DoorId = string;
export type TrapId = string;
export type RoomCode = string;
/** Positive safe integer, strictly increasing per transport connection. */
export type RequestId = number;
/** Finite nonnegative milliseconds, rounded up when serialized. */
export type Milliseconds = number;
export type Role = 'thief' | 'navigator' | 'operator' | 'saboteur';
export type HeistRole = Exclude<Role, 'saboteur'>;
export type Direction = 'north' | 'east' | 'south' | 'west';
export type TrapDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
export interface Position {
  readonly x: number;
  readonly y: number;
}
