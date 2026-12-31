/**
 * The bidding panel (§ flow UIs): the legal ladder with a minimum-bid hint,
 * a Nello option, and pass. Shown only to the seat whose turn it is.
 */
import type { PlayerView } from '@forty-two/core';

export function BidPanel({
  view,
  onBid,
  onPass,
}: {
  view: PlayerView;
  onBid: (value: number, nello: boolean) => void;
  onPass: () => void;
}) {
  const myTurn = view.bidTurn === view.seat && view.phase === 'bidding';
  if (!myTurn) return null;
  const bids = view.legalBids;
  const nello = view.legalNelloBids;
  // A forced left-on turn resets the bids before returning control to the dealer.
  // Also derive this from the public view so Pass stays hidden if the hint flag is stale.
  const forcedLeftOnBid =
    view.allPassMode === 'left-on' &&
    view.seat === view.dealer &&
    view.bidTurn === view.dealer &&
    view.bids.every((bid) => bid === null);
  const mustBid = view.mustBid || forcedLeftOnBid;
  return (
    <div className="panel bid-panel">
      <div className="panel-title">
        {mustBid ? 'Left on — you must bid' : 'Your bid'}
        {view.minBid !== null ? ` · minimum ${view.minBid}` : ''}
      </div>
      <div className="panel-row">
        {bids.map((value) => (
          <button
            key={value}
            type="button"
            className="btn bid-btn"
            onClick={() => onBid(value, false)}
          >
            {value}
          </button>
        ))}
        {nello.map((value) => {
          const marks = value <= 42 ? 1 : value / 42;
          return (
            <button
              key={value}
              type="button"
              className="btn bid-btn bid-nello"
              onClick={() => onBid(value, true)}
              title={`Bid Nello at ${value} (${marks} ${marks === 1 ? 'mark' : 'marks'}) — take no tricks`}
            >
              Nello · {value} ({marks} {marks === 1 ? 'mark' : 'marks'})
            </button>
          );
        })}
        {!mustBid ? (
          <button type="button" className="btn pass-btn" onClick={onPass}>
            Pass
          </button>
        ) : null}
      </div>
    </div>
  );
}
