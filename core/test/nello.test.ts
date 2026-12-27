/** §10 — Special contracts: Nello. */
import { describe, expect, it } from 'vitest';
import type { GameState, Tile } from '../src/index.js';
import {
  applyBid,
  applyNelloDoublesChoice,
  applyPlay,
  legalTiles,
  scoreHand,
  handResult,
  IllegalMoveError,
} from '../src/index.js';
import { dealtMatch, playingState, t } from './helpers.js';

/** Hands for the play-order / no-trumps / doubles-mode tests. */
const MODE_HANDS: readonly (readonly Tile[])[] = [
  [t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-5')],
  [t('6-6'), t('5-4'), t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-4')],
  [t('4-3'), t('4-2'), t('4-1'), t('4-0'), t('3-3'), t('3-2'), t('3-1')],
  [t('3-0'), t('2-2'), t('2-1'), t('2-0'), t('1-1'), t('1-0'), t('0-0')],
];

/** Hands where the declarer (seat 0) takes no tricks if seat 1 wins them all. */
const LOSE_HANDS: readonly (readonly Tile[])[] = [
  [t('1-0'), t('2-0'), t('3-0'), t('4-0'), t('5-0'), t('6-0'), t('2-1')],
  [t('1-1'), t('2-2'), t('3-3'), t('4-4'), t('5-5'), t('6-6'), t('3-2')],
  [t('5-4'), t('5-3'), t('5-2'), t('5-1'), t('4-3'), t('4-2'), t('4-1')],
  [t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('3-1'), t('0-0')],
];

function nelloState(
  hands: readonly (readonly Tile[])[],
  extra?: Partial<GameState>,
): GameState {
  return playingState(hands, {
    declarer: 0,
    contract: {
      bid: 42,
      nello: true,
      marks: 1,
      declarer: 0,
      trumpCall: null,
      doublesMode: 'high',
    },
    ...extra,
  });
}

describe('§10 Nello', () => {
  it('§10 a player may bid Nello instead of a number, at one mark (42) or higher', () => {
    const { hand } = dealtMatch(42, 0);
    applyBid(hand, 1, { kind: 'bid', value: 42, nello: true });
    applyBid(hand, 2, { kind: 'pass' });
    applyBid(hand, 3, { kind: 'pass' });
    applyBid(hand, 0, { kind: 'pass' });
    expect(hand.declarer).toBe(1);
    expect(hand.contract?.nello).toBe(true);
    expect(hand.contract?.marks).toBe(1);
    expect(hand.phase).toBe('nello-doubles');
  });

  it('§10 the declarer\'s partner turns their tiles face down and takes no part', () => {
    const state = nelloState(MODE_HANDS);
    // Partner is seat 2. Play order skips seat 2 entirely.
    applyPlay(state, 0, t('6-5')); // declarer leads; no trump call in Nello
    expect(state.turn).toBe(1);
    applyPlay(state, 1, t('6-6'));
    expect(state.turn).toBe(3); // seat 2 skipped
    applyPlay(state, 3, t('3-0'));
    // Three tiles complete the trick.
    expect(state.currentTrick).toHaveLength(0);
    expect(state.completedTricks).toHaveLength(1);
    expect(state.completedTricks[0]!.plays).toHaveLength(3);
  });

  it('§10 there are no trumps in Nello', () => {
    const state = nelloState(MODE_HANDS);
    applyPlay(state, 0, t('6-5'));
    applyPlay(state, 1, t('6-6'));
    applyPlay(state, 3, t('3-0'));
    // No trump call was made or needed.
    expect(state.trumpCall).toBeNull();
    // A void player may play anything — there is no trump obligation.
    const state2 = nelloState(MODE_HANDS);
    applyPlay(state2, 0, t('6-5')); // sixes led
    expect(legalTiles(state2, 1)).toEqual([t('6-6')]); // holds a six → follows
    expect(legalTiles(state2, 3)).toHaveLength(7); // void → anything
  });

  it('§10 the declarer leads to the first trick', () => {
    const state = nelloState(MODE_HANDS);
    expect(state.turn).toBe(0);
    expect(state.leader).toBe(0);
  });

  it('§10 the declarer picks the doubles mode right after calling Nello', () => {
    const state = nelloState(MODE_HANDS, { phase: 'nello-doubles' });
    state.contract = { ...state.contract, doublesMode: null };
    expect(() => applyNelloDoublesChoice(state, 1, 'high')).toThrow(
      IllegalMoveError,
    );
    applyNelloDoublesChoice(state, 0, 'own');
    expect(state.contract?.doublesMode).toBe('own');
    expect(state.phase).toBe('playing');
  });

  it('§10 doubles high in their own suit: the double ranks highest in its pip suit', () => {
    const state = nelloState(MODE_HANDS, { phase: 'nello-doubles' });
    state.contract = { ...state.contract, doublesMode: null };
    applyNelloDoublesChoice(state, 0, 'high');
    // Seat 0 leads 6-5 (sixes). Seat 1 holds the double 6-6 → must follow
    // sixes, and the double is the highest six.
    applyPlay(state, 0, t('6-5'));
    expect(legalTiles(state, 1)).toEqual([t('6-6')]);
  });

  it('§10 doubles as a suit of their own: a led double leads the doubles suit', () => {
    const state = nelloState(MODE_HANDS, { phase: 'nello-doubles' });
    state.contract = { ...state.contract, doublesMode: null };
    applyNelloDoublesChoice(state, 0, 'own');
    // Seat 0 leads the double 5-5 → suit is doubles.
    applyPlay(state, 0, t('5-5'));
    // Seat 1 holds the doubles 6-6 and 4-4 → must follow with a double.
    expect(legalTiles(state, 1)).toEqual([t('6-6'), t('4-4')]);
    // Seat 3 holds 2-2, 1-1, 0-0 → must follow with a double.
    expect(legalTiles(state, 3)).toEqual([t('2-2'), t('1-1'), t('0-0')]);
    // Seat 2 holds 3-3 → must follow with a double.
    expect(legalTiles(state, 2)).toEqual([t('3-3')]);
  });

  it('§10 the declarer\'s side must take no tricks: zero tricks scores the mark(s) bid', () => {
    const state = nelloState(LOSE_HANDS);
    // Seat 1 wins every trick with the higher tile; play in turn order.
    let guard = 0;
    while (state.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = state.turn;
      const options = legalTiles(state, seat);
      applyPlay(state, seat, options[0] as Tile);
    }
    expect(state.tricksUs).toBe(0); // declarer's side took no tricks
    const score = scoreHand(state);
    expect(score.made).toBe(true);
    expect(score.marks).toBe(1);
    expect(score.marksTo).toBe('us');
  });

  it('§10 one trick by the declarer\'s side sets the hand; opponents score the mark(s) bid', () => {
    // Hands where seat 0 (declarer) wins trick 1 and the rest is played out.
    const state = nelloState([
      [t('1-0'), t('2-0'), t('3-0'), t('4-0'), t('5-0'), t('6-0'), t('0-0')],
      [t('6-6'), t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('5-5')],
      [t('5-4'), t('5-3'), t('5-2'), t('5-1'), t('4-4'), t('4-3'), t('4-2')],
      [t('4-1'), t('4-0'), t('3-3'), t('3-2'), t('3-1'), t('2-2'), t('1-1')],
    ]);
    // Trick 1: seat 0 leads the double 0-0 (blanks); seat 1 is void in blanks,
    // seat 3 follows with 4-0 → 0-0 is the highest blank → seat 0 wins.
    applyPlay(state, 0, t('0-0'));
    applyPlay(state, 1, t('6-6'));
    applyPlay(state, 3, t('4-0'));
    expect(state.completedTricks[0]!.winner).toBe(0);
    // Finish the hand with legal plays.
    let guard = 0;
    while (state.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = state.turn;
      const options = legalTiles(state, seat);
      applyPlay(state, seat, options[0] as Tile);
    }
    const score = scoreHand(state);
    expect(score.made).toBe(false); // declarer's side took a trick
    expect(score.marks).toBe(1);
    expect(score.marksTo).toBe('them');
  });

  it('§10 a Nello at two marks scores two marks when made', () => {
    const state = nelloState(LOSE_HANDS, {
      contract: {
        bid: 84,
        nello: true,
        marks: 2,
        declarer: 0,
        trumpCall: null,
        doublesMode: 'high',
      },
    });
    let guard = 0;
    while (state.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = state.turn;
      const options = legalTiles(state, seat);
      applyPlay(state, seat, options[0] as Tile);
    }
    const result = handResult(state);
    expect(result.made).toBe(true);
    expect(result.marks).toBe(2);
    expect(result.marksTo).toBe('us');
  });
});