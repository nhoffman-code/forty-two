/** §1 — Players, partnerships, and equipment. */
import { describe, expect, it } from 'vitest';
import {
  fullDeck,
  isDouble,
  markTally,
  partnerOf,
  teamOf,
  MARKS_TO_WIN,
  dealHand,
  mulberry32,
} from '../src/index.js';

describe('§1 players, partnerships, equipment', () => {
  it('§1 four players in two partnerships of two, partners opposite and fixed', () => {
    expect(teamOf(0)).toBe('us');
    expect(teamOf(2)).toBe('us');
    expect(teamOf(1)).toBe('them');
    expect(teamOf(3)).toBe('them');
    expect(partnerOf(0)).toBe(2);
    expect(partnerOf(2)).toBe(0);
    expect(partnerOf(1)).toBe(3);
    expect(partnerOf(3)).toBe(1);
  });

  it('§1 one standard double-six set: 28 tiles, every pair 0–6 including the seven doubles', () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(28);
    const doubles = deck.filter(isDouble);
    expect(doubles).toHaveLength(7);
    expect(doubles.map((d) => d.a).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // Every unordered pair appears exactly once.
    const keys = new Set(deck.map((d) => `${Math.max(d.a, d.b)}-${Math.min(d.a, d.b)}`));
    expect(keys.size).toBe(28);
  });

  it('§1 no boneyard: all 28 tiles are dealt, seven per player', () => {
    const { hands } = dealHand(0, mulberry32(7));
    expect(hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
    const all = hands.flat();
    expect(all).toHaveLength(28);
    expect(new Set(all.map((h) => `${h.a}-${h.b}`)).size).toBe(28);
  });

  it('§1 scoring is by marks; no money, no skunk rule', () => {
    expect(MARKS_TO_WIN).toBe(7);
    expect(markTally(0)).toBe('');
    expect(markTally(1)).toBe('A');
    expect(markTally(3)).toBe('ALL');
  });
});
