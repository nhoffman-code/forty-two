/**
 * Point values — the 42 (§3).
 *
 * Five count tiles are worth extra points to the partnership that wins the
 * trick containing them:
 *   5-point counts (nickels): 0-5, 1-4, 2-3
 *   10-point counts (dimes):  4-6, 5-5
 * Count total = 35. Plus 7 trick points = 42 points in every hand.
 */
import type { Tile } from './types.js';

export function countPoints(tile: Tile): number {
  const hi = tile.a;
  const lo = tile.b;
  if ((hi === 5 && lo === 0) || (hi === 4 && lo === 1) || (hi === 3 && lo === 2)) {
    return 5;
  }
  if ((hi === 6 && lo === 4) || (hi === 5 && lo === 5)) {
    return 10;
  }
  return 0;
}

export const NICKELS: readonly [number, number][] = [
  [5, 0],
  [4, 1],
  [3, 2],
];
export const DIMES: readonly [number, number][] = [
  [6, 4],
  [5, 5],
];

export const COUNT_TOTAL = 35;
export const TRICK_POINTS = 7;
export const HAND_POINTS = 42;
