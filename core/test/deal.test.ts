/** §4 — Dealing and the deal rotation. */
import { describe, expect, it } from 'vitest';
import {
  createMatch,
  dealHand,
  drawOrder,
  firstDealerDraw,
  nextDealer,
  startHand,
  mulberry32,
  tileOrder,
} from '../src/index.js';
import { t } from './helpers.js';

describe('§4 dealing and the deal rotation', () => {
  it('§4 the first dealer is chosen by draw: highest tile wins', () => {
    const { draws, dealer } = firstDealerDraw(mulberry32(11));
    expect(draws).toHaveLength(4);
    const best = draws.reduce((a, b) => (tileOrder(b.tile) > tileOrder(a.tile) ? b : a));
    expect(dealer).toBe(best.seat);
  });

  it('§4 ties are impossible — every tile in the set is unique', () => {
    const orders = new Set(
      [0, 1, 2, 3, 4, 5, 6].flatMap((a) =>
        [0, 1, 2, 3, 4, 5, 6].filter((b) => b <= a).map((b) => tileOrder({ a, b })),
      ),
    );
    expect(orders.size).toBe(28);
  });

  it('§4 thereafter the deal passes clockwise, one seat each hand', () => {
    expect(nextDealer(0)).toBe(1);
    expect(nextDealer(1)).toBe(2);
    expect(nextDealer(2)).toBe(3);
    expect(nextDealer(3)).toBe(0);
    const match = createMatch({ allPassMode: 'thrown-in' }, 2);
    startHand(match, mulberry32(1));
    expect(match.dealer).toBe(2);
  });

  it('§4 the dealer shuffles all 28 tiles; each player draws seven', () => {
    const { hands } = dealHand(3, mulberry32(5));
    expect(hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
    const all = hands.flat();
    expect(all).toHaveLength(28);
    expect(new Set(all.map((h) => `${h.a}-${h.b}`)).size).toBe(28);
  });

  it('§4 all three non-dealers draw first, then the dealer draws last', () => {
    expect(drawOrder(0)).toEqual([1, 2, 3, 0]);
    expect(drawOrder(2)).toEqual([3, 0, 1, 2]);
    // The dealer is last in the draw order.
    for (let dealer = 0; dealer < 4; dealer++) {
      expect(drawOrder(dealer as 0)[3]).toBe(dealer);
    }
  });

  it('§4 the player to the dealer\'s left bids first', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 1);
    const hand = startHand(match, mulberry32(3));
    expect(hand.bidTurn).toBe(2); // dealer's left
    expect(hand.dealer).toBe(1);
  });

  it('§4 a dealt hand is deterministic for a fixed seed', () => {
    const a = dealHand(0, mulberry32(99));
    const b = dealHand(0, mulberry32(99));
    expect(a.hands).toEqual(b.hands);
    // And different seeds deal different hands (with overwhelming probability).
    const c = dealHand(0, mulberry32(100));
    expect(a.hands).not.toEqual(c.hands);
  });
});