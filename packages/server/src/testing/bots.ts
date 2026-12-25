// Test-only real transports; never imported by server entry points or client code.
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { ActionAck, MatchState, Role, RoomJoined } from '@nsmc/shared';
import { createLobbyServer } from '../lobby.js';
import type { MatchOptions } from '../match.js';
import { ackSchema, validateEvent } from './wire.js';

export class TestBot {
  readonly events: { event: string; args: unknown[] }[] = [];
  readonly acks: unknown[] = [];
  readonly order: string[] = [];
  private counter = 0;
  constructor(readonly socket: Socket) {
    socket.onAny((event: string, ...args: unknown[]) => {
      this.events.push({ event, args });
      this.order.push(event);
    });
  }
  next<T>(event: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off(event, receive);
        reject(new Error(`Missing ${event}`));
      }, 2000);
      const receive = (value: T) => {
        clearTimeout(timer);
        resolve(value);
      };
      this.socket.once(event, receive);
    });
  }
  request(event: string, payload: Record<string, unknown> = {}) {
    return this.raw(event, { requestId: ++this.counter, ...payload });
  }
  async raw(event: string, ...args: unknown[]): Promise<ActionAck> {
    const ack = await new Promise<unknown>((resolve, reject) => {
      this.socket
        .timeout(2000)
        .emit(event, ...args, (error: Error | null, value: unknown) => {
          if (error) return reject(error);
          this.acks.push(value);
          this.order.push(`ack:${event}`);
          resolve(value);
        });
    });
    ackSchema.parse(ack);
    return ack as ActionAck;
  }
  latest(): MatchState {
    const record = this.events.findLast((e) => e.event === 'match:state');
    if (!record) throw new Error('No match snapshot');
    return record.args[0] as MatchState;
  }
  validate() {
    for (const record of this.events) validateEvent(record.event, record.args);
    for (const ack of this.acks) ackSchema.parse(ack);
  }
}

export async function createTestHarness(options: MatchOptions = {}) {
  let clock = 0;
  const ticks = new Set<() => void>();
  const deadlines = new Set<{ at: number; expire: () => void }>();
  const bots: TestBot[] = [];
  const server = createLobbyServer(
    () => clock,
    { pick: () => 0, ...options },
    (tick) => {
      ticks.add(tick);
      return () => ticks.delete(tick);
    },
    (expire, delay) => {
      const timer = { at: clock + delay, expire };
      deadlines.add(timer);
      return () => deadlines.delete(timer);
    },
  );
  server.http.listen(0, '127.0.0.1');
  await once(server.http, 'listening');
  const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  async function connect() {
    const bot = new TestBot(
      io(url, {
        forceNew: true,
        reconnection: false,
        transports: ['websocket'],
      }),
    );
    bots.push(bot);
    await bot.next('connect');
    return bot;
  }
  // A request ACK is a per-connection delivery barrier, not a sleep. It counts
  // against the normal request limit and deliberately cannot change membership.
  async function flush() {
    for (const bot of bots.filter((b) => b.socket.connected))
      await bot.request('room:create', { displayName: '' });
  }
  return {
    bots,
    ticks,
    deadlines,
    connect,
    flush,
    get now() {
      return clock;
    },
    setTime(time: number) {
      clock = time;
    },
    async tick(time: number) {
      clock = time;
      for (const timer of [...deadlines]) if (time >= timer.at) timer.expire();
      for (const tick of [...ticks]) tick();
      await flush();
    },
    async room() {
      const group = await Promise.all(Array.from({ length: 4 }, connect));
      const joined = group[0]!.next<RoomJoined>('room:joined');
      await group[0]!.request('room:create', { displayName: 'Host' });
      const { lobby } = await joined;
      for (const [index, bot] of group.slice(1).entries()) {
        const entering = bot.next('room:joined');
        await bot.request('room:join', {
          roomCode: lobby.roomCode,
          displayName: `Bot ${index}`,
        });
        await entering;
      }
      const starts = group.map((b) => b.next<MatchState>('match:state'));
      await group[0]!.request('match:start');
      await Promise.all(starts);
      return {
        group,
        code: lobby.roomCode,
        role(role: Role) {
          const bot = group.find((b) => b.latest().role === role);
          if (!bot) throw new Error(`Missing ${role}`);
          return bot;
        },
      };
    },
    async close() {
      for (const bot of bots) bot.socket.disconnect();
      await server.close();
    },
  };
}
