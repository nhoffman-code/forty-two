/**
 * Won tricks (§12 customs): kept face up in play order in front of the
 * winning side. On mark bids they are stacked into a single stack so only
 * the last completed trick shows.
 */
import type { CompletedTrick, PlayerView } from '@forty-two/core';
import { Domino } from './Domino.js';

function TrickMini({ trick }: { trick: CompletedTrick }) {
  return (
    <span className="trick-mini">
      {trick.plays.map((play, i) => (
        <Domino key={i} tile={play.tile} size="sm" orientation="v" />
      ))}
    </span>
  );
}

export function TrickPile({ view }: { view: PlayerView }) {
  const tricks = view.completedTricks;
  if (tricks.length === 0) return <div className="trick-pile trick-pile-empty" />;
  if (view.stackedTricks) {
    // Mark bids: a single stack — only the last trick shows.
    const last = tricks.at(-1);
    if (last === undefined) return <div className="trick-pile trick-pile-empty" />;
    return (
      <div className="trick-pile trick-pile-stacked" title={`${tricks.length} tricks stacked`}>
        <TrickMini key={tricks.length} trick={last} />
        <span className="trick-stack-count">×{tricks.length}</span>
      </div>
    );
  }
  return (
    <div className="trick-pile">
      {tricks.map((trick, i) => (
        <TrickMini key={i} trick={trick} />
      ))}
    </div>
  );
}
