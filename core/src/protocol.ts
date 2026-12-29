/**
 * The socket protocol shared by server and client. Lives in `core` so client
 * and server cannot drift (§ shared types). Client→server actions and
 * server→client events, plus hand-written validation (no `any`).
 */
import type { CompletedTrick, DoublesMode, HandResult, Seat, Suit, Team } from './types.js';
import type { PlayerView } from './view.js';

// ---------------------------------------------------------------------------
// Client → server
// ---------------------------------------------------------------------------

export type ClientMessage =
  | { type: 'join'; roomCode?: string; name: string; token?: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'setSettings'; allPassMode: 'thrown-in' | 'left-on' }
  | { type: 'start' }
  | { type: 'kick'; seat: number }
  | { type: 'swapSeat'; seat: number }
  | { type: 'bid'; value: number; nello?: boolean }
  | { type: 'pass' }
  | { type: 'callTrump'; suit: Suit }
  | { type: 'playTile'; tile: { a: number; b: number }; trumpCall?: Suit }
  | { type: 'nelloDoublesChoice'; mode: DoublesMode }
  | { type: 'reconnect'; token: string }
  | { type: 'leave' }
  | { type: 'exit' }
  | { type: 'abandonHand' };

export type ClientMessageType = ClientMessage['type'];

const ALL_PASS_MODES = ['thrown-in', 'left-on'] as const;
const DOUBLES_MODES = ['high', 'own'] as const;

function isSuit(value: unknown): value is Suit {
  return (
    (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6) ||
    value === 'doubles'
  );
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isTile(value: unknown): value is { a: number; b: number } {
  if (typeof value !== 'object' || value === null) return false;
  const tile = value as { a?: unknown; b?: unknown };
  return (
    typeof tile.a === 'number' &&
    Number.isInteger(tile.a) &&
    tile.a >= 0 &&
    tile.a <= 6 &&
    typeof tile.b === 'number' &&
    Number.isInteger(tile.b) &&
    tile.b >= 0 &&
    tile.b <= 6
  );
}

/**
 * Validate a raw socket payload. Returns the typed message, or an error
 * string describing what was wrong.
 */
export function validateClientMessage(
  raw: unknown,
): { ok: true; message: ClientMessage } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null)
    return { ok: false, error: 'message must be an object' };
  const msg = raw as Record<string, unknown>;
  const type = msg.type;
  if (typeof type !== 'string') return { ok: false, error: 'message.type is required' };

  switch (type) {
    case 'join': {
      if (typeof msg.name !== 'string' || msg.name.trim().length === 0 || msg.name.length > 24) {
        return { ok: false, error: 'name is required (1–24 characters)' };
      }
      if (
        msg.roomCode !== undefined &&
        (typeof msg.roomCode !== 'string' || !/^[A-Z0-9]{4,6}$/.test(msg.roomCode))
      ) {
        return { ok: false, error: 'roomCode must be 4–6 letters/digits' };
      }
      if (msg.token !== undefined && typeof msg.token !== 'string') {
        return { ok: false, error: 'token must be a string' };
      }
      return {
        ok: true,
        message: {
          type: 'join',
          name: msg.name.trim(),
          ...(msg.roomCode !== undefined ? { roomCode: msg.roomCode } : {}),
          ...(msg.token !== undefined ? { token: msg.token } : {}),
        },
      };
    }
    case 'ready': {
      if (typeof msg.ready !== 'boolean') return { ok: false, error: 'ready must be a boolean' };
      return { ok: true, message: { type: 'ready', ready: msg.ready } };
    }
    case 'setSettings': {
      if (!ALL_PASS_MODES.includes(msg.allPassMode as (typeof ALL_PASS_MODES)[number])) {
        return { ok: false, error: 'allPassMode must be thrown-in or left-on' };
      }
      return {
        ok: true,
        message: { type: 'setSettings', allPassMode: msg.allPassMode as 'thrown-in' | 'left-on' },
      };
    }
    case 'start':
      return { ok: true, message: { type: 'start' } };
    case 'kick': {
      if (!isSeat(msg.seat)) return { ok: false, error: 'seat must be 0–3' };
      return { ok: true, message: { type: 'kick', seat: msg.seat } };
    }
    case 'swapSeat': {
      if (!isSeat(msg.seat)) return { ok: false, error: 'seat must be 0–3' };
      return { ok: true, message: { type: 'swapSeat', seat: msg.seat } };
    }
    case 'bid': {
      if (
        typeof msg.value !== 'number' ||
        !Number.isInteger(msg.value) ||
        msg.value < 30 ||
        msg.value > 210
      ) {
        return { ok: false, error: 'bid value must be an integer 30–210' };
      }
      if (msg.nello !== undefined && typeof msg.nello !== 'boolean') {
        return { ok: false, error: 'nello must be a boolean' };
      }
      return {
        ok: true,
        message: {
          type: 'bid',
          value: msg.value,
          ...(msg.nello !== undefined ? { nello: msg.nello } : {}),
        },
      };
    }
    case 'pass':
      return { ok: true, message: { type: 'pass' } };
    case 'callTrump': {
      if (!isSuit(msg.suit)) return { ok: false, error: 'suit must be 0–6 or doubles' };
      return { ok: true, message: { type: 'callTrump', suit: msg.suit } };
    }
    case 'playTile': {
      if (!isTile(msg.tile)) return { ok: false, error: 'tile must be {a, b} with ends 0–6' };
      if (msg.trumpCall !== undefined && !isSuit(msg.trumpCall)) {
        return { ok: false, error: 'trumpCall must be 0–6 or doubles' };
      }
      return {
        ok: true,
        message: {
          type: 'playTile',
          tile: { a: msg.tile.a, b: msg.tile.b },
          ...(msg.trumpCall !== undefined ? { trumpCall: msg.trumpCall } : {}),
        },
      };
    }
    case 'nelloDoublesChoice': {
      if (!DOUBLES_MODES.includes(msg.mode as (typeof DOUBLES_MODES)[number])) {
        return { ok: false, error: 'mode must be high or own' };
      }
      return { ok: true, message: { type: 'nelloDoublesChoice', mode: msg.mode as DoublesMode } };
    }
    case 'reconnect': {
      if (typeof msg.token !== 'string' || msg.token.length === 0) {
        return { ok: false, error: 'token is required' };
      }
      return { ok: true, message: { type: 'reconnect', token: msg.token } };
    }
    case 'leave':
      return { ok: true, message: { type: 'leave' } };
    case 'exit':
      return { ok: true, message: { type: 'exit' } };
    case 'abandonHand':
      return { ok: true, message: { type: 'abandonHand' } };
    default:
      return { ok: false, error: `unknown message type '${type}'` };
  }
}

// ---------------------------------------------------------------------------
// Server → client
// ---------------------------------------------------------------------------

export type ServerMessage =
  | { type: 'joined'; seat: Seat; roomCode: string; token: string }
  | { type: 'state'; view: PlayerView }
  | { type: 'error'; message: string; code?: string }
  | { type: 'trickComplete'; trick: CompletedTrick }
  | { type: 'handComplete'; result: HandResult }
  | { type: 'matchComplete'; winner: Team; marks: { us: number; them: number } };

export type ServerMessageType = ServerMessage['type'];
