import type {
  ActionAck,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@nsmc/shared';
import { io, type Socket } from 'socket.io-client';
import type { RoomClient, RoomEvent, RoomResult } from './client.js';

export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Same-origin connection (production serves the client; development proxies
 * `/socket.io` through Vite). Automatic reconnection is disabled by contract:
 * a lost connection keeps no identity, room or role.
 */
export function connectSameOrigin(): RoomSocket {
  return io({ reconnection: false });
}

/**
 * Live RoomClient over one Socket.IO connection. It owns the
 * connection-scoped request counter: each new connection starts again at
 * requestId 1, and IDs strictly increase on that connection.
 */
export function createSocketRoomClient(
  connect: () => RoomSocket = connectSameOrigin,
): RoomClient {
  const listeners = new Set<(event: RoomEvent) => void>();
  const unanswered = new Set<(result: RoomResult) => void>();
  let socket: RoomSocket | null = null;
  let lastRequestId = 0;
  let inRoom = false;
  // A create/join ACK succeeded but room:joined has not arrived yet.
  let awaitingRoom = false;

  const emit = (event: RoomEvent) =>
    listeners.forEach((listener) => listener(event));

  function lost(current: RoomSocket) {
    if (socket !== current) return;
    current.removeAllListeners();
    socket = null;
    const notify = inRoom || awaitingRoom || unanswered.size > 0;
    inRoom = false;
    awaitingRoom = false;
    // Requests without an ACK will never get one; settle them as failures.
    // Each settle removes itself from the set.
    [...unanswered].forEach((settle) =>
      settle({ ok: false, code: 'INTERNAL_ERROR' }),
    );
    // An idle connection closed while on the menu is not an error to show.
    if (notify) emit({ type: 'disconnected' });
  }

  function open(): RoomSocket {
    if (socket) return socket;
    const current = connect();
    socket = current;
    lastRequestId = 0;
    current.on('room:joined', (payload) => {
      inRoom = true;
      awaitingRoom = false;
      emit({ type: 'joined', payload });
    });
    current.on('lobby:state', (payload) => emit({ type: 'lobby', payload }));
    current.on('match:state', (payload) => emit({ type: 'match', payload }));
    current.on('match:finished', (payload) =>
      emit({ type: 'finished', payload }),
    );
    current.on('room:closed', (payload) => {
      inRoom = false;
      awaitingRoom = false;
      emit({ type: 'closed', payload });
    });
    current.on('disconnect', () => lost(current));
    current.on('connect_error', () => lost(current));
    return current;
  }

  function send(
    dispatch: (
      current: RoomSocket,
      requestId: number,
      ack: (response: ActionAck) => void,
    ) => void,
    entersRoom = false,
  ): Promise<RoomResult> {
    const current = open();
    const requestId = ++lastRequestId;
    return new Promise((resolve) => {
      const settle = (result: RoomResult) => {
        // Settle once: a late ACK after a lost connection is ignored.
        if (unanswered.delete(settle)) resolve(result);
      };
      unanswered.add(settle);
      dispatch(current, requestId, (response) => {
        // Set synchronously so a disconnect right after the ACK still reports.
        if (response.ok && entersRoom && socket === current && !inRoom)
          awaitingRoom = true;
        settle(response.ok ? { ok: true } : { ok: false, code: response.code });
      });
    });
  }

  return {
    createRoom: (displayName) =>
      send(
        (current, requestId, ack) =>
          current.emit('room:create', { requestId, displayName }, ack),
        true,
      ),
    joinRoom: (roomCode, displayName) =>
      send(
        (current, requestId, ack) =>
          current.emit('room:join', { requestId, roomCode, displayName }, ack),
        true,
      ),
    leaveRoom: () =>
      send((current, requestId, ack) =>
        current.emit('room:leave', { requestId }, ack),
      ),
    startMatch: () =>
      send((current, requestId, ack) =>
        current.emit('match:start', { requestId }, ack),
      ),
    move: (direction) =>
      send((current, requestId, ack) =>
        current.emit('thief:move', { requestId, direction }, ack),
      ),
    placeTrap: (position) =>
      send((current, requestId, ack) =>
        current.emit(
          'saboteur:place-trap',
          { requestId, position: { x: position.x, y: position.y } },
          ack,
        ),
      ),
    lockDoor: (doorId) =>
      send((current, requestId, ack) =>
        current.emit('saboteur:lock-door', { requestId, doorId }, ack),
      ),
    disable: (direction, scanToken) =>
      send((current, requestId, ack) =>
        current.emit(
          'operator:disable',
          { requestId, direction, scanToken },
          ack,
        ),
      ),
    unlockDoor: (direction, scanToken) =>
      send((current, requestId, ack) =>
        current.emit(
          'operator:unlock-door',
          { requestId, direction, scanToken },
          ack,
        ),
      ),
    removeTrap: (trapId) =>
      send((current, requestId, ack) =>
        current.emit('saboteur:remove-trap', { requestId, trapId }, ack),
      ),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
