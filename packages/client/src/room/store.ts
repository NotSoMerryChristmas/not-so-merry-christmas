import {
  FOUR_PLAYER_RULES,
  type Direction,
  type DoorId,
  type ErrorCode,
  type MatchFinished,
  type MatchState,
  type Position,
  type RenderView,
  type Role,
  type RoomJoined,
  type TrapDirection,
  type TrapId,
} from '@nsmc/shared';
import type { RoomClient, RoomResult } from './client.js';
import {
  actionErrorMessage,
  disableErrorMessage,
  errorMessage,
  startErrorMessage,
} from './messages.js';

export type Pending = 'create' | 'join' | 'leave' | 'start' | null;

export interface RoomState {
  /** null means the main menu; otherwise lobby, match or result. */
  readonly session: RoomJoined | null;
  /** Latest snapshot, always replaced whole; null outside a playing match. */
  readonly match: MatchState | null;
  /** Own role in the current or just finished match. */
  readonly role: Role | null;
  readonly result: MatchFinished | null;
  readonly pending: Pending;
  readonly error: string | null;
  /** Message for the last rejected gameplay action. */
  readonly actionError: string | null;
  /** Operator's chosen direction, bound to the scan it was chosen from. */
  readonly selection: OperatorSelection | null;
}

export interface OperatorSelection {
  readonly kind: 'trap' | 'door';
  readonly receivedAt: number;
  readonly direction: TrapDirection;
  /** The original scan's token; later snapshots never replace it. */
  readonly scanToken: string;
  /** Local estimate: that scan's receipt time plus the scan lifetime. */
  readonly expiresAt: number;
}

type Action = 'move' | 'place-trap' | 'lock-door' | 'disable' | 'remove-trap';

const initial: RoomState = {
  session: null,
  match: null,
  role: null,
  result: null,
  pending: null,
  error: null,
  actionError: null,
  selection: null,
};

/** Remaining selection time for display; the server may expire it earlier. */
export function selectionRemainingMs(
  selection: OperatorSelection,
  now: number,
): number {
  return Math.max(0, selection.expiresAt - now);
}

/**
 * Keeps a selection only while its direction is still in the latest authorized
 * scanner of the same match; it is never moved to a newer scan.
 */
function keepSelection(
  selection: OperatorSelection | null,
  previous: MatchState | null,
  next: MatchState,
): OperatorSelection | null {
  if (!selection || previous?.matchId !== next.matchId) return null;
  if (next.view.kind !== 'operator') return null;
  return (selection.kind === 'door'
    ? next.view.lockedDoorDirections
    : next.view.trapDirections
  ).includes(selection.direction)
    ? selection
    : null;
}

