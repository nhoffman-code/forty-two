/** §2 — The domino set: suits and ranking. */
import { describe, expect, it } from 'vitest';
import {
  belongsTo,
  ledSuit,
  rankInSuit,
  trumpRank,
  isTrump,
  type SuitContext,
} from '../src/index.js';
import { t } from './helpers.js';

const noTrump: SuitContext = { trump: null, doublesOwn: false };
const threesTrump: SuitContext = { trump: 3, doublesOwn: false };
const doublesTrump: SuitContext = { trump: 'doubles', doublesOwn: false };

describe('§2 suits and ranking', () => {
  it('§2 there are seven suits: blanks through sixes', () => {
    for (let pip = 0; pip <= 6; pip++) {
      expect(belongsTo(t('6-3'), pip, noTrump)).toBe(pip === 6 || pip === 3);
    }
    expect(belongsTo(t('6-6'), 'doubles', noTrump)).toBe(true);
  });

  it('§2 a non-double belongs to both of its suits at once', () => {
    expect(belongsTo(t('6-3'), 6, noTrump)).toBe(true);
    expect(belongsTo(t('6-3'), 3, noTrump)).toBe(true);
    expect(belongsTo(t('6-3'), 5, noTrump)).toBe(false);
  });

  it('§2 a double belongs only to its own number\'s suit', () => {
    expect(belongsTo(t('6-6'), 6, noTrump)).toBe(true);
    expect(belongsTo(t('6-6'), 3, noTrump)).toBe(false);
    expect(belongsTo(t('0-0'), 0, noTrump)).toBe(true);
  });

  it('§2 within a suit the double is highest; the rest rank by their other end 6 down to 0', () => {
    // Sixes high → low: 6-6, 6-5, 6-4, 6-3, 6-2, 6-1, 6-0.
    const sixes = [t('6-6'), t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0')];
    const ranks = sixes.map((tile) => rankInSuit(tile, 6, noTrump));
    expect(ranks).toEqual([7, 5, 4, 3, 2, 1, 0]);
  });

  it('§2 a trump call makes every tile showing that number exclusively trump', () => {
    // Threes trump: 6-3 leaves sixes and becomes trump.
    expect(isTrump(t('6-3'), threesTrump)).toBe(true);
    expect(belongsTo(t('6-3'), 6, threesTrump)).toBe(false);
    expect(belongsTo(t('6-3'), 3, threesTrump)).toBe(true);
    // The double of the trump suit is trump too.
    expect(isTrump(t('3-3'), threesTrump)).toBe(true);
    // Tiles without the trump number are unaffected.
    expect(isTrump(t('6-5'), threesTrump)).toBe(false);
  });

  it('§2 the double of the trump suit is the highest trump; the rest rank by their non-trump end 6 down to 0', () => {
    // Threes trump high → low: 3-3, 6-3, 5-3, 4-3, 3-2, 3-1, 3-0.
    // Ranks: double = 7; non-doubles by their non-trump end (6,5,4,2,1,0 —
    // the end 3 never occurs below the double).
    const trumps = [t('3-3'), t('6-3'), t('5-3'), t('4-3'), t('3-2'), t('3-1'), t('3-0')];
    const ranks = trumps.map((tile) => trumpRank(tile, threesTrump));
    expect(ranks).toEqual([7, 6, 5, 4, 2, 1, 0]);
  });

  it('§2 remaining non-trump suits keep normal membership minus any tile containing the trump number', () => {
    // Threes trump: sixes suit loses 6-3 and 3-3.
    expect(belongsTo(t('6-3'), 6, threesTrump)).toBe(false);
    expect(belongsTo(t('3-3'), 6, threesTrump)).toBe(false);
    expect(belongsTo(t('6-5'), 6, threesTrump)).toBe(true);
    expect(belongsTo(t('6-4'), 6, threesTrump)).toBe(true);
  });

  it('§2 doubles as trump: every double is trump, ranked 6-6 high down to 0-0', () => {
    expect(isTrump(t('5-5'), doublesTrump)).toBe(true);
    expect(isTrump(t('6-5'), doublesTrump)).toBe(false);
    expect(trumpRank(t('6-6'), doublesTrump)).toBe(6);
    expect(trumpRank(t('0-0'), doublesTrump)).toBe(0);
    // Doubles leave their pip suits entirely.
    expect(belongsTo(t('5-5'), 5, doublesTrump)).toBe(false);
  });

  it('§2 led suit: a non-double leads its higher number; a double leads its number unless doubles are trump', () => {
    expect(ledSuit(t('6-4'), noTrump)).toBe(6);
    expect(ledSuit(t('4-2'), noTrump)).toBe(4);
    expect(ledSuit(t('6-6'), noTrump)).toBe(6);
    expect(ledSuit(t('6-6'), doublesTrump)).toBe('doubles');
    expect(ledSuit(t('6-4'), doublesTrump)).toBe(6);
    expect(ledSuit(t('6-3'), threesTrump)).toBe(3);
  });
});