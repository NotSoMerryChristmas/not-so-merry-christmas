/** Public provisional defaults. Only the server selects effective match values. */
export interface GameplayBalance {
  readonly matchDurationMs: number;
  readonly movementCooldownMs: number;
  readonly minSpawnDistanceMoves: number;
  readonly operatorDisableDurationMs: number;
  readonly operatorDisableCooldownMs: number;
  readonly operatorRangeTiles: number;
  readonly trapPlacementCooldownMs: number;
  readonly doorRelockProtectionMs: number;
  readonly doorLockCooldownMs: number;
  readonly initialTrapCount: number;
  readonly maxTraps: number;
}
export const DEFAULT_BALANCE: Readonly<GameplayBalance> = Object.freeze({
  matchDurationMs: 420_000,
  movementCooldownMs: 1_000,
  minSpawnDistanceMoves: 35,
  operatorDisableDurationMs: 5_000,
  operatorDisableCooldownMs: 10_000,
  operatorRangeTiles: 1,
  trapPlacementCooldownMs: 10_000,
  doorRelockProtectionMs: 5_000,
  doorLockCooldownMs: 15_000,
  initialTrapCount: 10,
  maxTraps: 15,
});
/** Confirmed mechanics/protocol constraints, not balancing knobs. */
export const FOUR_PLAYER_RULES = Object.freeze({
  capacity: 4,
  lockdownDurationMs: 10_000,
  snapshotIntervalMs: 100,
  operatorScanTtlMs: 5_000,
  operatorScanCacheLimit: 51,
  roomCodeLength: 6,
  displayNameMaxLength: 24,
  requestsPerSecond: 20,
  maxPayloadBytes: 16_384,
});
