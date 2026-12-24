import { expect, test } from 'vitest';
import {
  halfHeight,
  halfWidth,
  height,
  maze,
  project,
  rise,
  width,
} from './maze.js';

test('grid directions project to opposite sides of the same diagonal', () => {
  const origin = project(0, 0);
  expect(project(1, 0)).toEqual({
    x: origin.x + halfWidth,
    y: origin.y + halfHeight,
  });
  expect(project(0, 1)).toEqual({
    x: origin.x - halfWidth,
    y: origin.y + halfHeight,
  });
});

test('all fixture tiles have distinct centers and fit including raised edges', () => {
  const centers = new Set<string>();
  expect(new Set(maze.flat())).toEqual(new Set(['wall', 'floor']));
  maze.forEach((row, y) => {
    expect(row).toHaveLength(maze[0].length);
    row.forEach((tile, x) => {
      const point = project(x, y);
      centers.add(JSON.stringify(point));
      expect(point.x - halfWidth).toBeGreaterThanOrEqual(0);
      expect(point.x + halfWidth).toBeLessThanOrEqual(width);
      expect(
        point.y - halfHeight - (tile === 'wall' ? rise : 0),
      ).toBeGreaterThanOrEqual(0);
      expect(point.y + halfHeight).toBeLessThanOrEqual(height);
    });
  });
  expect(centers.size).toBe(maze.flat().length);
});
