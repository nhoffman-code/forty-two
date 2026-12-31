/**
 * The table (§ table UI + flow UIs): scoreboard, trick area, won-trick pile,
 * the player's hand, and the contextual bidding / trump / Nello panels.
 */
import { useEffect, useState } from 'react';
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
  const [openingTrump, setOpeningTrump] = useState<Suit | null>(null);
  useEffect(() => {
    if (view?.mustCallTrump !== true) setOpeningTrump(null);
  }, [view?.mustCallTrump]);

  if (view === null) return null;

  const play = (tile: Tile) => {
    const message = { type: 'playTile' as const, tile: { a: tile.a, b: tile.b } };
    send(
      view.mustCallTrump && openingTrump !== null
        ? { ...message, trumpCall: openingTrump }
        : message,
    );
  };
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
        <TrumpPicker view={view} selectedSuit={openingTrump} onSelect={setOpeningTrump} />
        <NelloPanel view={view} onChoose={nelloChoice} />
      </div>
      <Hand view={view} onPlay={play} canLeadWithTrump={openingTrump !== null} />
    </div>
  );
}
