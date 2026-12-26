import { useRef, useState, useSyncExternalStore } from 'react';
import type { CreatePhaserAdapter } from './game/MapView.js';
import type { RoomStore } from './room/store.js';
import { Finished } from './screens/Finished.js';
import { Lobby } from './screens/Lobby.js';
import { MainMenu } from './screens/MainMenu.js';
import { Match } from './screens/Match.js';

interface Props {
  readonly store: RoomStore;
  /** Phaser factory for role maps; tests leave it out to skip the canvas. */
  readonly createAdapter?: CreatePhaserAdapter;
}

export function App({ store, createAdapter }: Props) {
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

  const leaving = state.pending === 'leave';
  const onLeave = () => void store.leave();

  function screen() {
    if (!state.session)
      return (
        <MainMenu
          name={name}
          returning={visitedLobby.current}
          roomCode={roomCode}
          pending={state.pending}
          onNameChange={setName}
          onRoomCodeChange={setRoomCode}
          onCreate={() => void store.create(name)}
          onJoin={() => void store.join(roomCode, name)}
        />
      );
    if (state.result)
      return (
        <Finished
          result={state.result}
          role={state.role}
          leaving={leaving}
          onLeave={onLeave}
        />
      );
    if (state.match)
      return (
        <Match
          // A new match remounts the screen, its map and its local state.
          key={state.match.matchId}
          match={state.match}
          actionError={state.actionError}
          leaving={leaving}
          createAdapter={createAdapter}
          mapSource={store}
          onMove={(direction) => void store.move(direction)}
          onPlaceTrap={(position) => void store.placeTrap(position)}
          onLockDoor={(doorId) => void store.lockDoor(doorId)}
          selection={state.selection}
          onSelect={(direction, kind) => store.select(direction, kind)}
          onDisable={() => void store.disable()}
          onRemoveTrap={(trapId) => void store.removeTrap(trapId)}
          onLeave={onLeave}
        />
      );
    return (
      <Lobby
        session={state.session}
        leaving={leaving}
        starting={state.pending === 'start'}
        onLeave={onLeave}
        onStart={() => void store.start()}
      />
    );
  }

  return (
    <main
      className={
        [
          state.match && 'wide',
          (state.match?.role === 'navigator' ||
            state.match?.role === 'saboteur') &&
            'role-map-screen',
          !state.session && 'menu-screen',
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }
    >
      {state.session && (
        <h1 className="title">
          <span className="title-top">Not So Merry</span>{' '}
          <span className="title-bottom">Christmas</span>
        </h1>
      )}
      {/* Always mounted so screen readers notice when the message appears. */}
      <div role="alert">
        {state.error && <p className="error">{state.error}</p>}
      </div>
      {screen()}
    </main>
  );
}
