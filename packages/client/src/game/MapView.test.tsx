import type { PhaserAdapter, RenderView } from '@nsmc/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { createViewSync, MapView } from './MapView.js';

function fakeAdapter() {
  const views: (RenderView | null)[] = [];
  const adapter: PhaserAdapter = {
    setNavigatorTool: () => {},
    clearNavigatorGuess: () => {},
    clearNavigatorPath: () => {},
    setView: (view) => void views.push(view),
    destroy: () => {},
  };
  return { adapter, views };
}

const thief: RenderView = { kind: 'thief', cells: [], moveCooldownMs: 0 };
const moved: RenderView = { kind: 'thief', cells: [], moveCooldownMs: 900 };

test('views are pushed whole; a new match is cleared first', () => {
  const { adapter, views } = fakeAdapter();
  const sync = createViewSync(adapter);
  sync('m1', thief);
  sync('m1', moved);
  sync('m1', null);
  sync('m2', thief);
  expect(views).toEqual([null, thief, moved, null, null, thief]);
});

test('without a Phaser factory the map area says so instead of drawing', () => {
  const html = renderToStaticMarkup(
    <MapView
      source={{
        getState: () => {
          throw new Error('not read without an adapter');
        },
        subscribe: () => () => {},
      }}
      createAdapter={undefined}
      label="Thief map"
      callbacks={{
        onMove: () => {},
        onPlaceTrap: () => {},
        onLockDoor: () => {},
        onRemoveTrap: () => {},
      }}
    />,
  );
  expect(html).toContain('role="status"');
  expect(html).toContain('Map view is not available');
});

test('interactive Navigator map exposes its keyboard help to assistive technology', () => {
  const html = renderToStaticMarkup(
    <MapView
      source={{
        getState: () => {
          throw new Error('not read during static rendering');
        },
        subscribe: () => () => {},
      }}
      createAdapter={() => fakeAdapter().adapter}
      label="Navigator map"
      interactive
      descriptionId="navigator-map-help"
      callbacks={{
        onMove: () => {},
        onPlaceTrap: () => {},
        onLockDoor: () => {},
        onRemoveTrap: () => {},
      }}
    />,
  );
  expect(html).toContain('class="map map-interactive"');
  expect(html).toContain('role="group"');
  expect(html).toContain('aria-label="Navigator map"');
  expect(html).toContain('aria-describedby="navigator-map-help"');
});
