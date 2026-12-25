import type { PhaserAdapter, PhaserCallbacks, RenderView } from '@nsmc/shared';
import { useEffect, useRef } from 'react';

/** Client-side factory from CONTRACTS.md; implemented by the Phaser owner (#25). */
export type CreatePhaserAdapter = (
  container: HTMLElement,
  callbacks: PhaserCallbacks,
) => PhaserAdapter;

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

interface Props {
  readonly matchId: string;
  /** null during lockdown: the adapter clears world, caches and input. */
  readonly view: RenderView | null;
  readonly callbacks: PhaserCallbacks;
  readonly createAdapter: CreatePhaserAdapter | undefined;
  readonly label: string;
}

export function MapView({
  matchId,
  view,
  callbacks,
  createAdapter,
  label,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const sync = useRef<ReturnType<typeof createViewSync> | null>(null);
  // Callbacks are installed once per mount; they read the latest props.
  const latest = useRef({ matchId, view, callbacks });
  latest.current = { matchId, view, callbacks };

  useEffect(() => {
    const element = container.current;
    if (!element || !createAdapter) return;
    const stable: PhaserCallbacks = {
      onMove: (direction) => latest.current.callbacks.onMove(direction),
      onPlaceTrap: (position) => latest.current.callbacks.onPlaceTrap(position),
      onLockDoor: (doorId) => latest.current.callbacks.onLockDoor(doorId),
      onRemoveTrap: (trapId) => latest.current.callbacks.onRemoveTrap(trapId),
    };
    const adapter = createAdapter(element, stable);
    const push = createViewSync(adapter);
    sync.current = push;
    push(latest.current.matchId, latest.current.view);
    return () => {
      sync.current = null;
      adapter.setView(null);
      adapter.destroy();
    };
  }, [createAdapter]);

  useEffect(() => {
    sync.current?.(matchId, view);
  }, [matchId, view]);

  if (!createAdapter)
    return (
      <p className="map-pending" role="status">
        Map view is not available in this build yet.
      </p>
    );
  return <div className="map" ref={container} role="img" aria-label={label} />;
}
