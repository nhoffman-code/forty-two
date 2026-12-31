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
const DEV_MODE_PASSWORD = 'DevMode123';

function isDevModeEnabled(): boolean {
  return localStorage.getItem(DEV_MODE_KEY) === 'true';
}

interface StoredSession {
  roomCode: string;
  token: string;
  name: string;
}

function loadSession(devMode: boolean): StoredSession | null {
  const storage = devMode ? sessionStorage : localStorage;
  try {
    const raw = storage.getItem(STORAGE_KEY);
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
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    return { roomCode: session.roomCode, token: session.token, name: session.name };
  } catch {
    storage.removeItem(STORAGE_KEY);
    return null;
  }
}

function saveSession(session: StoredSession | null, devMode: boolean): void {
  const storage = devMode ? sessionStorage : localStorage;
  if (session === null) storage.removeItem(STORAGE_KEY);
  else storage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export type Status = 'idle' | 'connecting' | 'connected' | 'disconnected';

/** Test hook exposed on `window` so E2E can read state and drive actions. */
export interface TestHook {
  state: () => PlayerView | null;
  joined: () => { seat: Seat; roomCode: string } | null;
  send: (msg: ClientMessage) => void;
  error: () => string | null;
  /** This page's session token (the in-memory session, not shared storage). */
  token: () => string | null;
  /** Force a socket disconnect for offline-state E2E coverage. */
  disconnect: () => void;
}

declare global {
  interface Window {
    __t42?: TestHook;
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
  enterDevMode: (password: string) => boolean;
  disableDevMode: () => void;
  devMode: boolean;
  send: (msg: ClientMessage) => void;
  clearError: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (ctx === null) throw new Error('useGame outside provider');
  return ctx;
}

export function GameProvider({ children }: { children: ReactNode }): JSX.Element {
  const socketRef = useRef<Socket | null>(null);
  const [devMode] = useState(isDevModeEnabled);
  const sessionRef = useRef<StoredSession | null>(loadSession(devMode));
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
    saveSession(null, devMode);
    sessionRef.current = null;
    setView(null);
    setJoined(null);
    setError(null);
    setTrick(null);
    setHandResult(null);
    setMatchResult(null);
  }, [devMode]);

  const enterDevMode = useCallback((password: string): boolean => {
    if (password !== DEV_MODE_PASSWORD) return false;
    if (sessionRef.current !== null) {
      saveSession(sessionRef.current, true);
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored !== null) {
        try {
          const parsed: unknown = JSON.parse(stored);
          if (
            typeof parsed === 'object' &&
            parsed !== null &&
            'token' in parsed &&
            parsed.token === sessionRef.current.token
          ) {
            localStorage.removeItem(STORAGE_KEY);
          }
        } catch {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    }
    localStorage.setItem(DEV_MODE_KEY, 'true');
    window.location.reload();
    return true;
  }, []);

  const disableDevMode = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DEV_MODE_KEY);
    window.location.reload();
  }, []);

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
          saveSession(session, devMode);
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
  }, [devMode]);

  // Keep the stored name in sync so a resume can re-identify the player.
  useEffect(() => {
    if (view !== null && sessionRef.current !== null) {
      const name = view.names[view.seat] ?? '';
      if (name.length > 0 && sessionRef.current.name !== name) {
        sessionRef.current = { ...sessionRef.current, name };
        saveSession(sessionRef.current, devMode);
      }
    }
  }, [devMode, view]);

  // Expose the test hook for E2E.
  useEffect(() => {
    window.__t42 = {
      state: () => view,
      joined: () => joined,
      send: (msg) => send(msg),
      error: () => error,
      token: () => sessionRef.current?.token ?? null,
      disconnect: () => socketRef.current?.disconnect(),
    };
    return () => {
      delete window.__t42;
    };
  }, [view, joined, send, error]);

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
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
