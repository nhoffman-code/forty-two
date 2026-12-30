/**
 * The scoring board (§ flow UIs): marks tallied to spell "ALL", the current
 * contract, tricks and points per side, and whose turn it is.
 */
import { type PlayerView } from '@forty-two/core';
import { MarkTally } from './MarkTally.js';

function teamLabel(view: PlayerView, team: 'us' | 'them'): string {
  const seats = team === 'us' ? [0, 2] : [1, 3];
  return seats.map((s) => view.names[s] || `Seat ${s}`).join(' & ');
}

export function ScoreBoard({ view }: { view: PlayerView }) {
  const contract = view.contract;
  const turnName = view.turn !== null ? view.names[view.turn] || `Seat ${view.turn}` : null;
  const bidding = view.phase === 'bidding';
  const bidSummary = (bid: PlayerView['bids'][number] | undefined) => {
    if (bid === null || bid === undefined) return 'Waiting';
    if (bid === 'pass') return 'Passed';
    return bid.nello ? `Nello · ${bid.value}` : `Bid ${bid.value}`;
  };

  return (
    <>
      <div className="scoreboard">
        <div className="score-team score-us">
          <span className="score-name">{teamLabel(view, 'us')}</span>
          <span
            key={view.matchMarks.us}
            className="score-marks score-milestone"
            title={`${view.matchMarks.us} marks`}
          >
            {view.matchMarks.us > 0 ? <MarkTally marks={view.matchMarks.us} /> : '—'}
          </span>
          <span className="score-points">
            {view.tricksUs} trk · {view.pointsUs} pts
          </span>
        </div>
        <div className="score-center">
          <div className="score-hand">Hand {view.handNumber}</div>
          {contract !== null ? (
            <div
              key={`${view.handNumber}-${contract.declarer}-${contract.bid}-${contract.nello}`}
              className="score-contract score-transition"
            >
              {contract.nello ? 'Nello' : `Bid ${contract.bid}`}
              {contract.marks > 1 ? ` · ${contract.marks} marks` : ''}
            </div>
          ) : (
            <div key="bidding" className="score-contract score-transition">
              Bidding
            </div>
          )}
          {view.trumpCall !== null ? (
            <div className="score-trump">
              Trump: {view.trumpCall === 'doubles' ? 'doubles' : view.trumpCall}
            </div>
          ) : null}
          {turnName !== null ? <div className="score-turn">{turnName} to play</div> : null}
        </div>
        <div className="score-team score-them">
          <span className="score-name">{teamLabel(view, 'them')}</span>
          <span
            key={view.matchMarks.them}
            className="score-marks score-milestone"
            title={`${view.matchMarks.them} marks`}
          >
            {view.matchMarks.them > 0 ? <MarkTally marks={view.matchMarks.them} /> : '—'}
          </span>
          <span className="score-points">
            {view.tricksThem} trk · {view.pointsThem} pts
          </span>
        </div>
      </div>
      {bidding ? (
        <ul className="bid-summary" aria-label="Bidding status">
          {([0, 1, 2, 3] as const).map((seat) => {
            const name = view.names[seat] || `Seat ${seat + 1}`;
            const status = bidSummary(view.bids[seat]);
            return (
              <li
                key={seat}
                className={`bid-summary-seat${view.bidTurn === seat ? ' bid-summary-turn' : ''}`}
                aria-current={view.bidTurn === seat ? 'step' : undefined}
                aria-label={`Seat ${seat + 1}, ${name}: ${status}`}
              >
                <span className="bid-summary-name">{name}</span>
                <span className="bid-summary-value">{status}</span>
              </li>
            );
          })}
        </ul>
      ) : contract !== null ? (
        <ul className="bid-summary bid-summary-contract" aria-label="Winning bid">
          <li
            className="bid-summary-seat bid-summary-declarer"
            aria-label={`Declarer ${view.names[contract.declarer] || `Seat ${contract.declarer + 1}`}: ${bidSummary({ value: contract.bid, nello: contract.nello })}`}
          >
            <span className="bid-summary-name">
              {view.names[contract.declarer] || `Seat ${contract.declarer + 1}`}
            </span>
            <span className="bid-summary-value">
              {bidSummary({ value: contract.bid, nello: contract.nello })}
            </span>
          </li>
        </ul>
      ) : null}
    </>
  );
}
