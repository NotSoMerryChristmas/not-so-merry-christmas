import type { Textures, TextureName } from './textures.js';
export const size = 32;
export const backingScale = 2;
export type Facing = 'right' | 'left';
/** Source detail stays 64px through a 2x backing buffer, with 32px logical destinations. */
export function tile(
  c: CanvasRenderingContext2D,
  textures: Textures,
  name: TextureName,
) {
  c.imageSmoothingEnabled = false;
  c.drawImage(textures[name], 0, 0, size, size);
}
export function thief(
  c: CanvasRenderingContext2D,
  textures: Textures,
  step: number,
  facing: Facing,
) {
  c.imageSmoothingEnabled = false;
  c.drawImage(
    textures.thief,
    step * 64,
    facing === 'left' ? 64 : 0,
    64,
    64,
    0,
    0,
    size,
    size,
  );
}
