/**
 * Domain model for Texas 42. Pure types + seat/team arithmetic.
 * Source of truth: GAME_RULES.md (§1).
 */

/** A domino tile. Normalized so `a >= b`, both 0..6. */
export interface Tile {
  readonly a: number;
  readonly b: number;
}

/** Seven pip suits plus the doubles-as-own-suit call (§2, §6). */
export type PipSuit = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Suit = PipSuit | 'doubles';

/** Fixed partnerships: seats 0 & 2 are "us", seats 1 & 3 are "them" (§1). */
export type Seat = 0 | 1 | 2 | 3;
export type Team = 'us' | 'them';

export function teamOf(seat: Seat): Team {
  return seat % 2 === 0 ? 'us' : 'them';
}

export function otherTeam(team: Team): Team {
  return team === 'us' ? 'them' : 'us';
}

export function partnerOf(seat: Seat): Seat {
  return ((seat + 2) % 4) as Seat;
}

export function nextSeat(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

/** Nello doubles treatment (§10): high in own suit, or a suit of their own. */
export type DoublesMode = 'high' | 'own';

/** A bid made during the bidding round (§5). */
export type Bid = { kind: 'bid'; value: number; nello: boolean } | { kind: 'pass' };

/** The contract once a declarer is determined (§5, §6, §10). */
export interface Contract {
  /** 30..42 for number bids; 84/126/168/210 for mark bids. Nello: marks*42. */
  readonly bid: number;
  readonly nello: boolean;
  /** Marks at stake: 1 for 30..42, else bid/42. */
  readonly marks: number;
  readonly declarer: Seat;
  /** Set when the declarer leads the first domino (§6). Null for Nello. */
  readonly trumpCall: Suit | null;
  /** Nello only: chosen right after calling Nello (§10). */
  readonly doublesMode: DoublesMode | null;
}

/** One tile played into a trick (§7). */
export interface TrickPlay {
  readonly seat: Seat;
  readonly tile: Tile;
}

/** A completed trick, kept face up in play order (§12). */
export interface CompletedTrick {
  readonly plays: readonly TrickPlay[];
  readonly leader: Seat;
  readonly winner: Seat;
  /** Points this trick gave each side (1 + captured counts, to the winner). */
  readonly points: { us: number; them: number };
}

export type HandPhase = 'bidding' | 'nello-doubles' | 'playing' | 'hand-over';

/** State of one hand (§4–§10). */
export interface GameState {
  readonly handNumber: number;
  readonly dealer: Seat;
  /** hands[seat] — the Nello partner's hand stays here but is face down. */
  hands: Tile[][];
  /** bids[seat] — null = has not acted yet this round. */
  bids: (Bid | null)[];
  bidTurn: Seat;
  contract: Contract | null;
  declarer: Seat | null;
  phase: HandPhase;
  /** This hand was thrown in after all four passed (default all-pass mode). */
  thrownIn: boolean;
  /** Left-on variant: dealer must bid at least 30 after all pass (§5). */
  leftOn: boolean;
  /** Seat forced to bid in the left-on second turn (dealer), or null. */
  forcedBidSeat: Seat | null;
  /** Trump call, set at the moment the first domino is led (§6). */
  trumpCall: Suit | null;
  currentTrick: TrickPlay[];
  leader: Seat;
  turn: Seat;
  completedTricks: CompletedTrick[];
  tricksUs: number;
  tricksThem: number;
  pointsUs: number;
  pointsThem: number;
}

export interface HandResult {
  readonly handNumber: number;
  /** Null for a thrown-in hand (all four passed, no contract). */
  readonly contract: Contract | null;
  readonly declarer: Seat | null;
  readonly tricksUs: number;
  readonly tricksThem: number;
  readonly pointsUs: number;
  readonly pointsThem: number;
  readonly made: boolean;
  readonly marks: number;
  readonly marksTo: Team;
  /** True when the hand was thrown in (all passed) — no score, deal passes. */
  readonly thrownIn: boolean;
}

export interface MatchSettings {
  /** Host toggle before the game (§5): what happens when all four pass. */
  allPassMode: 'thrown-in' | 'left-on';
}

/** State of the whole match (§9). */
export interface MatchState {
  readonly settings: MatchSettings;
  handNumber: number;
  dealer: Seat;
  marks: { us: number; them: number };
  history: HandResult[];
  winner: Team | null;
}

/** Marks are tallied to spell "ALL" (§9): mark n shows the first n letters
 * of the repeating cycle A, L, L. */
export function markTally(marks: number): string {
  const cycle = 'ALL';
  let out = '';
  for (let i = 0; i < marks; i++) out += cycle[i % 3];
  return out;
}

export const MARKS_TO_WIN = 7;
