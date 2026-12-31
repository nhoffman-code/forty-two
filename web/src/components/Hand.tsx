/**
 * The player's hand (§ table UI): a fan of only their own tiles. Legal tiles
 * are raised and clickable on their turn; the rest are dimmed.
 */
import type { PlayerView, Tile } from '@forty-two/core';
import { Domino } from './Domino.js';

function key(tile: Tile): string {
  return `${tile.a}-${tile.b}`;
}

export function Hand({
  view,
  onPlay,
  canLeadWithTrump = false,
}: {
  view: PlayerView;
  onPlay: (tile: Tile) => void;
  canLeadWithTrump?: boolean;
}) {
  const myTurn = view.turn === view.seat && view.phase === 'playing';
  const legalKeys = new Set(view.legalTiles.map(key));
  const hand = view.yourHand;
  return (
    <div className="hand">
      {hand.map((tile) => {
        const legal =
          myTurn && legalKeys.has(key(tile)) && (!view.mustCallTrump || canLeadWithTrump);
        return (
          <Domino
            key={key(tile)}
            tile={tile}
            size="lg"
            legal={legal}
            onClick={legal ? () => onPlay(tile) : undefined}
          />
        );
      })}
    </div>
  );
}
