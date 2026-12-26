import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { AudioControls } from './AudioControls.js';
import { createPlayback } from './playback.js';
test('compact icon disclosure preserves labelled controls and starts collapsed', () => {
  const html = renderToStaticMarkup(
    <AudioControls
      audio={createPlayback()}
      clear={vi.fn()}
      cancelPending={vi.fn()}
    />,
  );
  expect(html).toContain('aria-label="Sound settings"');
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('aria-controls=');
  expect(html).toMatch(/class="audio-settings-panel" hidden=""/);
  expect(html).toContain('<svg');
  expect(html).toContain('Enable audio');
  expect(html).toContain('aria-pressed="false"');
  expect(html).toContain('Audio volume');
  expect(html).toContain('type="range"');
});
