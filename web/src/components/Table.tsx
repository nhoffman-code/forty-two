/**
 * The table (§ table UI + flow UIs): scoreboard, trick area, won-trick pile,
 * the player's hand, and the contextual bidding / trump / Nello panels.
 */
import type { Suit, Tile } from '@forty-two/core';
import { useGame } from '../game.js';
import { ScoreBoard } from './ScoreBoard.js';
import { TrickArea } from './TrickArea.js';
import { TrickPile } from './TrickPile.js';
import { Hand } from './Hand.js';
import { BidPanel } from './BidPanel.js';
import { TrumpPicker } from './TrumpPicker.js';
import { NelloPanel } from './NelloPanel.js';

export function Table() {
  const { view, send } = useGame();
  if (view === null) return null;

  const play = (tile: Tile) => send({ type: 'playTile', tile: { a: tile.a, b: tile.b } });
  const callTrump = (suit: Suit) => send({ type: 'callTrump', suit });
  const bid = (value: number, nello: boolean) => send({ type: 'bid', value, nello });
  const pass = () => send({ type: 'pass' });
  const nelloChoice = (mode: 'high' | 'own') => send({ type: 'nelloDoublesChoice', mode });

  return (
    <div className="table">
      <ScoreBoard view={view} />
      <div className="table-middle">
        <TrickPile view={view} />
        <TrickArea view={view} />
      </div>
      <div className="table-controls">
        <BidPanel view={view} onBid={bid} onPass={pass} />
        <TrumpPicker view={view} onCall={callTrump} />
        <NelloPanel view={view} onChoose={nelloChoice} />
      </div>
      <Hand view={view} onPlay={play} />
    </div>
  );
}
