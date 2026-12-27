/** §9 — Match play. */
import { describe, expect, it } from 'vitest';
import {
  applyHandResult,
  createMatch,
  markTally,
  MARKS_TO_WIN,
  type HandResult,
  type MatchState,
} from '../src/index.js';

function result(marksTo: 'us' | 'them', marks: number, handNumber: number): HandResult {
  return {
    handNumber,
    contract: null,
    declarer: null,
    tricksUs: 0,
    tricksThem: 0,
    pointsUs: 0,
    pointsThem: 0,
    made: true,
    marks,
    marksTo,
    thrownIn: false,
  };
}

describe('§9 match play', () => {
  it('§9 the first partnership to reach seven marks wins', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 0);
    for (let i = 0; i < 6; i++) {
      applyHandResult(match, result('us', 1, i + 1));
      expect(match.winner).toBeNull();
    }
    applyHandResult(match, result('us', 1, 7));
    expect(match.marks.us).toBe(7);
    expect(match.winner).toBe('us');
  });

  it('§9 no win margin is required — first to seven wins', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 0);
    // "them" reaches six marks; "us" jumps from five to seven in one hand.
    for (let i = 0; i < 6; i++) applyHandResult(match, result('them', 1, i + 1));
    applyHandResult(match, result('us', 5, 7));
    expect(match.winner).toBeNull(); // us at 5, them at 6 — nobody at seven yet
    applyHandResult(match, result('us', 2, 8));
    expect(match.winner).toBe('us');
    expect(match.marks).toEqual({ us: 7, them: 6 });
  });

  it('§9 a mark bid hand can end the match in one hand', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 0);
    applyHandResult(match, result('us', 5, 1));
    expect(match.winner).toBeNull();
    applyHandResult(match, result('us', 2, 2));
    expect(match.marks.us).toBe(7);
    expect(match.winner).toBe('us');
  });

  it('§9 marks are tallied to spell ALL', () => {
    expect(markTally(1)).toBe('A');
    expect(markTally(2)).toBe('AL');
    expect(markTally(3)).toBe('ALL');
    expect(markTally(7)).toBe('ALLALLA');
    expect(MARKS_TO_WIN).toBe(7);
  });

  it('§9 the deal passes clockwise after every hand, thrown-in or not', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 2);
    applyHandResult(match, result('us', 1, 1));
    expect(match.dealer).toBe(3);
    applyHandResult(match, { ...result('us', 1, 2), thrownIn: true, marks: 0 });
    expect(match.dealer).toBe(0);
    expect(match.marks.us).toBe(1); // thrown-in scores nothing
  });

  it('§9 match history records every hand', () => {
    const match = createMatch({ allPassMode: 'thrown-in' }, 0);
    applyHandResult(match, result('us', 1, 1));
    applyHandResult(match, result('them', 2, 2));
    expect(match.history).toHaveLength(2);
    expect(match.history[0]!.marksTo).toBe('us');
    expect(match.history[1]!.marksTo).toBe('them');
    expect(match.marks).toEqual({ us: 1, them: 2 });
  });
});