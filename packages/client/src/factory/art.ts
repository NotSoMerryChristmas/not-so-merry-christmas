import type { Role } from '@nsmc/shared';

export const size = 32;
type Context = CanvasRenderingContext2D;
const ink = '#09131d',
  steel = '#506868',
  light = '#9aa99a',
  gold = '#d8b36d',
  cream = '#fff1c1',
  red = '#ce5650';

function box(
  c: Context,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

export function floor(c: Context) {
  box(c, '#364541', 0, 0, 32, 32);
  box(c, '#656e5c', 1, 1, 30, 30);
  box(c, '#737965', 1, 1, 30, 1);
  box(c, '#586250', 2, 29, 29, 2);
  for (const i of [3, 27])
    for (const j of [3, 27]) box(c, '#465344', i, j, 2, 2);
}

export function wall(c: Context) {
  box(c, ink, 0, 0, 32, 32);
  box(c, steel, 1, 1, 30, 27);
  box(c, '#283b38', 2, 3, 28, 23);
  box(c, '#1b3033', 2, 19, 28, 7);
  box(c, '#101d24', 2, 13, 28, 2);
  for (const x of [4, 26]) {
    box(c, light, x, 4, 2, 2);
    box(c, steel, x, 22, 2, 2);
    box(c, '#213035', x, 28, 2, 3);
  }
}

// Sealed steam pipe, with a cast collar at each end.
export function pipe(c: Context) {
  box(c, ink, 2, 8, 28, 13);
  box(c, '#843335', 4, 10, 24, 9);
  box(c, red, 4, 11, 24, 3);
  box(c, '#ff9c6b', 4, 11, 24, 1);
  for (const x of [3, 24]) {
    box(c, ink, x - 1, 5, 7, 18);
    box(c, steel, x, 6, 5, 15);
    box(c, light, x, 8, 5, 3);
  }
}

export function wreath(c: Context) {
  for (const [x, y] of [
    [8, 6],
    [14, 4],
    [19, 7],
    [21, 13],
    [18, 18],
    [12, 19],
    [6, 16],
    [5, 10],
  ]) {
    box(c, '#0b2525', x - 1, y - 1, 8, 8);
    box(c, '#21705b', x, y, 6, 5);
    box(c, '#67a977', x, y, 4, 2);
  }
  for (const [x, y] of [
    [9, 7],
    [20, 12],
    [8, 15],
  ])
    box(c, cream, x, y, 2, 2);
  box(c, '#843335', 9, 19, 14, 6);
  box(c, red, 9, 19, 5, 4);
  box(c, red, 18, 19, 5, 4);
  box(c, gold, 14, 20, 4, 4);
}

export function lamp(c: Context) {
  box(c, ink, 4, 6, 24, 12);
  box(c, gold, 7, 9, 18, 6);
  box(c, cream, 8, 10, 16, 3);
  for (let i = 0; i < 5; i++)
    box(c, '#ffbb4433', 7 - i, 15 + i * 2, 18 + 2 * i, 2);
  for (let i = 0; i < 4; i++) box(c, gold, 5 + i * 6, 24, 3, 3);
}

export function door(
  c: Context,
  vertical: boolean,
  state: 'static' | 'open' | 'locked',
) {
  c.save();
  if (vertical) {
    c.translate(size, 0);
    c.rotate(Math.PI / 2);
  }
  for (const y of [0, 25]) {
    box(c, ink, 6, y, 20, 7);
    box(c, steel, 8, y + 1, 16, 5);
    box(c, state === 'locked' ? red : gold, 10, y + 2, 12, 2);
  }
  if (state === 'locked') {
    box(c, ink, 10, 7, 12, 18);
    box(c, '#843335', 12, 7, 8, 18);
    for (const y of [8, 14, 20]) box(c, red, 12, y, 8, 3);
    box(c, cream, 14, 13, 4, 6);
  } else if (state === 'static') {
    for (const x of [13, 18]) box(c, '#e6d9b3', x, 7, 1, 18);
  }
  c.restore();
}

export function parcel(c: Context, shine: boolean) {
  box(c, ink, 5, 10, 22, 19);
  box(c, '#c57826', 7, 15, 18, 12);
  box(c, '#ffca43', 7, 16, 16, 9);
  box(c, ink, 3, 9, 26, 7);
  box(c, '#ffd75b', 5, 10, 22, 4);
  box(c, cream, 5, 10, 22, 1);
  box(c, '#a32838', 13, 9, 6, 18);
  box(c, '#ff5250', 14, 9, 2, 17);
  for (const x of [8, 17]) {
    box(c, ink, x - 1, 3, 9, 7);
    box(c, red, x, 4, 7, 5);
    box(c, '#632333', x + 2, 6, 3, 2);
  }
  box(c, '#ff785b', 14, 6, 4, 4);
  if (shine) {
    box(c, cream, 24, 3, 2, 8);
    box(c, cream, 21, 6, 8, 2);
  }
}

export function trap(c: Context, disabled: boolean, pulse: boolean) {
  for (let i = 0; i < 11; i++) {
    box(c, ink, 14 - i, 4 + i * 2, 4 + i * 2, 3);
  }
  for (let i = 2; i < 11; i++)
    box(
      c,
      disabled ? '#b5d7da' : pulse ? '#ff734e' : red,
      16 - i,
      5 + i * 2,
      i * 2,
      2,
    );
  if (disabled) {
    for (let i = 0; i < 14; i++) box(c, ink, 21 - i, 10 + i, 3, 3);
  } else {
    box(c, ink, 14, 12, 4, 6);
    box(c, ink, 14, 20, 4, 2);
  }
}

// A corner badge keeps an occupied trap visible without covering the mask.
export function trapBadge(c: Context, disabled: boolean, pulse: boolean) {
  box(c, ink, 20, 20, 12, 12);
  box(c, disabled ? '#b5d7da' : pulse ? '#ff734e' : red, 21, 21, 10, 10);
  if (disabled) {
    for (let i = 0; i < 7; i++) box(c, ink, 28 - i, 22 + i, 2, 2);
  } else {
    box(c, ink, 25, 22, 2, 5);
    box(c, ink, 25, 28, 2, 2);
  }
}

export function lights(c: Context, alternate: boolean) {
  for (let i = 0; i < 8; i++) box(c, ink, i * 4, Math.min(i, 7 - i), 4, 2);
  for (const [x, y, color] of [
    [3, 1, red],
    [14, 4, gold],
    [25, 1, '#59bf96'],
  ] as const) {
    box(c, ink, x - 1, y, 5, 6);
    box(c, color, x, y + 2, 3, 3);
    if (alternate === (x === 14)) box(c, cream, x, y + 2, 2, 2);
  }
}

// The Coal Crew. Each mask, scarf and cap is drawn on a 16-pixel grid.
const coats: Record<Role, string> = {
  thief: '#ee4b46',
  navigator: '#fec655',
  operator: '#66ddc7',
  saboteur: '#d598ef',
};
const masks: Record<Role, string[]> = {
  thief: [
    '.....kkkkkk.....',
    '...kkrrrrrrkk...',
    '..krrhhrrrdrrk..',
    '..krdddddddrdk..',
    '..kkkkkkkkkkkk..',
  ],
  navigator: [
    '...kkkk.........',
    '..krrrrkkkkk....',
    '..krhhrrrrrrk...',
    '..kddddddrrrrkk.',
    '..kkkkkkkkkkkkk.',
  ],
  operator: [
    '....kkkkkkkk....',
    '...krrkhhkrrk...',
    '..krrrkkkkrrrk..',
    '.kkddddddddddkk.',
    '.krkkkkkkkkkkrk.',
  ],
  saboteur: [
    '..kk........kk..',
    '..krkk....kkrk..',
    '..krrrkkkkrrrk..',
    '..kddddrrddddk..',
    '..kkkkkkkkkkkk..',
  ],
};
export function crew(c: Context, role: Role, step: number) {
  const palette: Record<string, string> = {
    k: ink,
    r: coats[role],
    h: cream,
    d: '#6c3541',
    m: '#39445a',
    b: '#8997a1',
    e: '#ffdf79',
  };
  const rows = [
    ...masks[role],
    '..kmmbmmmmmbmk..',
    '..kmmkkmmkkmmk..',
    '..kkkeekkeekkk..',
    '...kkmmmmmmkk...',
    '..krrrrrrrhhk...',
    '.kmkddrrrrdkmk..',
    '.kbkmmmhhmmkbk..',
    '..kkmmmkkmmkk...',
  ];
  box(c, '#09131d88', 4, 27, 24, 4);
  for (const x of [8, 18])
    box(
      c,
      ink,
      x,
      (step === 1 && x === 8) || (step === 2 && x === 18) ? 24 : 26,
      6,
      4,
    );
  rows.forEach((row, y) =>
    Array.from(row).forEach((pixel, x) => {
      if (pixel !== '.')
        box(c, palette[pixel], 2 * x, 2 * y + (step ? 0 : 1), 2, 2);
    }),
  );
}
