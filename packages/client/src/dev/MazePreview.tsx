import Phaser from 'phaser';
import { MazeScene } from './MazeScene.js';
import { height, width } from './maze.js';

// React 19 runs the ref cleanup when the host leaves the tree.
export function mountMaze(parent: HTMLDivElement | null) {
  if (!parent) return;
  let game: Phaser.Game | undefined;
  // StrictMode can dispose the first mount before the browser paints.
  const frame = requestAnimationFrame(() => {
    game = new Phaser.Game({
      parent,
      type: Phaser.CANVAS,
      width,
      height,
      backgroundColor: '#102333',
      scene: MazeScene,
      banner: false,
      autoFocus: false,
      audio: { noAudio: true },
      input: { keyboard: false, mouse: false, touch: false },
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    game?.destroy(true);
    game = undefined;
  };
}

export function MazePreview() {
  return (
    <div
      ref={mountMaze}
      role="img"
      aria-label="Angled maze with raised teal walls and gold floors"
    />
  );
}
