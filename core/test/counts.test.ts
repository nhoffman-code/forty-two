/** §3 — Point values — the 42. */
import { describe, expect, it } from 'vitest';
import {
  countPoints,
  fullDeck,
  COUNT_TOTAL,
  TRICK_POINTS,
  HAND_POINTS,
} from '../src/index.js';
import { t } from './helpers.js';

describe('§3 point values', () => {
  it('§3 each of the seven tricks is worth 1 point to the winning partnership', () => {
    expect(TRICK_POINTS).toBe(7);
  });

  it('§3 five-point counts: 0-5, 1-4, 2-3', () => {
    expect(countPoints(t('5-0'))).toBe(5);
    expect(countPoints(t('4-1'))).toBe(5);
    expect(countPoints(t('3-2'))).toBe(5);
  });

  it('§3 ten-point counts: 4-6, 5-5', () => {
    expect(countPoints(t('6-4'))).toBe(10);
    expect(countPoints(t('5-5'))).toBe(10);
  });

  it('§3 count total is 35 (5+5+5+10+10)', () => {
    expect(COUNT_TOTAL).toBe(35);
    const counts = fullDeck().filter((tile) => countPoints(tile) > 0);
    expect(counts).toHaveLength(5);
    expect(counts.reduce((sum, tile) => sum + countPoints(tile), 0)).toBe(35);
  });

  it('§3 plus 7 trick points = 42 points available in every hand', () => {
    expect(HAND_POINTS).toBe(42);
    expect(COUNT_TOTAL + TRICK_POINTS).toBe(42);
  });

  it('§3 the other 23 tiles are offs, worth nothing', () => {
    const offs = fullDeck().filter((tile) => countPoints(tile) === 0);
    expect(offs).toHaveLength(23);
  });
});