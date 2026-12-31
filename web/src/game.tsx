/**
 * Client game state: the socket.io connection, auto-reconnect with session
 * resume, and the React context that components read from.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import type { CompletedTrick, HandResult, PlayerView, Seat, Team } from '@forty-two/core';
import type { ClientMessage, ServerMessage } from '@forty-two/core';

const STORAGE_KEY = 'forty-two.session';
const DEV_MODE_KEY = 'forty-two.dev-mode';

export function isDevModeEnabled(): boolean {
  return localStorage.getItem(DEV_MODE_KEY) === 'true';
}

interface StoredSession {
  roomCode: string;
  token: string;
  name: string;
}

function loadSession(devMode: boolean, storageKey: string): StoredSession | null {
  const storage = devMode ? sessionStorage : localStorage;
  try {
    const raw = storage.getItem(storageKey);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const session = value as Record<string, unknown>;
    if (
      typeof session.roomCode !== 'string' ||
      !/^[A-Z0-9]{4,6}$/.test(session.roomCode) ||
      typeof session.token !== 'string' ||
      session.token.length === 0 ||
      typeof session.name !== 'string'
    ) {
      storage.removeItem(storageKey);
      return null;
    }
    return { roomCode: session.roomCode, token: session.token, name: session.name };
  } catch {
    storage.removeItem(storageKey);
    return null;
  }
}

function saveSession(session: StoredSession | null, devMode: boolean, storageKey: string): void {
  const storage = devMode ? sessionStorage : localStorage;
  if (session === null) storage.removeItem(storageKey);
  else storage.setItem(storageKey, JSON.stringify(session));
}

function clearDevSessions(): void {
  const prefix = `${STORAGE_KEY}.dev-`;
  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
    const key = sessionStorage.key(index);
    if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
  }
}

export type Status = 'idle' | 'connecting' | 'connected' | 'disconnected';

/** Test hook exposed on `window` so E2E can read state and drive actions. */
export interface TestHook {
  state: () => PlayerView | null;
  joined: () => { seat: Seat; roomCode: string } | null;
  send: (msg: ClientMessage) => void;
  error: () => string | null;
  /** This client's session token (the in-memory session, not shared storage). */
  token: () => string | null;
  /** Force a socket disconnect for offline-state E2E coverage. */
  disconnect: () => void;
}

declare global {
  interface Window {
    __t42?: TestHook;
    __t42Clients?: Record<string, TestHook>;
  }
}

export interface GameContextValue {
  view: PlayerView | null;
  joined: { seat: Seat; roomCode: string } | null;
  status: Status;
  error: string | null;
  trick: CompletedTrick | null;
  handResult: HandResult | null;
  matchResult: { winner: Team; marks: { us: number; them: number } } | null;
  join: (name: string, roomCode?: string) => void;
  exit: () => void;
  enterDevMode: (password: string) => Promise<boolean>;
  disableDevMode: () => void;
  devMode: boolean;
  send: (msg: ClientMessage) => void;
  clearError: () => void;
  clientId: string | null;
  hasSession: boolean;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (ctx === null) throw new Error('useGame outside provider');
  return ctx;
}

