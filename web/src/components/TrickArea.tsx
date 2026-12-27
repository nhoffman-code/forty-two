/**
 * The trick area (§ table UI): the tiles played into the current trick,
 * positioned by seat — viewer at the bottom, partner at the top, opponents
 * at the sides.
 */
import type { PlayerView, Seat, TrickPlay } from '@forty-two/core';
import { Domino } from './Domino.js';

function positionOf(view: PlayerView, seat: Seat): 'bottom' | 'left' | 'top' | 'right' {
  const rel = ((seat - view.seat) + 4) % 4;
  return rel === 0 ? 'bottom' : rel === 1 ? 'left' : rel === 2 ? 'top' : 'right';
}

export function TrickArea({ view }: { view: PlayerView }) {
  const bySeat = new Map<Seat, TrickPlay>();
  for (const play of view.currentTrick) bySeat.set(play.seat, play);
  const seats: Seat[] = [0, 1, 2, 3];
  return (
    <div className="trick-area">
      {seats.map((seat) => {
        const play = bySeat.get(seat);
        const pos = positionOf(view, seat);
        const orientation = pos === 'left' || pos === 'right' ? 'v' : 'h';
        return (
          <div key={seat} className={`trick-slot trick-${pos}`}>
            <span className="trick-seat-name">{view.names[seat] || `Seat ${seat}`}</span>
            {play !== undefined ? (
              <Domino tile={play.tile} size="md" orientation={orientation} played />
            ) : (
              <span className="trick-empty" />
            )}
          </div>
        );
      })}
    </div>
  );
}