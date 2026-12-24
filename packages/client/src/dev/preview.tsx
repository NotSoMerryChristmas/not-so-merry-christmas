import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MazePreview } from './MazePreview.js';

function PreviewPage() {
  const [mounted, setMounted] = useState(true);
  return (
    <>
      <header>
        <h1>Maze preview</h1>
        <button onClick={() => setMounted(!mounted)}>
          {mounted ? 'Unmount' : 'Mount'}
        </button>
      </header>
      <p>Development fixture · Teal walls and gold floors</p>
      {mounted && <MazePreview />}
    </>
  );
}

createRoot(document.getElementById('preview')!).render(
  <StrictMode>
    <PreviewPage />
  </StrictMode>,
);
