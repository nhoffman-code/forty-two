/**
 * Deterministic auto-player — test infrastructure only (soak / E2E), never
 * exposed as a gameplay feature. Plays complete hands and matches from a
 * seeded RNG so every game is reproducible.
 */
import type { Bid, DoublesMode, GameState, Seat, Suit, Tile } from '../src/index.js';
import {
  applyBid,
  applyNelloDoublesChoice,
  applyPlay,
  bidOptions,
  countPoints,
  isDouble,
  legalTiles,
  mulberry32,
  shows,
  type Rng,
} from '../src/index.js';

export interface AutoPlayer {
  readonly seat: Seat;
  readonly rng: Rng;
  chooseBid(state: GameState, seat: Seat): Bid;
  chooseDoublesMode(state: GameState, seat: Seat): DoublesMode;
  chooseTrump(state: GameState, seat: Seat): Suit;
  chooseTile(state: GameState, seat: Seat): Tile;
}

export function createAutoPlayer(seat: Seat, seed: number): AutoPlayer {
  const rng = mulberry32(seed);

  function handStrength(hand: readonly Tile[]): number {
    let strength = 0;
    for (const tile of hand) {
      strength += countPoints(tile);
      if (isDouble(tile)) strength += 6;
      strength += tile.a;
    }
    return strength;
  }

  return {
    seat,
    rng,
    chooseBid(state, seat) {
      const opts = bidOptions(state);
      if (opts.mustBid) {
        // Left-on: the dealer must bid — take the minimum.
        const value = opts.bids[0] as number;
        return { kind: 'bid', value, nello: false };
      }
      const strength = handStrength(state.hands[seat] as Tile[]);
      if (opts.nello.length > 0 && strength < 22 && rng() < 0.3) {
        return { kind: 'bid', value: opts.nello[0] as number, nello: true };
      }
      if (strength >= 30 && opts.bids.length > 0) {
        const value = opts.bids[0] as number;
        return { kind: 'bid', value, nello: false };
      }
      if (strength >= 44 && opts.bids.length > 1) {
        return { kind: 'bid', value: opts.bids[1] as number, nello: false };
      }
      return { kind: 'pass' };
    },
    chooseDoublesMode(_state, _seat) {
      return rng() < 0.5 ? 'high' : 'own';
    },
    chooseTrump(state, seat) {
      const hand = state.hands[seat] as Tile[];
      // Call the suit where the hand is strongest (most tiles, doubles first).
      let best: Suit = 6;
      let bestScore = -1;
      for (let pip = 0; pip <= 6; pip++) {
        let score = 0;
        for (const tile of hand) {
          if (shows(tile, pip)) score += isDouble(tile) ? 4 : 1;
        }
        if (score > bestScore) {
          bestScore = score;
          best = pip;
        }
      }
      return best;
    },
    chooseTile(state, seat) {
      const options = legalTiles(state, seat);
      if (options.length === 1) return options[0] as Tile;
      // Prefer low, non-count tiles; break ties with the seeded RNG.
      let best: Tile = options[0] as Tile;
      let bestScore = Infinity;
      for (const tile of options) {
        const score = tile.b * 2 + countPoints(tile) * 3 - rng() * 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = tile;
        }
      }
      return best;
    },
  };
}

/**
 * Play one hand to completion with the given auto-players. Returns the
 * finished state (phase 'hand-over'). Throws if an action is illegal.
 */
export function playHandWith(
  state: GameState,
  players: readonly AutoPlayer[],
): GameState {
  let guard = 0;
  while (state.phase !== 'hand-over') {
    if (++guard > 500) throw new Error('playHandWith: runaway hand');
    if (state.phase === 'bidding') {
      const seat = state.bidTurn;
      const player = players[seat] as AutoPlayer;
      applyBid(state, seat, player.chooseBid(state, seat));
    } else if (state.phase === 'nello-doubles') {
      const seat = state.declarer as Seat;
      const player = players[seat] as AutoPlayer;
      applyNelloDoublesChoice(state, seat, player.chooseDoublesMode(state, seat));
    } else if (state.phase === 'playing') {
      const seat = state.turn;
      const player = players[seat] as AutoPlayer;
      const tile = player.chooseTile(state, seat);
      const contract = state.contract;
      const trump =
        contract !== null &&
        !contract.nello &&
        state.trumpCall === null &&
        state.currentTrick.length === 0 &&
        seat === contract.declarer
          ? player.chooseTrump(state, seat)
          : undefined;
      applyPlay(state, seat, tile, trump);
    } else {
      throw new Error(`playHandWith: unexpected phase ${state.phase}`);
    }
  }
  return state;
}