/** §11 — Fouls and irregularities: the game enforces legality. */
import { describe, expect, it } from 'vitest';
import { applyPlay, IllegalMoveError } from '../src/index.js';
import { playingState, t } from './helpers.js';

const H0 = [t('6-6'), t('6-5'), t('6-4'), t('5-5'), t('4-4'), t('3-3'), t('2-2')];
const H1 = [t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-4'), t('5-3'), t('5-2')];
const H2 = [t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1'), t('4-0'), t('0-0')];
const H3 = [t('3-2'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-1'), t('1-0')];

function state() {
  return playingState([H0, H1, H2, H3], {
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
  });
}

describe('§11 fouls and irregularities', () => {
  it('§11 a player cannot play a different suit when they could have followed', () => {
    const s = state();
    applyPlay(s, 0, t('6-6'), 6); // sixes led
    // Seat 1 holds sixes → playing a five is illegal.
    expect(() => applyPlay(s, 1, t('5-4'))).toThrow(IllegalMoveError);
    applyPlay(s, 1, t('6-3')); // legal follow
    // Seat 2 holds no six → anything is legal.
    expect(() => applyPlay(s, 2, t('4-3'))).not.toThrow();
  });

  it('§11 a player cannot play out of turn', () => {
    const s = state();
    applyPlay(s, 0, t('6-6'), 6);
    expect(() => applyPlay(s, 2, t('4-3'))).toThrow(IllegalMoveError);
    expect(() => applyPlay(s, 3, t('3-2'))).toThrow(IllegalMoveError);
  });

  it('§11 a player cannot lead or play a tile they do not hold', () => {
    const s = state();
    expect(() => applyPlay(s, 0, t('6-3'), 6)).toThrow(IllegalMoveError); // seat 1's tile
    applyPlay(s, 0, t('6-6'), 6);
    expect(() => applyPlay(s, 1, t('6-5'))).toThrow(IllegalMoveError); // seat 0's tile
  });

  it('§11 no penalties are needed — illegal plays are prevented, state unchanged', () => {
    const s = state();
    applyPlay(s, 0, t('6-6'), 6);
    const trickBefore = s.currentTrick.length;
    const handBefore = (s.hands[1] as readonly unknown[]).length;
    expect(() => applyPlay(s, 1, t('5-4'))).toThrow(IllegalMoveError);
    expect(s.currentTrick).toHaveLength(trickBefore);
    expect(s.hands[1]).toHaveLength(handBefore);
    expect(s.turn).toBe(1);
  });

  it('§11 a player may not request a reshuffle after the deal — the engine offers no reshuffle path', () => {
    // There is no API to reshuffle a dealt hand; dealing happens once per hand.
    const s = state();
    const before = s.hands.map((h) => h.map((tile) => `${tile.a}-${tile.b}`).join(','));
    applyPlay(s, 0, t('6-6'), 6);
    const after = s.hands.map((h) => h.map((tile) => `${tile.a}-${tile.b}`).join(','));
    // Only the played tile changed; nothing was reshuffled.
    expect(after[0]).toBe(before[0]!.replace('6-6,', ''));
    expect(after[1]).toBe(before[1]);
  });

  it('§11 the hand cannot be played before the bidding round ends', () => {
    const s = state();
    s.phase = 'bidding';
    s.bidTurn = 1;
    expect(() => applyPlay(s, 0, t('6-6'), 6)).toThrow(IllegalMoveError);
  });
});
