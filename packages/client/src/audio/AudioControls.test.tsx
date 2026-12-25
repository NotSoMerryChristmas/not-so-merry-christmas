import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { AudioControls } from './AudioControls.js';
import { createPlayback } from './playback.js';
test('compact native disclosure preserves labelled controls and starts collapsed', () => {
  const html = renderToStaticMarkup(
    <AudioControls
      audio={createPlayback()}
      clear={vi.fn()}
      cancelPending={vi.fn()}
    />,
  );
  expect(html).toContain('<summary>Sound settings</summary>');
  expect(html).not.toContain('<details open');
  expect(html).toContain('Enable audio');
  expect(html).toContain('aria-pressed="false"');
  expect(html).toContain('Audio volume');
  expect(html).toContain('type="range"');
});
