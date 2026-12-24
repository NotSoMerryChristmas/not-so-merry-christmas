import Phaser from 'phaser';
import {
  halfHeight as h,
  halfWidth as w,
  maze,
  project,
  rise,
} from './maze.js';

export class MazeScene extends Phaser.Scene {
  create() {
    const brush = this.add.graphics();
    // Row-major order draws both rear neighbours before each tile.
    maze.forEach((row, y) => {
      row.forEach((tile, x) => {
        const center = project(x, y);
        const wall = tile === 'wall';
        brush.save().translateCanvas(center.x, center.y);
        if (wall) {
          for (const side of [-1, 1]) {
            brush
              .fillStyle(side === -1 ? 0x237578 : 0x164458)
              .fillPoints(
                [
                  new Phaser.Math.Vector2(side * w, -rise),
                  new Phaser.Math.Vector2(side * w, 0),
                  new Phaser.Math.Vector2(0, h),
                  new Phaser.Math.Vector2(0, h - rise),
                ],
                true,
              );
          }
          brush.translateCanvas(0, -rise);
        }
        const face = [
          new Phaser.Math.Vector2(0, -h),
          new Phaser.Math.Vector2(w, 0),
          new Phaser.Math.Vector2(0, h),
          new Phaser.Math.Vector2(-w, 0),
        ];
        brush.fillStyle(wall ? 0x70d8cd : 0xffd99e).fillPoints(face, true);
        brush.lineStyle(2, wall ? 0x369897 : 0xd89b66).strokePoints(face, true);
        brush.restore();
      });
    });
  }
}
