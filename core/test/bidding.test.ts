/** §5 — Bidding. */
import { describe, expect, it } from 'vitest';
import {
  applyBid,
  createMatch,
  startHand,
  mulberry32,
  legalBids,
  legalNelloBids,
  marksOf,
  minBid,
  isLegalBid,
  IllegalMoveError,
  type GameState,
} from '../src/index.js';
import { dealtMatch } from './helpers.js';

function biddingState(): GameState {
  const { hand } = dealtMatch(42, 0);
  return hand;
}

describe('§5 bidding', () => {
  it('§5 one round of bidding, each player gets exactly one turn', () => {
    const state = biddingState();
    expect(state.phase).toBe('bidding');
    // Four turns, one per seat, starting at the dealer's left.
    applyBid(state, 1, { kind: 'pass' });
    expect(state.bidTurn).toBe(2);
    applyBid(state, 2, { kind: 'pass' });
    expect(state.bidTurn).toBe(3);
    applyBid(state, 3, { kind: 'pass' });
    expect(state.bidTurn).toBe(0);
    applyBid(state, 0, { kind: 'pass' });
    // All passed → thrown in (default).
    expect(state.phase).toBe('hand-over');
    expect(state.thrownIn).toBe(true);
    // A second round never happens: nobody may act again.
    expect(() => applyBid(state, 1, { kind: 'pass' })).toThrow(IllegalMoveError);
  });

  it('§5 the minimum bid is 30 and each bid must be higher than the previous', () => {
    expect(minBid(null)).toBe(30);
    expect(isLegalBid(null, 29, false)).toBe(false);
    expect(isLegalBid(null, 30, false)).toBe(true);
    const state = biddingState();
    applyBid(state, 1, { kind: 'bid', value: 35, nello: false });
    expect(() => applyBid(state, 2, { kind: 'bid', value: 34, nello: false })).toThrow(
      IllegalMoveError,
    );
    expect(() => applyBid(state, 2, { kind: 'bid', value: 36, nello: false })).not.toThrow();
  });

  it('§5 bids run 30, 31, 32, … up to 42', () => {
    expect(legalBids(null)).toEqual([30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 84]);
    expect(legalBids(40)).toEqual([41, 42, 84]);
    expect(legalBids(42)).toEqual([84]);
  });

  it('§5 a bid of 42 means one mark', () => {
    expect(marksOf(42)).toBe(1);
    expect(marksOf(30)).toBe(1);
  });

  it('§5 bids above 42 are marks: 84, 126, 168, 210; each raise goes one mark higher', () => {
    expect(legalBids(84)).toEqual([126]);
    expect(legalBids(126)).toEqual([168]);
    expect(legalBids(168)).toEqual([210]);
    expect(marksOf(84)).toBe(2);
    expect(marksOf(126)).toBe(3);
    expect(marksOf(168)).toBe(4);
    expect(marksOf(210)).toBe(5);
  });

  it('§5 the highest opening bid is two marks (84)', () => {
    expect(legalBids(null)).toContain(84);
    expect(isLegalBid(null, 84, false)).toBe(true);
    expect(isLegalBid(null, 126, false)).toBe(false);
  });

  it('§5 the ceiling is five marks (210) and cannot be overcalled', () => {
    expect(legalBids(210)).toEqual([]);
    const state = biddingState();
    // Climb the mark ladder: 84 → 126 → 168 → 210.
    applyBid(state, 1, { kind: 'bid', value: 84, nello: false });
    applyBid(state, 2, { kind: 'bid', value: 126, nello: false });
    applyBid(state, 3, { kind: 'bid', value: 168, nello: false });
    applyBid(state, 0, { kind: 'bid', value: 210, nello: false });
    // Bidding ends immediately — nobody gets another turn.
    expect(state.phase).not.toBe('bidding');
    expect(state.contract?.bid).toBe(210);
    expect(state.contract?.marks).toBe(5);
    expect(state.declarer).toBe(0);
    expect(() => applyBid(state, 1, { kind: 'bid', value: 210, nello: false })).toThrow(
      IllegalMoveError,
    );
  });

  it('§5 the highest bidder becomes the declarer', () => {
    const state = biddingState();
    applyBid(state, 1, { kind: 'bid', value: 33, nello: false });
    applyBid(state, 2, { kind: 'bid', value: 36, nello: false });
    applyBid(state, 3, { kind: 'pass' });
    applyBid(state, 0, { kind: 'pass' });
    expect(state.declarer).toBe(2);
    expect(state.contract?.declarer).toBe(2);
    expect(state.phase).toBe('playing');
  });

  it('§5 if all four pass, the hand is thrown in and the deal passes (default)', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 0);
    const state = startHand(match, mulberry32(1));
    for (let seat = 1; seat <= 3; seat++) applyBid(state, seat, { kind: 'pass' });
    applyBid(state, 0, { kind: 'pass' });
    expect(state.thrownIn).toBe(true);
    expect(state.phase).toBe('hand-over');
    expect(state.contract).toBeNull();
  });

  it('§5 left-on variant: the dealer must bid at least 30 after all pass', () => {
    const match = createMatch({ allPassMode: 'left-on' }, 0);
    const state = startHand(match, mulberry32(1));
    for (let seat = 1; seat <= 3; seat++) applyBid(state, seat, { kind: 'pass' });
    applyBid(state, 0, { kind: 'pass' });
    // Not thrown in — the dealer is forced to bid.
    expect(state.thrownIn).toBe(false);
    expect(state.phase).toBe('bidding');
    expect(state.forcedBidSeat).toBe(0);
    expect(() => applyBid(state, 0, { kind: 'pass' })).toThrow(IllegalMoveError);
    applyBid(state, 0, { kind: 'bid', value: 30, nello: false });
    expect(state.declarer).toBe(0);
    expect(state.contract?.bid).toBe(30);
    expect(state.phase).toBe('playing');
  });

  it('§5 a player cannot bid twice in one round', () => {
    const state = biddingState();
    applyBid(state, 1, { kind: 'bid', value: 31, nello: false });
    expect(() => applyBid(state, 1, { kind: 'bid', value: 35, nello: false })).toThrow(
      IllegalMoveError,
    );
  });

  it('§5 Nello may be bid instead of a number at one mark (42) or higher', () => {
    expect(legalNelloBids(null)).toEqual([42, 84]);
    expect(legalNelloBids(40)).toEqual([42, 84]);
    expect(isLegalBid(null, 42, true)).toBe(true);
    expect(isLegalBid(null, 41, true)).toBe(false);
    expect(isLegalBid(42, 84, true)).toBe(true);
  });
});
