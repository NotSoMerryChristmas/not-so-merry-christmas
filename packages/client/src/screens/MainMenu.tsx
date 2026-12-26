import { DEFAULT_BALANCE, FOUR_PLAYER_RULES } from '@nsmc/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Pending } from '../room/store.js';

// Decorative layers only: all text and controls on the menu are real HTML.
const wallArtwork = new URL('./art/menu-wall.svg', import.meta.url).href;
const lampsArtwork = new URL('./art/menu-lamps.svg', import.meta.url).href;
const conveyorArtwork = new URL('./art/menu-conveyor.svg', import.meta.url)
  .href;
const grinchArtwork = new URL('./art/menu-grinch.svg', import.meta.url).href;

export type MenuStep = 'choose' | 'host' | 'join' | 'help';

interface Props {
  readonly name: string;
  /** Returning from a lobby: focus the first menu action, not the page. */
  readonly returning: boolean;
  readonly roomCode: string;
  readonly pending: Pending;
  readonly onNameChange: (value: string) => void;
  readonly onRoomCodeChange: (value: string) => void;
  readonly onCreate: () => void;
  readonly onJoin: () => void;
  /** First step to show; tests use it to render each step. */
  readonly initialStep?: MenuStep;
}

/**
 * The menu is a choice first, not a form: name and room code inputs appear
 * only after choosing to host or join (docs/VISUAL_DESIGN.md).
 */
export function MainMenu(props: Props) {
  const [step, setStep] = useState<MenuStep>(props.initialStep ?? 'choose');
  const busy = props.pending !== null;
  const first = useRef<HTMLButtonElement>(null);
  const back = useRef(false);

  // Returning to the choices moves focus back to them, never to the page.
  useEffect(() => {
    if (step === 'choose' && (props.returning || back.current))
      first.current?.focus();
  }, [step, props.returning]);

  const go = (next: MenuStep) => {
    if (busy) return;
    back.current = next === 'choose';
    setStep(next);
  };
  const submit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };
  const backButton = (
    <button
      type="button"
      className="link"
      aria-disabled={busy}
      onClick={() => go('choose')}
    >
      Back
    </button>
  );
  // readOnly / aria-disabled keep keyboard focus in place while loading.
  const nameField = (
    <>
      <label htmlFor="player-name">Player name</label>
      <input
        id="player-name"
        autoComplete="nickname"
        autoFocus
        value={props.name}
        readOnly={busy}
        onChange={(event) => props.onNameChange(event.target.value)}
      />
    </>
  );

  function controls() {
    if (step === 'host')
      return (
        <form
          className="menu-step"
          onSubmit={submit(props.onCreate)}
          noValidate
          aria-labelledby="host-title"
        >
          <h2 id="host-title">Host a heist</h2>
          {nameField}
          <button type="submit" aria-disabled={busy}>
            {props.pending === 'create' ? 'Creating room…' : 'Create room'}
          </button>
          {backButton}
        </form>
      );

    if (step === 'join')
      return (
        <form
          className="menu-step"
          onSubmit={submit(props.onJoin)}
          noValidate
          aria-labelledby="join-title"
        >
          <h2 id="join-title">Join a heist</h2>
          {nameField}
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
          <button type="submit" aria-disabled={busy}>
            {props.pending === 'join' ? 'Joining room…' : 'Join room'}
          </button>
          {backButton}
        </form>
      );

    if (step === 'help')
      return (
        <section className="menu-step" aria-labelledby="help-title">
          <h2 id="help-title" tabIndex={-1} ref={focusOnMount}>
            How to play
          </h2>
          <ul className="rules">
            <li>
              Four players. Roles are assigned at random when the host starts.
            </li>
            <li>
              The <strong>Thief</strong> sees only the tiles around them and
              moves toward the golden gift.
            </li>
            <li>
              The <strong>Navigator</strong> sees the whole maze and the gift,
              but not the Thief.
            </li>
            <li>
              The <strong>Operator</strong> senses nearby traps and can briefly
              disable one.
            </li>
            <li>
              The <strong>Saboteur</strong> places and removes traps and locks
              doors. The match starts with {DEFAULT_BALANCE.initialTrapCount}{' '}
              traps, leaving{' '}
              {DEFAULT_BALANCE.maxTraps - DEFAULT_BALANCE.initialTrapCount}{' '}
              additional slots (maximum {DEFAULT_BALANCE.maxTraps} installed,
              including disabled traps).
            </li>
            <li>
              A triggered trap locks the heist team for 10 seconds. The heist
              team wins at the gift; the Saboteur wins when the 7-minute timer
              runs out.
            </li>
            <li>There is no in-game chat: talk over voice.</li>
          </ul>
          {backButton}
        </section>
      );

    return (
      <nav className="menu" aria-label="Main menu">
        <button ref={first} type="button" onClick={() => go('host')}>
          Host a heist
        </button>
        <button type="button" className="secondary" onClick={() => go('join')}>
          Join a heist
        </button>
        <button type="button" className="link" onClick={() => go('help')}>
          How to play
        </button>
      </nav>
    );
  }
  return (
    <>
      <div className="menu-artwork" aria-hidden="true">
        <img className="menu-wall" src={wallArtwork} alt="" />
        <img className="menu-lamps" src={lampsArtwork} alt="" />
        <img className="menu-conveyor" src={conveyorArtwork} alt="" />
        <img className="menu-grinch" src={grinchArtwork} alt="" />
      </div>
      <div className="menu-topbar">
        <span>North Pole / Sector 07</span>
        <span className="menu-status">Security active</span>
      </div>
      <header
        className={step === 'choose' ? 'menu-heading' : 'visually-hidden'}
      >
        <h1 className="title">
          <span className="title-top">Not So Merry</span>{' '}
          <span className="title-bottom">Christmas</span>
        </h1>
        <p className="tagline">Steal the gift. Ruin Christmas.</p>
      </header>
      <p className="visually-hidden">
        The Christmas Heist. 4 PLAYERS &middot; 3 VS 1 &middot; 7 MINUTES.
      </p>
      <div
        className={`menu-controls ${
          step === 'choose' ? 'menu-controls-choice' : 'menu-controls-panel'
        }`}
      >
        {controls()}
      </div>
      <p className="menu-operation">Operation: Silent Night</p>
    </>
  );
}

function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}
