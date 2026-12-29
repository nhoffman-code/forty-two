/**
 * The per-client projected view (§ server-authoritative rule): a player sees
 * their own hand plus public information only — never another player's
 * tiles. The server builds one view per connected client after every action.
 */
import type {
  Bid,
  CompletedTrick,
  DoublesMode,
  GameState,
  HandPhase,
  MatchState,
  Seat,
  Suit,
  Team,
  Tile,
  TrickPlay,
} from './types.js';
import { legalTiles } from './game.js';
import { bidOptions } from './game.js';

export type PublicBid = { value: number; nello: boolean } | 'pass';

export interface PlayerView {
  seat: Seat;
  /** True when a hand is being played (false in the lobby / between matches). */
  inHand: boolean;
  /** Lobby information, public to the room. */
  names: readonly string[];
  connected: readonly boolean[];
  ready: readonly boolean[];
  hostSeat: Seat;
  allPassMode: 'thrown-in' | 'left-on';
  /** Game information. */
  handNumber: number;
  phase: HandPhase;
  dealer: Seat;
  handsCounts: readonly number[];
  yourHand: readonly Tile[];
  /** True when the viewer's Nello partner is face down and out. */
  partnerFaceDown: boolean;
  bids: readonly (PublicBid | null)[];
  bidTurn: Seat | null;
  legalBids: readonly number[];
  legalNelloBids: readonly number[];
  minBid: number | null;
  mustBid: boolean;
  contract: {
    bid: number;
    nello: boolean;
    marks: number;
    declarer: Seat;
  } | null;
  declarer: Seat | null;
  trumpCall: Suit | null;
  doublesMode: DoublesMode | null;
  currentTrick: readonly TrickPlay[];
  leader: Seat | null;
  turn: Seat | null;
  /** Legal tiles for the viewer when it is their turn; empty otherwise. */
  legalTiles: readonly Tile[];
  /** True when the viewer must call trumps with their first domino. */
  mustCallTrump: boolean;
  completedTricks: readonly CompletedTrick[];
  /** Mark bids stack won tricks into a single stack (§12). */
  stackedTricks: boolean;
  tricksUs: number;
  tricksThem: number;
  pointsUs: number;
  pointsThem: number;
  thrownIn: boolean;
  matchMarks: { us: number; them: number };
  matchWinner: Team | null;
}

function publicBid(bid: Bid | null): PublicBid | null {
  if (bid === null) return null;
  if (bid.kind === 'pass') return 'pass';
  return { value: bid.value, nello: bid.nello };
}

export interface ViewMeta {
  names: readonly string[];
  connected: readonly boolean[];
  ready: readonly boolean[];
  hostSeat: Seat;
  allPassMode: 'thrown-in' | 'left-on';
}

/** Build the view for one seat. `match` may be null while in the lobby. */
export function projectView(
  state: GameState | null,
  match: MatchState | null,
  seat: Seat,
  meta: ViewMeta,
): PlayerView {
  const base: PlayerView = {
    seat,
    inHand: state !== null,
    names: meta.names,
    connected: meta.connected,
    ready: meta.ready,
    hostSeat: meta.hostSeat,
    allPassMode: match?.settings.allPassMode ?? meta.allPassMode,
    handNumber: state?.handNumber ?? match?.handNumber ?? 1,
    phase: state?.phase ?? 'bidding',
    dealer: state?.dealer ?? match?.dealer ?? 0,
    handsCounts: state ? state.hands.map((hand) => hand.length) : [0, 0, 0, 0],
    yourHand: state ? (state.hands[seat] as readonly Tile[]) : [],
    partnerFaceDown: false,
    bids: state ? state.bids.map(publicBid) : [null, null, null, null],
    bidTurn: null,
    legalBids: [],
    legalNelloBids: [],
    minBid: null,
    mustBid: false,
    contract: null,
    declarer: null,
    trumpCall: null,
    doublesMode: null,
    currentTrick: [],
    leader: null,
    turn: null,
    legalTiles: [],
    mustCallTrump: false,
    completedTricks: [],
    stackedTricks: false,
    tricksUs: 0,
    tricksThem: 0,
    pointsUs: 0,
    pointsThem: 0,
    thrownIn: false,
    matchMarks: match ? { ...match.marks } : { us: 0, them: 0 },
    matchWinner: match?.winner ?? null,
  };
  if (!state) return base;

  base.phase = state.phase;
  base.dealer = state.dealer;
  base.bids = state.bids.map(publicBid);
  base.contract = state.contract
    ? {
        bid: state.contract.bid,
        nello: state.contract.nello,
        marks: state.contract.marks,
        declarer: state.contract.declarer,
      }
    : null;
  base.declarer = state.declarer;
  base.trumpCall = state.trumpCall;
  base.doublesMode = state.contract?.doublesMode ?? null;
  base.currentTrick = state.currentTrick;
  base.leader = state.phase === 'playing' ? state.leader : null;
  base.turn = state.phase === 'playing' ? state.turn : null;
  base.completedTricks = state.completedTricks;
  base.stackedTricks = state.contract !== null && state.contract.bid >= 84 && !state.contract.nello;
  base.tricksUs = state.tricksUs;
  base.tricksThem = state.tricksThem;
  base.pointsUs = state.pointsUs;
  base.pointsThem = state.pointsThem;
  base.thrownIn = state.thrownIn;
  if (state.contract?.nello) {
    base.partnerFaceDown = seat !== state.contract.declarer;
  }
  if (state.phase === 'bidding') {
    base.bidTurn = state.bidTurn;
    const opts = bidOptions(state);
    base.legalBids = opts.bids;
    base.legalNelloBids = opts.nello;
    base.minBid = opts.min;
    base.mustBid = opts.mustBid;
  }
  if (state.phase === 'playing' && state.turn === seat) {
    base.legalTiles = legalTiles(state, seat);
    const contract = state.contract;
    base.mustCallTrump =
      contract !== null &&
      !contract.nello &&
      state.trumpCall === null &&
      state.currentTrick.length === 0 &&
      seat === contract.declarer;
  }
  return base;
}
