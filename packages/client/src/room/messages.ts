import type { ErrorCode } from '@nsmc/shared';

const messages: Partial<Record<ErrorCode, string>> = {
  INVALID_REQUEST: 'Check your name and room code, then try again.',
  ROOM_UNAVAILABLE: 'No open room was found with that code.',
  ROOM_FULL: 'That room is already full.',
  ALREADY_IN_ROOM: 'You are already in a room.',
  NOT_IN_ROOM: 'You are not in a room.',
  RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
};

export function errorMessage(code: ErrorCode): string {
  return messages[code] ?? 'Something went wrong. Please try again.';
}
