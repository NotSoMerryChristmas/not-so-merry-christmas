import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LobbyState, MatchState } from '@nsmc/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from './App.js';
import { fixture } from './dev/maze.js';
import type { CreatePhaserAdapter } from './game/MapView.js';
import { createMockRoomClient } from './room/mockClient.js';
import {
  createRoomStore,
  type OperatorSelection,
  type Pending,
} from './room/store.js';
import { Finished } from './screens/Finished.js';
import { Lobby } from './screens/Lobby.js';
import { MainMenu, type MenuStep } from './screens/MainMenu.js';
import { formatClock, Match, readiness } from './screens/Match.js';

const heistVictory = new URL(
  './screens/art/heist-victory-v2.svg',
  import.meta.url,
).href;
const saboteurVictory = new URL(
  './screens/art/saboteur-victory-v2.svg',
  import.meta.url,
).href;
const styles = readFileSync(
  fileURLToPath(new URL('./styles.css', import.meta.url)),
  'utf8',
);

test('main menu offers choices first, with no exposed form', () => {
  const store = createRoomStore(createMockRoomClient());
  const html = renderToStaticMarkup(<App store={store} />);
  expect(html).toContain('Not So Merry');
  expect(html).toContain('Steal the gift. Ruin Christmas.');
  expect(html).toContain('>Host a heist<');
  expect(html).toContain('>Join a heist<');
  expect(html).toContain('>How to play<');
  expect(html).not.toContain('<input');
  expect(html).toContain('The Christmas Heist');
  expect(html).toContain('4 PLAYERS \u00b7 3 VS 1 \u00b7 7 MINUTES');
  expect(html).toMatch(/class="menu-artwork" aria-hidden="true"/);
  expect(html).toContain('class="menu-controls menu-controls-choice"');
  expect(html).toContain('class="menu-heading"');
  expect(html.match(/<h1/g)).toHaveLength(1);
});

test('menu keeps artwork proportional, controls visible and audio top right', () => {
  const rule = (selector: string) =>
    styles.match(new RegExp(`\\n${selector} \\{([^}]*)\\}`))?.[1] ?? '';
  expect(rule('\\.menu-wall')).toContain('object-fit: cover;');
  expect(rule('\\.menu-grinch')).toContain('height: auto;');
  expect(styles).not.toContain('color: transparent');
  expect(rule('body:has\\(main\\.menu-screen\\) \\.audio-settings')).toContain(
    'right: 0.5rem;',
  );
});

test('menu artwork carries no text or drawn controls', () => {
  for (const name of ['wall', 'lamps', 'conveyor', 'grinch']) {
    const svg = readFileSync(
      new URL(`./screens/art/menu-${name}.svg`, import.meta.url),
      'utf8',
    );
    expect(svg).not.toContain('<text');
  }
});

function menuHtml(step: MenuStep, pending: Pending = null) {
  return renderToStaticMarkup(
    <MainMenu
      name=""
      returning={false}
      roomCode=""
      pending={pending}
      onNameChange={() => {}}
      onRoomCodeChange={() => {}}
      onCreate={() => {}}
      onJoin={() => {}}
      initialStep={step}
    />,
  );
}

test('host asks only for a name; join asks for name and room code', () => {
  const host = menuHtml('host');
  expect(host).toContain('for="player-name"');
  expect(host).not.toContain('for="room-code"');
  expect(host).toContain('>Create room<');
  expect(host).toContain('>Back<');

  const join = menuHtml('join');
  expect(join).toContain('for="player-name"');
  expect(join).toContain('for="room-code"');
  expect(join).toContain('>Join room<');
});

test('a pending request keeps inputs focusable and disables Back', () => {
  const html = menuHtml('host', 'create');
  expect(html).toContain('readOnly=""');
  expect(html).toContain('Creating room…');
  expect(html).toMatch(/aria-disabled="true"[^>]*>Back</);
});

