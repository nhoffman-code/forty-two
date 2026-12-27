/**
 * The scoring board (§ flow UIs): marks tallied to spell "ALL", the current
 * contract, tricks and points per side, and whose turn it is.
 */
import { markTally, type PlayerView } from '@forty-two/core';

function teamLabel(view: PlayerView, team: 'us' | 'them'): string {
  const seats = team === 'us' ? [0, 2] : [1, 3];
  return seats.map((s) => view.names[s] || `Seat ${s}`).join(' & ');
}

export function ScoreBoard({ view }: { view: PlayerView }) {
  const contract = view.contract;
  const turnName = view.turn !== null ? (view.names[view.turn] || `Seat ${view.turn}`) : null;
  return (
    <div className="scoreboard">
      <div className="score-team score-us">
        <span className="score-name">{teamLabel(view, 'us')}</span>
        <span className="score-marks" title={`${view.matchMarks.us} marks`}>
          {markTally(view.matchMarks.us) || '—'}
        </span>
        <span className="score-points">
          {view.tricksUs} trk · {view.pointsUs} pts
        </span>
      </div>
      <div className="score-center">
        <div className="score-hand">Hand {view.handNumber}</div>
        {contract !== null ? (
          <div className="score-contract">
            {contract.nello ? 'Nello' : `Bid ${contract.bid}`}
            {contract.marks > 1 ? ` · ${contract.marks} marks` : ''}
            {view.declarer !== null ? ` · ${view.names[view.declarer]}` : ''}
          </div>
        ) : (
          <div className="score-contract">Bidding</div>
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
        <span className="score-marks" title={`${view.matchMarks.them} marks`}>
          {markTally(view.matchMarks.them) || '—'}
        </span>
        <span className="score-points">
          {view.tricksThem} trk · {view.pointsThem} pts
        </span>
      </div>
    </div>
  );
}