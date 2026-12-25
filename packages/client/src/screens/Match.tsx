import type {
  ActiveMatchState,
  Direction,
  DoorId,
  MatchState,
  OperatorView,
  PhaserCallbacks,
  Position,
  Role,
  SaboteurView,
  ThiefView,
  TrapDirection,
} from '@nsmc/shared';
import { useEffect, useRef } from 'react';
import {
  MapView,
  type CreatePhaserAdapter,
  type MapSource,
} from '../game/MapView.js';

export const ROLE_NAMES: Readonly<Record<Role, string>> = {
  thief: 'Thief',
  navigator: 'Navigator',
  operator: 'Operator',
  saboteur: 'Saboteur',
};

const ROLE_GOALS: Readonly<Record<Role, string>> = {
  thief: 'Reach the golden gift. You only see the tiles around you.',
  navigator: 'Guide the Thief to the gift using the map.',
  operator: 'Warn the team about nearby traps.',
  saboteur: 'Stop the heist until time runs out.',
};

const MOVES: readonly { direction: Direction; label: string }[] = [
  { direction: 'north', label: 'North' },
  { direction: 'west', label: 'West' },
  { direction: 'east', label: 'East' },
  { direction: 'south', label: 'South' },
];

const KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'north',
  ArrowRight: 'east',
  ArrowDown: 'south',
  ArrowLeft: 'west',
  w: 'north',
  d: 'east',
  s: 'south',
  a: 'west',
};

const TRAP_DIRECTIONS: readonly { direction: TrapDirection; label: string }[] =
  [
    { direction: 'NW', label: 'North-west' },
    { direction: 'N', label: 'North' },
    { direction: 'NE', label: 'North-east' },
    { direction: 'W', label: 'West' },
    { direction: 'E', label: 'East' },
    { direction: 'SW', label: 'South-west' },
    { direction: 'S', label: 'South' },
    { direction: 'SE', label: 'South-east' },
  ];

export function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export function readiness(ms: number, ready: string): string {
  return ms <= 0 ? ready : `Ready in ${Math.ceil(ms / 100) / 10} s`;
}

interface Props {
  readonly match: MatchState;
  readonly actionError: string | null;
  readonly leaving: boolean;
  readonly createAdapter: CreatePhaserAdapter | undefined;
  /** The store; the map follows it directly so clears are synchronous. */
  readonly mapSource: MapSource;
  readonly onMove: (direction: Direction) => void;
  readonly onPlaceTrap: (position: Position) => void;
  readonly onLockDoor: (doorId: DoorId) => void;
  readonly onLeave: () => void;
}

export function Match(props: Props) {
  const { match } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const active =
    match.view.kind === 'locked' ? null : (match as ActiveMatchState);

  // Navigator trap removal and planning tools belong to #26; not wired here.
  const callbacks: PhaserCallbacks = {
    onMove: props.onMove,
    onPlaceTrap: props.onPlaceTrap,
    onLockDoor: props.onLockDoor,
    onRemoveTrap: () => {},
  };

  return (
    <section aria-labelledby="match-title" className="match">
      <h2 id="match-title" ref={heading} tabIndex={-1}>
        You are the {ROLE_NAMES[match.role]}
      </h2>
      <p>{ROLE_GOALS[match.role]}</p>
      {active ? (
        <p className="timer">
          Time left: <strong>{formatClock(active.remainingMs)}</strong>
        </p>
      ) : (
        <p className="lockdown" role="status">
          Lockdown! A trap was triggered. Your controls return when it ends.
        </p>
      )}
      <div role="alert">
        {props.actionError && <p className="error">{props.actionError}</p>}
      </div>

      {match.role !== 'operator' && (
        <MapView
          source={props.mapSource}
          callbacks={callbacks}
          createAdapter={props.createAdapter}
          label={`${ROLE_NAMES[match.role]} map`}
        />
      )}
      {active?.view.kind === 'thief' && (
        <ThiefControls view={active.view} onMove={props.onMove} />
      )}
      {active?.view.kind === 'operator' && <Scanner view={active.view} />}
      {active?.view.kind === 'saboteur' && (
        <SaboteurPanel view={active.view} onLockDoor={props.onLockDoor} />
      )}

      <button
        type="button"
        className="secondary"
        aria-disabled={props.leaving}
        onClick={props.onLeave}
      >
        {props.leaving ? 'Leaving…' : 'Leave match (ends it for everyone)'}
      </button>
    </section>
  );
}

