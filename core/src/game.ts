/**
 * The hand state machine (§4–§11): deal → bidding → (Nello doubles choice)
 * → seven tricks → hand over. Pure and deterministic; randomness enters
 * only through the injected RNG at deal time.
 *
 * The server is the only caller in production: every action is validated
 * here and illegal plays are rejected (§11 — prevention, not penalties).
 */
import type {
  Bid,
  CompletedTrick,
  Contract,
  DoublesMode,
  GameState,
  MatchSettings,
  MatchState,
  Seat,
  Suit,
  Tile,
} from './types.js';
import { MARKS_TO_WIN, nextSeat, partnerOf } from './types.js';
import { dealHand } from './deal.js';
import type { Rng } from './deck.js';
import {
  MAX_NUMBER_BID,
  MIN_BID,
  isLegalBid,
  legalBids,
  legalNelloBids,
  marksOf,
  minBid,
} from './bid.js';
import { countPoints } from './counts.js';
import { belongsTo, ledSuit, trickWinner, legalTrumpCalls, type SuitContext } from './suits.js';
import { isDouble, tileKey } from './deck.js';

/** Thrown when an action is illegal (§11). The server turns these into
 * `error` messages; the state is never mutated by a rejected action. */
export class IllegalMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalMoveError';
  }
}

export function createMatch(settings: MatchSettings, dealer: Seat, handNumber = 1): MatchState {
  return {
    settings,
    handNumber,
    dealer,
    marks: { us: 0, them: 0 },
    history: [],
    winner: null,
  };
}

/** Deal a fresh hand for the match's current dealer (§4). */
export function startHand(match: MatchState, rng: Rng): GameState {
  const { hands } = dealHand(match.dealer, rng);
  const firstBidder = nextSeat(match.dealer);
  return {
    handNumber: match.handNumber,
    dealer: match.dealer,
    hands,
    bids: [null, null, null, null],
    bidTurn: firstBidder,
    contract: null,
    declarer: null,
    phase: 'bidding',
    thrownIn: false,
    leftOn: match.settings.allPassMode === 'left-on',
    forcedBidSeat: null,
    trumpCall: null,
    currentTrick: [],
    leader: firstBidder,
    turn: firstBidder,
    completedTricks: [],
    tricksUs: 0,
    tricksThem: 0,
    pointsUs: 0,
    pointsThem: 0,
  };
}

function ctxOf(state: GameState): SuitContext {
  return {
    trump: state.trumpCall,
    doublesOwn: state.contract?.doublesMode === 'own',
  };
}

/**
 * Tiles that satisfy the follow rule for a led suit (§7). The extra doubles
 * restrictions apply only when doubles themselves are trump; pip-trump hands
 * follow the ordinary led suit, including a pip suit led by its double.
 */
function tilesFollowingLedSuit(hand: readonly Tile[], suit: Suit, ctx: SuitContext): Tile[] {
  if (ctx.trump === 'doubles') {
    if (suit === 'doubles') return hand.filter(isDouble);
    return hand.filter((tile) => !isDouble(tile) && belongsTo(tile, suit, ctx));
  }
  return hand.filter((tile) => belongsTo(tile, suit, ctx));
}

function trickSize(state: GameState): number {
  return state.contract?.nello ? 3 : 4;
}

/** Next seat in play order, skipping the face-down Nello partner (§10). */
function nextActive(seat: Seat, state: GameState): Seat {
  let next = nextSeat(seat);
  const partner = state.contract?.nello ? partnerOf(state.contract.declarer) : null;
  if (partner !== null && next === partner) next = nextSeat(next);
  return next;
}

function highestBid(
  bids: readonly (Bid | null)[],
): { seat: Seat; bid: Extract<Bid, { kind: 'bid' }> } | null {
  let best: { seat: Seat; bid: Extract<Bid, { kind: 'bid' }> } | null = null;
  for (let seat = 0; seat < 4; seat++) {
    const bid = bids[seat];
    if (bid !== null && bid !== undefined && bid.kind === 'bid') {
      if (best === null || bid.value > best.bid.value) {
        best = { seat: seat as Seat, bid };
      }
    }
  }
  return best;
}

