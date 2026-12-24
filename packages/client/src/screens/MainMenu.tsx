import { FOUR_PLAYER_RULES } from '@nsmc/shared';
import type { FormEvent } from 'react';
import type { Pending } from '../room/store.js';

interface Props {
  readonly name: string;
  readonly focusName: boolean;
  readonly roomCode: string;
  readonly pending: Pending;
  readonly onNameChange: (value: string) => void;
  readonly onRoomCodeChange: (value: string) => void;
  readonly onCreate: () => void;
  readonly onJoin: () => void;
}

export function MainMenu(props: Props) {
  const busy = props.pending !== null;
  const submit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };

  // readOnly / aria-disabled keep keyboard focus in place while loading.
  return (
    <>
      <form onSubmit={submit(props.onCreate)} noValidate>
        <label htmlFor="player-name">Player name</label>
        <input
          id="player-name"
          autoComplete="nickname"
          autoFocus={props.focusName}
          value={props.name}
          readOnly={busy}
          onChange={(event) => props.onNameChange(event.target.value)}
        />
        <button type="submit" aria-disabled={busy}>
          {props.pending === 'create' ? 'Creating room…' : 'Create room'}
        </button>
      </form>

      <form onSubmit={submit(props.onJoin)} noValidate>
        <label htmlFor="room-code">Room code</label>
        <input
          id="room-code"
          className="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={FOUR_PLAYER_RULES.roomCodeLength}
          value={props.roomCode}
          readOnly={busy}
          onChange={(event) =>
            props.onRoomCodeChange(event.target.value.toUpperCase())
          }
        />
        <button type="submit" className="secondary" aria-disabled={busy}>
          {props.pending === 'join' ? 'Joining room…' : 'Join room'}
        </button>
      </form>
    </>
  );
}
