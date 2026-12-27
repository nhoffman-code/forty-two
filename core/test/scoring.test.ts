/** §8 — Scoring the hand. */
import { describe, expect, it } from 'vitest';
import {
  applyPlay,
  applyBid,
  legalTiles,
  scoreHand,
  handResult,
} from '../src/index.js';
import { dealtMatch, playingState, t } from './helpers.js';

function finishedState(extra?: Parameters<typeof playingState>[1]) {
  // Play a full hand: seat 0 (declarer) wins tricks 1,3,5,7; seat 1 wins 2,4,6.
  const state = playingState(
    [
      [t('6-6'), t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0')],
      [t('5-5'), t('5-4'), t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-4')],
      [t('4-3'), t('4-2'), t('4-1'), t('4-0'), t('3-3'), t('3-2'), t('3-1')],
      [t('3-0'), t('2-2'), t('2-1'), t('2-0'), t('1-1'), t('1-0'), t('0-0')],
    ],
    {
      declarer: 0,
      trumpCall: 6,
      contract: {
        bid: 35,
        nello: false,
        marks: 1,
        declarer: 0,
        trumpCall: 6,
        doublesMode: null,
      },
      ...extra,
    },
  );
  // Seat 0 leads sixes every time and wins every trick with the highest six.
  for (let trick = 0; trick < 7; trick++) {
    applyPlay(state, 0, (state.hands[0] as ReturnType<typeof t>[])[0]!, 6);
    applyPlay(state, 1, (state.hands[1] as ReturnType<typeof t>[])[0]!);
    applyPlay(state, 2, (state.hands[2] as ReturnType<typeof t>[])[0]!);
    applyPlay(state, 3, (state.hands[3] as ReturnType<typeof t>[])[0]!);
  }
  return state;
}

describe('§8 scoring the hand', () => {
  it('§8 each side\'s hand total = tricks won + count tiles captured', () => {
    const state = finishedState();
    expect(state.phase).toBe('hand-over');
    // Seat 0 wins all seven tricks with sixes; counts land wherever played.
    const result = handResult(state);
    expect(result.pointsUs + result.pointsThem).toBe(42);
    expect(result.tricksUs + result.tricksThem).toBe(7);
  });

  it('§8 made if the declarer\'s side reaches at least the bid', () => {
    const state = finishedState();
    // Declarer (seat 0, "us") takes all 7 tricks + every count in them.
    const score = scoreHand(state);
    expect(score.made).toBe(true);
    expect(score.declarerPoints).toBe(42);
  });

  it('§8 a successful bid of 30–42 scores one mark', () => {
    const state = finishedState();
    const score = scoreHand(state);
    expect(score.marks).toBe(1);
    expect(score.marksTo).toBe('us');
  });

  it('§8 a successful bid of 84 or more scores the number of marks bid', () => {
    const state = finishedState({
      contract: {
        bid: 84,
        nello: false,
        marks: 2,
        declarer: 0,
        trumpCall: 6,
        doublesMode: null,
      },
    });
    const score = scoreHand(state);
    expect(score.made).toBe(true);
    expect(score.marks).toBe(2);
    expect(score.marksTo).toBe('us');
  });

  it('§8 if set, the defending side scores the marks that were bid', () => {
    // Declarer (seat 0) bids 42 but seat 1 wins every trick → set.
    const state = playingState(
      [
        [t('6-0'), t('5-0'), t('4-0'), t('3-0'), t('2-0'), t('1-0'), t('0-0')],
        [t('6-6'), t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('1-1'), t('6-5')],
        [t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('5-4'), t('5-3'), t('5-2')],
        [t('5-1'), t('4-3'), t('4-2'), t('4-1'), t('3-2'), t('3-1'), t('2-1')],
      ],
      {
        declarer: 0,
        trumpCall: 6,
        contract: {
          bid: 42,
          nello: false,
          marks: 1,
          declarer: 0,
          trumpCall: 6,
          doublesMode: null,
        },
      },
    );
    // Trick 1: seat 0 leads 6-0; seat 1 follows sixes with the double 6-6 and
    // wins. Tricks 2–7: seat 1 leads and wins each with the next double.
    applyPlay(state, 0, t('6-0'));
    applyPlay(state, 1, t('6-6'));
    applyPlay(state, 2, t('6-4'));
    applyPlay(state, 3, t('5-1'));
    // Finish with legal plays; seat 1 keeps winning.
    let guard = 0;
    while (state.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = state.turn;
      const options = legalTiles(state, seat);
      applyPlay(state, seat, options[0]!);
    }
    const score = scoreHand(state);
    expect(score.made).toBe(false);
    expect(score.marks).toBe(1);
    expect(score.marksTo).toBe('them'); // defenders score the bid marks
  });

  it('§8 the hand is always played out (all seven tricks) even when already made or set', () => {
    const state = finishedState();
    expect(state.completedTricks).toHaveLength(7);
    // A made contract does not stop play: the state only reaches hand-over
    // after the seventh trick.
    expect(state.phase).toBe('hand-over');
  });

  it('§8 scoring through a full bid → play → result cycle', () => {
    const { hand } = dealtMatch(42, 0);
    applyBid(hand, 1, { kind: 'bid', value: 33, nello: false });
    applyBid(hand, 2, { kind: 'pass' });
    applyBid(hand, 3, { kind: 'pass' });
    applyBid(hand, 0, { kind: 'pass' });
    expect(hand.declarer).toBe(1);
    // Play it out with legal tiles only.
    let guard = 0;
    while (hand.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = hand.turn;
      const options = legalTiles(hand, seat);
      const tile = options[0]!;
      const trump =
        hand.trumpCall === null && seat === hand.declarer && hand.currentTrick.length === 0
          ? 6
          : undefined;
      applyPlay(hand, seat, tile, trump);
    }
    const result = handResult(hand);
    expect(result.pointsUs + result.pointsThem).toBe(42);
    expect(result.marks).toBe(1);
  });
});