function ThiefControls({
  view,
  onMove,
}: {
  readonly view: ThiefView;
  readonly onMove: (direction: Direction) => void;
}) {
  const ready = view.moveCooldownMs <= 0;
  const latest = useRef({ ready, onMove });
  latest.current = { ready, onMove };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      const direction =
        KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!direction) return;
      event.preventDefault();
      // Skip while the projected cooldown runs; the server still decides.
      if (latest.current.ready) latest.current.onMove(direction);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const open = (dx: number, dy: number) =>
    view.cells.some(
      (cell) => cell.dx === dx && cell.dy === dy && cell.terrain === 'walkable',
    );
  const openPaths = [
    open(0, -1) && 'north',
    open(1, 0) && 'east',
    open(0, 1) && 'south',
    open(-1, 0) && 'west',
  ].filter(Boolean);

  return (
    <div className="panel">
      <p aria-live="polite">
        Open paths: {openPaths.length > 0 ? openPaths.join(', ') : 'none'}.{' '}
        {readiness(view.moveCooldownMs, 'You can move.')}
      </p>
      <div className="moves" role="group" aria-label="Move">
        {MOVES.map(({ direction, label }) => (
          <button
            key={direction}
            type="button"
            className={`move-${direction}`}
            aria-disabled={!ready}
            onClick={() => {
              if (ready) onMove(direction);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="hint">Arrow keys or W A S D also move.</p>
    </div>
  );
}

function Scanner({ view }: { readonly view: OperatorView }) {
  const detected = new Set(view.trapDirections);
  const names = TRAP_DIRECTIONS.filter(({ direction }) =>
    detected.has(direction),
  ).map(({ label }) => label);
  return (
    <div className="panel">
      <p aria-live="polite">
        {names.length > 0
          ? `Traps detected: ${names.join(', ')}.`
          : 'No traps detected nearby.'}
      </p>
      <div className="scanner" aria-hidden="true">
        {TRAP_DIRECTIONS.slice(0, 4).map(({ direction }) => (
          <span
            key={direction}
            className={detected.has(direction) ? 'hit' : ''}
          >
            {direction}
          </span>
        ))}
        <span className="center">You</span>
        {TRAP_DIRECTIONS.slice(4).map(({ direction }) => (
          <span
            key={direction}
            className={detected.has(direction) ? 'hit' : ''}
          >
            {direction}
          </span>
        ))}
      </div>
      <p>{readiness(view.abilityCooldownMs, 'Disable ability is ready.')}</p>
    </div>
  );
}

function SaboteurPanel({
  view,
  onLockDoor,
}: {
  readonly view: SaboteurView;
  readonly onLockDoor: (doorId: DoorId) => void;
}) {
  const lockReady = view.doorLockCooldownMs <= 0;
  const locks = new Map(view.doors.map((door) => [door.id, door]));
  return (
    <div className="panel">
      <p>
        Traps: {view.traps.length} / {view.maxTraps}.{' '}
        {readiness(view.trapPlacementCooldownMs, 'You can place a trap.')}
      </p>
      <p className="hint">
        Select an empty floor tile on the map to place a trap.
      </p>
      <p>{readiness(view.doorLockCooldownMs, 'You can lock a door.')}</p>
      <ul aria-label="Doors">
        {view.map.doors.map((door) => {
          const lockedMs = locks.get(door.id)?.lockedRemainingMs ?? 0;
          return (
            <li key={door.id}>
              <span className="name">
                Door at ({door.x}, {door.y})
                {lockedMs > 0
                  ? ` – locked, ${Math.ceil(lockedMs / 1000)} s`
                  : ''}
              </span>
              <button
                type="button"
                className="secondary small"
                aria-disabled={!lockReady || lockedMs > 0}
                onClick={() => {
                  if (lockReady && lockedMs <= 0) onLockDoor(door.id);
                }}
              >
                Lock
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
