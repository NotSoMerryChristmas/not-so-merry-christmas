import {
  FOUR_PLAYER_RULES,
  type ErrorCode,
  type LobbyPlayer,
  type LobbyState,
} from '@nsmc/shared';
import type { RoomClient, RoomEvent, RoomResult } from './client.js';

/** Development fixtures only. These are not server behavior. */
export const MOCK_FAILURES: Readonly<Record<string, ErrorCode>> = {
  GONE22: 'ROOM_UNAVAILABLE',
  FULL22: 'ROOM_FULL',
  FAKE22: 'INTERNAL_ERROR',
};

const SELF_ID = 'mock-self';
const elf: LobbyPlayer = { playerId: 'mock-elf', displayName: 'Elf' };
const rudolph: LobbyPlayer = {
  playerId: 'mock-rudolph',
  displayName: 'Rudolph',
};

export function createMockRoomClient(delayMs = 700): RoomClient {
  const listeners = new Set<(event: RoomEvent) => void>();
  let lobby: LobbyState | null = null;
  let arrival: ReturnType<typeof setTimeout> | undefined;

  const emit = (event: RoomEvent) =>
    listeners.forEach((listener) => listener(event));
  const wait = () => new Promise((resolve) => setTimeout(resolve, delayMs));

  // Resolve the result first, then emit, matching the contract's ACK ordering.
  function enter(roomCode: string, others: LobbyPlayer[], self: LobbyPlayer) {
    const players = [...others, self];
    const joined: LobbyState = {
      roomCode,
      hostId: players[0]!.playerId,
      players,
    };
    lobby = joined;
    setTimeout(() => {
      emit({
        type: 'joined',
        payload: { playerId: self.playerId, lobby: joined },
      });
      // One more player arrives later to demonstrate live list updates.
      arrival = setTimeout(() => {
        if (!lobby || lobby.players.length >= FOUR_PLAYER_RULES.capacity)
          return;
        lobby = { ...lobby, players: [...lobby.players, rudolph] };
        emit({ type: 'lobby', payload: lobby });
      }, delayMs * 2);
    });
  }

  return {
    async createRoom(displayName): Promise<RoomResult> {
      await wait();
      enter('XMAS24', [], { playerId: SELF_ID, displayName });
      return { ok: true };
    },
    async joinRoom(roomCode, displayName): Promise<RoomResult> {
      await wait();
      const failure = MOCK_FAILURES[roomCode];
      if (failure) return { ok: false, code: failure };
      enter(roomCode, [elf], { playerId: SELF_ID, displayName });
      return { ok: true };
    },
    async leaveRoom(): Promise<RoomResult> {
      await wait();
      clearTimeout(arrival);
      lobby = null;
      setTimeout(() =>
        emit({ type: 'closed', payload: { reason: 'player_left' } }),
      );
      return { ok: true };
    },
    // The mock covers menu and lobby only; it never starts a match.
    startMatch: async () => ({ ok: false, code: 'ACTION_REJECTED' }),
    move: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    placeTrap: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    lockDoor: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    disable: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    unlockDoor: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    removeTrap: async () => ({ ok: false, code: 'NOT_IN_ROOM' }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
