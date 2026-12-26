import type { DecorPlacement, Tile } from '@nsmc/shared';

// Server-private fixed layout: 36 placements, repeating seven motifs across regions.
const placements: readonly DecorPlacement[] = [
  { x: 2, y: 0, decor: 'bell' },
  { x: 6, y: 0, decor: 'candy' },
  { x: 12, y: 0, decor: 'control' },
  { x: 18, y: 0, decor: 'lamp' },
  { x: 3, y: 2, decor: 'sign' },
  { x: 11, y: 2, decor: 'vent' },
  { x: 17, y: 2, decor: 'wreath' },
  { x: 7, y: 4, decor: 'bell' },
  { x: 9, y: 4, decor: 'candy' },
  { x: 15, y: 4, decor: 'control' },
  { x: 1, y: 6, decor: 'lamp' },
  { x: 5, y: 6, decor: 'sign' },
  { x: 10, y: 6, decor: 'vent' },
  { x: 14, y: 6, decor: 'wreath' },
  { x: 3, y: 8, decor: 'bell' },
  { x: 7, y: 8, decor: 'candy' },
  { x: 12, y: 8, decor: 'control' },
  { x: 17, y: 8, decor: 'lamp' },
  { x: 3, y: 10, decor: 'sign' },
  { x: 9, y: 10, decor: 'vent' },
  { x: 16, y: 10, decor: 'wreath' },
  { x: 1, y: 12, decor: 'bell' },
  { x: 6, y: 12, decor: 'candy' },
  { x: 11, y: 12, decor: 'control' },
  { x: 17, y: 12, decor: 'lamp' },
  { x: 3, y: 14, decor: 'sign' },
  { x: 8, y: 14, decor: 'vent' },
  { x: 15, y: 14, decor: 'wreath' },
  { x: 3, y: 16, decor: 'bell' },
  { x: 5, y: 16, decor: 'candy' },
  { x: 10, y: 16, decor: 'control' },
  { x: 14, y: 16, decor: 'lamp' },
  { x: 1, y: 18, decor: 'sign' },
  { x: 7, y: 18, decor: 'vent' },
  { x: 12, y: 18, decor: 'wreath' },
  { x: 17, y: 18, decor: 'bell' },
];

export function wallDecorations(tiles: Tile[][]) {
  return placements.filter(
    ({ x, y }) =>
      y < tiles.length - 1 &&
      tiles[y]?.[x] === 'wall' &&
      tiles[y]?.[x - 1] === 'wall' &&
      tiles[y]?.[x + 1] === 'wall' &&
      tiles[y - 1]?.[x] !== 'wall' &&
      (tiles[y + 1]?.[x] === 'floor' || tiles[y + 1]?.[x] === 'door'),
  );
}
