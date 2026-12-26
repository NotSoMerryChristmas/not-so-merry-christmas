import type { Tile } from '@nsmc/shared';
import { size, tile } from './art.js';
import type { Textures } from './textures.js';

/** Static wall geometry only. Doors never contribute a wall connection. */
export function wallShape(
  tiles: readonly (readonly Tile[])[],
  x: number,
  y: number,
) {
  const n = tiles[y - 1]?.[x] === 'wall';
  const e = tiles[y]?.[x + 1] === 'wall';
  const s = tiles[y + 1]?.[x] === 'wall';
  const w = tiles[y]?.[x - 1] === 'wall';
  const mask =
    Number(n) | (Number(e) << 1) | (Number(s) << 2) | (Number(w) << 3);
  // Clockwise quarter turns: Corner E/S, T W/E/S, End W in the supplied pack.
  switch (mask) {
    case 10:
      return { texture: 'wallHorizontal', turns: 0 } as const;
    case 5:
      return { texture: 'wallVertical', turns: 0 } as const;
    case 6:
      return { texture: 'wallCorner', turns: 0 } as const;
    case 12:
      return { texture: 'wallCorner', turns: 1 } as const;
    case 9:
      return { texture: 'wallCorner', turns: 2 } as const;
    case 3:
      return { texture: 'wallCorner', turns: 3 } as const;
    case 14:
      return { texture: 'wallT', turns: 0 } as const;
    case 13:
      return { texture: 'wallT', turns: 1 } as const;
    case 11:
      return { texture: 'wallT', turns: 2 } as const;
    case 7:
      return { texture: 'wallT', turns: 3 } as const;
    case 15:
      return { texture: 'wallCross', turns: 0 } as const;
    case 8:
      return { texture: 'wallEnd', turns: 0 } as const;
    case 1:
      return { texture: 'wallEnd', turns: 1 } as const;
    case 2:
      return { texture: 'wallEnd', turns: 2 } as const;
    case 4:
      return { texture: 'wallEnd', turns: 3 } as const;
    default:
      return { texture: 'wall', turns: 0 } as const;
  }
}

export function wall(
  c: CanvasRenderingContext2D,
  textures: Textures,
  tiles: readonly (readonly Tile[])[],
  x: number,
  y: number,
) {
  const { texture, turns } = wallShape(tiles, x, y);
  if (turns === 0) return tile(c, textures, texture);
  // Rotate around the tile centre, preserving the caller's backing transform.
  c.save();
  c.translate(size / 2, size / 2);
  c.rotate((turns * Math.PI) / 2);
  c.translate(-size / 2, -size / 2);
  tile(c, textures, texture);
  c.restore();
}
