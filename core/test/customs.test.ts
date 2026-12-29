/** §12 — Table customs. */
import { describe, expect, it } from 'vitest';
import { applyPlay, projectView } from '../src/index.js';
import { playingState, t } from './helpers.js';

const H0 = [t('6-6'), t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0')];
const H1 = [t('5-5'), t('5-4'), t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-4')];
const H2 = [t('4-3'), t('4-2'), t('4-1'), t('4-0'), t('3-3'), t('3-2'), t('3-1')];
const H3 = [t('3-0'), t('2-2'), t('2-1'), t('2-0'), t('1-1'), t('1-0'), t('0-0')];

function state(bid: number) {
  return playingState([H0, H1, H2, H3], {
    declarer: 0,
    trumpCall: 6,
    contract: {
      bid,
      nello: false,
      marks: bid <= 42 ? 1 : bid / 42,
      declarer: 0,
      trumpCall: 6,
      doublesMode: null,
    },
  });
}

function playTrick(s: ReturnType<typeof state>, leader: 0 | 1 | 2 | 3) {
  // Each seat plays their first tile, in order from the leader.
  const order = [leader, ((leader + 1) % 4) as 0, ((leader + 2) % 4) as 0, ((leader + 3) % 4) as 0];
  for (const seat of order) {
    const hand = s.hands[seat] as readonly { a: number; b: number }[];
    applyPlay(s, seat, hand[0] as { a: number; b: number });
  }
}

describe('§12 table customs', () => {
  it('§12 won tricks are kept face up in front of the winning side, in the order played', () => {
    const s = state(35);
    playTrick(s, 0);
    playTrick(s, 0);
    playTrick(s, 0);
    expect(s.completedTricks).toHaveLength(3);
    // Every trick's plays are preserved in the order they were played.
    for (const trick of s.completedTricks) {
      expect(trick.plays).toHaveLength(4);
      expect(trick.plays.map((p) => p.seat)).toEqual([0, 1, 2, 3]);
    }
    // The view exposes them in play order.
    const view = projectView(s, null, 0, {
      names: ['a', 'b', 'c', 'd'],
      connected: [true, true, true, true],
      ready: [true, true, true, true],
      hostSeat: 0,
      allPassMode: 'thrown-in',
    });
    expect(view.completedTricks).toHaveLength(3);
    expect(view.completedTricks[0]!.plays[0]!.tile).toEqual(t('6-6'));
  });

  it('§12 on mark bids the tricks are always stacked in a single stack', () => {
    const s = state(84); // two marks → mark bid
    playTrick(s, 0);
    playTrick(s, 0);
    const view = projectView(s, null, 0, {
      names: ['a', 'b', 'c', 'd'],
      connected: [true, true, true, true],
      ready: [true, true, true, true],
      hostSeat: 0,
      allPassMode: 'thrown-in',
    });
    expect(view.stackedTricks).toBe(true);
    // The underlying data still preserves order; the client renders a stack.
    expect(s.completedTricks).toHaveLength(2);
  });

  it('§12 a number bid does not stack — tricks show in play order', () => {
    const s = state(42);
    playTrick(s, 0);
    const view = projectView(s, null, 0, {
      names: ['a', 'b', 'c', 'd'],
      connected: [true, true, true, true],
      ready: [true, true, true, true],
      hostSeat: 0,
      allPassMode: 'thrown-in',
    });
    expect(view.stackedTricks).toBe(false);
  });

  it('§12 the declarer may not lay down or declare the hand over early', () => {
    const s = state(30);
    // Win the first trick, then keep playing — the hand only ends at seven.
    playTrick(s, 0);
    expect(s.phase).toBe('playing');
    let guard = 0;
    while (s.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = s.turn;
      const hand = s.hands[seat] as readonly { a: number; b: number }[];
      applyPlay(s, seat, hand[0] as { a: number; b: number });
    }
    expect(s.completedTricks).toHaveLength(7);
  });
});
