import type { ErrorCode } from '@nsmc/shared';

const messages: Partial<Record<ErrorCode, string>> = {
  INVALID_REQUEST: 'Check your name and room code, then try again.',
  ROOM_UNAVAILABLE: 'No open room was found with that code.',
  ROOM_FULL: 'That room is already full.',
  ALREADY_IN_ROOM: 'You are already in a room.',
  NOT_IN_ROOM: 'You are not in a room.',
  RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
};

const startMessages: Partial<Record<ErrorCode, string>> = {
  NOT_HOST: 'Only the host can start the match.',
  // Host start with fewer than four members is the generic rejection.
  ACTION_REJECTED: 'The match needs exactly four players to start.',
  WRONG_PHASE: 'The match has already started.',
};

// Fixed local texts: ACKs carry only a code, never a reason or target detail.
const actionMessages: Partial<Record<ErrorCode, string>> = {
  COOLDOWN: 'That action is not ready yet.',
  LOCKDOWN: 'Controls are locked down.',
  ACTION_REJECTED: 'That action is not possible right now.',
  WRONG_PHASE: 'The match is over.',
  FORBIDDEN: 'Your role cannot do that.',
};

const fallback = 'Something went wrong. Please try again.';

export function errorMessage(code: ErrorCode): string {
  return messages[code] ?? fallback;
}

export function startErrorMessage(code: ErrorCode): string {
  return startMessages[code] ?? messages[code] ?? fallback;
}

export function actionErrorMessage(code: ErrorCode): string {
  return actionMessages[code] ?? messages[code] ?? fallback;
}

/**
 * A rejected selection never says why: the trap may have moved, been removed
 * or the scan expired, and none of that is the Operator's to know.
 */
export function disableErrorMessage(code: ErrorCode): string {
  return code === 'ACTION_REJECTED'
    ? 'Selection expired or unavailable. Select a direction again.'
    : actionErrorMessage(code);
}
