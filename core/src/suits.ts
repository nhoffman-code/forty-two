/**
 * Suits and ranking (§2), plus the legality and trick-resolution helpers
 * built on them (§7).
 *
 * A SuitContext captures the hand's trump situation:
 * - `trump`: a pip suit, 'doubles', or null (Nello has no trumps).
 * - `doublesOwn`: Nello only — doubles are a suit of their own (§10).
 */
import type { Seat, Suit, Tile, TrickPlay } from './types.js';
import { isDouble, maxEnd, shows } from './deck.js';

export interface SuitContext {
  readonly trump: Suit | null;
  readonly doublesOwn: boolean;
}

/** Is this tile a trump for the hand? (§2, §6, §7) */
export function isTrump(tile: Tile, ctx: SuitContext): boolean {
  if (ctx.trump === 'doubles') return isDouble(tile);
  if (ctx.trump !== null && ctx.trump !== 'doubles') return shows(tile, ctx.trump);
  return false; // Nello: no trumps.
}

/**
 * Does this tile belong to the given suit? (§2)
 * - A double belongs only to its own number's suit — unless doubles are the
 *   trump suit, or (Nello, own mode) doubles are a suit of their own.
 * - A non-double belongs to both of its numbers, unless one of them is the
 *   trump number (then it is exclusively trump and leaves its other suit).
 */
export function belongsTo(tile: Tile, suit: Suit, ctx: SuitContext): boolean {
  if (suit === 'doubles') return isDouble(tile);
  if (isDouble(tile)) {
    if (ctx.trump === 'doubles') return false;
    if (ctx.doublesOwn) return false;
    return tile.a === suit;
  }
  if (ctx.trump !== null && ctx.trump !== 'doubles' && ctx.trump !== suit) {
    if (shows(tile, ctx.trump)) return false;
  }
  return shows(tile, suit);
}

/**
 * The suit of a led tile (§7):
 * - doubles trump: a led double leads the doubles suit, else its high end;
 * - pip trump: a tile showing the trump number leads trump;
 * - Nello own mode: a led double leads the doubles suit;
 * - otherwise: the higher number on the tile.
 */
export function ledSuit(tile: Tile, ctx: SuitContext): Suit {
  if (ctx.trump === 'doubles') return isDouble(tile) ? 'doubles' : maxEnd(tile);
  if (ctx.trump !== null && ctx.trump !== 'doubles' && shows(tile, ctx.trump)) {
    return ctx.trump;
  }
  if (isDouble(tile)) return ctx.doublesOwn ? 'doubles' : tile.a;
  return maxEnd(tile);
}

/**
 * Rank of a tile within a suit — higher wins (§2). The double is always
 * highest in its suit; the rest rank by their other end, 6 down to 0.
 * For the doubles suit, rank is the double's number (6-6 high to 0-0 low).
 */
export function rankInSuit(tile: Tile, suit: Suit, ctx: SuitContext): number {
  if (suit === 'doubles') return tile.a;
  if (isDouble(tile)) return 7;
  return tile.a === suit ? tile.b : tile.a;
}

/** Rank among trumps only. Double of the trump suit is highest (§2). */
export function trumpRank(tile: Tile, ctx: SuitContext): number {
  if (ctx.trump === 'doubles') return tile.a;
  if (ctx.trump !== null && ctx.trump !== 'doubles') {
    if (isDouble(tile)) return 7;
    return tile.a === ctx.trump ? tile.b : tile.a;
  }
  return -1;
}

/** Does `candidate` beat `current` in a trick led as `ledSuit`? (§7) */
export function beats(
  candidate: Tile,
  current: Tile,
  ledSuit: Suit,
  ctx: SuitContext,
): boolean {
  const cTrump = isTrump(candidate, ctx);
  const curTrump = isTrump(current, ctx);
  if (cTrump !== curTrump) return cTrump;
  if (cTrump && curTrump) return trumpRank(candidate, ctx) > trumpRank(current, ctx);
  const cOfSuit = belongsTo(candidate, ledSuit, ctx);
  const curOfSuit = belongsTo(current, ledSuit, ctx);
  if (cOfSuit !== curOfSuit) return cOfSuit;
  if (!cOfSuit) return false; // both void plays — neither beats the other.
  return rankInSuit(candidate, ledSuit, ctx) > rankInSuit(current, ledSuit, ctx);
}

/** The seat that wins a completed trick (§7). */
export function trickWinner(
  plays: readonly TrickPlay[],
  ledSuit: Suit,
  ctx: SuitContext,
): Seat {
  let best: TrickPlay | null = null;
  for (const play of plays) {
    if (best === null) {
      best = play;
      continue;
    }
    if (beats(play.tile, best.tile, ledSuit, ctx)) best = play;
  }
  if (best === null) throw new Error('trickWinner: empty trick');
  return best.seat;
}

/** All seven legal trump calls (§6): pip suits 0–6 plus doubles. */
export function legalTrumpCalls(): Suit[] {
  return [0, 1, 2, 3, 4, 5, 6, 'doubles'];
}