import { useLayoutEffect, useRef, useState } from 'react';
import type { PhaserAdapter, RenderView } from '@nsmc/shared';
import { createPhaserAdapter } from '../factory/adapter.js';

export function MazePreview({ view }: { view: RenderView | null }) {
  const host = useRef<HTMLDivElement>(null);
  const adapter = useRef<PhaserAdapter | null>(null);
  const [tool, select] = useState<'guess' | 'path' | null>(null);
  useLayoutEffect(() => {
    const instance = createPhaserAdapter(host.current!, {
      onMove() {},
      onPlaceTrap() {},
      onLockDoor() {},
      onRemoveTrap() {},
    });
    adapter.current = instance;
    return () => {
      instance.destroy();
      adapter.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    adapter.current?.setView(view);
    if (view?.kind !== 'navigator') select(null);
  }, [view]);
  return (
    <>
      {view?.kind === 'saboteur' && (
        <p>
          Installed traps · {view.traps.length} / {view.maxTraps}
        </p>
      )}
      {view?.kind === 'navigator' && (
        <section aria-label="Local planning">
          <p>
            Mark a guess or trace a route one tile at a time. Only you see it.
          </p>
          <nav>
            {(['guess', 'path'] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={mode === tool}
                onClick={() => {
                  const next = mode === tool ? null : mode;
                  adapter.current?.setNavigatorTool(next);
                  select(next);
                }}
              >
                {mode}
              </button>
            ))}
            <button onClick={() => adapter.current?.clearNavigatorGuess()}>
              Clear guess
            </button>
            <button onClick={() => adapter.current?.clearNavigatorPath()}>
              Clear path
            </button>
          </nav>
        </section>
      )}
      <div
        ref={host}
        role="img"
        aria-label={view ? view.kind + ' factory preview' : 'Cleared preview'}
      />
    </>
  );
}