function previousBidValue(bids: readonly (Bid | null)[]): number | null {
  const best = highestBid(bids);
  return best === null ? null : best.bid.value;
}

/** End of the bidding round: declarer, Nello choice, or thrown in / left on. */
function finalizeBidding(state: GameState): void {
  const best = highestBid(state.bids);
  if (best === null) {
    if (state.leftOn && state.forcedBidSeat === null) {
      // Left-on variant: the dealer must bid at least 30 (§5).
      state.bids = [null, null, null, null];
      state.forcedBidSeat = state.dealer;
      state.bidTurn = state.dealer;
      return;
    }
    // Thrown in: the hand is over, the deal passes, no score (§5).
    state.phase = 'hand-over';
    state.thrownIn = true;
    return;
  }
  const bid = best.bid;
  const contract: Contract = {
    bid: bid.value,
    nello: bid.nello,
    marks: marksOf(bid.value),
    declarer: best.seat,
    trumpCall: null,
    doublesMode: null,
  };
  state.contract = contract;
  state.declarer = best.seat;
  if (bid.nello) {
    // The declarer picks the doubles mode right after calling Nello (§10).
    state.phase = 'nello-doubles';
    return;
  }
  beginPlay(state);
}

function beginPlay(state: GameState): void {
  state.phase = 'playing';
  state.leader = state.declarer as Seat;
  state.turn = state.declarer as Seat;
}

/** One turn of the bidding round (§5). Mutates state; throws if illegal. */
export function applyBid(state: GameState, seat: Seat, bid: Bid): void {
  if (state.phase !== 'bidding') {
    throw new IllegalMoveError('bidding is over');
  }
  if (seat !== state.bidTurn) {
    throw new IllegalMoveError('not your bid turn');
  }
  if (state.forcedBidSeat !== null) {
    // Left-on second turn: only the dealer acts, and must bid (§5).
    if (seat !== state.forcedBidSeat) {
      throw new IllegalMoveError('only the dealer bids in the left-on turn');
    }
    if (bid.kind !== 'bid') {
      throw new IllegalMoveError('the dealer must bid at least 30 (left on)');
    }
    if (!isLegalBid(null, bid.value, bid.nello)) {
      throw new IllegalMoveError('illegal bid');
    }
    state.bids[seat] = bid;
    state.forcedBidSeat = null;
    finalizeBidding(state);
    return;
  }
  const previous = previousBidValue(state.bids);
  if (bid.kind === 'bid') {
    if (!isLegalBid(previous, bid.value, bid.nello)) {
      throw new IllegalMoveError(
        `bid must be higher than ${previous ?? 'the minimum'} and on the ladder`,
      );
    }
    state.bids[seat] = bid;
    if (bid.value >= 210) {
      // Five marks cannot be overcalled (§5) — bidding ends now.
      finalizeBidding(state);
      return;
    }
  } else {
    state.bids[seat] = bid;
  }
  const acted = state.bids.filter((b) => b !== null).length;
  if (acted >= 4) {
    finalizeBidding(state);
    return;
  }
  state.bidTurn = nextSeat(seat);
  // Skip seats that already acted (cannot happen in one round, but keep the
  // invariant explicit).
  while (state.bids[state.bidTurn] !== null) {
    state.bidTurn = nextSeat(state.bidTurn);
  }
}

/** The Nello declarer chooses the doubles treatment (§10). */
export function applyNelloDoublesChoice(state: GameState, seat: Seat, mode: DoublesMode): void {
  if (state.phase !== 'nello-doubles') {
    throw new IllegalMoveError('no Nello doubles choice pending');
  }
  if (seat !== state.declarer) {
    throw new IllegalMoveError('only the declarer chooses the doubles mode');
  }
  const contract = state.contract;
  if (contract === null) throw new IllegalMoveError('no contract pending');
  state.contract = { ...contract, doublesMode: mode };
  beginPlay(state);
}

