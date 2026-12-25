import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MazePreview } from './MazePreview.js';
import { crew, size } from '../factory/art.js';
import {
  previewSnapshot,
  transitions,
  type Transition,
  type Example,
} from './maze.js';

const portraits = (['thief', 'navigator', 'operator', 'saboteur'] as const).map(
  (role) => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    crew(tile.getContext('2d')!, role, 0);
    return (
      <img
        key={role}
        width="48"
        height="48"
        src={tile.toDataURL()}
        alt={role}
        title={role}
      />
    );
  },
);

function PreviewPage() {
  const [mounted, setMounted] = useState(true);
  const [role, select] = useState<Example>('saboteur');
  const [alternate, toggle] = useState(false);
  const [state, setState] = useState<Transition>('active');
  const snapshot = previewSnapshot(role, alternate, state);
  const view =
    snapshot?.kind === 'locked' || snapshot?.kind === 'operator'
      ? null
      : snapshot;
  return (
    <>
      <header>
        <div>
          <h1>Midnight Factory</h1>
          <p>COAL CREW · DEVELOPMENT PREVIEW</p>
        </div>
        <div>{portraits}</div>
      </header>
      <nav>
        {(['saboteur', 'navigator', 'thief', 'clear'] as const).map(
          (example) => (
            <button
              key={example}
              aria-pressed={role === example}
              onClick={() => {
                select(example);
                setState('active');
                toggle(false);
              }}
            >
              {example}
            </button>
          ),
        )}
        <button disabled={!mounted || !view} onClick={() => toggle(!alternate)}>
          Next snapshot
        </button>
        <button onClick={() => setMounted(!mounted)}>
          {mounted ? 'Unmount' : 'Mount'}
        </button>
      </nav>
      {mounted && role !== 'clear' && (
        <label>
          Simulated state{' '}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as Transition);
              if (role !== 'saboteur') toggle(false);
            }}
          >
            {transitions.map((value) => (
              <option key={value} value={value}>
                {value === 'locked' ? 'Heist lockdown' : value}
              </option>
            ))}
          </select>
        </label>
      )}
      {mounted && <MazePreview view={view} />}
    </>
  );
}
createRoot(document.getElementById('preview')!).render(
  <StrictMode>
    <PreviewPage />
  </StrictMode>,
);
