import { backingScale, type Facing } from './art.js';
import { loadTextures, type Textures } from './textures.js';
import Phaser from 'phaser';
import type {
  PhaserAdapter,
  PhaserCallbacks,
  RenderView,
  Position,
} from '@nsmc/shared';
import { drawPlan, extendPath, gridPosition, pickTile } from './planning.js';
import {
  dimensions,
  paint,
  stepped,
  projectedFacing,
  visualKey,
} from './frame.js';

export function createPhaserAdapter(
  container: HTMLElement,
  callbacks: PhaserCallbacks,
  onAnnotation?: () => void,
): PhaserAdapter {
  const previousOverflow = container.style.overflow;
  container.style.overflow = 'auto';
  let view: RenderView | null = null;
  let stepStart = -Infinity;
  let facing: Facing = 'right';
  let textures: Textures | null = null;
  let disposed = false;
  let pixels = '';
  let painted = '';
  let paintedPixels = '';
  let paintedPlan = '';
  let plan = '';
  let game: Phaser.Game | undefined;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let tool: 'guess' | 'path' | null = null;
  let guess: Position | null = null;
  const path: Position[] = [];
  let keyboardCursor: Position | null = null;
  let keyboardFocused = false;
  let pointer: number | null = null;
  let strokeSounded = false;
  let tap: {
    id: number;
    x: number;
    y: number;
    started: number;
    tile: Position;
  } | null = null;

  function firstNavigableTile(): Position | null {
    if (view?.kind !== 'navigator') return null;
    for (let y = 0; y < view.map.height; y++)
      for (let x = 0; x < view.map.width; x++) {
        const tile = view.map.tiles[y]?.[x];
        if (tile === 'floor' || tile === 'door') return { x, y };
      }
    return null;
  }
  function isNavigableTile(position: Position): boolean {
    const tile =
      view?.kind === 'navigator'
        ? view.map.tiles[position.y]?.[position.x]
        : undefined;
    return tile === 'floor' || tile === 'door';
  }
  function updatePlan() {
    const cursor = keyboardFocused && tool ? keyboardCursor : null;
    plan = JSON.stringify([guess, path, cursor]);
  }
  function focusCanvas() {
    if (view?.kind !== 'navigator') return;
    keyboardFocused = true;
    keyboardCursor ??= firstNavigableTile();
    updatePlan();
    draw();
  }
  function blurCanvas() {
    keyboardFocused = false;
    updatePlan();
    draw();
  }
  function keydown(event: KeyboardEvent) {
    if (
      view?.kind !== 'navigator' ||
      !tool ||
      !keyboardFocused ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const delta: Record<string, Position> = {
      ArrowUp: { x: 0, y: -1 },
      ArrowRight: { x: 1, y: 0 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
    };
    const step = delta[event.key];
    if (step) {
      event.preventDefault();
      const current = keyboardCursor ?? firstNavigableTile();
      if (!current) return;
      const next = { x: current.x + step.x, y: current.y + step.y };
      if (!isNavigableTile(next)) return;
      keyboardCursor = next;
      if (tool === 'path' && path.length) {
        const before = path.map((p) => `${p.x},${p.y}`).join(';');
        extendPath(path, next);
        if (before !== path.map((p) => `${p.x},${p.y}`).join(';'))
          onAnnotation?.();
      }
      updatePlan();
      draw();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!keyboardCursor || !isNavigableTile(keyboardCursor)) return;
    if (tool === 'guess') {
      guess = { ...keyboardCursor };
      onAnnotation?.();
    } else if (!path.length) {
      path.push({ ...keyboardCursor });
      onAnnotation?.();
    }
    updatePlan();
    draw();
  }

  function press(event: PointerEvent) {
    if (!view || !event.isPrimary || event.button !== 0) return;
    if (view.kind === 'navigator') return annotate(event);
    const bounds = canvas.getBoundingClientRect();
    if (view.kind === 'thief') {
      const tile = gridPosition({ width: 3, height: 3 }, bounds, event);
      if (!tile || view.moveCooldownMs > 0) return;
      const dx = tile.x - 1,
        dy = tile.y - 1;
      if (Math.abs(dx) + Math.abs(dy) !== 1) return;
      const cell = view.cells.find((c) => c.dx === dx && c.dy === dy);
      if (cell?.terrain !== 'walkable') return;
      if (dx) facing = dx < 0 ? 'left' : 'right';
      callbacks.onMove(
        dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north',
      );
      draw();
      return;
    }

    const tile = pickTile(view.map, bounds, event);
    if (!tile) return;
    tap = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      started: performance.now(),
      tile,
    };
  }

  function move(event: PointerEvent) {
    if (
      tap?.id === event.pointerId &&
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8
    )
      tap = null;
    annotate(event);
  }

  function release(event: PointerEvent) {
    if (pointer === event.pointerId) pointer = null;
    const pending = tap;
    if (pending?.id !== event.pointerId) return;
    endStroke();
    if (
      !pending ||
      view?.kind !== 'saboteur' ||
      !event.isPrimary ||
      event.button !== 0 ||
      performance.now() - pending.started > 500 ||
      Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 8
    )
      return;
    // Recheck the current projection; a snapshot can change legality mid-gesture.
    const tile = pickTile(view.map, canvas.getBoundingClientRect(), event);
    if (!tile || tile.x !== pending.tile.x || tile.y !== pending.tile.y) return;
    const here = (p: Position) => p.x === tile.x && p.y === tile.y;
    // Removal also applies to disabled traps underneath the Thief.
    const trap = view.traps.find(here);
    if (trap) return callbacks.onRemoveTrap(trap.id);
    if (here(view.thiefPosition) || here(view.gift)) return;
    if (view.map.tiles[tile.y][tile.x] === 'door') {
      const door = view.map.doors.find(here);
      if (!door || view.doorLockCooldownMs > 0) return;
      const state = view.doors.find((d) => d.id === door.id);
      if (state && !state.locked && state.relockProtectedRemainingMs === 0)
        callbacks.onLockDoor(door.id);
      return;
    }
    if (view.trapPlacementCooldownMs === 0 && view.traps.length < view.maxTraps)
      callbacks.onPlaceTrap(tile);
  }

  function annotate(event: PointerEvent) {
    if (view?.kind !== 'navigator' || !tool || !event.isPrimary) return;
    if (event.type === 'pointerdown') {
      pointer = event.pointerId;
      strokeSounded = false;
    } else if (
      tool !== 'path' ||
      pointer !== event.pointerId ||
      !(event.buttons & 1)
    )
      return;
    const tile = pickTile(view.map, canvas.getBoundingClientRect(), event);
    if (!tile) return;
    if (tool === 'guess') {
      guess = tile;
      keyboardCursor = tile;
      onAnnotation?.();
    } else {
      const before = path.map((p) => `${p.x},${p.y}`).join(';');
      extendPath(path, tile);
      if (
        !strokeSounded &&
        before !== path.map((p) => `${p.x},${p.y}`).join(';')
      ) {
        strokeSounded = true;
        keyboardCursor = tile;
        onAnnotation?.();
      }
    }
    updatePlan();
    draw();
  }
  function endStroke() {
    pointer = null;
    tap = null;
  }
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('pointerleave', endStroke);
  canvas.addEventListener('focus', focusCanvas);
  canvas.addEventListener('blur', blurCanvas);
  canvas.addEventListener('keydown', keydown);

  function clear() {
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  function draw() {
    if (!view || !game || disposed || !textures) return;
    if (document.hidden) return;
    const now = performance.now();
    const elapsed = now - stepStart;
    const step = reduced.matches || elapsed >= 240 ? 0 : elapsed < 120 ? 1 : 2;
    const stamp = `${step}:${facing}`;
    if (painted === stamp && paintedPixels === pixels && paintedPlan === plan)
      return;
    const { width, height } = dimensions(view);
    if (
      canvas.width !== width * backingScale ||
      canvas.height !== height * backingScale
    )
      game.scale.resize(width * backingScale, height * backingScale);
    canvas.style.width = String(width * backingScale) + 'px';
    canvas.style.height = String(height * backingScale) + 'px';
    context.save();
    clear();
    paint(context, view, reduced.matches ? 0 : now, step, textures, facing);
    if (view.kind === 'navigator')
      drawPlan(
        context,
        path,
        guess,
        backingScale,
        keyboardFocused && tool ? keyboardCursor : null,
      );
    context.restore();
    canvas.style.visibility = 'visible';
    painted = stamp;
    paintedPixels = pixels;
    paintedPlan = plan;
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
      width: 96 * backingScale,
      height: 96 * backingScale,
      transparent: true,
      clearBeforeRender: false,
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
      const hadKeyboardFocus = keyboardFocused;
      keyboardFocused = false;
      guess = null;
      path.length = 0;
      keyboardCursor = null;
      tool = null;
      endStroke();
      canvas.style.touchAction = 'auto';
      canvas.style.cursor = 'default';
      if (hadKeyboardFocus) canvas.blur();
      painted = '';
      plan = '';
      stepStart = -Infinity;
      facing = 'right';
    } else if (stepped(view, next)) stepStart = performance.now();
    if (next) facing = projectedFacing(view, next, facing);
    view = next;
    canvas.tabIndex = next?.kind === 'navigator' && tool !== null ? 0 : -1;
    if (next?.kind === 'navigator') {
      canvas.setAttribute('role', 'application');
      canvas.setAttribute('aria-label', 'Navigator planning map');
      canvas.setAttribute('aria-describedby', 'navigator-map-help');
      canvas.setAttribute(
        'aria-keyshortcuts',
        'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space',
      );
    } else {
      canvas.removeAttribute('role');
      canvas.removeAttribute('aria-label');
      canvas.removeAttribute('aria-describedby');
      canvas.removeAttribute('aria-keyshortcuts');
    }
    const nextPixels = next ? visualKey(next) : '';
    if (!next || pixels !== nextPixels) {
      clear();
      canvas.style.visibility = 'hidden';
      painted = '';
    }
    pixels = nextPixels;
    if (game?.isRunning) draw();
  }
  const cancelTextures = loadTextures(
    (loaded) => {
      if (!disposed) {
        textures = loaded;
        draw();
      }
    },
    () => {
      if (!disposed) console.error('Factory textures failed to load');
    },
  );
  canvas.style.imageRendering = 'pixelated';
  setView(null);
  return {
    setView,
    setNavigatorTool(next) {
      if (view?.kind !== 'navigator') return;
      endStroke();
      tool = next;
      if (next === 'path' && path.length) keyboardCursor = path.at(-1)!;
      else keyboardCursor ??= firstNavigableTile();
      canvas.tabIndex = next ? 0 : -1;
      canvas.style.touchAction = next ? 'none' : 'auto';
      canvas.style.cursor = next ? 'crosshair' : 'default';
      updatePlan();
      if (next) canvas.focus();
      else if (keyboardFocused) canvas.blur();
      draw();
    },
    clearNavigatorGuess() {
      if (view?.kind !== 'navigator') return;
      guess = null;
      updatePlan();
      draw();
    },
    clearNavigatorPath() {
      if (view?.kind !== 'navigator') return;
      endStroke();
      path.length = 0;
      updatePlan();
      draw();
    },
    destroy() {
      if (disposed) return;
      setView(null);
      disposed = true;
      cancelTextures();
      textures = null;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', press);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', release);
      canvas.removeEventListener('pointercancel', endStroke);
      canvas.removeEventListener('pointerleave', endStroke);
      canvas.removeEventListener('focus', focusCanvas);
      canvas.removeEventListener('blur', blurCanvas);
      canvas.removeEventListener('keydown', keydown);
      game?.events.off(Phaser.Core.Events.POST_RENDER, draw);
      game?.destroy(true);
      canvas.remove();
      container.style.overflow = previousOverflow;
      game = undefined;
    },
  };
}