export function createRoomStore(
  client: RoomClient,
  // Local clock for scan receipt times; replaceable in tests.
  now: () => number = () => Date.now(),
) {
  let state: RoomState = initial;
  // Receipt time of the latest snapshot, i.e. of its Operator scan.
  let receivedAt = 0;
  let actionEpoch = 0;
  function invalidateActions() {
    actionEpoch++;
    inFlight.clear();
  }
  const listeners = new Set<() => void>();
  // One request per action kind in flight, so held keys cannot flood the
  // server's per-connection request limit. Not an authority on cooldowns.
  const inFlight = new Set<Action>();

  function set(patch: Partial<RoomState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  client.subscribe((event) => {
    switch (event.type) {
      case 'joined':
        invalidateActions();
        set({ ...initial, session: event.payload });
        break;
      case 'lobby':
        if (state.session && !state.match && !state.result)
          set({ session: { ...state.session, lobby: event.payload } });
        break;
      case 'match':
        if (!state.session || state.result) break;
        if (
          !state.match ||
          state.match.matchId !== event.payload.matchId ||
          state.match.role !== event.payload.role ||
          event.payload.view.kind === 'locked'
        )
          invalidateActions();
        receivedAt = now();
        // Full replacement: a locked snapshot never keeps the previous view.
        set({
          match: event.payload,
          selection: keepSelection(state.selection, state.match, event.payload),
          role: event.payload.role,
          pending: state.pending === 'start' ? null : state.pending,
          error: state.pending === 'start' ? null : state.error,
        });
        break;
      case 'finished':
        invalidateActions();
        if (!state.session) break;
        set({
          match: null,
          result: event.payload,
          actionError: null,
          selection: null,
        });
        break;
      case 'closed': {
        const leftByChoice = state.pending === 'leave';
        let error: string | null = null;
        if (event.payload.reason === 'player_disconnected')
          error = 'The room closed because a player disconnected.';
        else if (!leftByChoice && state.match)
          error = 'The match ended because a player left.';
        invalidateActions();
        set({ ...initial, error });
        break;
      }
      case 'disconnected':
        invalidateActions();
        set({ ...initial, error: 'Connection lost.' });
        break;
    }
  });

  async function run(
    pending: Exclude<Pending, null>,
    request: () => Promise<RoomResult>,
    message: (code: ErrorCode) => string = errorMessage,
  ) {
    // Synchronous guard: a double click cannot send a second request.
    if (state.pending) return;
    set({ pending, error: null });
    try {
      const result = await request();
      // On success, stay pending until the matching event arrives. If an event
      // (e.g. a lost connection) already ended this request, keep its message.
      if (!result.ok && state.pending === pending)
        set({ pending: null, error: message(result.code) });
    } catch {
      if (state.pending === pending)
        set({ pending: null, error: message('INTERNAL_ERROR') });
    }
  }

  async function act(
    action: Action,
    request: () => Promise<RoomResult>,
    settled?: (result: RoomResult) => void,
    message: (code: ErrorCode) => string = actionErrorMessage,
  ) {
    // Lockdown removes all gameplay input; the server would reject it anyway.
    if (!state.match || state.match.view.kind === 'locked') return;
    if (inFlight.has(action)) return;
    const epoch = actionEpoch;
    inFlight.add(action);
    set({ actionError: null });
    try {
      const result = await request();
      if (!state.match || epoch !== actionEpoch) return;
      settled?.(result);
      if (!result.ok) set({ actionError: message(result.code) });
    } catch {
      if (state.match && epoch === actionEpoch)
        set({ actionError: message('INTERNAL_ERROR') });
    } finally {
      if (epoch === actionEpoch) inFlight.delete(action);
    }
  }

  function validName(name: string): string | null {
    const trimmed = name.trim();
    const length = [...trimmed].length;
    const max = FOUR_PLAYER_RULES.displayNameMaxLength;
    if (length >= 1 && length <= max) return trimmed;
    if (!state.pending)
      set({ error: `Enter a player name of 1–${max} characters.` });
    return null;
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async create(name: string) {
      const displayName = validName(name);
      if (displayName)
        await run('create', () => client.createRoom(displayName));
    },
    async join(roomCode: string, name: string) {
      const displayName = validName(name);
      if (!displayName) return;
      const code = roomCode.trim().toUpperCase();
      if (code.length !== FOUR_PLAYER_RULES.roomCodeLength) {
        if (!state.pending)
          set({
            error: `Room codes have ${FOUR_PLAYER_RULES.roomCodeLength} characters.`,
          });
        return;
      }
      await run('join', () => client.joinRoom(code, displayName));
    },
    async leave() {
      await run('leave', () => client.leaveRoom());
    },
    async start() {
      await run('start', () => client.startMatch(), startErrorMessage);
    },
    async move(direction: Direction) {
      await act('move', () => client.move(direction));
    },
    async placeTrap(position: Position) {
      await act('place-trap', () => client.placeTrap(position));
    },
    async lockDoor(doorId: DoorId) {
      await act('lock-door', () => client.lockDoor(doorId));
    },
    /** Selects a direction of the current scan; choosing it again clears it. */
    select(direction: TrapDirection, kind: 'trap' | 'door' = 'trap') {
      const view = state.match?.view;
      if (view?.kind !== 'operator') return;
      if (
        state.selection?.direction === direction &&
        state.selection.kind === kind
      ) {
        set({ selection: null });
        return;
      }
      if (
        !(
          kind === 'door' ? view.lockedDoorDirections : view.trapDirections
        ).includes(direction)
      )
        return;
      set({
        actionError: null,
        selection: {
          kind,
          receivedAt,
          direction,
          scanToken: view.scanToken,
          expiresAt: receivedAt + FOUR_PLAYER_RULES.operatorScanTtlMs,
        },
      });
    },
    async disable() {
      const view = state.match?.view;
      if (view?.kind !== 'operator' || view.abilityCooldownMs > 0) return;
      const sent = state.selection;
      // An expired selection is not sent; the Operator chooses again.
      if (!sent || selectionRemainingMs(sent, now()) <= 0) return;
      await act(
        'disable',
        () =>
          sent.kind === 'door'
            ? client.unlockDoor(sent.direction, sent.scanToken)
            : client.disable(sent.direction, sent.scanToken),
        (result) => {
          // Used, or unavailable: either way the token is spent or dead.
          // A newer selection made meanwhile is kept.
          const done = result.ok || result.code === 'ACTION_REJECTED';
          if (done && state.selection === sent) set({ selection: null });
        },
        disableErrorMessage,
      );
    },
    async removeTrap(trapId: TrapId) {
      const view = state.match?.view;
      // Only IDs from the Saboteur's own authorized trap list are sent.
      if (view?.kind !== 'saboteur') return;
      if (!view.traps.some((trap) => trap.id === trapId)) return;
      await act('remove-trap', () => client.removeTrap(trapId));
    },
  };
}

export type RoomStore = ReturnType<typeof createRoomStore>;

/** What the Phaser map shows: a world view, or null (clears world and input). */
export interface MapSelection {
  readonly matchId: string | null;
  readonly view: RenderView | null;
}

/**
 * Null for Operator (no world view), lockdown, the result screen and outside a
 * match, so lifecycle transitions clear the map in the same store update.
 */
export function selectMap(state: RoomState): MapSelection {
  const match = state.result ? null : state.match;
  if (!match) return { matchId: null, view: null };
  const { view } = match;
  return {
    matchId: match.matchId,
    view: view.kind === 'locked' || view.kind === 'operator' ? null : view,
  };
}
