// Cooking time on 08: the preset chips and the range a typed time may take (17).
export const PRESET_MINUTES = [15, 20, 30, 45] as const;
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 180;

/** A valid time from a query string or form value, or null. */
export function minutesFrom(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_MINUTES && n <= MAX_MINUTES ? n : null;
}
