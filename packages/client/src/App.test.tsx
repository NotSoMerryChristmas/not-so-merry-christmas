import type { LobbyState, MatchState } from '@nsmc/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from './App.js';
import { createMockRoomClient } from './room/mockClient.js';
import { createRoomStore } from './room/store.js';
import { Finished } from './screens/Finished.js';
import { Lobby } from './screens/Lobby.js';
import { formatClock, Match, readiness } from './screens/Match.js';

test('main menu has labelled inputs and both flows', () => {
  const store = createRoomStore(createMockRoomClient());
  const html = renderToStaticMarkup(<App store={store} />);
  expect(html).toContain('for="player-name"');
  expect(html).toContain('for="room-code"');
  expect(html).toContain('Create room');
  expect(html).toContain('Join room');
});

test('lobby marks host and self, and renders names as text', () => {
  const html = renderToStaticMarkup(
    <Lobby
      leaving={false}
      starting={false}
      onLeave={() => {}}
      onStart={() => {}}
      session={{
        playerId: 'b',
        lobby: {
          roomCode: 'ABC234',
          hostId: 'a',
          players: [
            { playerId: 'a', displayName: '<b>Elf</b>' },
            { playerId: 'b', displayName: 'Sena' },
          ],
        },
      }}
    />,
  );
  expect(html).toContain('&lt;b&gt;Elf&lt;/b&gt;');
  expect(html).toContain('>Host<');
  expect(html).toContain('>You<');
});

const four: LobbyState = {
  roomCode: 'ABC234',
  hostId: 'a',
  players: ['a', 'b', 'c', 'd'].map((playerId) => ({
    playerId,
    displayName: playerId,
  })),
};

function lobbyHtml(playerId: string, lobby: LobbyState) {
  return renderToStaticMarkup(
    <Lobby
      session={{ playerId, lobby }}
      leaving={false}
      starting={false}
      onLeave={() => {}}
      onStart={() => {}}
    />,
  );
}

test('only the host sees Start, enabled only with four players', () => {
  expect(lobbyHtml('a', four)).toContain('aria-disabled="false"');
  expect(lobbyHtml('a', four)).toContain('Start match');
  expect(lobbyHtml('b', four)).not.toContain('Start match');
  expect(lobbyHtml('b', four)).toContain('Waiting for the host');
  const three = { ...four, players: four.players.slice(0, 3) };
  expect(lobbyHtml('a', three)).toContain('Waiting for 4 players.');
  expect(lobbyHtml('a', three)).toMatch(
    /aria-disabled="true"[^>]*>Start match/,
  );
});

function matchHtml(match: MatchState) {
  return renderToStaticMarkup(
    <Match
      match={match}
      actionError={null}
      leaving={false}
      createAdapter={undefined}
      mapSource={{
        getState: () => {
          throw new Error('not read without an adapter');
        },
        subscribe: () => () => {},
      }}
      onMove={() => {}}
      onPlaceTrap={() => {}}
      onLockDoor={() => {}}
      onLeave={() => {}}
    />,
  );
}

test('thief screen shows timer, open paths and move controls', () => {
  const html = matchHtml({
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 61_500,
    role: 'thief',
    view: {
      kind: 'thief',
      cells: [
        { dx: 0, dy: -1, terrain: 'walkable' },
        { dx: 1, dy: 0, terrain: 'blocked' },
      ],
      moveCooldownMs: 0,
    },
  });
  expect(html).toContain('You are the Thief');
  expect(html).toContain('1:02');
  expect(html).toContain('Open paths: north.');
  expect(html).toContain('>North<');
});

test('locked heist screen shows no timer, map or controls', () => {
  const html = matchHtml({
    matchId: 'm1',
    phase: 'playing',
    role: 'thief',
    view: { kind: 'locked' },
  });
  expect(html).toContain('Lockdown!');
  expect(html).not.toContain('Time left');
  expect(html).not.toContain('>North<');
});

test('operator sees only scanner directions and readiness, no map', () => {
  const html = matchHtml({
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 1000,
    role: 'operator',
    view: {
      kind: 'operator',
      scanToken: 'token',
      trapDirections: ['NE', 'S'],
      abilityCooldownMs: 2_300,
    },
  });
  expect(html).toContain('Traps detected: North-east, South.');
  expect(html).toContain('Ready in 2.3 s');
  expect(html).not.toContain('map');
  expect(html).not.toContain('token');
});

test('saboteur lists doors with lock state', () => {
  const html = matchHtml({
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 1000,
    role: 'saboteur',
    view: {
      kind: 'saboteur',
      maxTraps: 10,
      map: {
        width: 3,
        height: 1,
        tiles: [['floor', 'door', 'floor']],
        doors: [{ id: 'd1', x: 1, y: 0 }],
      },
      gift: { x: 2, y: 0 },
      thiefPosition: { x: 0, y: 0 },
      traps: [{ id: 't1', x: 2, y: 0, disabledRemainingMs: 0 }],
      doors: [{ id: 'd1', lockedRemainingMs: 4_200 }],
      trapPlacementCooldownMs: 0,
      doorLockCooldownMs: 0,
    },
  });
  expect(html).toContain('Traps: 1 / 10.');
  expect(html).toContain('Door at (1, 0) – locked, 5 s');
});

test('result screen tells each side the outcome', () => {
  const result = {
    matchId: 'm1',
    winner: 'saboteur',
    reason: 'time_expired',
  } as const;
  const props = { result, leaving: false, onLeave: () => {} };
  expect(
    renderToStaticMarkup(<Finished {...props} role="saboteur" />),
  ).toContain('You won!');
  expect(renderToStaticMarkup(<Finished {...props} role="thief" />)).toContain(
    'You lost',
  );
});

test('clock and readiness texts round up', () => {
  expect(formatClock(600_000)).toBe('10:00');
  expect(formatClock(59_001)).toBe('1:00');
  expect(formatClock(0)).toBe('0:00');
  expect(readiness(0, 'Ready')).toBe('Ready');
  expect(readiness(901, 'Ready')).toBe('Ready in 1 s');
});
