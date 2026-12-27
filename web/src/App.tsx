/**
 * App shell: the join screen, lobby/table routing, banners, and the
 * hand/match result overlays.
 */
import { useEffect, useState } from 'react';
import { markTally, type HandResult } from '@forty-two/core';
import { GameProvider, useGame } from './game.js';
import { Lobby } from './components/Lobby.js';
import { Table } from './components/Table.js';
import { Banner } from './components/Banner.js';

function JoinScreen() {
  const { join, status } = useGame();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const hashRoom = window.location.hash.match(/room=([A-Z0-9]+)/)?.[1] ?? '';
  const canJoin = name.trim().length > 0 && status !== 'connecting';
  return (
    <div className="join">
      <h1 className="join-title">Texas 42</h1>
      <p className="join-sub">Four players. Two partnerships. First to seven marks.</p>
      <input
        className="join-name"
        placeholder="Your name"
        value={name}
        maxLength={24}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="join-code"
        placeholder="Room code (leave blank to create)"
        value={code || hashRoom}
        maxLength={6}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      <button
        type="button"
        className="btn btn-join"
        disabled={!canJoin}
        onClick={() => join(name.trim(), code || hashRoom || undefined)}
      >
        {code || hashRoom ? 'Join game' : 'Create game'}
      </button>
    </div>
  );
}

function HandOverlay({ result }: { result: HandResult }) {
  const title = result.thrownIn ? 'Thrown in' : result.made ? 'Made' : 'Set';
  const detail = result.thrownIn
    ? 'No contract — the deal passes.'
    : `${result.marksTo === 'us' ? 'Us' : 'Them'} score ${result.marks} mark${result.marks === 1 ? '' : 's'} (${markTally(result.marks)}).`;
  return (
    <div className="overlay overlay-hand">
      <div className="overlay-card">
        <div className="overlay-title">{title}</div>
        <div className="overlay-detail">{detail}</div>
        <div className="overlay-score">
          Us {result.tricksUs} trk / {result.pointsUs} pts · Them {result.tricksThem} trk /{' '}
          {result.pointsThem} pts
        </div>
      </div>
    </div>
  );
}

function App() {
  const { view, status, error, handResult, matchResult, send, leave, clearError } = useGame();
  const [showHand, setShowHand] = useState(false);

  // Flash the hand result briefly, then let the auto-dealt next hand show.
  useEffect(() => {
    if (handResult !== null) {
      setShowHand(true);
      const t = setTimeout(() => setShowHand(false), 3500);
      return () => clearTimeout(t);
    }
    setShowHand(false);
  }, [handResult]);

  if (view === null) {
    return (
      <div className="app">
        <Banner
          view={null}
          status={status}
          error={error}
          onAbandon={() => {}}
          onDismissError={clearError}
        />
        <JoinScreen />
      </div>
    );
  }

  const inGame = view.inHand;
  return (
    <div className="app">
      <Banner
        view={view}
        status={status}
        error={error}
        onAbandon={() => send({ type: 'abandonHand' })}
        onDismissError={clearError}
      />
      {inGame ? <Table /> : <Lobby view={view} />}
      {inGame && showHand && handResult !== null ? <HandOverlay result={handResult} /> : null}
      {matchResult !== null ? (
        <div className="overlay overlay-match">
          <div className="overlay-card">
            <div className="overlay-title">
              {matchResult.winner === 'us' ? 'Us win' : 'Them win'}{' '}
              {markTally(matchResult.marks[matchResult.winner])}
            </div>
            <div className="overlay-detail">
              Final marks — Us {markTally(matchResult.marks.us) || '0'} · Them{' '}
              {markTally(matchResult.marks.them) || '0'}
            </div>
            <div className="overlay-actions">
              {view.seat === view.hostSeat ? (
                <button
                  type="button"
                  className="btn btn-start"
                  onClick={() => send({ type: 'start' })}
                >
                  New match
                </button>
              ) : null}
              <button type="button" className="btn" onClick={leave}>
                Leave
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppRoot() {
  return (
    <GameProvider>
      <App />
    </GameProvider>
  );
}
