/** Shared helpers for the rules tests. */
import type { GameState, Seat, Tile } from '../src/index.js';
import { createMatch, startHand, mulberry32 } from '../src/index.js';

/** Parse "6-5" into a normalized tile. */
export function t(spec: string): Tile {
  const [a, b] = spec.split('-').map(Number) as [number, number];
  if (a === undefined || b === undefined) throw new Error(`bad tile ${spec}`);
  return a >= b ? { a, b } : { a: b, b: a };
}

export function tiles(...specs: string[]): Tile[] {
  return specs.map(t);
}

/** A hand state with the given hands, ready to play (phase 'playing'). */
export function playingState(
  hands: readonly (readonly Tile[])[],
  extra?: Partial<GameState>,
): GameState {
  const state: GameState = {
    handNumber: 1,
    dealer: 0,
    hands: hands.map((hand) => hand.slice()),
    bids: [null, null, null, null],
    bidTurn: 1,
    contract: null,
    declarer: null,
    phase: 'playing',
    thrownIn: false,
    leftOn: false,
    forcedBidSeat: null,
    trumpCall: null,
    currentTrick: [],
    leader: 0,
    turn: 0,
    completedTricks: [],
    tricksUs: 0,
    tricksThem: 0,
    pointsUs: 0,
    pointsThem: 0,
    ...extra,
  };
  return state;
}

/** A freshly dealt match + hand with a fixed seed. */
export function dealtMatch(seed = 42, dealer: Seat = 0) {
  const match = createMatch({ allPassMode: 'thrown-in' }, dealer);
  const hand = startHand(match, mulberry32(seed));
  return { match, hand };
}

export function seatOf(hand: GameState, tile: Tile): Seat {
  for (let seat = 0; seat < 4; seat++) {
    const held = hand.hands[seat] as Tile[];
    if (held.some((h) => h.a === tile.a && h.b === tile.b)) return seat as Seat;
  }
  throw new Error('tile not dealt');
}
