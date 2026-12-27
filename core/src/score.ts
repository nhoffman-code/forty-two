/**
 * Scoring the hand (§8) and match play (§9).
 *
 * - Each side's hand total = (tricks won × 1) + (count tiles captured).
 * - Made if the declarer's side reaches at least the bid; otherwise set.
 * - Marks: a successful 30–42 bid scores one mark; a successful 84+ bid
 *   scores the number of marks bid; if set, the defending side scores the
 *   marks that were bid.
 * - Nello (§10): the declarer's side must take no tricks; zero tricks scores
 *   the mark(s) bid, one trick or more sets and the opponents score them.
 * - First partnership to seven marks wins the match.
 */
import type {
  GameState,
  HandResult,
  MatchState,
  Team,
} from './types.js';
import { MARKS_TO_WIN, otherTeam, teamOf } from './types.js';
import { nextDealer } from './deal.js';

export interface HandScore {
  readonly made: boolean;
  readonly marks: number;
  readonly marksTo: Team;
  readonly declarerTricks: number;
  readonly declarerPoints: number;
}

export function scoreHand(state: GameState): HandScore {
  const contract = state.contract;
  if (!contract) throw new Error('scoreHand: no contract yet');
  const declarerTeam = teamOf(contract.declarer);
  const declarerTricks =
    declarerTeam === 'us' ? state.tricksUs : state.tricksThem;
  const declarerPoints =
    declarerTeam === 'us' ? state.pointsUs : state.pointsThem;
  if (contract.nello) {
    const made = declarerTricks === 0;
    return {
      made,
      marks: contract.marks,
      marksTo: made ? declarerTeam : otherTeam(declarerTeam),
      declarerTricks,
      declarerPoints,
    };
  }
  // Mark bids (84+) are contracts to take all the tricks (§12); number bids
  // (30–42) are made by reaching at least the bid in points (§8).
  const made =
    contract.bid >= 84 ? declarerTricks === 7 : declarerPoints >= contract.bid;
  return {
    made,
    marks: contract.marks,
    marksTo: made ? declarerTeam : otherTeam(declarerTeam),
    declarerTricks,
    declarerPoints,
  };
}

/** Build the HandResult for a finished hand (or a thrown-in hand). */
export function handResult(state: GameState): HandResult {
  if (state.thrownIn) {
    return {
      handNumber: state.handNumber,
      contract: state.contract,
      declarer: state.declarer,
      tricksUs: state.tricksUs,
      tricksThem: state.tricksThem,
      pointsUs: state.pointsUs,
      pointsThem: state.pointsThem,
      made: false,
      marks: 0,
      marksTo: 'us',
      thrownIn: true,
    };
  }
  const score = scoreHand(state);
  return {
    handNumber: state.handNumber,
    contract: state.contract,
    declarer: state.declarer,
    tricksUs: state.tricksUs,
    tricksThem: state.tricksThem,
    pointsUs: state.pointsUs,
    pointsThem: state.pointsThem,
    made: score.made,
    marks: score.marks,
    marksTo: score.marksTo,
    thrownIn: false,
  };
}

/**
 * Apply a hand result to the match: award marks, record history, advance the
 * dealer clockwise, and declare a winner at seven marks (§9).
 */
export function applyHandResult(match: MatchState, result: HandResult): void {
  if (!result.thrownIn) {
    match.marks[result.marksTo] += result.marks;
    if (match.marks[result.marksTo] >= MARKS_TO_WIN) {
      match.winner = result.marksTo;
    }
  }
  match.history.push(result);
  match.dealer = nextDealer(match.dealer);
  match.handNumber += 1;
}