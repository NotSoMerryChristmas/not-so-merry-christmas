import { loadTextures, type Textures } from '../factory/textures.js';
vi.mock('../factory/textures.js', () => ({
  loadTextures: vi.fn((ready: (t: Textures) => void) => {
    ready({} as Textures);
    return vi.fn();
  }),
}));
import { afterEach, expect, test, vi } from 'vitest';
import { createPhaserAdapter } from '../factory/adapter.js';
import { fixture } from './maze.js';
import { paint } from '../factory/frame.js';
import { createViewSync } from '../game/MapView.js';

const destroy = vi.fn();
const frames = new Set<() => void>();
vi.mock('../factory/frame.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../factory/frame.js')>()),
  paint: vi.fn(),
}));
vi.mock('phaser', () => ({
  default: {
    Core: { Events: { POST_RENDER: 'postrender' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    Scene: class {},
    Game: class {
      isRunning = true;
      scale = { resize: vi.fn() };
      events = {
        on: (_: string, fn: () => void) => frames.add(fn),
        off: (_: string, fn: () => void) => frames.delete(fn),
      };
      destroy = destroy;
      constructor({
        scene,
        canvas,
        width,
        height,
        clearBeforeRender,
      }: {
        scene: new () => { create(): void };
        canvas: HTMLCanvasElement;
        width: number;
        height: number;
        clearBeforeRender: boolean;
      }) {
        expect(clearBeforeRender).toBe(false);
        canvas.width = width;
        canvas.height = height;
        this.scale.resize = vi.fn((w: number, h: number) => {
          canvas.width = w;
          canvas.height = h;
        });
        Object.assign(new scene(), {
          game: this,
          events: { once: vi.fn() },
        }).create();
      }
    },
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  frames.clear();
});

function setup() {
  let start: FrameRequestCallback;
  const cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    start = fn;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', cancel);
  const reduced = { matches: false };
  vi.stubGlobal('window', { matchMedia: () => reduced });
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    resetTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn(),
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
  };
  const canvas = Object.assign(new EventTarget(), {
    width: 96,
    height: 96,
    tabIndex: -1,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    focus: vi.fn(),
    blur: vi.fn(),
    style: { visibility: '' },
    getContext: () => context,
    remove: vi.fn(),
    getBoundingClientRect: () => ({
      left: 10,
      top: 20,
      width: 450,
      height: 350,
    }),
  });
  canvas.focus.mockImplementation(() => {
    canvas.dispatchEvent(new Event('focus'));
  });
  canvas.blur.mockImplementation(() => {
    canvas.dispatchEvent(new Event('blur'));
  });
  const document = { createElement: () => canvas, hidden: false };
  vi.stubGlobal('document', document);
  const callbacks = {
    onMove: vi.fn(),
    onLockDoor: vi.fn(),
    onPlaceTrap: vi.fn(),
    onRemoveTrap: vi.fn(),
  };
  const mount = (onAnnotation?: () => void) =>
    createPhaserAdapter(
      { style: { overflow: '' } } as HTMLElement,
      callbacks,
      onAnnotation,
    );
  const press = (x: number, y: number, options: Partial<PointerEvent> = {}) => {
    const point = {
      clientX: 10 + 50 * x + 25,
      clientY: 20 + 50 * y + 25,
      isPrimary: true,
      button: 0,
      pointerId: 1,
      ...options,
    };
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click'])
      canvas.dispatchEvent(
        Object.assign(new Event(type), point, {
          buttons: type === 'pointermove' ? 1 : 0,
        }),
      );
  };
  const key = (value: string) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      key: value,
    });
    canvas.dispatchEvent(event);
    return event;
  };
  return {
    mount,
    document,
    reduced,
    press,
    callbacks,
    canvas,
    context,
    key,
    cancel,
    boot: () => start(0),
  };
}

