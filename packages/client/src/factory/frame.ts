import type { RenderView } from '@nsmc/shared';
import {
  backingScale,
  size,
  tile as drawTile,
  thief,
  type Facing,
} from './art.js';
import type { Textures } from './textures.js';
import { wall, wallShape } from './walls.js';

export function dimensions(view: RenderView) {
  const { width, height } =
    view.kind === 'thief' ? { width: 3, height: 3 } : view.map;
  return { width: width * size, height: height * size };
}

/** Only authorized fields that affect pixels; duration countdowns are UI data. */
export function visualKey(view: RenderView) {
  if (view.kind === 'thief') return JSON.stringify([view.kind, view.cells]);
  if (view.kind === 'navigator')
    return JSON.stringify([view.kind, view.map, view.gift]);
  return JSON.stringify([
    view.kind,
    view.map,
    view.gift,
    view.thiefPosition,
    view.traps.map((t) => [t.x, t.y, t.disabledRemainingMs > 0]),
    view.doors.map((d) => [d.id, d.locked]),
  ]);
}

// Never infer a direction from local cells. A cooldown jump can only
// animate a step in place. Never interpolate old positions or old terrain.
export function stepped(previous: RenderView | null, next: RenderView) {
  if (previous?.kind === 'thief' && next.kind === 'thief')
    return next.moveCooldownMs > previous.moveCooldownMs;
  if (previous?.kind === 'saboteur' && next.kind === 'saboteur')
    return (
      previous.thiefPosition.x !== next.thiefPosition.x ||
      previous.thiefPosition.y !== next.thiefPosition.y
    );
  return false;
}

export function paint(
  c: CanvasRenderingContext2D,
  view: RenderView,
  time: number,
  step: number,
  textures: Textures,
  facing: Facing = 'right',
) {
  void time; // Static pack artwork; no hidden-state-driven effects.
  function at(x: number, y: number) {
    c.setTransform(
      backingScale,
      0,
      0,
      backingScale,
      x * size * backingScale,
      y * size * backingScale,
    );
  }
  if (view.kind === 'thief') {
    // A blocked local cell can also be a locked door or map edge. Never infer
    // true wall connections or read neighbours beyond this authorized view.
    for (const { dx, dy, terrain, decor } of view.cells) {
      at(dx + 1, dy + 1);
      drawTile(c, textures, terrain === 'blocked' ? 'wall' : 'floor');
      if (terrain === 'blocked' && decor) drawTile(c, textures, decor);
    }
    at(1, 1);
    thief(c, textures, step, facing);
    return;
  }
  const { tiles, doors } = view.map;
  tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      at(x, y);
      if (tile === 'wall') wall(c, textures, tiles, x, y);
      else drawTile(c, textures, 'floor');
    }),
  );
  for (const { x, y, decor } of view.map.decorations ?? []) {
    if (
      y >= tiles.length - 1 ||
      tiles[y]?.[x] !== 'wall' ||
      wallShape(tiles, x, y).texture !== 'wallHorizontal' ||
      !['floor', 'door'].includes(tiles[y + 1]?.[x] ?? '')
    )
      continue;
    at(x, y);
    drawTile(c, textures, decor);
  }
  for (const { id, x, y } of doors) {
    at(x, y);
    const locked =
      view.kind === 'saboteur' &&
      view.doors.some((d) => d.id === id && d.locked);
    drawTile(
      c,
      textures,
      view.kind === 'navigator' ? 'neutral' : locked ? 'locked' : 'open',
    );
  }
  at(view.gift.x, view.gift.y);
  drawTile(c, textures, 'gift');
  if (view.kind === 'saboteur') {
    at(view.thiefPosition.x, view.thiefPosition.y);
    thief(c, textures, step, facing);
    for (const { x, y, disabledRemainingMs } of view.traps) {
      at(x, y);
      const occupied = x === view.thiefPosition.x && y === view.thiefPosition.y;
      drawTile(
        c,
        textures,
        occupied
          ? disabledRemainingMs > 0
            ? 'occupiedDisabled'
            : 'occupiedActive'
          : disabledRemainingMs > 0
            ? 'disabled'
            : 'active',
      );
    }
  }
}

export function projectedFacing(
  previous: RenderView | null,
  next: RenderView,
  current: Facing,
): Facing {
  if (previous?.kind === 'saboteur' && next.kind === 'saboteur') {
    const dx = next.thiefPosition.x - previous.thiefPosition.x;
    return dx < 0 ? 'left' : dx > 0 ? 'right' : current;
  }
  return current;
}
