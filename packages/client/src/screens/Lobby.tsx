import { FOUR_PLAYER_RULES, type RoomJoined } from '@nsmc/shared';
import { useEffect, useRef } from 'react';

interface Props {
  readonly session: RoomJoined;
  readonly leaving: boolean;
  readonly starting: boolean;
  readonly onLeave: () => void;
  readonly onStart: () => void;
}

export function Lobby({ session, leaving, starting, onLeave, onStart }: Props) {
  const { lobby, playerId } = session;
  const isHost = lobby.hostId === playerId;
  const full = lobby.players.length === FOUR_PLAYER_RULES.capacity;
  const heading = useRef<HTMLHeadingElement>(null);
  // Move focus to the new screen for keyboard and screen reader users.
  useEffect(() => heading.current?.focus(), []);

  return (
    <section aria-labelledby="lobby-title">
      <h2 id="lobby-title" ref={heading} tabIndex={-1}>
        Lobby
      </h2>
      <p>
        Room code: <strong className="code">{lobby.roomCode}</strong>
      </p>
      <p aria-live="polite">
        Players: {lobby.players.length} / {FOUR_PLAYER_RULES.capacity}
      </p>
      <ul>
        {lobby.players.map((player) => (
          <li key={player.playerId}>
            <span className="name">{player.displayName}</span>
            {player.playerId === playerId && <span className="tag">You</span>}
            {player.playerId === lobby.hostId && (
              <span className="tag">Host</span>
            )}
          </li>
        ))}
      </ul>
      {isHost ? (
        <button
          type="button"
          aria-disabled={!full || starting}
          aria-describedby="start-hint"
          onClick={() => {
            if (full) onStart();
          }}
        >
          {starting ? 'Starting…' : 'Start match'}
        </button>
      ) : null}
      <p id="start-hint" className="hint">
        {full
          ? isHost
            ? 'Everyone is here. Roles are assigned when the match starts.'
            : 'Waiting for the host to start the match.'
          : `Waiting for ${FOUR_PLAYER_RULES.capacity} players.`}
      </p>
      <button
        type="button"
        className="secondary"
        aria-disabled={leaving}
        onClick={onLeave}
      >
        {leaving ? 'Leaving…' : 'Leave room'}
      </button>
    </section>
  );
}