test('Saboteur cancels drags, cancelled gestures and views cleared during a tap', () => {
  const { mount, boot, canvas, callbacks } = setup();
  const adapter = mount();
  boot();
  const view = fixture('saboteur', false);
  const sync = createViewSync(adapter);
  sync('first-match', view);
  const send = (type: string, options: Partial<PointerEvent> = {}) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        clientX: 185,
        clientY: 95,
        isPrimary: true,
        button: 0,
        pointerId: 1,
        pointerType: 'touch',
        ...options,
      }),
    );
  send('pointerdown');
  expect(callbacks.onPlaceTrap).not.toHaveBeenCalled();
  send('pointermove', { clientX: 160 });
  send('pointermove');
  send('pointerup');
  for (const cancel of ['pointercancel', 'pointerleave']) {
    send('pointerdown');
    send(cancel);
    send('pointerup');
  }
  send('pointerdown');
  sync('next-match', view);
  send('pointerup');
  send('pointerdown');
  // Lockdown removes the active view; recovery must not revive the old gesture.
  adapter.setView(null);
  adapter.setView(view);
  send('pointerup');
  send('pointerdown');
  adapter.setView(fixture('navigator', false));
  adapter.setView(view);
  send('pointerup');
  send('pointerdown');
  send('pointerup', { pointerId: 2 });
  send('pointercancel');
  send('pointerdown');
  send('pointerup', { clientX: 210 });
  expect(callbacks.onPlaceTrap).not.toHaveBeenCalled();
  const clock = vi.spyOn(performance, 'now');
  clock.mockReturnValue(0);
  send('pointerdown');
  clock.mockReturnValue(501);
  send('pointerup');
  expect(callbacks.onPlaceTrap).not.toHaveBeenCalled();
  clock.mockReturnValue(1000);
  send('pointerdown');
  adapter.setView(view);
  clock.mockReturnValue(1100);
  send('pointerup', { clientX: 188 });
  expect(callbacks.onPlaceTrap).toHaveBeenCalledExactlyOnceWith({ x: 3, y: 1 });
  clock.mockRestore();
  send('pointerdown');
  adapter.destroy();
  send('pointerup');
  expect(callbacks.onPlaceTrap).toHaveBeenCalledTimes(1);
});

test('one Saboteur request per press, using the current door and trap IDs', () => {
  const { mount, boot, press, callbacks } = setup();
  const adapter = mount();
  boot();
  const view = fixture('saboteur', false);
  if (view?.kind !== 'saboteur') throw Error();
  adapter.setView(view);
  adapter.setView(view);
  press(3, 1);
  press(1, 4);
  press(7, 5);
  press(5, 3); // locked
  press(1, 1); // occupied
  press(7, 1); // gift
  press(0, 0);
  press(9, 3);
  press(3, 1, { button: 2 });
  press(3, 1, { isPrimary: false });
  adapter.setView({ ...view, maxTraps: 2, doorLockCooldownMs: 1 });
  press(3, 1);
  press(1, 4);
  const next = fixture('saboteur', true);
  if (next?.kind !== 'saboteur') throw Error();
  adapter.setView({
    ...next,
    trapPlacementCooldownMs: 1,
    traps: [{ ...next.traps[0], id: 'replacement' }],
  });
  press(7, 5); // removed, placement cooling down
  press(2, 1); // disabled and occupied
  expect(callbacks.onPlaceTrap.mock.calls).toEqual([[{ x: 3, y: 1 }]]);
  expect(callbacks.onLockDoor.mock.calls).toEqual([['chute']]);
  expect(callbacks.onRemoveTrap.mock.calls).toEqual([['b'], ['replacement']]);
  expect(callbacks.onMove).not.toHaveBeenCalled();
  adapter.destroy();
});

test('Thief uses only cardinal local walkable cells and stops on lifecycle changes', () => {
  const { mount, boot, press, callbacks } = setup();
  const adapter = mount();
  boot();
  const thief = fixture('thief', false);
  if (thief?.kind !== 'thief') throw Error();
  // The scaled 3x3 cell centers in the shared 450 x 350 test canvas.
  const east = () => press(7, 3);
  adapter.setView(thief);
  east();
  press(4, 3); // center
  press(7, 5); // diagonal
  press(4, 1); // blocked north wall in the current authorized fixture
  adapter.setView({
    ...thief,
    cells: thief.cells.map((cell) => ({ ...cell, terrain: 'walkable' })),
  });
  press(4, 1);
  press(1, 3);
  press(4, 5);
  adapter.setView({ ...thief, moveCooldownMs: 1 });
  east();
  adapter.setView(thief);
  adapter.setView(null);
  east();
  adapter.setView(fixture('saboteur', false));
  adapter.setView(null);
  press(7, 5);
  press(1, 4);
  adapter.setView(fixture('saboteur', false));
  adapter.setView(fixture('navigator', false));
  east();
  press(7, 5);
  press(1, 4);
  adapter.setView(fixture('saboteur', false));
  adapter.destroy();
  press(7, 5);
  press(1, 4);
  east();
  expect(callbacks.onMove.mock.calls).toEqual([
    ['east'],
    ['north'],
    ['west'],
    ['south'],
  ]);
  expect(callbacks.onRemoveTrap).not.toHaveBeenCalled();
  expect(callbacks.onLockDoor).not.toHaveBeenCalled();
  expect(callbacks.onPlaceTrap).not.toHaveBeenCalled();
});

