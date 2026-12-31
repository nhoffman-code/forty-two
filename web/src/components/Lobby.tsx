/**
 * The lobby (§ lobby UI): seat list with ready/connected state, the host's
 * settings toggle and controls (start, kick, swap), copy-link, and the
 * "waiting for players" state.
 */
import { useEffect, useRef, useState } from 'react';
import type { PlayerView, Seat } from '@forty-two/core';
import { useGame } from '../game.js';

export function Lobby({ view, embedded = false }: { view: PlayerView; embedded?: boolean }) {
  const { send, status, joined } = useGame();
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const isHost = view.seat === view.hostSeat;

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );
  const roomCode = joined?.roomCode ?? '';
  const filled = view.names.filter((n) => n.length > 0).length;
  // The host is implicitly ready — they start the game. Everyone else must
  // ready up; all four must be seated and connected.
  const othersReady = view.names.every((name, seat) =>
    name.length === 0 ? false : seat === view.hostSeat ? true : view.ready[seat],
  );
  const allConnected = view.connected.every((c) => c);
  const allReady = filled === 4 && othersReady && allConnected;
  const waitingCount = view.names.filter(
    (name, seat) => name.length > 0 && seat !== view.hostSeat && !view.ready[seat],
  ).length;

  const copyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setCopied(false);
        copyTimer.current = null;
      }, 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="lobby">
      {embedded ? (
        <h3 className="lobby-title">Texas 42</h3>
      ) : (
        <h1 className="lobby-title">Texas 42</h1>
      )}
      <div className="lobby-room">
        Room <strong className="room-code">{roomCode}</strong>
        <button type="button" className="btn btn-small" onClick={copyLink}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </div>

      <div className="seats">
        {([0, 1, 2, 3] as Seat[]).map((seat) => {
          const name = view.names[seat];
          const connected = view.connected[seat];
          const ready = view.ready[seat];
          const host = seat === view.hostSeat;
          return (
            <div key={seat} className={`seat ${name ? 'seat-filled' : 'seat-open'}`}>
              <span className="seat-name">{name || 'Empty seat'}</span>
              <span className="seat-badges">
                {host ? <span className="badge badge-host">host</span> : null}
                {name ? (
                  <span className={`badge ${connected ? 'badge-on' : 'badge-off'}`}>
                    {connected ? 'online' : 'away'}
                  </span>
                ) : null}
                {name ? (
                  <span className={`badge ${ready ? 'badge-ready' : ''}`}>
                    {ready ? 'ready' : 'not ready'}
                  </span>
                ) : null}
              </span>
              {isHost && name && seat !== view.seat ? (
                <span className="seat-actions">
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => send({ type: 'kick', seat })}
                  >
                    Kick
                  </button>
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => send({ type: 'swapSeat', seat })}
                  >
                    Swap
                  </button>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="lobby-settings">
        <label className="setting">
          <span>All pass →</span>
          <select
            value={view.allPassMode}
            disabled={!isHost}
            onChange={(e) =>
              send({
                type: 'setSettings',
                allPassMode: e.target.value as 'thrown-in' | 'left-on',
              })
            }
          >
            <option value="thrown-in">thrown in (deal passes)</option>
            <option value="left-on">left on (dealer must bid)</option>
          </select>
        </label>
      </div>

      {isHost ? (
        <button
          type="button"
          className="btn btn-start"
          disabled={!allReady || status !== 'connected'}
          onClick={() => send({ type: 'start' })}
        >
          {allReady ? 'Start game' : `Waiting for players (${waitingCount} not ready)`}
        </button>
      ) : (
        <button
          type="button"
          className={`btn btn-ready ${view.ready[view.seat] ? 'btn-ready-on' : ''}`}
          onClick={() => send({ type: 'ready', ready: !view.ready[view.seat] })}
        >
          {view.ready[view.seat] ? 'Ready ✓' : "I'm ready"}
        </button>
      )}
    </div>
  );
}
