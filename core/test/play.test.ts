/** §7 — Playing the hand (legality, trick resolution, doubles follow rules). */
import { describe, expect, it } from 'vitest';
import { applyPlay, legalTiles, IllegalMoveError } from '../src/index.js';
import { playingState, t } from './helpers.js';

// Seat 0 holds the doubles plus 6-5/6-4; seat 1 holds sixes and fives;
// seat 2 holds fives/fours plus the 0-0 double; seat 3 holds threes/twos
// plus the 1-1 double. Every tile appears exactly once.
const H0 = [t('6-6'), t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('6-5'), t('6-4')];
const H1 = [t('6-3'), t('6-2'), t('6-1'), t('6-0'), t('5-4'), t('5-3'), t('5-2')];
const H2 = [t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1'), t('4-0'), t('0-0')];
const H3 = [t('3-2'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-1'), t('1-0')];

function trickState(extra?: Parameters<typeof playingState>[1]) {
  return playingState([H0, H1, H2, H3], {
    declarer: 0,
    contract: {
      bid: 35,
      nello: false,
      marks: 1,
      declarer: 0,
      trumpCall: null,
      doublesMode: null,
    },
    ...extra,
  });
}

describe('§7 playing the hand', () => {
  it('§7 the declarer leads any tile to the first trick', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6);
    expect(state.currentTrick).toEqual([{ seat: 0, tile: t('6-6') }]);
    expect(state.turn).toBe(1);
  });

  it('§7 the winner of each trick leads the next', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6); // sixes led
    applyPlay(state, 1, t('6-3'));
    applyPlay(state, 2, t('5-1')); // void in sixes
    applyPlay(state, 3, t('3-2')); // void in sixes
    // 6-6 is the highest six → seat 0 wins and leads next.
    expect(state.completedTricks).toHaveLength(1);
    expect(state.completedTricks[0]!.winner).toBe(0);
    expect(state.leader).toBe(0);
    expect(state.turn).toBe(0);
    expect(state.currentTrick).toEqual([]);
  });

  it('§7 on a lead of a non-trump tile the suit is the higher number on the tile', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-4'), 3); // threes trump; 6-4 leads sixes
    applyPlay(state, 1, t('6-2')); // must follow sixes (6-3 is trump now)
    applyPlay(state, 2, t('5-1')); // void in sixes → anything (non-trump)
    applyPlay(state, 3, t('2-1')); // void in sixes → anything (non-trump)
    // The suit is sixes; the highest six played is 6-4 (seat 0).
    expect(state.completedTricks[0]!.winner).toBe(0);
  });

  it("§7 a led double is a lead of that double's number, unless doubles are trump", () => {
    const state = trickState();
    applyPlay(state, 0, t('5-5'), 6); // sixes trump; 5-5 leads fives
    applyPlay(state, 1, t('5-4')); // must follow fives
    applyPlay(state, 2, t('5-1')); // must follow fives
    applyPlay(state, 3, t('3-2')); // void in fives → anything
    expect(state.completedTricks[0]!.winner).toBe(0); // 5-5 highest five
  });

  it('§7 on a lead of a trump the suit is trump; others must play a trump if they can', () => {
    const state = trickState();
    applyPlay(state, 0, t('3-3'), 3); // threes trump; double three leads trump
    // Seat 1 holds 6-3 and 5-3 (trumps) → must follow trump.
    expect(legalTiles(state, 1)).toEqual([t('6-3'), t('5-3')]);
    applyPlay(state, 1, t('6-3'));
    // Seat 2 holds 4-3 (trump) → must follow trump.
    expect(legalTiles(state, 2)).toEqual([t('4-3')]);
    applyPlay(state, 2, t('4-3'));
    // Seat 3 holds 3-2, 3-1, 3-0 (trumps) → must follow trump.
    expect(legalTiles(state, 3)).toEqual([t('3-2'), t('3-1'), t('3-0')]);
    applyPlay(state, 3, t('3-2'));
    // 3-3 is the highest trump → seat 0 wins.
    expect(state.completedTricks[0]!.winner).toBe(0);
  });

  it('§7 a 3-3 lead with threes trump requires a three, but not doubles-only restrictions', () => {
    const state = playingState([[t('3-3')], [t('6-3'), t('1-1')], [], []], {
      declarer: 0,
      contract: {
        bid: 35,
        nello: false,
        marks: 1,
        declarer: 0,
        trumpCall: null,
        doublesMode: null,
      },
    });

    applyPlay(state, 0, t('3-3'), 3);
    expect(legalTiles(state, 1)).toEqual([t('6-3')]);
    expect(() => applyPlay(state, 1, t('1-1'))).toThrow(IllegalMoveError);
  });

  it('§7 with no threes after a 3-3 threes-trump lead, a player may play 1-1', () => {
    const state = playingState([[t('3-3')], [t('1-1')], [], []], {
      declarer: 0,
      contract: {
        bid: 35,
        nello: false,
        marks: 1,
        declarer: 0,
        trumpCall: null,
        doublesMode: null,
      },
    });

    applyPlay(state, 0, t('3-3'), 3);
    expect(legalTiles(state, 1)).toEqual([t('1-1')]);
    expect(() => applyPlay(state, 1, t('1-1'))).not.toThrow();
  });

  it('§7 every player must follow the suit led if they hold a tile of that suit', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6); // sixes led
    // Seat 1 holds sixes → must follow.
    expect(legalTiles(state, 1)).toEqual([t('6-3'), t('6-2'), t('6-1'), t('6-0')]);
    expect(() => applyPlay(state, 1, t('5-4'))).toThrow(IllegalMoveError);
    applyPlay(state, 1, t('6-3'));
    // Seat 2 holds no six → may play anything.
    expect(legalTiles(state, 2)).toHaveLength(7);
    applyPlay(state, 2, t('5-1'));
    applyPlay(state, 3, t('3-2'));
  });

  it('§7 a tile counts as belonging to either of its two suits, provided that suit is not trump', () => {
    const state = trickState();
    applyPlay(state, 0, t('4-4'), 6); // sixes trump; 4-4 leads fours
    // Seat 2 holds 4-3, 4-2, 4-1, 4-0 → belongs to fours → must follow.
    expect(legalTiles(state, 2)).toEqual([t('4-3'), t('4-2'), t('4-1'), t('4-0')]);
    // Seat 3 holds no four → void → may play anything.
    expect(legalTiles(state, 3)).toHaveLength(7);
  });

  it('§7 if you cannot follow suit you may play any tile, including a trump', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 3); // sixes led, threes trump
    // Seat 2 holds no six → may play the trump double 3-3.
    expect(legalTiles(state, 2)).toHaveLength(7);
    applyPlay(state, 1, t('6-2'));
    applyPlay(state, 2, t('4-3')); // trump, void in sixes
    applyPlay(state, 3, t('3-2')); // trump
    // Trump beats the sixes → seat 2 wins with the highest trump (4-3).
    expect(state.completedTricks[0]!.winner).toBe(2);
  });

  it('§7 the trick is won by the highest trump played; if no trump, by the highest of the suit led', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 3); // sixes led, threes trump
    applyPlay(state, 1, t('6-2'));
    applyPlay(state, 2, t('4-3')); // highest trump played
    applyPlay(state, 3, t('3-2')); // trump
    expect(state.completedTricks[0]!.winner).toBe(2);
  });

  it('§7 the double is always highest in its suit', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6);
    applyPlay(state, 1, t('6-3'));
    applyPlay(state, 2, t('5-1')); // void in sixes
    applyPlay(state, 3, t('3-2')); // void in sixes
    expect(state.completedTricks[0]!.winner).toBe(0); // 6-6 highest six
  });

  it('§7 trumps beat any non-trump; among trumps the highest-ranking trump wins', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 3); // threes trump; 6-6 leads sixes
    applyPlay(state, 1, t('6-2')); // non-trump six
    applyPlay(state, 2, t('4-3')); // trump, rank 4
    applyPlay(state, 3, t('3-2')); // trump, rank 2
    expect(state.completedTricks[0]!.winner).toBe(2);
  });

  it('§7 the winning side captures the trick: 1 point plus the value of any count tiles in it', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6);
    applyPlay(state, 1, t('6-3'));
    applyPlay(state, 2, t('5-0')); // nickel (5)
    applyPlay(state, 3, t('3-2')); // nickel (5)
    // Seat 0 wins with 6-6; captures 1 + 5 + 5 = 11 for "us".
    expect(state.completedTricks[0]!.points).toEqual({ us: 11, them: 0 });
    expect(state.pointsUs).toBe(11);
    expect(state.tricksUs).toBe(1);
  });

  it('§7 play continues for seven tricks; every tile is played exactly once', () => {
    const state = trickState();
    applyPlay(state, 0, t('6-6'), 6);
    let guard = 0;
    while (state.phase !== 'hand-over') {
      if (++guard > 100) throw new Error('runaway');
      const seat = state.turn;
      const options = legalTiles(state, seat);
      applyPlay(state, seat, options[0]!);
    }
    expect(state.completedTricks).toHaveLength(7);
    const played = state.completedTricks.flatMap((trick) =>
      trick.plays.map((p) => `${p.tile.a}-${p.tile.b}`),
    );
    expect(played).toHaveLength(28);
    expect(new Set(played).size).toBe(28);
    expect(state.pointsUs + state.pointsThem).toBe(42);
  });

  it('§7 the hand does not end early even if the contract is already made or set', () => {
    const state = trickState({
      contract: {
        bid: 30,
        nello: false,
        marks: 1,
        declarer: 0,
        trumpCall: null,
        doublesMode: null,
      },
    });
    applyPlay(state, 0, t('6-6'), 6);
    applyPlay(state, 1, t('6-3'));
    applyPlay(state, 2, t('5-1'));
    applyPlay(state, 3, t('3-2'));
    // One trick is done; the hand must continue to seven tricks.
    expect(state.phase).toBe('playing');
    expect(state.completedTricks).toHaveLength(1);
  });

  describe('doubles-as-trump follow rules', () => {
    it('§7 if a double is led, players holding a double must follow with a double', () => {
      const state = trickState({ trumpCall: 'doubles' });
      applyPlay(state, 0, t('5-5'), 'doubles');
      // Seat 1 holds no double → may play any tile.
      expect(legalTiles(state, 1)).toHaveLength(7);
      applyPlay(state, 1, t('6-3'));
      // Seat 2 holds the double 0-0 → must follow with a double.
      expect(legalTiles(state, 2)).toEqual([t('0-0')]);
      applyPlay(state, 2, t('0-0'));
      // Seat 3 holds the double 1-1 → must follow with a double.
      expect(legalTiles(state, 3)).toEqual([t('1-1')]);
      applyPlay(state, 3, t('1-1'));
      // 5-5 vs 0-0 vs 1-1: 5-5 is the higher double → seat 0 wins.
      expect(state.completedTricks[0]!.winner).toBe(0);
    });

    it('§7 a player holding a double must follow with a double when one is led', () => {
      const state = playingState(
        [
          [t('5-5'), t('4-4'), t('3-3'), t('2-2'), t('1-1'), t('0-0'), t('5-4')],
          [t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-3'), t('4-2'), t('4-1')],
          [t('4-0'), t('3-2'), t('3-1'), t('3-0'), t('2-1'), t('2-0'), t('1-0')],
          [t('6-6'), t('6-5'), t('6-4'), t('6-3'), t('6-2'), t('6-1'), t('6-0')],
        ],
        {
          declarer: 0,
          trumpCall: 'doubles',
          contract: {
            bid: 35,
            nello: false,
            marks: 1,
            declarer: 0,
            trumpCall: 'doubles',
            doublesMode: null,
          },
        },
      );
      applyPlay(state, 0, t('5-5'), 'doubles');
      // Seat 3 holds 6-6 → must follow with a double.
      expect(legalTiles(state, 3)).toEqual([t('6-6')]);
      applyPlay(state, 1, t('5-3'));
      applyPlay(state, 2, t('4-0'));
      applyPlay(state, 3, t('6-6'));
      // 6-6 is the highest double → seat 3 wins.
      expect(state.completedTricks[0]!.winner).toBe(3);
    });

    it('§7 if a non-double is led, a double may not be played unless the player is void in the suit led', () => {
      const state = playingState(
        [
          [t('5-5'), t('3-3'), t('2-2'), t('1-1'), t('0-0'), t('5-4'), t('4-3')],
          [t('6-4'), t('6-3'), t('5-3'), t('5-2'), t('5-1'), t('5-0'), t('4-4')],
          [t('4-2'), t('4-1'), t('4-0'), t('3-2'), t('3-1'), t('3-0'), t('2-1')],
          [t('6-5'), t('6-2'), t('6-1'), t('6-0'), t('2-0'), t('1-0'), t('6-6')],
        ],
        {
          declarer: 3,
          turn: 3,
          leader: 3,
          trumpCall: 'doubles',
          contract: {
            bid: 35,
            nello: false,
            marks: 1,
            declarer: 3,
            trumpCall: 'doubles',
            doublesMode: null,
          },
        },
      );
      applyPlay(state, 3, t('6-5'), 'doubles'); // sixes led (non-double)
      // Seat 1 holds 6-4 and 6-3 → must follow sixes, not the double 4-4.
      expect(legalTiles(state, 1)).toEqual([t('6-4'), t('6-3')]);
      // Seat 0 is void in sixes → may play a double (or anything).
      expect(legalTiles(state, 0)).toHaveLength(7);
      // Play order from the leader (seat 3) is clockwise: 0, 1, 2.
      applyPlay(state, 0, t('5-5')); // void → double allowed
      applyPlay(state, 1, t('6-4'));
      applyPlay(state, 2, t('4-2'));
    });
  });
});
