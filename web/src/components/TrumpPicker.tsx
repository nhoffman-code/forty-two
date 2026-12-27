/**
 * The trump call picker (§6, § flow UIs): pip suits 0–6 plus doubles, shown
 * to the declarer at the moment they lead the first domino.
 */
import type { PlayerView, Suit } from '@forty-two/core';
import { Domino } from './Domino.js';

const PIP_TILES: readonly Suit[] = [0, 1, 2, 3, 4, 5, 6];

function suitTile(suit: Suit): { a: number; b: number } {
  return suit === 'doubles' ? { a: 6, b: 6 } : { a: suit, b: suit };
}

export function TrumpPicker({
  view,
  onCall,
}: {
  view: PlayerView;
  onCall: (suit: Suit) => void;
}) {
  if (!view.mustCallTrump) return null;
  return (
    <div className="panel trump-panel">
      <div className="panel-title">Call trumps with your first domino</div>
      <div className="panel-row">
        {PIP_TILES.map((suit) => (
          <button
            key={suit}
            type="button"
            className="btn trump-btn"
            onClick={() => onCall(suit)}
            title={`${suit}s trump`}
          >
            <Domino tile={suitTile(suit)} size="sm" />
          </button>
        ))}
        <button
          type="button"
          className="btn trump-btn trump-doubles"
          onClick={() => onCall('doubles')}
          title="Doubles trump"
        >
          <Domino tile={{ a: 6, b: 6 }} size="sm" />
          <Domino tile={{ a: 0, b: 0 }} size="sm" />
        </button>
      </div>
    </div>
  );
}