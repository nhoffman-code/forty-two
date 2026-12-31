/**
 * App shell: the join screen, lobby/table routing, banners, and the
 * hand/match result overlays.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { type HandResult } from '@forty-two/core';
import { GameProvider, isDevModeEnabled, useGame } from './game.js';
import { Lobby } from './components/Lobby.js';
import { Table } from './components/Table.js';
import { Banner } from './components/Banner.js';
import { MarkTally } from './components/MarkTally.js';

function JoinScreen({ embedded }: { embedded: boolean }) {
  const { join, status, devMode, enterDevMode, disableDevMode, clientId } = useGame();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hashRoom = window.location.hash.match(/room=([A-Z0-9]+)/)?.[1] ?? '';
  const canJoin = name.trim().length > 0 && status !== 'connecting';

  const handleDevModeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!(await enterDevMode(password))) {
      setPasswordError('That password is incorrect.');
    }
  };

  return (
    <div className="join">
      {embedded ? (
        <h3 className="join-title">Texas 42</h3>
      ) : (
        <h1 className="join-title">Texas 42</h1>
      )}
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
      {devMode ? (
        clientId === null ? (
          <>
            <p className="dev-mode-note" role="status">
              Dev Mode keeps test-player sessions separate from normal play.
            </p>
            <button
              type="button"
              className="btn btn-dev-table"
              onClick={() => window.location.assign(`${window.location.pathname}?devTable=1`)}
            >
              Open four-player table
            </button>
            <button type="button" className="btn btn-devmode" onClick={disableDevMode}>
              Disable Dev Mode
            </button>
          </>
        ) : null
      ) : (
        <button
          type="button"
          className="btn btn-devmode"
          onClick={() => {
            setPassword('');
            setPasswordError('');
            dialogRef.current?.showModal();
          }}
        >
          Enter Dev Mode
        </button>
      )}
      <dialog
        ref={dialogRef}
        className="game-dialog"
        aria-labelledby="dev-mode-title"
        onClose={() => {
          setPassword('');
          setPasswordError('');
        }}
      >
        <form onSubmit={handleDevModeSubmit}>
          <h1 id="dev-mode-title">Enter Dev Mode</h1>
          <p>Dev Mode lets you run isolated test players, including four clients in one tab.</p>
          <label htmlFor="dev-mode-password">Password</label>
          <input
            id="dev-mode-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            value={password}
            aria-describedby={passwordError ? 'dev-mode-error' : undefined}
            aria-invalid={passwordError ? true : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              setPasswordError('');
            }}
          />
          {passwordError ? (
            <p id="dev-mode-error" className="dialog-error" role="alert">
              {passwordError}
            </p>
          ) : null}
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn-join">
              Enter Dev Mode
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function HandOverlay({ result }: { result: HandResult }) {
  const title = result.thrownIn ? 'Thrown in' : result.made ? 'Made' : 'Set';
  return (
    <div className="overlay overlay-hand">
      <div className="overlay-card">
        <div className="overlay-title">{title}</div>
        <div className="overlay-detail">
          {result.thrownIn ? (
            'No contract — the deal passes.'
          ) : (
            <>
              {result.marksTo === 'us' ? 'Us' : 'Them'} score {result.marks} mark
              {result.marks === 1 ? '' : 's'} (
              <MarkTally marks={result.marks} className="match-mark-tally" />
              ).
            </>
          )}
        </div>
        <div className="overlay-score">
          Us {result.tricksUs} trk / {result.pointsUs} pts · Them {result.tricksThem} trk /{' '}
          {result.pointsThem} pts
        </div>
      </div>
    </div>
  );
}

function App({ embedded = false }: { embedded?: boolean }) {
  const { view, status, error, handResult, matchResult, send, exit, devMode, clearError } =
    useGame();
  const canExit = status === 'connected';
  const [showHand, setShowHand] = useState(false);
  const [exitText, setExitText] = useState('');
  const exitDialogRef = useRef<HTMLDialogElement>(null);

  const openExitDialog = () => {
    if (!canExit) return;
    setExitText('');
    exitDialogRef.current?.showModal();
  };

  const confirmExit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canExit || exitText !== 'EXIT') return;
    exitDialogRef.current?.close();
    exit();
  };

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
        <JoinScreen embedded={embedded} />
      </div>
    );
  }

  const inGame = view.inHand;
  return (
    <div className="app">
      {matchResult === null ? (
        <div className="app-actions">
          {devMode && !embedded ? <span className="dev-mode-indicator">Dev Mode</span> : null}
          <button
            type="button"
            className="btn btn-exit"
            onClick={openExitDialog}
            disabled={!canExit}
          >
            Exit game
          </button>
          {!canExit ? (
            <span role="status" style={{ maxWidth: '16rem', textAlign: 'right', fontSize: 12 }}>
              Reconnect to exit safely. Your seat token will be kept until then.
            </span>
          ) : null}
        </div>
      ) : null}
      <Banner
        view={view}
        status={status}
        error={error}
        onAbandon={() => send({ type: 'abandonHand' })}
        onDismissError={clearError}
      />
      {inGame ? <Table /> : <Lobby view={view} embedded={embedded} />}
      {inGame && showHand && handResult !== null ? <HandOverlay result={handResult} /> : null}
      {matchResult !== null ? (
        <div className="overlay overlay-match">
          <div className="overlay-card">
            <div className="overlay-title">
              {matchResult.winner === 'us' ? 'Us win' : 'Them win'}{' '}
              <MarkTally
                marks={matchResult.marks[matchResult.winner]}
                className="match-mark-tally"
              />
            </div>
            <div className="overlay-detail">
              Final marks — Us{' '}
              {matchResult.marks.us > 0 ? (
                <MarkTally marks={matchResult.marks.us} className="match-mark-tally" />
              ) : (
                '0'
              )}{' '}
              · Them{' '}
              {matchResult.marks.them > 0 ? (
                <MarkTally marks={matchResult.marks.them} className="match-mark-tally" />
              ) : (
                '0'
              )}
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
              <button
                type="button"
                className="btn btn-exit"
                onClick={openExitDialog}
                disabled={!canExit}
              >
                Exit game
              </button>
            </div>
            {!canExit ? (
              <p role="status" style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                Reconnect to exit safely. Your seat token will be kept until then.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      <dialog
        ref={exitDialogRef}
        className="game-dialog"
        aria-labelledby="exit-game-title"
        aria-describedby="exit-game-instructions"
        onClose={() => setExitText('')}
      >
        <form method="dialog" onSubmit={confirmExit}>
          <h1 id="exit-game-title">Exit this game?</h1>
          <p id="exit-game-instructions">
            You will leave this room and give up your seat. Type EXIT to confirm.
          </p>
          {!canExit ? (
            <p role="status">
              You are offline. Reconnect before exiting; your seat token will be kept.
            </p>
          ) : null}
          <label htmlFor="exit-game-confirmation">Type EXIT to confirm</label>
          <input
            id="exit-game-confirmation"
            name="confirmation"
            type="text"
            autoCapitalize="characters"
            autoComplete="off"
            required
            value={exitText}
            onChange={(event) => setExitText(event.target.value.toUpperCase())}
          />
          <div className="dialog-actions">
            <button
              type="button"
              className="btn"
              autoFocus
              onClick={() => exitDialogRef.current?.close()}
            >
              Stay in game
            </button>
            <button
              type="submit"
              className="btn btn-exit"
              disabled={!canExit || exitText !== 'EXIT'}
            >
              Exit game
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function DevClient({ seat, roomCode }: { seat: number; roomCode: string | null }) {
  const { join, joined, hasSession, status } = useGame();
  const attemptedJoin = useRef(false);

  useEffect(() => {
    if (attemptedJoin.current || joined !== null || hasSession || status !== 'connected') {
      return;
    }
    if (seat === 0) {
      attemptedJoin.current = true;
      join('Dev Player 1');
    } else if (roomCode !== null) {
      attemptedJoin.current = true;
      join(`Dev Player ${seat + 1}`, roomCode);
    }
  }, [hasSession, join, joined, roomCode, seat, status]);

  return <App embedded />;
}

function DevTable() {
  const [roomCode, setRoomCode] = useState<string | null>(null);

  return (
    <main className="dev-table">
      <header className="dev-table-header">
        <div>
          <h1>Four-player test table</h1>
          <p>Four isolated clients, one shared room.</p>
        </div>
        <button
          type="button"
          className="btn btn-devmode"
          onClick={() => window.location.assign(window.location.pathname)}
        >
          Back to join screen
        </button>
      </header>
      <div className="dev-client-grid">
        {([0, 1, 2, 3] as const).map((seat) => (
          <section className="dev-client" data-seat={seat} key={seat}>
            <header className="dev-client-heading">
              <h2>Client {seat + 1}</h2>
              <span>{seat === 0 ? 'Creates the room' : 'Joins the host room'}</span>
            </header>
            <GameProvider
              clientId={String(seat)}
              onJoined={seat === 0 ? setRoomCode : undefined}
              devModeAuthorized
            >
              <DevClient seat={seat} roomCode={roomCode} />
            </GameProvider>
          </section>
        ))}
      </div>
    </main>
  );
}

export function AppRoot() {
  const devTableRequested = new URLSearchParams(window.location.search).get('devTable') === '1';
  const [devModeAuthorized, setDevModeAuthorized] = useState(false);
  const [authorizationChecked, setAuthorizationChecked] = useState(() => !isDevModeEnabled());

  useEffect(() => {
    if (!isDevModeEnabled()) {
      setAuthorizationChecked(true);
      return;
    }
    let cancelled = false;
    void fetch('/api/dev-mode/status', { credentials: 'same-origin' })
      .then((response) => {
        if (cancelled) return;
        if (response.ok) setDevModeAuthorized(true);
        else localStorage.removeItem('forty-two.dev-mode');
        setAuthorizationChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem('forty-two.dev-mode');
          setAuthorizationChecked(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!authorizationChecked) {
    return (
      <main className="join">
        <h1 className="join-title">Texas 42</h1>
        <p role="status">Checking Dev Mode authorization…</p>
      </main>
    );
  }
  if (devTableRequested && devModeAuthorized) return <DevTable />;

  return (
    <GameProvider devModeAuthorized={devModeAuthorized}>
      <App />
    </GameProvider>
  );
}
