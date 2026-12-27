/**
 * The Nello doubles-mode choice (§10, § flow UIs): the declarer picks right
 * after calling Nello — doubles high in their own suit, or a suit of their
 * own. No third option.
 */
import type { PlayerView } from '@forty-two/core';

export function NelloPanel({
  view,
  onChoose,
}: {
  view: PlayerView;
  onChoose: (mode: 'high' | 'own') => void;
}) {
  if (view.phase !== 'nello-doubles' || view.declarer !== view.seat) return null;
  return (
    <div className="panel nello-panel">
      <div className="panel-title">Nello — how are doubles treated?</div>
      <div className="panel-row">
        <button type="button" className="btn" onClick={() => onChoose('high')}>
          High in their own suit
        </button>
        <button type="button" className="btn" onClick={() => onChoose('own')}>
          A suit of their own (6-6 high)
        </button>
      </div>
    </div>
  );
}
