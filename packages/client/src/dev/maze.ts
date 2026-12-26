import type { MapDto, RenderView, LocalCell, MatchState } from '@nsmc/shared';

// Synthetic #4 layout with sample doors on two existing floor tiles.
const map: MapDto = {
  width: 9,
  height: 7,
  tiles: [
    '#########',
    '#...#...#',
    '#.#.###.#',
    '#.#..D..#',
    '#D###.#.#',
    '#.....#.#',
    '#########',
  ].map((row) =>
    Array.from(row, (cell) =>
      cell === '#' ? 'wall' : cell === 'D' ? 'door' : 'floor',
    ),
  ),
  decorations: [
    { x: 2, y: 0, decor: 'bell' },
    { x: 6, y: 0, decor: 'wreath' },
    { x: 0, y: 2, decor: 'vent' },
    { x: 4, y: 2, decor: 'control' },
    { x: 8, y: 2, decor: 'lamp' },
    { x: 2, y: 4, decor: 'candy' },
    { x: 6, y: 4, decor: 'sign' },
  ],
  doors: [
    { id: 'press', x: 5, y: 3 },
    { id: 'chute', x: 1, y: 4 },
  ],
};
const gift = { x: 7, y: 1 };
export type Example = 'saboteur' | 'navigator' | 'thief' | 'clear';
export const transitions = [
  'active',
  'locked',
  'disconnected',
  'closed',
  'finished',
] as const;
export type Transition = (typeof transitions)[number];

// Model what the React owner receives. No previous view is restored on recovery.
export function previewSnapshot(
  role: Example,
  alternate: boolean,
  state: Transition,
): MatchState['view'] | null {
  if (role === 'clear') return null;
  if (state === 'locked') {
    if (role !== 'saboteur') return { kind: 'locked' };
  } else if (state !== 'active') return null;
  return fixture(role, alternate);
}
export function fixture(role: Example, alternate: boolean): RenderView | null {
  switch (role) {
    case 'clear':
      return null;
    case 'thief': {
      const cells: LocalCell[] = [];
      const local = alternate ? ['###', '...', '.#.'] : ['###', '#..', '#.#'];
      for (const dy of [-1, 0, 1] as const)
        for (const dx of [-1, 0, 1] as const)
          cells.push({
            dx,
            dy,
            ...(dy === -1 && dx === (alternate ? 0 : 1)
              ? { decor: 'bell' }
              : {}),
            ...(!alternate && dy === 1 && dx === -1 ? { decor: 'vent' } : {}),
            terrain: local[dy + 1][dx + 1] === '#' ? 'blocked' : 'walkable',
          });
      return { kind: 'thief', cells, moveCooldownMs: alternate ? 950 : 0 };
    }
    case 'navigator':
      return { kind: 'navigator', map, gift };
    case 'saboteur':
      return {
        kind: 'saboteur',
        maxTraps: 10,
        map,
        gift,
        thiefPosition: { x: alternate ? 2 : 1, y: 1 },
        traps: [
          { id: 'a', x: 2, y: 1, disabledRemainingMs: alternate ? 3000 : 0 },
          ...(alternate
            ? []
            : [{ id: 'b', x: 7, y: 5, disabledRemainingMs: 0 }]),
        ],
        doors: [
          { id: 'press', locked: !alternate, relockProtectedRemainingMs: 0 },
          { id: 'chute', locked: false, relockProtectedRemainingMs: 0 },
        ],
        trapPlacementCooldownMs: 0,
        doorLockCooldownMs: 0,
      };
  }
}