export function GameProvider({
  children,
  clientId,
  onJoined,
  devModeAuthorized = false,
}: {
  children: ReactNode;
  clientId?: string;
  onJoined?: (roomCode: string) => void;
  devModeAuthorized?: boolean;
}): JSX.Element {
  const socketRef = useRef<Socket | null>(null);
  const [devMode, setDevMode] = useState(devModeAuthorized);
  useEffect(() => setDevMode(devModeAuthorized), [devModeAuthorized]);
  const storageKey = clientId === undefined ? STORAGE_KEY : `${STORAGE_KEY}.dev-${clientId}`;
  const sessionRef = useRef<StoredSession | null>(loadSession(devMode, storageKey));
  const onJoinedRef = useRef(onJoined);
  onJoinedRef.current = onJoined;
  const [view, setView] = useState<PlayerView | null>(null);
  const [joined, setJoined] = useState<{ seat: Seat; roomCode: string } | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [trick, setTrick] = useState<CompletedTrick | null>(null);
  const [handResult, setHandResult] = useState<HandResult | null>(null);
  const [matchResult, setMatchResult] = useState<{
    winner: Team;
    marks: { us: number; them: number };
  } | null>(null);

  const send = useCallback((msg: ClientMessage) => {
    socketRef.current?.emit('message', msg);
  }, []);

  const join = useCallback(
    (name: string, roomCode?: string) => {
      setError(null);
      setTrick(null);
      setHandResult(null);
      setMatchResult(null);
      send({ type: 'join', name, ...(roomCode ? { roomCode } : {}) });
    },
    [send],
  );

  const exit = useCallback(() => {
    const socket = socketRef.current;
    if (socket?.connected !== true) return;
    socket.emit('message', { type: 'exit' });
    saveSession(null, devMode, storageKey);
    sessionRef.current = null;
    setView(null);
    setJoined(null);
    setError(null);
    setTrick(null);
    setHandResult(null);
    setMatchResult(null);
  }, [devMode, storageKey]);

  const enterDevMode = useCallback(
    async (password: string): Promise<boolean> => {
      let response: Response;
      try {
        response = await fetch('/api/dev-mode/authorize', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
      } catch {
        return false;
      }
      if (!response.ok) return false;

      if (sessionRef.current !== null) {
        saveSession(sessionRef.current, true, storageKey);
        const stored = localStorage.getItem(storageKey);
        if (stored !== null) {
          try {
            const parsed: unknown = JSON.parse(stored);
            if (
              typeof parsed === 'object' &&
              parsed !== null &&
              'token' in parsed &&
              parsed.token === sessionRef.current.token
            ) {
              localStorage.removeItem(storageKey);
            }
          } catch {
            localStorage.removeItem(storageKey);
          }
        }
      }
      localStorage.setItem(DEV_MODE_KEY, 'true');
      window.location.reload();
      return true;
    },
    [storageKey],
  );

  const disableDevMode = useCallback(() => {
    void (async () => {
      try {
        await fetch('/api/dev-mode/logout', {
          method: 'POST',
          credentials: 'same-origin',
        });
      } catch {
        // Local state is still cleared if the server is temporarily unreachable.
      } finally {
        clearDevSessions();
        sessionStorage.removeItem(storageKey);
        localStorage.removeItem(DEV_MODE_KEY);
        window.location.reload();
      }
    })();
  }, [storageKey]);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setStatus('connected');
      // Resume a held seat after (re)connecting.
      const session = sessionRef.current;
      if (session !== null) {
        socket.emit('message', { type: 'reconnect', token: session.token });
      }
    });
    socket.on('disconnect', () => setStatus('disconnected'));
    socket.on('connect_error', () => setStatus('disconnected'));

    socket.on('message', (msg: ServerMessage) => {
      switch (msg.type) {
        case 'joined': {
          setJoined({ seat: msg.seat, roomCode: msg.roomCode });
          const session: StoredSession = {
            roomCode: msg.roomCode,
            token: msg.token,
            name: sessionRef.current?.name ?? '',
          };
          sessionRef.current = session;
          saveSession(session, devMode, storageKey);
          onJoinedRef.current?.(msg.roomCode);
          setError(null);
          break;
        }
        case 'state':
          setView(msg.view);
          break;
        case 'error':
          setError(msg.message);
          break;
        case 'trickComplete':
          setTrick(msg.trick);
          break;
        case 'handComplete':
          setHandResult(msg.result);
          break;
        case 'matchComplete':
          setMatchResult({ winner: msg.winner, marks: msg.marks });
          break;
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [devMode, storageKey]);

  // Keep the stored name in sync so a resume can re-identify the player.
  useEffect(() => {
    if (view !== null && sessionRef.current !== null) {
      const name = view.names[view.seat] ?? '';
      if (name.length > 0 && sessionRef.current.name !== name) {
        sessionRef.current = { ...sessionRef.current, name };
        saveSession(sessionRef.current, devMode, storageKey);
      }
    }
  }, [devMode, storageKey, view]);

  // Expose per-client test hooks for E2E and Dev Mode's multi-client harness.
  useEffect(() => {
    const hook: TestHook = {
      state: () => view,
      joined: () => joined,
      send: (msg) => send(msg),
      error: () => error,
      token: () => sessionRef.current?.token ?? null,
      disconnect: () => socketRef.current?.disconnect(),
    };
    const hookId = clientId ?? 'main';
    window.__t42Clients ??= {};
    window.__t42Clients[hookId] = hook;
    if (clientId === undefined || clientId === '0') window.__t42 = hook;
    return () => {
      const clients = window.__t42Clients;
      if (clients?.[hookId] === hook) {
        const remainingClients: Record<string, TestHook> = {};
        for (const [id, clientHook] of Object.entries(clients)) {
          if (id !== hookId) remainingClients[id] = clientHook;
        }
        window.__t42Clients = remainingClients;
      }
      if (window.__t42 === hook) delete window.__t42;
    };
  }, [clientId, view, joined, send, error]);

  const value = useMemo<GameContextValue>(
    () => ({
      view,
      joined,
      status,
      error,
      trick,
      handResult,
      matchResult,
      join,
      exit,
      enterDevMode,
      disableDevMode,
      devMode,
      send,
      clearError,
      clientId: clientId ?? null,
      hasSession: sessionRef.current !== null,
    }),
    [
      view,
      joined,
      status,
      error,
      trick,
      handResult,
      matchResult,
      join,
      exit,
      enterDevMode,
      disableDevMode,
      devMode,
      send,
      clearError,
      clientId,
      joined,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
