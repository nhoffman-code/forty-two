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
import type {
  CompletedTrick,
  DoublesMode,
  HandResult,
  PlayerView,
  Seat,
  Suit,
  Team,
} from '@forty-two/core';
import type { ClientMessage, ServerMessage } from '@forty-two/core';

const STORAGE_KEY = 'forty-two.session';

interface StoredSession {
  roomCode: string;
  token: string;
  name: string;
}

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession | null): void {
  if (session === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export type Status = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface GameContextValue {
  view: PlayerView | null;
  joined: { seat: Seat; roomCode: string } | null;
  status: Status;
  error: string | null;
  trick: CompletedTrick | null;
  handResult: HandResult | null;
  matchResult: { winner: Team; marks: { us: number; them: number } } | null;
  join: (name: string, roomCode?: string) => void;
  leave: () => void;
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
  const sessionRef = useRef<StoredSession | null>(loadSession());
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

  const join = useCallback((name: string, roomCode?: string) => {
    setError(null);
    setTrick(null);
    setHandResult(null);
    setMatchResult(null);
    send({ type: 'join', name, ...(roomCode ? { roomCode } : {}) });
  }, [send]);

  const leave = useCallback(() => {
    saveSession(null);
    sessionRef.current = null;
    setView(null);
    setJoined(null);
    setError(null);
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
          saveSession(session);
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
  }, []);

  // Keep the stored name in sync so a resume can re-identify the player.
  useEffect(() => {
    if (view !== null && sessionRef.current !== null) {
      const name = view.names[view.seat] ?? '';
      if (name.length > 0 && sessionRef.current.name !== name) {
        sessionRef.current = { ...sessionRef.current, name };
        saveSession(sessionRef.current);
      }
    }
  }, [view]);

  const value = useMemo<GameContextValue>(
    () => ({ view, joined, status, error, trick, handResult, matchResult, join, leave, send, clearError }),
    [view, joined, status, error, trick, handResult, matchResult, join, leave, send, clearError],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}