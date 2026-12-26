import type { DecorPlacement, Tile } from '@nsmc/shared';

// Fixed server-only placements. Repeat the same motifs in both halves.
const placements: readonly DecorPlacement[] = [
  { x: 2, y: 2, decor: 'bell' },
  { x: 6, y: 2, decor: 'candy' },
  { x: 10, y: 2, decor: 'control' },
  { x: 14, y: 2, decor: 'lamp' },
  { x: 18, y: 2, decor: 'sign' },
  { x: 4, y: 6, decor: 'vent' },
  { x: 8, y: 6, decor: 'wreath' },
  { x: 12, y: 6, decor: 'bell' },
  { x: 16, y: 6, decor: 'candy' },
  { x: 2, y: 12, decor: 'bell' },
  { x: 6, y: 12, decor: 'candy' },
  { x: 10, y: 12, decor: 'control' },
  { x: 14, y: 12, decor: 'lamp' },
  { x: 18, y: 12, decor: 'sign' },
  { x: 4, y: 16, decor: 'vent' },
  { x: 8, y: 16, decor: 'wreath' },
  { x: 12, y: 16, decor: 'bell' },
  { x: 16, y: 16, decor: 'candy' },
];

export function wallDecorations(tiles: Tile[][]) {
  return placements.filter(
    ({ x, y }) => y < tiles.length - 1 && tiles[y]?.[x] === 'wall',
  );
}
