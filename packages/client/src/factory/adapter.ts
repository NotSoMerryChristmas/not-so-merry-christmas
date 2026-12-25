import Phaser from 'phaser';
import type {
  PhaserAdapter,
  PhaserCallbacks,
  RenderView,
  Position,
} from '@nsmc/shared';
import { drawPlan, extendPath, pickTile } from './planning.js';
import { dimensions, paint, stepped } from './frame.js';

// Controls belong to the live integration. This renderer never issues actions.
export const createPhaserAdapter: (
  container: HTMLElement,
  callbacks: PhaserCallbacks,
) => PhaserAdapter = (container) => {
  let view: RenderView | null = null;
  let stepStart = -Infinity;
  let disposed = false;
  let game: Phaser.Game | undefined;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let tool: 'guess' | 'path' | null = null;
  let guess: Position | null = null;
  const path: Position[] = [];
  let pointer: number | null = null;

  function annotate(event: PointerEvent) {
    if (view?.kind !== 'navigator' || !tool || !event.isPrimary) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      pointer = event.pointerId;
    } else if (
      tool !== 'path' ||
      pointer !== event.pointerId ||
      !(event.buttons & 1)
    )
      return;
    const tile = pickTile(view.map, canvas.getBoundingClientRect(), event);
    if (!tile) return;
    if (tool === 'guess') guess = tile;
    else extendPath(path, tile);
    draw();
  }
  function endStroke() {
    pointer = null;
  }
  canvas.addEventListener('pointerdown', annotate);
  canvas.addEventListener('pointermove', annotate);
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('pointerleave', endStroke);

  function clear() {
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  function draw() {
    if (!view || !game || disposed) return;
    const { width, height } = dimensions(view);
    if (canvas.width !== width || canvas.height !== height)
      game.scale.resize(width, height);
    const now = performance.now();
    const elapsed = now - stepStart;
    const step = reduced.matches || elapsed >= 240 ? 0 : elapsed < 120 ? 1 : 2;
    context.save();
    clear();
    paint(context, view, reduced.matches ? 0 : now, step);
    if (view.kind === 'navigator') drawPlan(context, path, guess);
    context.restore();
    canvas.style.visibility = 'visible';
  }

  class FactoryScene extends Phaser.Scene {
    create() {
      if (disposed) return;
      this.game.events.on(Phaser.Core.Events.POST_RENDER, draw);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        this.game.events.off(Phaser.Core.Events.POST_RENDER, draw),
      );
    }
  }

  const frame = requestAnimationFrame(() => {
    game = new Phaser.Game({
      parent: container,
      canvas,
      type: Phaser.CANVAS,
      width: 96,
      height: 96,
      transparent: true,
      scene: FactoryScene,
      banner: false,
      autoFocus: false,
      pixelArt: true,
      audio: { noAudio: true },
      input: { keyboard: false, mouse: false, touch: false },
      fps: { target: 30, limit: 30 },
    });
  });

  function setView(next: RenderView | null) {
    if (disposed) return;
    if (!next || next.kind !== view?.kind) {
      stepStart = -Infinity;
      guess = null;
      path.length = 0;
      tool = null;
      endStroke();
      canvas.style.touchAction = 'auto';
      canvas.style.cursor = 'default';
    } else if (stepped(view, next)) stepStart = performance.now();
    view = next;
    clear();
    canvas.style.visibility = 'hidden';
    if (game?.isRunning) draw();
  }
  setView(null);
  return {
    setView,
    setNavigatorTool(next) {
      if (view?.kind !== 'navigator') return;
      endStroke();
      tool = next;
      canvas.style.touchAction = next ? 'none' : 'auto';
      canvas.style.cursor = next ? 'crosshair' : 'default';
    },
    clearNavigatorGuess() {
      if (view?.kind !== 'navigator') return;
      guess = null;
      draw();
    },
    clearNavigatorPath() {
      if (view?.kind !== 'navigator') return;
      endStroke();
      path.length = 0;
      draw();
    },
    destroy() {
      if (disposed) return;
      setView(null);
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', annotate);
      canvas.removeEventListener('pointermove', annotate);
      canvas.removeEventListener('pointerup', endStroke);
      canvas.removeEventListener('pointercancel', endStroke);
      canvas.removeEventListener('pointerleave', endStroke);
      game?.events.off(Phaser.Core.Events.POST_RENDER, draw);
      game?.destroy(true);
      canvas.remove();
      game = undefined;
    },
  };
};
