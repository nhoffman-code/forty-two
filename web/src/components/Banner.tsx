/**
 * Banners (§ UX details): connection status with auto-rejoin, the host's
 * abandon-hand prompt when a player is away, and transient errors.
 */
import type { PlayerView } from '@forty-two/core';
import type { Status } from '../game.js';

export function Banner({
  view,
  status,
  error,
  onAbandon,
  onDismissError,
}: {
  view: PlayerView | null;
  status: Status;
  error: string | null;
  onAbandon: () => void;
  onDismissError: () => void;
}) {
  const banners: JSX.Element[] = [];

  if (status === 'disconnected') {
    banners.push(
      <div key="conn" className="banner banner-warn">
        Connection lost — reconnecting…
      </div>,
    );
  }

  if (view !== null && view.inHand) {
    const away = view.names
      .map((name, seat) => ({ name, seat, connected: view.connected[seat] }))
      .filter((p) => !p.connected);
    if (away.length > 0 && view.seat === view.hostSeat) {
      banners.push(
        <div key="away" className="banner banner-warn">
          {away.map((p) => p.name || `Seat ${p.seat}`).join(', ')} disconnected.
          <button type="button" className="btn btn-small" onClick={onAbandon}>
            Abandon hand
          </button>
        </div>,
      );
    }
  }

  if (error !== null) {
    banners.push(
      <div key="error" className="banner banner-error">
        {error}
        <button type="button" className="btn btn-small" onClick={onDismissError}>
          ✕
        </button>
      </div>,
    );
  }

  if (banners.length === 0) return null;
  return <div className="banners">{banners}</div>;
}
