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
  selectedSuit,
  onSelect,
}: {
  view: PlayerView;
  selectedSuit: Suit | null;
  onSelect: (suit: Suit) => void;
}) {
  if (!view.mustCallTrump) return null;

  const instruction =
    selectedSuit === null
      ? 'Choose a trump suit, then tap a domino in your hand to lead.'
      : `${selectedSuit === 'doubles' ? 'Doubles' : `${selectedSuit}s`} selected. Tap a domino in your hand to lead, or choose a different trump.`;

  return (
    <div className="panel trump-panel">
      <div className="panel-title">Choose trumps and your opening lead</div>
      <p className="trump-instruction">{instruction}</p>
      <div className="panel-row">
        {PIP_TILES.map((suit) => (
          <button
            key={suit}
            type="button"
            className={`btn trump-btn${selectedSuit === suit ? ' trump-btn-selected' : ''}`}
            onClick={() => onSelect(suit)}
            aria-label={`${suit}s trump`}
            aria-pressed={selectedSuit === suit}
          >
            <Domino tile={suitTile(suit)} size="sm" staticDisplay />
          </button>
        ))}
        <button
          type="button"
          className={`btn trump-btn trump-doubles${selectedSuit === 'doubles' ? ' trump-btn-selected' : ''}`}
          onClick={() => onSelect('doubles')}
          aria-label="Doubles trump"
          aria-pressed={selectedSuit === 'doubles'}
        >
          <Domino tile={{ a: 6, b: 6 }} size="sm" staticDisplay />
          <Domino tile={{ a: 0, b: 0 }} size="sm" staticDisplay />
        </button>
      </div>
    </div>
  );
}