test('early cleanup, replacement, synchronous clear and repeated teardown', () => {
  const {
    mount,
    boot,
    callbacks,
    press: click,
    canvas,
    context,
    cancel,
  } = setup();
  const early = mount();
  early.setView(fixture('navigator', false));
  early.destroy();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(destroy).not.toHaveBeenCalled();
  for (let i = 1; i <= 3; i++) {
    const adapter = mount();
    adapter.setView(fixture('saboteur', false));
    adapter.setView(null);
    boot();
    expect(frames.size).toBe(1);
    frames.forEach((draw) => draw());
    expect(paint).not.toHaveBeenCalled();
    adapter.setNavigatorTool('guess');
    adapter.setView(fixture('navigator', false));
    click(1, 1);
    expect(context.translate).not.toHaveBeenCalled();
    adapter.setNavigatorTool('guess');
    click(1, 1);
    click(3, 1);
    adapter.setNavigatorTool('path');
    click(4, 3);
    click(5, 3);
    click(6, 3);
    context.translate.mockClear();
    context.fillRect.mockClear();
    adapter.setView(fixture('navigator', true));
    expect(context.translate).not.toHaveBeenCalled();
    expect(context.fillRect).not.toHaveBeenCalled();
    context.translate.mockClear();
    adapter.clearNavigatorGuess();
    expect(context.fillRect).toHaveBeenCalledWith(142, 110, 36, 4);
    expect(context.translate).not.toHaveBeenCalled();
    context.fillRect.mockClear();
    adapter.clearNavigatorPath();
    expect(context.fillRect).not.toHaveBeenCalled();
    for (const transition of [
      null,
      fixture('thief', false),
      fixture('saboteur', false),
    ]) {
      adapter.setNavigatorTool('guess');
      click(1, 1);
      adapter.setNavigatorTool('path');
      click(3, 1);
      context.fillRect.mockClear();
      context.translate.mockClear();
      adapter.setView(transition);
      adapter.setView(fixture('navigator', false));
      click(1, 1);
      expect(context.fillRect).not.toHaveBeenCalled();
      expect(context.translate).not.toHaveBeenCalled();
    }
    adapter.setView(fixture('saboteur', false));
    const thief = fixture('thief', false);
    adapter.setView(thief);
    expect(paint).toHaveBeenLastCalledWith(
      context,
      thief,
      expect.any(Number),
      0,
      expect.any(Object),
      'right',
    );
    context.clearRect.mockClear();
    adapter.setView(null);
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 192, 192);
    expect(canvas.style.visibility).toBe('hidden');
    vi.mocked(paint).mockClear();
    frames.forEach((draw) => draw());
    adapter.destroy();
    adapter.destroy();
    adapter.setNavigatorTool('guess');
    click(1, 1);
    adapter.setView(thief);
    expect(frames.size).toBe(0);
    expect(destroy).toHaveBeenCalledTimes(i);
    expect(paint).not.toHaveBeenCalled();
  }
  for (const callback of Object.values(callbacks))
    expect(callback).not.toHaveBeenCalled();
});

test.each(['null', 'role-change', 'destroy'])(
  'late texture readiness respects %s and never restores stale views',
  (mode) => {
    let ready!: (textures: Textures) => void;
    const cancel = vi.fn();
    vi.mocked(loadTextures).mockImplementationOnce((fn) => {
      ready = fn;
      return cancel;
    });
    const { mount, boot, canvas } = setup();
    const adapter = mount();
    boot();
    adapter.setView(fixture('saboteur', false));
    expect(paint).not.toHaveBeenCalled();
    if (mode === 'destroy') adapter.destroy();
    else adapter.setView(mode === 'null' ? null : fixture('navigator', false));
    ready({} as Textures);
    if (mode === 'role-change')
      expect(vi.mocked(paint).mock.calls.at(-1)![1].kind).toBe('navigator');
    else {
      expect(paint).not.toHaveBeenCalled();
      expect(canvas.style.visibility).toBe('hidden');
    }
    adapter.destroy();
    expect(cancel).toHaveBeenCalledTimes(1);
  },
);
test('reduced motion uses idle texture frame and a double-resolution backing buffer', () => {
  const { mount, boot, canvas } = setup();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  const adapter = mount();
  boot();
  adapter.setView(fixture('thief', false));
  adapter.setView(fixture('thief', true));
  expect(canvas.width).toBe(192);
  expect(canvas.height).toBe(192);
  expect(vi.mocked(paint).mock.calls.at(-1)![3]).toBe(0);
  adapter.destroy();
});

