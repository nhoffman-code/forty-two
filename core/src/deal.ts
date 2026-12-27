/**
 * Dealing and the deal rotation (§4).
 *
 * - The first dealer is chosen by draw: each player draws one tile face
 *   down; the player with the highest tile becomes the first dealer.
 * - Thereafter the deal passes clockwise, one seat each hand.
 * - The dealer shuffles all 28 tiles; all three non-dealers draw first
 *   (in any order), then the dealer draws last. Seven tiles each.
 */
import type { Seat, Tile } from './types.js';
import { fullDeck, shuffle, tileOrder, type Rng } from './deck.js';
import { nextSeat } from './types.js';

export interface DrawResult {
  readonly draws: readonly { seat: Seat; tile: Tile }[];
  readonly dealer: Seat;
}

/** The opening draw that picks the first dealer (§4). */
export function firstDealerDraw(rng: Rng): DrawResult {
  const deck = shuffle(fullDeck(), rng);
  const draws = [0, 1, 2, 3].map((seat) => ({
    seat: seat as Seat,
    tile: deck[seat] as Tile,
  }));
  let best = draws[0] as { seat: Seat; tile: Tile };
  for (const draw of draws) {
    if (tileOrder(draw.tile) > tileOrder(best.tile)) best = draw;
  }
  return { draws, dealer: best.seat };
}

/** Deal order for one hand: the three non-dealers draw first, dealer last (§4). */
export function drawOrder(dealer: Seat): Seat[] {
  const first = nextSeat(dealer);
  const second = nextSeat(first);
  const third = nextSeat(second);
  return [first, second, third, dealer];
}

export interface DealResult {
  readonly hands: Tile[][];
}

/**
 * Shuffle all 28 tiles and deal seven per player. The deal order follows
 * §4 (non-dealers first, dealer last); the resulting hands are the same
 * regardless of order, but the order is encoded so the rule is testable.
 */
export function dealHand(dealer: Seat, rng: Rng): DealResult {
  const deck = shuffle(fullDeck(), rng);
  const hands: Tile[][] = [[], [], [], []];
  drawOrder(dealer).forEach((seat, i) => {
    hands[seat] = deck.slice(i * 7, i * 7 + 7);
  });
  return { hands };
}

/** The deal passes clockwise, one seat each hand (§4). */
export function nextDealer(dealer: Seat): Seat {
  return nextSeat(dealer);
}
