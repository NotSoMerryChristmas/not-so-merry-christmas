import { useRef, useState, useSyncExternalStore } from 'react';
import type { RoomStore } from './room/store.js';
import { Lobby } from './screens/Lobby.js';
import { MainMenu } from './screens/MainMenu.js';

export function App({ store }: { readonly store: RoomStore }) {
  const state = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  );
  // Kept here so inputs survive a trip to the lobby and back.
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');

  // After a lobby, focus returns to the menu instead of falling to the page.
  const visitedLobby = useRef(false);
  if (state.session) visitedLobby.current = true;

  return (
    <main>
      <h1>
        <span aria-hidden="true">🎄 </span>Not So Merry Christmas
      </h1>
      {/* Always mounted so screen readers notice when the message appears. */}
      <div role="alert">
        {state.error && <p className="error">{state.error}</p>}
      </div>
      {state.session ? (
        <Lobby
          session={state.session}
          leaving={state.pending === 'leave'}
          onLeave={() => void store.leave()}
        />
      ) : (
        <MainMenu
          name={name}
          focusName={visitedLobby.current}
          roomCode={roomCode}
          pending={state.pending}
          onNameChange={setName}
          onRoomCodeChange={setRoomCode}
          onCreate={() => void store.create(name)}
          onJoin={() => void store.join(roomCode, name)}
        />
      )}
    </main>
  );
}
