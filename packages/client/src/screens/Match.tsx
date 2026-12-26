import type {
  ActiveMatchState,
  Direction,
  DoorId,
  MatchState,
  OperatorView,
  PhaserAdapter,
  PhaserCallbacks,
  Position,
  Role,
  SaboteurView,
  ThiefView,
  TrapDirection,
  TrapId,
} from '@nsmc/shared';
import { useEffect, useRef, useState } from 'react';
import {
  MapView,
  type CreatePhaserAdapter,
  type MapSource,
} from '../game/MapView.js';
import { selectionRemainingMs, type OperatorSelection } from '../room/store.js';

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
  readonly selection: OperatorSelection | null;
  readonly onSelect: (direction: TrapDirection, kind?: 'trap' | 'door') => void;
  readonly onDisable: () => void;
  readonly onRemoveTrap: (trapId: TrapId) => void;
  readonly onLeave: () => void;
  /** Clock for the selection countdown; tests pass a fixed one. */
  readonly now?: () => number;
}

export function Match(props: Props) {
  const { match } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const active =
    match.view.kind === 'locked' ? null : (match as ActiveMatchState);

  const callbacks: PhaserCallbacks = {
    onMove: props.onMove,
    onPlaceTrap: props.onPlaceTrap,
    onLockDoor: props.onLockDoor,
    onRemoveTrap: props.onRemoveTrap,
  };
  // Navigator tools talk to the mounted adapter; local only, no requests.
  const adapter = useRef<PhaserAdapter | null>(null);
  const [adapterVersion, setAdapterVersion] = useState(0);
  const onAdapter = (next: PhaserAdapter | null) => {
    adapter.current = next;
    setAdapterVersion((version) => version + 1);
  };
  const [zoomed, setZoomed] = useState(false);
  const fullMapRole = match.role === 'navigator' || match.role === 'saboteur';
  const fullMap =
    active?.view.kind === 'navigator' || active?.view.kind === 'saboteur'
      ? active.view.map
      : null;

  // Lockdown removes the focused control; recovery removes the message. Send
  // focus somewhere meaningful instead of letting it fall to the page.
  const lockdown = useRef<HTMLParagraphElement>(null);
  const locked = active === null;
  const lockChanged = useRef(false);
  useEffect(() => {
    if (!lockChanged.current) {
      lockChanged.current = true;
      return;
    }
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    (locked ? lockdown.current : heading.current)?.focus();
  }, [locked]);

  return (
    <section
      aria-labelledby="match-title"
      className={fullMapRole ? 'match match-full-map' : 'match'}
    >
      <h2 id="match-title" ref={heading} tabIndex={-1}>
        You are the {ROLE_NAMES[match.role]}
      </h2>
      <p>{ROLE_GOALS[match.role]}</p>
      {active ? (
        <p className="timer">
          Time left: <strong>{formatClock(active.remainingMs)}</strong>
        </p>
      ) : (
        <p className="lockdown" role="status" tabIndex={-1} ref={lockdown}>
          Lockdown! A trap was triggered. Your controls return when it ends.
        </p>
      )}
      <div role="alert">
        {props.actionError && <p className="error">{props.actionError}</p>}
      </div>

      <div className={fullMapRole ? 'match-workspace' : 'match-flow'}>
        <div className={fullMapRole ? 'match-map-pane' : 'match-flow'}>
          {fullMap && props.createAdapter && (
            <div className="map-bar">
              <button
                type="button"
                className="secondary small"
                aria-pressed={zoomed}
                onClick={() => setZoomed(!zoomed)}
              >
                {zoomed ? 'Fit map' : 'Zoom in'}
              </button>
            </div>
          )}
          {match.role !== 'operator' && (
            <MapView
              source={props.mapSource}
              callbacks={callbacks}
              createAdapter={props.createAdapter}
              label={`${ROLE_NAMES[match.role]} map`}
              local={match.role === 'thief'}
              hidden={!active}
              zoomed={zoomed && fullMap !== null}
              {...(fullMap ? { columns: fullMap.width } : {})}
              interactive={match.role === 'navigator'}
              {...(match.role === 'navigator'
                ? { descriptionId: 'navigator-map-help' }
                : {})}
              onAdapter={onAdapter}
            />
          )}
        </div>
        <div
          className={fullMapRole ? 'match-control-pane' : 'match-flow'}
          role={fullMapRole ? 'region' : undefined}
          aria-label={
            fullMapRole ? `${ROLE_NAMES[match.role]} controls` : undefined
          }
          tabIndex={fullMapRole ? 0 : undefined}
        >
          {active?.view.kind === 'navigator' && (
            // A new adapter starts with no tool, so the buttons start over too.
            <NavigatorTools
              key={adapterVersion}
              adapter={adapter}
              available={props.createAdapter !== undefined}
            />
          )}
          {active?.view.kind === 'thief' && (
            <ThiefControls view={active.view} onMove={props.onMove} />
          )}
          {active?.view.kind === 'operator' && (
            <Scanner
              view={active.view}
              selection={props.selection}
              now={(props.now ?? Date.now)()}
              onSelect={props.onSelect}
              onDisable={props.onDisable}
            />
          )}
          {active?.view.kind === 'saboteur' && (
            <SaboteurPanel
              view={active.view}
              onLockDoor={props.onLockDoor}
              onPlaceTrap={props.onPlaceTrap}
              onRemoveTrap={props.onRemoveTrap}
            />
          )}

          <button
            type="button"
            className="secondary"
            aria-disabled={props.leaving}
            onClick={props.onLeave}
          >
            {props.leaving ? 'Leaving…' : 'Leave match (ends it for everyone)'}
          </button>
        </div>
      </div>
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

function Scanner({
  view,
  selection,
  now,
  onSelect,
  onDisable,
}: {
  readonly view: OperatorView;
  readonly selection: OperatorSelection | null;
  readonly now: number;
  readonly onSelect: (direction: TrapDirection, kind?: 'trap' | 'door') => void;
  readonly onDisable: () => void;
}) {
  const detected = new Set(view.trapDirections);
  const names = TRAP_DIRECTIONS.filter(({ direction }) =>
    detected.has(direction),
  ).map(({ label }) => label);
  const remaining = selection ? selectionRemainingMs(selection, now) : 0;
  const ready = view.abilityCooldownMs <= 0;
  const canDisable = selection !== null && remaining > 0 && ready;
  const selectedName = TRAP_DIRECTIONS.find(
    ({ direction }) => direction === selection?.direction,
  )?.label;

  const cell = ({ direction, label }: (typeof TRAP_DIRECTIONS)[number]) => {
    const hit = detected.has(direction);
    const chosen =
      selection?.kind === 'trap' && selection.direction === direction;
    return (
      <button
        key={direction}
        type="button"
        className={[hit && 'hit', chosen && 'selected']
          .filter(Boolean)
          .join(' ')}
        aria-label={`${label}: ${hit ? 'trap detected' : 'no trap'}`}
        aria-pressed={chosen}
        aria-disabled={!hit && !chosen}
        onClick={() => {
          if (hit || chosen) onSelect(direction);
        }}
      >
        {direction}
      </button>
    );
  };

  return (
    <div className="panel">
      <p aria-live="polite">
        {names.length > 0
          ? `Traps detected: ${names.join(', ')}.`
          : 'No traps detected nearby.'}
      </p>
      <div className="scanner" role="group" aria-label="Scanner directions">
        {TRAP_DIRECTIONS.slice(0, 4).map(cell)}
        <span className="center" aria-hidden="true">
          You
        </span>
        {TRAP_DIRECTIONS.slice(4).map(cell)}
      </div>
      <div role="group" aria-label="Locked door directions">
        <p>Locked doors</p>
        {TRAP_DIRECTIONS.filter(({ direction }) =>
          view.lockedDoorDirections.includes(direction),
        ).map(({ direction, label }) => (
          <button
            key={direction}
            type="button"
            aria-label={label + ': locked door'}
            aria-pressed={
              selection?.kind === 'door' && selection.direction === direction
            }
            onClick={() => onSelect(direction, 'door')}
          >
            Door {direction}
          </button>
        ))}
        {view.lockedDoorDirections.length === 0 && (
          <p>No locked doors detected nearby.</p>
        )}
      </div>
      <p aria-live="polite">
        {!selection
          ? 'Select a trap or locked door direction.'
          : remaining > 0
            ? `Selected: ${selectedName}. Use within ${Math.ceil(remaining / 100) / 10} s.`
            : 'Selection expired. Select a direction again.'}
      </p>
      <button
        type="button"
        aria-disabled={!canDisable}
        onClick={() => {
          if (canDisable) onDisable();
        }}
      >
        {selection?.kind === 'door' ? 'Unlock door' : 'Disable trap'}
      </button>
      <p>{readiness(view.abilityCooldownMs, 'Operator ability is ready.')}</p>
    </div>
  );
}

function NavigatorTools({
  adapter,
  available,
}: {
  readonly adapter: { readonly current: PhaserAdapter | null };
  readonly available: boolean;
}) {
  const [tool, setTool] = useState<'guess' | 'path' | null>(null);
  const choose = (next: 'guess' | 'path') => {
    const chosen = tool === next ? null : next;
    adapter.current?.setNavigatorTool(chosen);
    setTool(chosen);
  };
  return (
    <div className="panel">
      <div className="tools" role="group" aria-label="Planning tools">
        <button
          type="button"
          aria-pressed={tool === 'guess'}
          aria-disabled={!available}
          aria-describedby="navigator-map-help"
          onClick={() => {
            if (available) choose('guess');
          }}
        >
          Guess
        </button>
        <button
          type="button"
          aria-pressed={tool === 'path'}
          aria-disabled={!available}
          aria-describedby="navigator-map-help"
          onClick={() => {
            if (available) choose('path');
          }}
        >
          Path
        </button>
        <button
          type="button"
          className="secondary"
          aria-disabled={!available}
          onClick={() => adapter.current?.clearNavigatorGuess()}
        >
          Clear guess
        </button>
        <button
          type="button"
          className="secondary"
          aria-disabled={!available}
          onClick={() => adapter.current?.clearNavigatorPath()}
        >
          Clear path
        </button>
      </div>
      <p className="hint">
        {tool === 'guess'
          ? 'Tap a floor or door tile to mark where you think the Thief is.'
          : tool === 'path'
            ? 'Tap or drag through neighbouring tiles to draw a route.'
            : 'Marks stay on your screen only; the team does not see them.'}
      </p>
      <p id="navigator-map-help" className="hint">
        Selecting Guess or Path focuses the map. Use arrow keys to move the
        highlighted tile. In Guess mode, press Enter or Space to place the
        marker. In Path mode, press Enter or Space to start, then use arrow keys
        to extend or backtrack one adjacent tile at a time. Mouse, touch, and
        drag still work.
      </p>
    </div>
  );
}

/**
 * Keyboard (and small-screen) alternative to tapping the map: pick a column and
 * row. The server still decides whether the tile is a legal placement.
 */
function PlaceTrap({
  view,
  onPlaceTrap,
}: {
  readonly view: SaboteurView;
  readonly onPlaceTrap: (position: Position) => void;
}) {
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const full = view.traps.length >= view.maxTraps;
  const ready = view.trapPlacementCooldownMs <= 0 && !full;
  const range = (count: number) => Array.from({ length: count }, (_, i) => i);
  return (
    <form
      className="place"
      aria-label="Place a trap by tile"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onPlaceTrap({ x, y });
      }}
    >
      <label htmlFor="trap-x">Column</label>
      <label htmlFor="trap-y">Row</label>
      <select
        id="trap-x"
        value={x}
        onChange={(event) => setX(Number(event.target.value))}
      >
        {range(view.map.width).map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
      <select
        id="trap-y"
        value={y}
        onChange={(event) => setY(Number(event.target.value))}
      >
        {range(view.map.height).map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
      <button type="submit" className="secondary" aria-disabled={!ready}>
        Place trap at ({x}, {y})
      </button>
      {full && <p className="hint">All {view.maxTraps} traps are placed.</p>}
    </form>
  );
}

function SaboteurPanel({
  view,
  onLockDoor,
  onPlaceTrap,
  onRemoveTrap,
}: {
  readonly view: SaboteurView;
  readonly onLockDoor: (doorId: DoorId) => void;
  readonly onPlaceTrap: (position: Position) => void;
  readonly onRemoveTrap: (trapId: TrapId) => void;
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
        Select an empty floor tile on the map, or choose a column and row, to
        place a trap. Select a trap to remove it. Removing does not shorten the
        placement wait.
      </p>
      <PlaceTrap view={view} onPlaceTrap={onPlaceTrap} />
      <ul aria-label="Traps">
        {view.traps.map((trap) => (
          <li key={trap.id}>
            <span className="name">
              Trap at ({trap.x}, {trap.y})
              {trap.disabledRemainingMs > 0
                ? ` – disabled, ${Math.ceil(trap.disabledRemainingMs / 1000)} s`
                : ''}
            </span>
            <button
              type="button"
              className="secondary small"
              aria-label={`Remove trap at (${trap.x}, ${trap.y})`}
              onClick={() => onRemoveTrap(trap.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <p>{readiness(view.doorLockCooldownMs, 'You can lock a door.')}</p>
      <ul aria-label="Doors">
        {view.map.doors.map((door) => {
          const locked = locks.get(door.id)?.locked ?? false;
          const protectedMs =
            locks.get(door.id)?.relockProtectedRemainingMs ?? 0;
          return (
            <li key={door.id}>
              <span className="name">
                Door at ({door.x}, {door.y}){locked ? ' - locked' : ''}
              </span>
              <button
                type="button"
                className="secondary small"
                aria-disabled={!lockReady || locked || protectedMs > 0}
                onClick={() => {
                  if (lockReady && !locked && protectedMs === 0)
                    onLockDoor(door.id);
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