test('how to play explains the four roles and the win conditions', () => {
  const html = menuHtml('help');
  for (const role of ['Thief', 'Navigator', 'Operator', 'Saboteur'])
    expect(html).toContain(role);
  expect(html).toContain('7-minute timer');
  expect(html).toContain('10 traps');
  expect(html).toContain('maximum 15 installed');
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

function matchHtml(
  match: MatchState,
  selection: OperatorSelection | null = null,
  createAdapter?: CreatePhaserAdapter,
) {
  return renderToStaticMarkup(
    <Match
      match={match}
      actionError={null}
      leaving={false}
      createAdapter={createAdapter}
      mapSource={{
        getState: () => {
          throw new Error('not read without an adapter');
        },
        subscribe: () => () => {},
      }}
      onMove={() => {}}
      onPlaceTrap={() => {}}
      onLockDoor={() => {}}
      selection={selection}
      onSelect={() => {}}
      onDisable={() => {}}
      onRemoveTrap={() => {}}
      onLeave={() => {}}
      now={() => 1000}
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
  // The cleared map box stays mounted but is hidden until recovery.
  const withMap = matchHtml(
    {
      matchId: 'm1',
      phase: 'playing',
      role: 'thief',
      view: { kind: 'locked' },
    },
    null,
    () => {
      throw new Error('static render does not mount the map');
    },
  );
  expect(withMap).toMatch(/class="map map-local" hidden=""/);
  // The message can take focus when the focused control disappears.
  expect(html).toMatch(/class="lockdown" role="status" tabindex="-1"/i);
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
      lockedDoorDirections: [],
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
      maxTraps: 15,
      map: {
        width: 3,
        height: 1,
        tiles: [['floor', 'door', 'floor']],
        doors: [{ id: 'd1', x: 1, y: 0 }],
      },
      gift: { x: 2, y: 0 },
      thiefPosition: { x: 0, y: 0 },
      traps: [{ id: 't1', x: 2, y: 0, disabledRemainingMs: 0 }],
      doors: [{ id: 'd1', locked: true, relockProtectedRemainingMs: 0 }],
      trapPlacementCooldownMs: 0,
      doorLockCooldownMs: 0,
    },
  });
  expect(html).toContain('Traps: 1 / 15.');
  expect(html).toContain('Door at (1, 0) - locked');
  expect(html).toContain('Trap at (2, 0)');
  expect(html).toContain('aria-label="Remove trap at (2, 0)"');
  // Keyboard alternative to tapping the map.
  expect(html).toContain('for="trap-x"');
  expect(html).toContain('for="trap-y"');
  expect(html).toContain('Place trap at (0, 0)');
});

test('full maps can be zoomed for precise taps; the Thief view cannot', () => {
  const adapter = () => {
    throw new Error('static render does not mount the map');
  };
  const navigator: MatchState = {
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 1000,
    role: 'navigator',
    view: {
      kind: 'navigator',
      map: {
        width: 3,
        height: 1,
        tiles: [['floor', 'floor', 'floor']],
        doors: [],
      },
      gift: { x: 0, y: 0 },
    },
  };
  const html = matchHtml(navigator, null, adapter);
  expect(html).toMatch(/aria-pressed="false"[^>]*>Zoom in/);
  expect(html).toContain('style="--columns:3"');
  const thief = matchHtml(
    {
      matchId: 'm1',
      phase: 'playing',
      remainingMs: 1000,
      role: 'thief',
      view: { kind: 'thief', cells: [], moveCooldownMs: 0 },
    },
    null,
    adapter,
  );
  expect(thief).not.toContain('Zoom in');
});

const operatorState: MatchState = {
  matchId: 'm1',
  phase: 'playing',
  remainingMs: 1000,
  role: 'operator',
  view: {
    kind: 'operator',
    scanToken: 'token',
    trapDirections: ['NE'],
    lockedDoorDirections: [],
    abilityCooldownMs: 0,
  },
};

test('operator can choose only detected directions', () => {
  const html = matchHtml(operatorState);
  expect(html).toMatch(
    /aria-label="North-east: trap detected" aria-pressed="false" aria-disabled="false"/,
  );
  expect(html).toMatch(
    /aria-label="South: no trap" aria-pressed="false" aria-disabled="true"/,
  );
  expect(html).toContain('Select a trap or locked door direction.');
  expect(html).toMatch(/aria-disabled="true"[^>]*>Disable trap/);
});

test('operator sees the selection countdown and an expired selection', () => {
  const live = matchHtml(operatorState, {
    kind: 'trap',
    receivedAt: 0,
    direction: 'NE',
    scanToken: 'token',
    expiresAt: 4200,
  });
  expect(live).toContain('Selected: North-east. Use within 3.2 s.');
  expect(live).toMatch(/aria-pressed="true"/);
  expect(live).toMatch(/aria-disabled="false"[^>]*>Disable trap/);

  const expired = matchHtml(operatorState, {
    kind: 'trap',
    receivedAt: 0,
    direction: 'NE',
    scanToken: 'token',
    expiresAt: 1000,
  });
  expect(expired).toContain('Selection expired. Select a direction again.');
  expect(expired).toMatch(/aria-disabled="true"[^>]*>Disable trap/);
});

test('navigator gets local planning tools', () => {
  const navigator: MatchState = {
    matchId: 'm1',
    phase: 'playing',
    remainingMs: 1000,
    role: 'navigator',
    view: {
      kind: 'navigator',
      map: { width: 1, height: 1, tiles: [['floor']], doors: [] },
      gift: { x: 0, y: 0 },
    },
  };
  const html = matchHtml(navigator, null, () => {
    throw new Error('static render does not mount the map');
  });
  expect(html).toContain('aria-label="Planning tools"');
  expect(html).toMatch(/aria-pressed="false" aria-disabled="false"[^>]*>Guess/);
  expect(html).toContain('aria-describedby="navigator-map-help"');
  expect(html).toContain('Use arrow keys to move the highlighted tile.');
  expect(html).toContain('press Enter or Space to start');
  expect(html).toContain('Clear path');
  expect(html).toContain('Marks stay on your screen only');
  // Without a map factory the tools cannot do anything.
  expect(matchHtml(navigator)).toMatch(
    /aria-pressed="false" aria-disabled="true"[^>]*>Guess/,
  );
});

