import { FOUR_PLAYER_RULES, type RoomJoined } from '@nsmc/shared';
import type { RoomClient, RoomResult } from './client.js';
import { errorMessage } from './messages.js';

export type Pending = 'create' | 'join' | 'leave' | null;

export interface RoomState {
  /** null means the main menu; otherwise the lobby. */
  readonly session: RoomJoined | null;
  readonly pending: Pending;
  readonly error: string | null;
}

export function createRoomStore(client: RoomClient) {
  let state: RoomState = { session: null, pending: null, error: null };
  const listeners = new Set<() => void>();

  function set(patch: Partial<RoomState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  client.subscribe((event) => {
    switch (event.type) {
      case 'joined':
        set({ session: event.payload, pending: null, error: null });
        break;
      case 'lobby':
        if (state.session)
          set({ session: { ...state.session, lobby: event.payload } });
        break;
      case 'closed':
        set({
          session: null,
          pending: null,
          error:
            event.payload.reason === 'player_disconnected'
              ? 'The room closed because a player disconnected.'
              : null,
        });
        break;
      case 'disconnected':
        set({ session: null, pending: null, error: 'Connection lost.' });
        break;
    }
  });

  async function run(
    pending: Exclude<Pending, null>,
    request: () => Promise<RoomResult>,
  ) {
    // Synchronous guard: a double click cannot send a second request.
    if (state.pending) return;
    set({ pending, error: null });
    try {
      const result = await request();
      // On success, stay pending until the matching event arrives. If an event
      // (e.g. a lost connection) already ended this request, keep its message.
      if (!result.ok && state.pending === pending)
        set({ pending: null, error: errorMessage(result.code) });
    } catch {
      if (state.pending === pending)
        set({ pending: null, error: errorMessage('INTERNAL_ERROR') });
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
  };
}

export type RoomStore = ReturnType<typeof createRoomStore>;
