import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from './App.js';
import { createMockRoomClient } from './room/mockClient.js';
import { createRoomStore } from './room/store.js';
import { Lobby } from './screens/Lobby.js';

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
      onLeave={() => {}}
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