test('result screen selects decorative art from the authoritative winner', () => {
  const heistResult = {
    matchId: 'm1',
    winner: 'heist',
    reason: 'gift_reached',
  } as const;
  const saboteurResult = {
    matchId: 'm1',
    winner: 'saboteur',
    reason: 'time_expired',
  } as const;
  const props = { leaving: false, onLeave: () => {} };
  const heistHtml = renderToStaticMarkup(
    <Finished {...props} result={heistResult} role="thief" />,
  );
  const saboteurHtml = renderToStaticMarkup(
    <Finished {...props} result={saboteurResult} role="saboteur" />,
  );

  expect(heistHtml).toContain('You won!');
  expect(heistHtml).toContain(
    'The Thief reached the golden gift. The heist team wins.',
  );
  expect(heistHtml).toContain(`src="${heistVictory}"`);
  expect(heistHtml).not.toContain(`src="${saboteurVictory}"`);
  expect(heistHtml).toMatch(/<img[^>]*alt=""[^>]*aria-hidden="true"/);
  expect(saboteurHtml).toContain('You won!');
  expect(saboteurHtml).toContain('Time ran out. The Saboteur wins.');
  expect(saboteurHtml).toContain(`src="${saboteurVictory}"`);
  expect(saboteurHtml).not.toContain(`src="${heistVictory}"`);
  expect(saboteurHtml).toMatch(/<img[^>]*alt=""[^>]*aria-hidden="true"/);
  expect(heistHtml.indexOf('finished-copy')).toBeLessThan(
    heistHtml.indexOf('finished-illustration'),
  );
  expect(
    renderToStaticMarkup(
      <Finished {...props} result={heistResult} role="saboteur" />,
    ),
  ).toContain('You lost');
});

test('result artwork switches to a single-column stack at mobile widths', () => {
  expect(styles).toMatch(
    /\.finished-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(8rem,\s*11rem\)/,
  );
  expect(styles).toMatch(
    /@media\s*\(max-width:\s*40rem\)\s*\{[\s\S]*?\.finished-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
  );
});

test('clock and readiness texts round up', () => {
  expect(formatClock(420_000)).toBe('7:00');
  expect(formatClock(59_001)).toBe('1:00');
  expect(formatClock(0)).toBe('0:00');
  expect(readiness(0, 'Ready')).toBe('Ready');
  expect(readiness(901, 'Ready')).toBe('Ready in 1 s');
});

test('door radar is a separate labelled target category and selected action is Unlock', () => {
  const state = {
    ...operatorState,
    view: {
      ...operatorState.view,
      kind: 'operator' as const,
      scanToken: 'token',
      trapDirections: ['NE' as const],
      lockedDoorDirections: ['NE' as const],
      abilityCooldownMs: 0,
    },
  };
  const html = matchHtml(state, {
    kind: 'door',
    direction: 'NE',
    scanToken: 'token',
    receivedAt: 0,
    expiresAt: 4200,
  });
  expect(html).toContain('aria-label="North-east: trap detected"');
  expect(html).toContain('aria-label="North-east: locked door"');
  expect(html).toContain('Door NE');
  expect(html).toMatch(/aria-disabled="false"[^>]*>Unlock door/);
});

test.each(['navigator', 'saboteur'] as const)(
  '%s groups map and accessible controls for responsive desktop layout',
  (role) => {
    const view = fixture(role, false)!;
    const state = {
      matchId: 'layout',
      phase: 'playing',
      remainingMs: 420000,
      role,
      view,
    } as MatchState;
    const html = matchHtml(state, null, () => {
      throw Error('static render');
    });
    expect(html).toContain('class="match match-full-map"');
    expect(html).toContain('class="match-map-pane"');
    expect(html).toContain('class="match-control-pane" role="region"');
    expect(html.indexOf('match-map-pane')).toBeLessThan(
      html.indexOf('match-control-pane'),
    );
    expect(html).toContain('Zoom in');
  },
);

test('locked Navigator retains no map, timer or controls in the desktop workspace', () => {
  const html = matchHtml(
    {
      matchId: 'locked',
      phase: 'playing',
      role: 'navigator',
      view: { kind: 'locked' },
    },
    null,
    () => {
      throw Error('static render');
    },
  );
  expect(html).not.toContain('Time left');
  expect(html).not.toContain('Planning tools');
  expect(html).not.toContain('Zoom in');
  expect(html).toContain('hidden=""');
});
