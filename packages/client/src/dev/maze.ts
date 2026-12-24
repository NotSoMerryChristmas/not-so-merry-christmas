import type { Tile } from '@nsmc/shared';

// Synthetic development fixture only. Rows follow tiles[y][x].
export const maze: readonly (readonly Extract<Tile, 'wall' | 'floor'>[])[] = [
  '#########',
  '#...#...#',
  '#.#.###.#',
  '#.#.....#',
  '#.###.#.#',
  '#.....#.#',
  '#########',
].map((row) => Array.from(row, (cell) => (cell === '#' ? 'wall' : 'floor')));

export const halfWidth = 48;
export const halfHeight = 24;
export const rise = 26;
const padding = 24;
const span = maze.length + maze[0].length;
export const width = span * halfWidth + padding * 2;
export const height = span * halfHeight + rise + padding * 2;

// Center of the floor diamond. Only the presentation rotates the grid.
export function project(x: number, y: number) {
  return {
    x: padding + (maze.length + x - y) * halfWidth,
    y: padding + rise + (1 + x + y) * halfHeight,
  };
}
