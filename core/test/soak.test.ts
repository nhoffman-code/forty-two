/**
 * Soak: hundreds of harness-played matches asserting the invariants —
 * every hand totals exactly 42 points, every tile played exactly once,
 * only legal plays, correct marks, match ends at seven.
 */
import { describe, expect, it } from 'vitest';
import {
  applyHandResult,
  createMatch,
  handResult,
  startHand,
  mulberry32,
  type GameState,
  type MatchState,
} from '../src/index.js';
import { createAutoPlayer, playHandWith } from './autoPlayer.js';

function playMatch(seed: number, allPassMode: 'thrown-in' | 'left-on'): MatchState {
  const rng = mulberry32(seed);
  const match = createMatch({ allPassMode }, 0);
  const players = [0, 1, 2, 3].map((seat) =>
    createAutoPlayer(seat as 0 | 1 | 2 | 3, seed * 10 + seat),
  );
  let guard = 0;
  while (match.winner === null) {
    if (++guard > 200) throw new Error(`soak seed ${seed}: match never ended`);
    const hand = startHand(match, rng);
    playHandWith(hand, players);
    assertHandInvariants(hand);
    const result = handResult(hand);
    assertResultInvariants(hand, result);
    applyHandResult(match, result);
  }
  return match;
}

function assertHandInvariants(hand: GameState): void {
  // Every hand contains exactly 42 points.
  expect(hand.pointsUs + hand.pointsThem).toBe(42);
  // All seven tricks were played.
  expect(hand.completedTricks).toHaveLength(7);
  // Every tile played exactly once.
  const played = hand.completedTricks.flatMap((trick) =>
    trick.plays.map((p) => `${p.tile.a}-${p.tile.b}`),
  );
  expect(played).toHaveLength(hand.contract?.nello ? 21 : 28);
  expect(new Set(played).size).toBe(played.length);
  // No tiles left in the played hands (the Nello partner keeps theirs face down).
  const partner = hand.contract ? (hand.contract.declarer + 2) % 4 : -1;
  for (let seat = 0; seat < 4; seat++) {
    if (hand.contract?.nello && seat === partner) {
      expect(hand.hands[seat]).toHaveLength(7);
    } else {
      expect(hand.hands[seat]).toHaveLength(0);
    }
  }
  // Trick points always sum to 7.
  expect(hand.tricksUs + hand.tricksThem).toBe(7);
}

function assertResultInvariants(hand: GameState, result: ReturnType<typeof handResult>): void {
  if (result.thrownIn) {
    expect(result.marks).toBe(0);
    return;
  }
  const contract = hand.contract;
  expect(contract).not.toBeNull();
  if (!contract) return;
  if (contract.nello) {
    const declarerTeam = contract.declarer % 2 === 0 ? 'us' : 'them';
    const declarerTricks = declarerTeam === 'us' ? hand.tricksUs : hand.tricksThem;
    expect(result.made).toBe(declarerTricks === 0);
    expect(result.marks).toBe(contract.marks);
    expect(result.marksTo).toBe(
      declarerTricks === 0 ? declarerTeam : declarerTeam === 'us' ? 'them' : 'us',
    );
  } else {
    const declarerTeam = contract.declarer % 2 === 0 ? 'us' : 'them';
    const declarerPoints = declarerTeam === 'us' ? hand.pointsUs : hand.pointsThem;
    expect(result.made).toBe(declarerPoints >= contract.bid);
    expect(result.marks).toBe(contract.marks);
    expect(result.marksTo).toBe(result.made ? declarerTeam : declarerTeam === 'us' ? 'them' : 'us');
  }
}

describe('soak — deterministic auto-played matches', () => {
  it('plays 200 thrown-in matches with all invariants holding', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const match = playMatch(seed, 'thrown-in');
      expect(match.winner).not.toBeNull();
      const winnerMarks = match.winner === 'us' ? match.marks.us : match.marks.them;
      expect(winnerMarks).toBeGreaterThanOrEqual(7);
      const loserMarks = match.winner === 'us' ? match.marks.them : match.marks.us;
      expect(loserMarks).toBeLessThan(7);
    }
  });

  it('plays 100 left-on matches with all invariants holding', () => {
    for (let seed = 1001; seed <= 1100; seed++) {
      const match = playMatch(seed, 'left-on');
      expect(match.winner).not.toBeNull();
    }
  });

  it('a fixed seed replays identically', () => {
    const a = playMatch(7777, 'thrown-in');
    const b = playMatch(7777, 'thrown-in');
    expect(a.history).toEqual(b.history);
    expect(a.marks).toEqual(b.marks);
  });
});
