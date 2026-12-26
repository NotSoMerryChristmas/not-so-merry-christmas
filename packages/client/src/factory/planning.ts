import type { MapDto, Position } from '@nsmc/shared';
import { size } from './art.js';

export function gridPosition(
  map: Pick<MapDto, 'width' | 'height'>,
  bounds: DOMRect,
  event: PointerEvent,
): Position | null {
  const x = Math.floor(
    ((event.clientX - bounds.left) * map.width) / bounds.width,
  );
  const y = Math.floor(
    ((event.clientY - bounds.top) * map.height) / bounds.height,
  );
  return x >= 0 && x < map.width && y >= 0 && y < map.height ? { x, y } : null;
}

export function pickTile(map: MapDto, bounds: DOMRect, event: PointerEvent) {
  const point = gridPosition(map, bounds, event);
  if (!point) return null;
  const tile = map.tiles[point.y]?.[point.x];
  return tile === 'floor' || tile === 'door' ? point : null;
}

export function extendPath(path: Position[], tile: Position) {
  const last = path.at(-1);
  if (last && Math.abs(last.x - tile.x) + Math.abs(last.y - tile.y) !== 1)
    return;
  const index = path.findIndex((p) => p.x === tile.x && p.y === tile.y);
  if (index >= 0) path.length = index + 1;
  else path.push(tile);
}

export function drawPlan(
  c: CanvasRenderingContext2D,
  path: readonly Position[],
  guess: Position | null,
  scale = 1,
  cursor: Position | null = null,
) {
  if (!path.length && !guess && !cursor) return;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const center = (v: number) => v * size + size / 2;
  for (const [i, tile] of path.entries()) {
    const previous = path[i - 1] ?? tile;
    const x = center(tile.x),
      y = center(tile.y);
    const left = Math.min(x, center(previous.x)),
      top = Math.min(y, center(previous.y));
    c.fillStyle = '#70f4df';
    c.fillRect(
      left - 2,
      top - 2,
      Math.abs(x - center(previous.x)) + 4,
      Math.abs(y - center(previous.y)) + 4,
    );
    c.fillStyle = '#101d24';
    c.fillRect(x - 1, y - 1, 2, 2);
  }
  if (guess) {
    c.translate(guess.x * size, guess.y * size);
    for (const x of [3, 23])
      for (const y of [3, 23]) {
        c.fillStyle = '#101d24';
        c.fillRect(x - 1, y - 1, 8, 8);
        c.fillStyle = '#ffe98b';
        c.fillRect(x, y, 6, 6);
      }
  }
  if (cursor) {
    c.strokeStyle = '#101d24';
    c.lineWidth = 4;
    c.strokeRect(cursor.x * size + 1, cursor.y * size + 1, size - 2, size - 2);
    c.strokeStyle = '#ffe98b';
    c.lineWidth = 2;
    c.strokeRect(cursor.x * size + 3, cursor.y * size + 3, size - 6, size - 6);
  }
}
