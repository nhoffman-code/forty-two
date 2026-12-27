/**
 * The domino set (§1, §2): 28 tiles, every pair 0..6 including the seven
 * doubles. Purity: randomness only via an injected RNG.
 */
import type { Tile } from './types.js';

/** Deterministic RNG contract: returns a float in [0, 1). */
export type Rng = () => number;

/** One standard double-six set: 28 tiles, normalized a >= b. */
export function fullDeck(): Tile[] {
  const deck: Tile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = 0; b <= a; b++) {
      deck.push({ a, b });
    }
  }
  return deck;
}

export function isDouble(tile: Tile): boolean {
  return tile.a === tile.b;
}

export function maxEnd(tile: Tile): number {
  return tile.a;
}

export function minEnd(tile: Tile): number {
  return tile.b;
}

export function shows(tile: Tile, n: number): boolean {
  return tile.a === n || tile.b === n;
}

export function tileKey(tile: Tile): string {
  return `${tile.a}-${tile.b}`;
}

/**
 * Total order over all 28 tiles used for the opening draw (§4): highest tile
 * wins; ties are impossible because every tile is unique. Orders by the high
 * end first, then the low end — 6-6 is the highest tile in the set.
 */
export function tileOrder(tile: Tile): number {
  return tile.a * 10 + tile.b;
}

/** Fisher–Yates shuffle; returns a new array, never mutates the input. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}

/** Mulberry32 — small deterministic PRNG for tests and the auto-player. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
