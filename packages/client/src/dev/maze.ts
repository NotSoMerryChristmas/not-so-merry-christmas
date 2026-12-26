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
    { x: 1, y: 0, decor: 'vent' },
    { x: 2, y: 0, decor: 'candy' },
    { x: 3, y: 0, decor: 'bell' },
    { x: 5, y: 0, decor: 'control' },
    { x: 6, y: 0, decor: 'lamp' },
    { x: 7, y: 0, decor: 'wreath' },
    { x: 3, y: 4, decor: 'sign' },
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
      const x = alternate ? 3 : 2;
      for (const dy of [-1, 0, 1] as const)
        for (const dx of [-1, 0, 1] as const) {
          const decor = map.decorations?.find(
            (p) => p.x === x + dx && p.y === 1 + dy,
          )?.decor;
          cells.push({
            dx,
            dy,
            ...(decor ? { decor } : {}),
            terrain:
              map.tiles[1 + dy][x + dx] === 'wall' ? 'blocked' : 'walkable',
          });
        }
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
