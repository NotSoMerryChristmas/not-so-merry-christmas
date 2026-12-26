// Development-only, independent runtime oracle for the reviewed wire allowlists.
import { z } from 'zod';

const id = z.string().min(1);
const duration = z.number().int().nonnegative();
const position = z.strictObject({ x: duration, y: duration });
const direction = z.enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
const uuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
const decor = z.enum([
  'bell',
  'candy',
  'control',
  'lamp',
  'sign',
  'vent',
  'wreath',
]);
const map = z
  .strictObject({
    width: z.literal(21),
    height: z.literal(21),
    tiles: z
      .array(z.array(z.enum(['wall', 'floor', 'door'])).length(21))
      .length(21),
    doors: z.array(position.extend({ id })),
    decorations: z.array(position.extend({ decor })),
  })
  .refine((m) =>
    m.decorations.every(
      ({ x, y }) => y < m.height - 1 && m.tiles[y]?.[x] === 'wall',
    ),
  );
const lobby = z.strictObject({
  roomCode: z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/),
  hostId: id,
  players: z
    .array(z.strictObject({ playerId: id, displayName: id }))
    .min(1)
    .max(4),
});
const envelope = {
  matchId: id,
  phase: z.literal('playing'),
  remainingMs: duration,
};
const views = {
  thief: z.strictObject({
    kind: z.literal('thief'),
    moveCooldownMs: duration,
    cells: z
      .array(
        z
          .strictObject({
            dx: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
            dy: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
            terrain: z.enum(['blocked', 'walkable']),
            decor: decor.optional(),
          })
          .refine((c) => !c.decor || c.terrain === 'blocked'),
      )
      .length(9)
      .refine(
        (cells) => new Set(cells.map((c) => `${c.dx},${c.dy}`)).size === 9,
      ),
  }),
  navigator: z.strictObject({
    kind: z.literal('navigator'),
    map,
    gift: position,
  }),
  operator: z.strictObject({
    kind: z.literal('operator'),
    trapDirections: z.array(direction),
    lockedDoorDirections: z.array(direction),
    abilityCooldownMs: duration,
    scanToken: uuid,
  }),
  saboteur: z
    .strictObject({
      kind: z.literal('saboteur'),
      map,
      gift: position,
      thiefPosition: position,
      traps: z.array(
        position.extend({ id: uuid, disabledRemainingMs: duration }),
      ),
      doors: z.array(
        z.strictObject({
          id,
          locked: z.boolean(),
          relockProtectedRemainingMs: duration,
        }),
      ),
      trapPlacementCooldownMs: duration,
      doorLockCooldownMs: duration,
      maxTraps: z.number().int().positive(),
    })
    .refine((view) => view.traps.length <= view.maxTraps),
};
export const matchSchema = z.union([
  z.strictObject({ ...envelope, role: z.literal('thief'), view: views.thief }),
  z.strictObject({
    ...envelope,
    role: z.literal('navigator'),
    view: views.navigator,
  }),
  z.strictObject({
    ...envelope,
    role: z.literal('operator'),
    view: views.operator,
  }),
  z.strictObject({
    ...envelope,
    role: z.literal('saboteur'),
    view: views.saboteur,
  }),
  z.strictObject({
    matchId: id,
    phase: z.literal('playing'),
    role: z.enum(['thief', 'navigator', 'operator']),
    view: z.strictObject({ kind: z.literal('locked') }),
  }),
]);
export const ackSchema = z.union([
  z.strictObject({
    ok: z.literal(true),
    requestId: z.number().int().positive(),
  }),
  z.strictObject({
    ok: z.literal(false),
    requestId: z.number().int().positive().nullable(),
    code: z.enum([
      'INVALID_REQUEST',
      'NOT_IN_ROOM',
      'ALREADY_IN_ROOM',
      'ROOM_UNAVAILABLE',
      'ROOM_FULL',
      'NOT_HOST',
      'WRONG_PHASE',
      'FORBIDDEN',
      'COOLDOWN',
      'LOCKDOWN',
      'ACTION_REJECTED',
      'RATE_LIMITED',
      'STALE_REQUEST',
      'INTERNAL_ERROR',
    ]),
  }),
]);
const events: Record<string, z.ZodType> = {
  'room:joined': z.strictObject({ playerId: id, lobby }),
  'lobby:state': lobby,
  'match:state': matchSchema,
  'room:closed': z.strictObject({
    reason: z.enum(['player_left', 'player_disconnected']),
  }),
  'match:finished': z.union([
    z.strictObject({
      matchId: id,
      winner: z.literal('heist'),
      reason: z.literal('gift_reached'),
    }),
    z.strictObject({
      matchId: id,
      winner: z.literal('saboteur'),
      reason: z.literal('time_expired'),
    }),
  ]),
};
export function validateEvent(event: string, args: unknown[]) {
  if (!Object.hasOwn(events, event) || args.length !== 1)
    throw new Error(`Unexpected server event or arity: ${event}`);
  events[event]!.parse(args[0]);
}
