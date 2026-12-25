import type { MapDto, RenderView } from '@nsmc/shared';
import {
  crew,
  door,
  floor,
  lamp,
  lights,
  parcel,
  pipe,
  size,
  trap,
  trapBadge,
  wall,
  wreath,
} from './art.js';

export function dimensions(view: RenderView) {
  const { width, height } =
    view.kind === 'thief' ? { width: 3, height: 3 } : view.map;
  return { width: width * size, height: height * size };
}

export function verticalDoor({ tiles }: MapDto, x: number, y: number) {
  const corridor = (x: number, y: number) =>
    ['door', 'floor'].includes(tiles[y]?.[x]);
  return (
    Number(corridor(x, y - 1)) + Number(corridor(x, y + 1)) >
    Number(corridor(x - 1, y)) + Number(corridor(x + 1, y))
  );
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
) {
  const pulse = Math.floor(time / 500) % 2 === 0;
  function at(x: number, y: number) {
    c.setTransform(1, 0, 0, 1, x * size, y * size);
  }
  if (view.kind === 'thief') {
    for (const { dx, dy, terrain } of view.cells) {
      at(dx + 1, dy + 1);
      if (terrain === 'blocked') {
        wall(c);
        // Only local, fully visible straight runs can carry decoration.
        if (
          dy === -1 &&
          dx === 0 &&
          view.cells.filter(
            (cell) => cell.dy === -1 && cell.terrain === 'blocked',
          ).length === 3
        ) {
          wreath(c);
        }
      } else floor(c);
    }
    at(1, 1);
    crew(c, 'thief', step);
    return;
  }
  const { tiles, doors } = view.map;
  tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      at(x, y);
      if (tile === 'wall') {
        wall(c);
        // Only decorate the inside of a straight horizontal wall run.
        if (
          row[x - 1] === 'wall' &&
          row[x + 1] === 'wall' &&
          tiles[y + 1]?.[x] === 'floor' &&
          tiles[y - 1]?.[x] !== 'wall'
        ) {
          const detail = [lamp, pipe, wreath][(x + y) % 3];
          detail(c);
        }
        if (y === 0 && x > 0 && x < row.length - 1) lights(c, pulse);
      } else floor(c);
    }),
  );
  for (const { id, x, y } of doors) {
    at(x, y);
    const locked =
      view.kind === 'saboteur' &&
      view.doors.some((d) => d.id === id && d.lockedRemainingMs > 0);
    door(
      c,
      verticalDoor(view.map, x, y),
      view.kind === 'navigator' ? 'static' : locked ? 'locked' : 'open',
    );
  }
  at(view.gift.x, view.gift.y);
  parcel(c, pulse);
  if (view.kind === 'saboteur') {
    at(view.thiefPosition.x, view.thiefPosition.y);
    crew(c, 'thief', step);
    for (const { x, y, disabledRemainingMs } of view.traps) {
      at(x, y);
      const occupied = x === view.thiefPosition.x && y === view.thiefPosition.y;
      const drawTrap = occupied ? trapBadge : trap;
      drawTrap(c, disabledRemainingMs > 0, pulse);
    }
  }
}