test('Thief input-facing persists through vertical input and resets on null', () => {
  const { mount, boot, press } = setup();
  const adapter = mount();
  boot();
  const v = fixture('thief', false);
  if (v?.kind !== 'thief') throw Error();
  const clear = {
    ...v,
    cells: v.cells.map((c) => ({ ...c, terrain: 'walkable' as const })),
  };
  adapter.setView(clear);
  press(1, 3);
  expect(vi.mocked(paint).mock.calls.at(-1)![5]).toBe('left');
  press(4, 1);
  expect(vi.mocked(paint).mock.calls.at(-1)![5]).toBe('left');
  adapter.setView(null);
  adapter.setView(clear);
  expect(vi.mocked(paint).mock.calls.at(-1)![5]).toBe('right');
  adapter.destroy();
});

test('annotation cue occurs only on successful local edits and once per path gesture', () => {
  const { mount, boot, press, canvas } = setup();
  const cue = vi.fn();
  const adapter = mount(cue);
  boot();
  adapter.setView(fixture('navigator', false));
  adapter.setNavigatorTool('guess');
  press(0, 0);
  expect(cue).not.toHaveBeenCalled();
  press(3, 1);
  expect(cue).toHaveBeenCalledTimes(1);
  adapter.clearNavigatorPath();
  adapter.setNavigatorTool('path');
  const send = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        isPrimary: true,
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 10 + 50 * x + 25,
        clientY: 20 + 50 * y + 25,
      }),
    );
  send('pointerdown', 1, 1);
  send('pointermove', 2, 1);
  send('pointermove', 3, 1);
  send('pointerup', 3, 1);
  expect(cue).toHaveBeenCalledTimes(2);
  adapter.setView(fixture('navigator', false));
  adapter.clearNavigatorPath();
  expect(cue).toHaveBeenCalledTimes(2);
  adapter.setView(null);
  press(3, 1);
  adapter.destroy();
  press(3, 1);
  expect(cue).toHaveBeenCalledTimes(2);
});

test('Navigator Guess and Path work by keyboard and stay local across lifecycle changes', () => {
  const { mount, boot, canvas, context, callbacks, key } = setup();
  const cue = vi.fn();
  const adapter = mount(cue);
  boot();
  const navigator = fixture('navigator', false);
  adapter.setView(navigator);
  adapter.setNavigatorTool('guess');

  expect(canvas.tabIndex).toBe(0);
  expect(canvas.setAttribute).toHaveBeenCalledWith('role', 'application');
  expect(canvas.setAttribute).toHaveBeenCalledWith(
    'aria-describedby',
    'navigator-map-help',
  );
  expect(canvas.focus).toHaveBeenCalledOnce();
  expect(context.strokeRect).toHaveBeenCalled();
  expect(key('ArrowRight').defaultPrevented).toBe(true);
  expect(key('Enter').defaultPrevented).toBe(true);
  expect(cue).toHaveBeenCalledTimes(1);

  adapter.setNavigatorTool('path');
  key('Enter');
  key('ArrowRight');
  key('ArrowDown');
  key('ArrowUp');
  const acceptedEdits = cue.mock.calls.length;
  key('ArrowRight'); // A wall does not extend the route.
  expect(cue).toHaveBeenCalledTimes(acceptedEdits);
  expect(acceptedEdits).toBe(5);
  expect(callbacks.onMove).not.toHaveBeenCalled();
  expect(callbacks.onPlaceTrap).not.toHaveBeenCalled();
  expect(callbacks.onLockDoor).not.toHaveBeenCalled();
  expect(callbacks.onRemoveTrap).not.toHaveBeenCalled();

  adapter.setView(null);
  expect(canvas.tabIndex).toBe(-1);
  expect(canvas.removeAttribute).toHaveBeenCalledWith('role');
  key('Enter');
  expect(cue).toHaveBeenCalledTimes(acceptedEdits);

  adapter.setView(navigator);
  adapter.setNavigatorTool('guess');
  key('ArrowRight');
  key('Enter');
  const afterGuess = cue.mock.calls.length;
  adapter.setView(fixture('saboteur', false));
  key('ArrowRight');
  key('Enter');
  expect(cue).toHaveBeenCalledTimes(afterGuess);
  adapter.destroy();
  key('Enter');
  expect(cue).toHaveBeenCalledTimes(afterGuess);
});

