/** Test helper: a recorded Socket.IO stand-in, no network. */
import type { ActionAck } from '@nsmc/shared';
import { vi } from 'vitest';
import type { RoomEvent } from './client.js';
import { createSocketRoomClient, type RoomSocket } from './socketClient.js';

type Handler = (payload?: unknown) => void;

export interface Sent {
  readonly event: string;
  readonly request: Record<string, unknown>;
  readonly ack: (response: ActionAck) => void;
}

/** Records emits and lets a test play server events; no network involved. */
export class FakeSocket {
  readonly handlers = new Map<string, Handler>();
  readonly sent: Sent[] = [];

  on(event: string, handler: (payload: never) => void) {
    this.handlers.set(event, handler as Handler);
    return this;
  }
  removeAllListeners() {
    this.handlers.clear();
    return this;
  }
  emit(
    event: string,
    request: Record<string, unknown>,
    ack: (response: ActionAck) => void,
  ) {
    this.sent.push({ event, request, ack });
    return this;
  }
  serve(event: string, payload?: unknown) {
    this.handlers.get(event)?.(payload);
  }
  last(): Sent {
    return this.sent[this.sent.length - 1]!;
  }
}

export function setupLiveClient() {
  const sockets: FakeSocket[] = [];
  const connect = vi.fn(() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket as unknown as RoomSocket;
  });
  const client = createSocketRoomClient(connect);
  const events: RoomEvent[] = [];
  client.subscribe((event) => events.push(event));
  return { client, connect, sockets, events };
}
