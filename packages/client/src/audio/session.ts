import type { MatchState } from '@nsmc/shared';
import type { RoomClient, RoomEvent, RoomResult } from '../room/client.js';
import type { Cue } from './playback.js';

export interface AudioSink {
  play(cue: Cue): void;
  reset(music: boolean): void;
}
export type AudioAction = 'move' | 'disable' | 'place' | 'remove' | 'lock';
export function createAudioSession(sink: AudioSink) {
  let previous: MatchState | null = null;
  let member: string | null = null;
  let result: string | null = null;
  let epoch = 0;
  const pending = new Map<AudioAction, string | undefined>();
  function clear(music: boolean) {
    epoch++;
    pending.clear();
    previous = null;
    sink.reset(music);
  }
  return {
    cancelPending() {
      epoch++;
      pending.clear();
    },
    clear() {
      clear(false);
      member = result = null;
    },
    async action(
      action: AudioAction,
      request: () => Promise<RoomResult>,
      target?: string,
    ) {
      const before = previous,
        version = epoch;
      const response = await request();
      if (
        response.ok &&
        before &&
        previous === before &&
        version === epoch &&
        before.view.kind !== 'locked'
      )
        pending.set(action, target);
      return response;
    },
    annotate() {
      if (previous?.view.kind === 'navigator') sink.play('pencil');
    },
    event(event: RoomEvent) {
      if (event.type === 'closed' || event.type === 'disconnected') {
        clear(false);
        member = result = null;
        return;
      }
      if (event.type === 'joined') {
        if (member !== event.payload.playerId) {
          clear(true);
          member = event.payload.playerId;
          result = null;
          sink.play('room-joined');
        }
      }
      if (event.type === 'finished') {
        if (
          !member ||
          result === event.payload.matchId ||
          previous?.matchId !== event.payload.matchId
        )
          return;
        result = event.payload.matchId;
        clear(false);
        sink.play(
          event.payload.winner === 'heist' ? 'gift-secured' : 'clock-out',
        );
      }
      if (event.type !== 'match' || !member || result) return;
      const next = event.payload,
        old = previous;
      if (
        !old ||
        old.matchId !== next.matchId ||
        old.role !== next.role ||
        old.view.kind === 'locked' ||
        next.view.kind === 'locked'
      ) {
        clear(next.view.kind !== 'locked');
        previous = next;
        return;
      }
      const a = old.view,
        b = next.view;
      if (
        a.kind === 'thief' &&
        b.kind === 'thief' &&
        pending.has('move') &&
        b.moveCooldownMs > a.moveCooldownMs
      )
        sink.play('boot');
      if (
        a.kind === 'operator' &&
        b.kind === 'operator' &&
        pending.has('disable') &&
        b.abilityCooldownMs > a.abilityCooldownMs
      )
        sink.play('relay');
      if (a.kind === 'saboteur' && b.kind === 'saboteur') {
        if (
          pending.has('place') &&
          b.trapPlacementCooldownMs > a.trapPlacementCooldownMs
        )
          sink.play('spring-set');
        if (
          pending.has('remove') &&
          a.traps.some((t) => t.id === pending.get('remove')) &&
          !b.traps.some((t) => t.id === pending.get('remove'))
        )
          sink.play('spring-release');
        if (
          pending.has('lock') &&
          b.doors.some(
            (d) =>
              d.id === pending.get('lock') &&
              d.locked &&
              a.doors.some((o) => o.id === d.id && !o.locked),
          )
        )
          sink.play('bolt');
      }
      pending.clear();
      previous = next;
    },
  };
}
export function withAudio(
  client: RoomClient,
  session: ReturnType<typeof createAudioSession>,
): RoomClient {
  return {
    ...client,
    subscribe(listener) {
      return client.subscribe((event) => {
        session.event(event);
        listener(event);
      });
    },
    move(direction) {
      return session.action('move', () => client.move(direction));
    },
    placeTrap(position) {
      return session.action('place', () => client.placeTrap(position));
    },
    lockDoor(id) {
      return session.action('lock', () => client.lockDoor(id), id);
    },
    disable(direction, scanToken) {
      return session.action('disable', () =>
        client.disable(direction, scanToken),
      );
    },
    unlockDoor(direction, scanToken) {
      session.cancelPending();
      return client.unlockDoor(direction, scanToken);
    },
    removeTrap(id) {
      return session.action('remove', () => client.removeTrap(id), id);
    },
  };
}