test('deterministic one-second paint workload for three authorized roles', () => {
  for (const role of ['thief', 'navigator', 'saboteur'] as const) {
    const { mount, boot } = setup();
    const adapter = mount();
    boot();
    vi.mocked(paint).mockClear();
    adapter.setView(fixture(role, false));
    for (let frame = 1; frame <= 30; frame++) {
      for (const draw of frames) draw();
      if (frame % 3 === 0)
        adapter.setView(structuredClone(fixture(role, false)));
    }
    console.log('PAINT WORKLOAD', role, vi.mocked(paint).mock.calls.length);
    expect(vi.mocked(paint).mock.calls.length).toBe(1);
    adapter.destroy();
  }
});

test('animation paints only frame changes, respects reduced motion and hidden view clearing', () => {
  const { mount, boot, document, reduced, context, canvas } = setup();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  const adapter = mount();
  boot();
  adapter.setView(fixture('thief', false));
  const moved = fixture('thief', true);
  vi.mocked(paint).mockClear();
  adapter.setView(moved);
  expect(paint).toHaveBeenCalledTimes(1);
  for (const time of [33, 66, 99, 120, 150, 200, 240, 300]) {
    clock.mockReturnValue(time);
    frames.forEach((draw) => draw());
  }
  expect(paint).toHaveBeenCalledTimes(3);
  clock.mockReturnValue(1000);
  adapter.setView(fixture('thief', false));
  reduced.matches = true;
  adapter.setView(moved);
  const count = vi.mocked(paint).mock.calls.length;
  clock.mockReturnValue(1100);
  frames.forEach((draw) => draw());
  expect(paint).toHaveBeenCalledTimes(count);
  document.hidden = true;
  adapter.setView(fixture('saboteur', false));
  expect(canvas.style.visibility).toBe('hidden');
  expect(paint).toHaveBeenCalledTimes(count);
  document.hidden = false;
  frames.forEach((draw) => draw());
  expect(paint).toHaveBeenCalledTimes(count + 1);
  document.hidden = true;
  context.clearRect.mockClear();
  adapter.setView(null);
  expect(context.clearRect).toHaveBeenCalled();
  expect(canvas.style.visibility).toBe('hidden');
  adapter.destroy();
  clock.mockRestore();
});

test('Saboteur countdowns do not repaint until gate/trap visual state changes', () => {
  const { mount, boot } = setup();
  const adapter = mount();
  boot();
  const view = fixture('saboteur', false);
  if (view?.kind !== 'saboteur') throw Error();
  vi.mocked(paint).mockClear();
  const disabled = {
    ...view,
    traps: view.traps.map((t) => ({ ...t, disabledRemainingMs: 3000 })),
  };
  adapter.setView(disabled);
  adapter.setView({
    ...disabled,
    trapPlacementCooldownMs: 999,
    doorLockCooldownMs: 999,
    traps: disabled.traps.map((t) => ({ ...t, disabledRemainingMs: 2000 })),
    doors: disabled.doors.map((d) => ({
      ...d,
      locked: d.locked,
      relockProtectedRemainingMs: 0,
    })),
  });
  expect(paint).toHaveBeenCalledTimes(1);
  adapter.setView({
    ...disabled,
    traps: disabled.traps.map((t) => ({ ...t, disabledRemainingMs: 0 })),
  });
  expect(paint).toHaveBeenCalledTimes(2);
  adapter.setView({
    ...disabled,
    traps: disabled.traps.map((t) => ({ ...t, disabledRemainingMs: 0 })),
    doors: disabled.doors.map((d) => ({
      ...d,
      locked: false,
      relockProtectedRemainingMs: 0,
    })),
  });
  expect(paint).toHaveBeenCalledTimes(3);
  adapter.destroy();
});
