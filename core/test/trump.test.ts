/** §6 — The declarer's call (trumps). */
import { describe, expect, it } from 'vitest';
import { applyBid, applyPlay, legalTrumpCalls, IllegalMoveError } from '../src/index.js';
import { dealtMatch, playingState, t } from './helpers.js';

describe("§6 the declarer's call", () => {
  it('§6 a pip suit — blanks through sixes — may be called', () => {
    expect(legalTrumpCalls()).toEqual([0, 1, 2, 3, 4, 5, 6, 'doubles']);
  });

  it('§6 doubles may be called as a suit of their own, ranked 6-6 high down to 0-0', () => {
    expect(legalTrumpCalls()).toContain('doubles');
  });

  it('§6 no no-trump: exactly eight calls exist', () => {
    expect(legalTrumpCalls()).toHaveLength(8);
  });

  it('§6 the call is made at the moment the first domino is led — not before or after', () => {
    const state = playingState(
      [
        [t('6-6'), t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('1-1'), t('0-0')],
        [t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-4')],
        [t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1')],
        [t('4-0'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-0'), t('0-0')],
      ],
      {
        declarer: 0,
        contract: {
          bid: 35,
          nello: false,
          marks: 1,
          declarer: 0,
          trumpCall: null,
          doublesMode: null,
        },
      },
    );
    // Leading without a call is rejected.
    expect(() => applyPlay(state, 0, t('6-6'))).toThrow(IllegalMoveError);
    // The call rides with the first domino.
    applyPlay(state, 0, t('6-6'), 6);
    expect(state.trumpCall).toBe(6);
    expect(state.contract?.trumpCall).toBe(6);
    // Later leads need no call.
    applyPlay(state, 1, t('6-5'));
    expect(state.trumpCall).toBe(6);
  });

  it('§6 an illegal call is rejected', () => {
    const state = playingState(
      [
        [t('6-6'), t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('1-1'), t('0-0')],
        [t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-4')],
        [t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1')],
        [t('4-0'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-0'), t('5-6')],
      ],
      {
        declarer: 0,
        contract: {
          bid: 35,
          nello: false,
          marks: 1,
          declarer: 0,
          trumpCall: null,
          doublesMode: null,
        },
      },
    );
    expect(() => applyPlay(state, 0, t('6-6'), 7 as 0)).toThrow(IllegalMoveError);
    expect(() => applyPlay(state, 0, t('6-6'), 'no-trump' as 'doubles')).toThrow(IllegalMoveError);
  });

  it('§6 only the declarer calls trumps, on the first lead', () => {
    const state = playingState(
      [
        [t('6-6'), t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('1-1'), t('0-0')],
        [t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-4')],
        [t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1')],
        [t('4-0'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-0'), t('5-6')],
      ],
      {
        declarer: 0,
        contract: {
          bid: 35,
          nello: false,
          marks: 1,
          declarer: 0,
          trumpCall: null,
          doublesMode: null,
        },
      },
    );
    // Seat 1 is not the declarer and cannot lead yet (turn is seat 0).
    expect(() => applyPlay(state, 1, t('6-5'), 6)).toThrow(IllegalMoveError);
  });

  it('§6 a full hand reached through bidding carries the call into play', () => {
    const { hand } = dealtMatch(42, 0);
    applyBid(hand, 1, { kind: 'bid', value: 35, nello: false });
    applyBid(hand, 2, { kind: 'pass' });
    applyBid(hand, 3, { kind: 'pass' });
    applyBid(hand, 0, { kind: 'pass' });
    expect(hand.declarer).toBe(1);
    expect(hand.phase).toBe('playing');
    // The declarer (seat 1) leads with a call.
    const tile = hand.hands[1]![0]!;
    expect(() => applyPlay(hand, 1, tile)).toThrow(IllegalMoveError);
    applyPlay(hand, 1, tile, 'doubles');
    expect(hand.trumpCall).toBe('doubles');
  });
});
