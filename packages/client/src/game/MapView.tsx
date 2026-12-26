import type { PhaserAdapter, PhaserCallbacks, RenderView } from '@nsmc/shared';
import { useEffect, useRef, type CSSProperties } from 'react';
import { selectMap, type RoomState } from '../room/store.js';

/** Client-side factory from CONTRACTS.md; implemented by the Phaser owner (#25). */
export type CreatePhaserAdapter = (
  container: HTMLElement,
  callbacks: PhaserCallbacks,
) => PhaserAdapter;

/** The part of the room store the map reads. */
export interface MapSource {
  getState(): RoomState;
  subscribe(listener: () => void): () => void;
}

/**
 * Pushes views into an adapter. Every call is a full replacement; a new match
 * is cleared with setView(null) first, because RenderView has no matchId.
 */
export function createViewSync(adapter: PhaserAdapter) {
  let shownMatch: string | null = null;
  return (matchId: string | null, view: RenderView | null) => {
    if (matchId !== shownMatch) {
      adapter.setView(null);
      shownMatch = matchId;
    }
    adapter.setView(view);
  };
}

/**
 * Follows the store directly instead of waiting for a React render, so
 * lockdown, Operator, finish, closure and disconnect clear the world and its
 * input inside the same store update. Returns the cleanup.
 */
export function bindMap(source: MapSource, adapter: PhaserAdapter) {
  const push = createViewSync(adapter);
  let shown: ReturnType<typeof selectMap> | null = null;
  const update = () => {
    const next = selectMap(source.getState());
    // Other store fields (errors, pending) change nothing on the map.
    if (shown && next.matchId === shown.matchId && next.view === shown.view)
      return;
    shown = next;
    push(next.matchId, next.view);
  };
  update();
  const unsubscribe = source.subscribe(update);
  return () => {
    unsubscribe();
    adapter.setView(null);
  };
}

interface Props {
  readonly source: MapSource;
  readonly callbacks: PhaserCallbacks;
  readonly createAdapter: CreatePhaserAdapter | undefined;
  readonly label: string;
  /** Thief's 3×3 view is drawn larger and centred; full maps fit the width. */
  readonly local?: boolean;
  /** Hides the (already cleared) map box, e.g. during lockdown. */
  readonly hidden?: boolean;
  /** Draw full maps at a fixed, tappable tile size and scroll the box. */
  readonly zoomed?: boolean;
  /** Map width in tiles, for the zoomed size. */
  readonly columns?: number;
  /** Makes the Navigator canvas an interactive, keyboard-accessible surface. */
  readonly interactive?: boolean;
  readonly descriptionId?: string;
  /** Receives the mounted adapter (null after destroy) for Navigator tools. */
  readonly onAdapter?: (adapter: PhaserAdapter | null) => void;
}

export function MapView({
  source,
  callbacks,
  createAdapter,
  label,
  local = false,
  hidden = false,
  zoomed = false,
  columns,
  interactive = false,
  descriptionId,
  onAdapter,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  // Callbacks are installed once per mount; they read the latest props.
  const latest = useRef(callbacks);
  latest.current = callbacks;
  const report = useRef(onAdapter);
  report.current = onAdapter;

  useEffect(() => {
    const element = container.current;
    if (!element || !createAdapter) return;
    const stable: PhaserCallbacks = {
      onMove: (direction) => latest.current.onMove(direction),
      onPlaceTrap: (position) => latest.current.onPlaceTrap(position),
      onLockDoor: (doorId) => latest.current.onLockDoor(doorId),
      onRemoveTrap: (trapId) => latest.current.onRemoveTrap(trapId),
    };
    const adapter = createAdapter(element, stable);
    const unbind = bindMap(source, adapter);
    report.current?.(adapter);
    return () => {
      report.current?.(null);
      unbind();
      adapter.destroy();
    };
  }, [createAdapter, source]);

  if (!createAdapter)
    return hidden ? null : (
      <p className="map-pending" role="status">
        Map view is not available in this build.
      </p>
    );
  return (
    <div
      className={`${local ? 'map map-local' : zoomed ? 'map map-zoomed' : 'map'}${interactive ? ' map-interactive' : ''}`}
      style={
        columns === undefined
          ? undefined
          : ({ '--columns': columns } as CSSProperties)
      }
      hidden={hidden}
      ref={container}
      role={interactive ? 'group' : 'img'}
      aria-label={label}
      {...(interactive && descriptionId
        ? { 'aria-describedby': descriptionId }
        : {})}
    />
  );
}