/** Legal tiles for the seat whose turn it is to play (§7). */
export function legalTiles(state: GameState, seat: Seat): Tile[] {
  const hand = state.hands[seat] as Tile[];
  if (state.currentTrick.length === 0) return hand.slice();
  const ctx = ctxOf(state);
  const lead = state.currentTrick[0];
  if (lead === undefined) return hand.slice();
  const suit = ledSuit(lead.tile, ctx);
  const followers = tilesFollowingLedSuit(hand, suit, ctx);
  return followers.length > 0 ? followers : hand.slice();
}

/**
 * Play a tile (§7). On the declarer's first lead the trump call is made at
 * the same moment (§6): pass `trumpCall` (or it must already be pending).
 */
export function applyPlay(state: GameState, seat: Seat, tile: Tile, trumpCall?: Suit): void {
  if (state.phase !== 'playing') {
    throw new IllegalMoveError('the hand is not being played');
  }
  if (seat !== state.turn) {
    throw new IllegalMoveError('not your turn');
  }
  const hand = state.hands[seat] as Tile[];
  const index = hand.findIndex((t) => tileKey(t) === tileKey(tile));
  if (index < 0) {
    throw new IllegalMoveError('tile not in hand');
  }
  const ctx = ctxOf(state);
  const isFirstLead = state.currentTrick.length === 0;
  if (isFirstLead) {
    const contract = state.contract;
    if (
      contract !== null &&
      !contract.nello &&
      state.trumpCall === null &&
      seat === contract.declarer
    ) {
      // The declarer's first domino carries the trump call (§6).
      if (trumpCall === undefined) {
        throw new IllegalMoveError('call trumps with your first domino');
      }
      if (!legalTrumpCalls().includes(trumpCall)) {
        throw new IllegalMoveError('illegal trump call');
      }
      state.trumpCall = trumpCall;
      state.contract = { ...contract, trumpCall };
    }
  } else {
    // Must follow the led suit if able (§7).
    const lead = state.currentTrick[0];
    if (lead === undefined) {
      throw new IllegalMoveError('no trick in progress');
    }
    const led = ledSuit(lead.tile, ctx);
    const followers = tilesFollowingLedSuit(hand, led, ctx);
    if (followers.length > 0 && !followers.some((t) => tileKey(t) === tileKey(tile))) {
      throw new IllegalMoveError('you must follow the suit led');
    }
  }
  hand.splice(index, 1);
  state.currentTrick.push({ seat, tile });
  if (state.currentTrick.length >= trickSize(state)) {
    resolveTrick(state);
    return;
  }
  state.turn = nextActive(seat, state);
}

function resolveTrick(state: GameState): void {
  const ctx = ctxOf(state);
  const first = state.currentTrick[0];
  if (first === undefined) throw new Error('resolveTrick: empty trick');
  const suit = ledSuit(first.tile, ctx);
  const winner = trickWinner(state.currentTrick, suit, ctx);
  const captured = state.currentTrick.reduce((sum, play) => sum + countPoints(play.tile), 0);
  const points = { us: 0, them: 0 };
  points[winner === 0 || winner === 2 ? 'us' : 'them'] = 1 + captured;
  if (winner === 0 || winner === 2) state.tricksUs += 1;
  else state.tricksThem += 1;
  state.pointsUs += points.us;
  state.pointsThem += points.them;
  const trick: CompletedTrick = {
    plays: state.currentTrick.slice(),
    leader: state.leader,
    winner,
    points,
  };
  state.completedTricks.push(trick);
  state.currentTrick = [];
  if (state.completedTricks.length >= 7) {
    // All seven tricks are always played (§7) — the hand ends now.
    state.phase = 'hand-over';
    return;
  }
  state.leader = winner;
  state.turn = winner;
}

/** Bidding hints for the current bidder (UI + auto-player). */
export function bidOptions(state: GameState): {
  bids: number[];
  nello: number[];
  min: number | null;
  mustBid: boolean;
} {
  if (state.phase !== 'bidding') {
    return { bids: [], nello: [], min: null, mustBid: false };
  }
  const previous = previousBidValue(state.bids);
  return {
    bids: legalBids(previous),
    nello: legalNelloBids(previous),
    min: minBid(previous),
    mustBid: state.forcedBidSeat !== null,
  };
}

export { MARKS_TO_WIN, MIN_BID, MAX_NUMBER_BID };
