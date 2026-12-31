/** Server tests: lobby, protocol, server-authoritative actions, views, reconnect, persistence. */
import { describe, expect, it } from 'vitest';
import type { PlayerView, Seat } from '@forty-two/core';
import { RoomManager, type Room, type RoomSender } from '../src/rooms.js';
import { openDb, type Db } from '../src/db.js';
import { validateClientMessage, type ServerMessage } from '../src/protocol.js';

function fakeSender() {
  const sent = new Map<string, ServerMessage[]>();
  const sender: RoomSender = {
    sendToSocket(socketId, message) {
      const list = sent.get(socketId) ?? [];
      list.push(message);
      sent.set(socketId, list);
    },
  };
  return { sender, sent };
}

function memoryDb(): Db {
  return openDb(':memory:');
}

interface Fixture {
  manager: RoomManager;
  db: Db;
  sent: Map<string, ServerMessage[]>;
  room: Room;
}

function fourPlayers(): Fixture {
  const db = memoryDb();
  const { sender, sent } = fakeSender();
  const manager = new RoomManager(db, sender);
  const first = manager.join('P0', undefined, undefined, 's0');
  const code = first.room.code;
  manager.join('P1', code, undefined, 's1');
  manager.join('P2', code, undefined, 's2');
  manager.join('P3', code, undefined, 's3');
  const room = manager.getRoom(code)!;
  return { manager, db, sent, room };
}

function readyAll(f: Fixture): void {
  for (const sid of ['s0', 's1', 's2', 's3']) {
    f.manager.handle(sid, { type: 'ready', ready: true });
  }
}

function startGame(f: Fixture): void {
  readyAll(f);
  f.manager.handle('s0', { type: 'start' });
}

function lastState(f: Fixture, socketId: string): PlayerView {
  const list = f.sent.get(socketId) ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const msg = list[i]!;
    if (msg.type === 'state') return msg.view;
  }
  throw new Error(`no state for ${socketId}`);
}

function errors(f: Fixture, socketId: string): string[] {
  return (f.sent.get(socketId) ?? [])
    .filter((m): m is Extract<ServerMessage, { type: 'error' }> => m.type === 'error')
    .map((m) => m.message);
}

function hasError(f: Fixture, socketId: string, substring: string): boolean {
  return errors(f, socketId).some((e) => e.includes(substring));
}

describe('lobby', () => {
  it('creates a room with a 5-char code and seats the host at 0', () => {
    const f = fourPlayers();
    expect(f.room.code).toMatch(/^[A-Z0-9]{5}$/);
    expect(f.room.hostSeat).toBe(0);
    expect(f.room.players.map((p) => p?.name)).toEqual(['P0', 'P1', 'P2', 'P3']);
  });

  it('joins by room code into the same room', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const first = manager.join('A', undefined, undefined, 'a');
    const second = manager.join('B', first.room.code, undefined, 'b');
    expect(second.room.code).toBe(first.room.code);
    expect(second.seat).toBe(1);
  });

  it('rejects a fifth player and an unknown room code', () => {
    const f = fourPlayers();
    expect(() => f.manager.join('X', f.room.code, undefined, 's4')).toThrow('room is full');
    expect(() => f.manager.join('X', 'NOPE9', undefined, 's5')).toThrow('not found');
  });

  it('rejects a stale token when joining another room', () => {
    const f = fourPlayers();
    expect(() => f.manager.join('X', f.room.code, 'not-a-token', 's4')).toThrow(
      'session is not in this room',
    );
  });

  it('starts only when all four are ready', () => {
    const f = fourPlayers();
    f.manager.handle('s0', { type: 'start' });
    expect(f.room.phase).toBe('lobby');
    expect(errors(f, 's0')).toContain('every player must be ready and connected');
    readyAll(f);
    f.manager.handle('s0', { type: 'start' });
    expect(f.room.phase).toBe('playing');
    expect(f.room.hand?.phase).toBe('bidding');
  });

  it('the host is implicitly ready — the other three must ready up', () => {
    const f = fourPlayers();
    // Only the non-host players ready up; the host never sends ready.
    f.manager.handle('s1', { type: 'ready', ready: true });
    f.manager.handle('s2', { type: 'ready', ready: true });
    f.manager.handle('s0', { type: 'start' });
    expect(f.room.phase).toBe('lobby'); // s3 not ready yet
    f.manager.handle('s3', { type: 'ready', ready: true });
    f.manager.handle('s0', { type: 'start' });
    expect(f.room.phase).toBe('playing');
  });

  it('only the host can start, kick, swap, or toggle settings', () => {
    const f = fourPlayers();
    f.manager.handle('s1', { type: 'start' });
    expect(errors(f, 's1')).toContain('only the host can do that');
    f.manager.handle('s1', { type: 'setSettings', allPassMode: 'left-on' });
    expect(f.room.settings.allPassMode).toBe('thrown-in');
    f.manager.handle('s0', { type: 'setSettings', allPassMode: 'left-on' });
    expect(f.room.settings.allPassMode).toBe('left-on');
    for (const socketId of ['s0', 's1', 's2', 's3']) {
      expect(lastState(f, socketId).allPassMode).toBe('left-on');
    }
  });

  it('host may swap seats in the lobby', () => {
    const f = fourPlayers();
    f.manager.handle('s0', { type: 'swapSeat', seat: 2 });
    expect(f.room.players[0]?.name).toBe('P2');
    expect(f.room.players[2]?.name).toBe('P0');
    expect(f.room.hostSeat).toBe(2);
  });

  it('host may kick a lobby player', () => {
    const f = fourPlayers();
    f.manager.handle('s0', { type: 'kick', seat: 3 });
    expect(f.room.players[3]).toBeNull();
  });

  it('a player can exit and the host seat moves to a remaining player', () => {
    const f = fourPlayers();
    f.manager.handle('s0', { type: 'exit' });
    expect(f.room.players[0]).toBeNull();
    expect(f.room.hostSeat).toBe(1);
    expect(f.manager.getRoom(f.room.code)).toBe(f.room);
    expect(lastState(f, 's1').hostSeat).toBe(1);
  });

  it('deletes the room when its last player exits', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const { room } = manager.join('Solo', undefined, undefined, 'solo');
    manager.handle('solo', { type: 'exit' });
    expect(manager.getRoom(room.code)).toBeUndefined();
    expect(db.loadRoom(room.code)).toBeNull();
  });

  it('frees an in-progress seat for another human to take', () => {
    const f = fourPlayers();
    startGame(f);
    f.manager.handle('s0', { type: 'exit' });
    expect(f.room.phase).toBe('playing');
    expect(f.room.players[0]).toBeNull();
    expect(f.manager.join('Replacement', f.room.code, undefined, 's4').seat).toBe(0);
  });
});

describe('server-authoritative actions', () => {
  it("runs a bid round and deals the hand to the dealer's left first", () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    const dealer = hand.dealer;
    const firstBidder = ((dealer + 1) % 4) as Seat;
    // Each seat bids or passes in turn; an out-of-turn bid is rejected.
    const wrong = ((firstBidder + 1) % 4) as Seat;
    f.manager.handle(`s${wrong}`, { type: 'bid', value: 35 });
    expect(errors(f, `s${wrong}`)).toContain('not your bid turn');
    f.manager.handle(`s${firstBidder}`, { type: 'bid', value: 33 });
    expect(hand.bids[firstBidder]).toEqual({ kind: 'bid', value: 33, nello: false });
  });

  it('rejects an illegal bid (too low)', () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    const firstBidder = hand.bidTurn;
    const second = ((firstBidder + 1) % 4) as Seat;
    f.manager.handle(`s${firstBidder}`, { type: 'bid', value: 31 });
    f.manager.handle(`s${second}`, { type: 'bid', value: 30 });
    expect(hasError(f, `s${second}`, 'bid must be higher')).toBe(true);
  });

  it('rejects an illegal play and leaves state untouched', () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    // Force a playing state: seat 0 bids and everyone passes.
    hand.bids = [null, null, null, null];
    hand.bidTurn = 0;
    f.manager.handle('s0', { type: 'bid', value: 35 });
    f.manager.handle('s1', { type: 'pass' });
    f.manager.handle('s2', { type: 'pass' });
    f.manager.handle('s3', { type: 'pass' });
    expect(hand.phase).toBe('playing');
    // Seat 0 (declarer) tries to play a tile that belongs to seat 1.
    const other = hand.hands[1]![0]!;
    const before = hand.currentTrick.length;
    f.manager.handle('s0', { type: 'playTile', tile: { a: other.a, b: other.b }, trumpCall: 6 });
    expect(hasError(f, 's0', 'tile not in hand')).toBe(true);
    expect(hand.currentTrick).toHaveLength(before);
  });

  it("requires the trump call on the declarer's first lead", () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    // Bid 35 from the first bidder so they become declarer.
    hand.bids = [null, null, null, null];
    hand.bidTurn = 1;
    f.manager.handle('s1', { type: 'bid', value: 35 });
    f.manager.handle('s2', { type: 'pass' });
    f.manager.handle('s3', { type: 'pass' });
    f.manager.handle('s0', { type: 'pass' });
    expect(hand.declarer).toBe(1);
    expect(hand.phase).toBe('playing');
    // First lead without a call is rejected.
    const tile = hand.hands[1]![0]!;
    f.manager.handle('s1', { type: 'playTile', tile: { a: tile.a, b: tile.b } });
    expect(hasError(f, 's1', 'call trumps')).toBe(true);
    // With the call it succeeds.
    f.manager.handle('s1', { type: 'playTile', tile: { a: tile.a, b: tile.b }, trumpCall: 6 });
    expect(hand.trumpCall).toBe(6);
  });

  it('accepts a standalone callTrump before the first lead', () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    hand.bids = [null, null, null, null];
    hand.bidTurn = 1;
    f.manager.handle('s1', { type: 'bid', value: 35 });
    f.manager.handle('s2', { type: 'pass' });
    f.manager.handle('s3', { type: 'pass' });
    f.manager.handle('s0', { type: 'pass' });
    f.manager.handle('s1', { type: 'callTrump', suit: 'doubles' });
    const tile = hand.hands[1]![0]!;
    f.manager.handle('s1', { type: 'playTile', tile: { a: tile.a, b: tile.b } });
    expect(hand.trumpCall).toBe('doubles');
  });

  it("rejects plays when it is not a player's turn", () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    hand.bids = [null, null, null, null];
    hand.bidTurn = 0;
    f.manager.handle('s0', { type: 'bid', value: 35 });
    f.manager.handle('s1', { type: 'pass' });
    f.manager.handle('s2', { type: 'pass' });
    f.manager.handle('s3', { type: 'pass' });
    // Declarer is seat 0; seat 2 tries to play out of turn.
    const tile = hand.hands[2]![0]!;
    f.manager.handle('s2', { type: 'playTile', tile: { a: tile.a, b: tile.b } });
    expect(errors(f, 's2')).toContain('not your turn');
  });
});

describe('filtered views', () => {
  it('a player sees only their own hand — no hidden-tile leaks', () => {
    const f = fourPlayers();
    startGame(f);
    const view = lastState(f, 's0');
    expect(view.seat).toBe(0);
    expect(view.yourHand).toHaveLength(7);
    // The view has no field exposing other seats' tiles.
    const json = JSON.stringify(view);
    expect(json).not.toContain('"hands":');
    for (const tile of view.yourHand) {
      // own tiles appear; nothing else tile-shaped beyond counts/tricks
      expect(tile.a).toBeGreaterThanOrEqual(0);
    }
    expect(view.handsCounts).toEqual([7, 7, 7, 7]);
    // No completed tricks yet, so no played tiles are exposed.
    expect(view.completedTricks).toHaveLength(0);
    expect(view.currentTrick).toHaveLength(0);
  });

  it('after a trick, all players see the same public trick data', () => {
    const f = fourPlayers();
    startGame(f);
    const hand = f.room.hand!;
    hand.bids = [null, null, null, null];
    hand.bidTurn = 0;
    f.manager.handle('s0', { type: 'bid', value: 35 });
    f.manager.handle('s1', { type: 'pass' });
    f.manager.handle('s2', { type: 'pass' });
    f.manager.handle('s3', { type: 'pass' });
    // Seat 0 (declarer) leads with a call.
    const lead = hand.hands[0]![0]!;
    f.manager.handle('s0', { type: 'playTile', tile: { a: lead.a, b: lead.b }, trumpCall: 6 });
    // Every player sees the same public trick and trump call.
    for (const seat of [0, 1, 2, 3]) {
      const view = lastState(f, `s${seat}`);
      expect(view.currentTrick).toHaveLength(1);
      expect(view.trumpCall).toBe(6);
      expect(view.declarer).toBe(0);
    }
  });
});

describe('reconnect / resume', () => {
  it('holds the seat on disconnect and resumes on reconnect with the token', () => {
    const f = fourPlayers();
    startGame(f);
    const token = f.room.players[2]!.token;
    f.manager.disconnect('s2');
    expect(f.room.players[2]!.connected).toBe(false);
    // The hand is paused: it is still seat 2's bid turn (or play turn).
    const resumed = f.manager.reconnect(token, 's2b');
    expect(resumed).not.toBeNull();
    expect(resumed!.seat).toBe(2);
    expect(f.room.players[2]!.connected).toBe(true);
  });

  it('reconnect with a unknown token fails', () => {
    const f = fourPlayers();
    startGame(f);
    expect(f.manager.reconnect('nope', 's9')).toBeNull();
  });

  it('token join revokes the prior socket and its disconnect cannot offline the replacement', () => {
    const f = fourPlayers();
    f.manager.handle('s2', { type: 'ready', ready: true });
    const token = f.room.players[2]!.token;
    f.manager.join('P2 replacement', f.room.code, token, 's2b');

    f.manager.handle('s2', { type: 'ready', ready: false });
    expect(f.room.players[2]!.ready).toBe(true);
    expect(hasError(f, 's2', 'not in a room')).toBe(true);

    f.manager.disconnect('s2');
    expect(f.room.players[2]!.connected).toBe(true);
    expect(f.room.players[2]!.socketId).toBe('s2b');
    f.manager.handle('s2b', { type: 'ready', ready: false });
    expect(f.room.players[2]!.ready).toBe(false);
  });

  it('reconnect revokes the prior socket and its disconnect cannot offline the replacement', () => {
    const f = fourPlayers();
    f.manager.handle('s2', { type: 'ready', ready: true });
    const token = f.room.players[2]!.token;
    f.manager.reconnect(token, 's2b');

    f.manager.handle('s2', { type: 'ready', ready: false });
    expect(f.room.players[2]!.ready).toBe(true);
    expect(hasError(f, 's2', 'not in a room')).toBe(true);

    f.manager.disconnect('s2');
    expect(f.room.players[2]!.connected).toBe(true);
    expect(f.room.players[2]!.socketId).toBe('s2b');
    f.manager.handle('s2b', { type: 'ready', ready: false });
    expect(f.room.players[2]!.ready).toBe(false);
  });
});

describe('rematch', () => {
  it('does not start with a vacant seat', () => {
    const f = fourPlayers();
    f.manager.handle('s3', { type: 'exit' });
    f.room.phase = 'match-over';

    f.manager.handle('s0', { type: 'start' });

    expect(f.room.phase).toBe('match-over');
    expect(errors(f, 's0')).toContain('all four seats must be filled');
  });

  it('does not start with a disconnected player', () => {
    const f = fourPlayers();
    f.manager.disconnect('s2');
    f.room.phase = 'match-over';

    f.manager.handle('s0', { type: 'start' });

    expect(f.room.phase).toBe('match-over');
    expect(errors(f, 's0')).toContain('every player must be connected');
  });

  it('allows a connected replacement to start a rematch without a ready-up flow', () => {
    const f = fourPlayers();
    f.manager.handle('s3', { type: 'exit' });
    f.manager.join('Replacement', f.room.code, undefined, 's4');
    f.room.phase = 'match-over';

    f.manager.handle('s0', { type: 'start' });

    expect(f.room.players[3]?.name).toBe('Replacement');
    expect(f.room.players[3]?.ready).toBe(false);
    expect(f.room.phase).toBe('playing');
    expect(f.room.hand?.phase).toBe('bidding');
  });
});

describe('abandon hand', () => {
  it('host abandons: the deal passes and nothing is scored', () => {
    const f = fourPlayers();
    startGame(f);
    const handBefore = f.room.hand!;
    const dealerBefore = handBefore.dealer;
    const numberBefore = handBefore.handNumber;
    f.manager.handle('s0', { type: 'abandonHand' });
    const handAfter = f.room.hand!;
    expect(handAfter.handNumber).toBe(numberBefore + 1);
    expect(handAfter.dealer).toBe(((dealerBefore + 1) % 4) as Seat);
    expect(f.room.match!.marks).toEqual({ us: 0, them: 0 });
    expect(f.room.match!.history).toHaveLength(0);
  });

  it('only the host can abandon', () => {
    const f = fourPlayers();
    startGame(f);
    f.manager.handle('s1', { type: 'abandonHand' });
    expect(errors(f, 's1')).toContain('only the host can do that');
  });
});

describe('persistence', () => {
  it('saves the room and hand snapshot; a fresh manager resumes them', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const first = manager.join('A', undefined, undefined, 'a');
    const code = first.room.code;
    manager.join('B', code, undefined, 'b');
    manager.join('C', code, undefined, 'c');
    manager.join('D', code, undefined, 'd');
    for (const sid of ['a', 'b', 'c', 'd']) manager.handle(sid, { type: 'ready', ready: true });
    manager.handle('a', { type: 'start' });
    const handNumber = manager.getRoom(code)!.hand!.handNumber;

    const reopened = new RoomManager(db, fakeSender().sender);
    const room = reopened.getRoom(code);
    expect(room).not.toBeNull();
    expect(room!.hand!.handNumber).toBe(handNumber);
    expect(room!.players.map((p) => p?.name)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('records hand results in match history', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const first = manager.join('A', undefined, undefined, 'a');
    const code = first.room.code;
    manager.join('B', code, undefined, 'b');
    manager.join('C', code, undefined, 'c');
    manager.join('D', code, undefined, 'd');
    for (const sid of ['a', 'b', 'c', 'd']) manager.handle(sid, { type: 'ready', ready: true });
    manager.handle('a', { type: 'start' });
    // Throw the hand in: everyone passes.
    const hand = manager.getRoom(code)!.hand!;
    const sockets = 'abcd';
    let seat = hand.bidTurn;
    for (let i = 0; i < 4; i++) {
      manager.handle(sockets[seat]!, { type: 'pass' });
      seat = (seat + 1) % 4;
    }
    // After all pass the hand is thrown in and the next hand is auto-dealt.
    const room = manager.getRoom(code)!;
    expect(room.hand!.handNumber).toBe(2);
    expect(room.match!.history).toHaveLength(1);
    expect(room.match!.history[0]!.thrownIn).toBe(true);
  });
});

describe('protocol validation', () => {
  it('accepts well-formed messages', () => {
    expect(validateClientMessage({ type: 'pass' }).ok).toBe(true);
    expect(validateClientMessage({ type: 'bid', value: 35 }).ok).toBe(true);
    expect(validateClientMessage({ type: 'playTile', tile: { a: 6, b: 5 } }).ok).toBe(true);
    expect(validateClientMessage({ type: 'callTrump', suit: 'doubles' }).ok).toBe(true);
  });

  it('rejects malformed messages', () => {
    expect(validateClientMessage({ type: 'bid', value: 29 }).ok).toBe(false);
    expect(validateClientMessage({ type: 'bid', value: 211 }).ok).toBe(false);
    expect(validateClientMessage({ type: 'playTile', tile: { a: 7, b: 0 } }).ok).toBe(false);
    expect(validateClientMessage({ type: 'callTrump', suit: 'no-trump' }).ok).toBe(false);
    expect(validateClientMessage({ type: 'join' }).ok).toBe(false); // no name
    expect(validateClientMessage('nonsense').ok).toBe(false);
  });
});

describe('lobby expiry', () => {
  it('sweeps an abandoned lobby after the expiry window', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const first = manager.join('A', undefined, undefined, 'a');
    const code = first.room.code;
    manager.disconnect('a');
    // Not yet expired.
    expect(manager.sweep(Date.now() + 60_000)).toEqual([]);
    // Past the 30-minute window.
    expect(manager.sweep(Date.now() + 31 * 60_000)).toEqual([code]);
    expect(manager.getRoom(code)).toBeUndefined();
  });

  it('does not sweep a lobby with a connected player', () => {
    const db = memoryDb();
    const { sender } = fakeSender();
    const manager = new RoomManager(db, sender);
    const first = manager.join('A', undefined, undefined, 'a');
    expect(manager.sweep(Date.now() + 60 * 60_000)).toEqual([]);
    expect(manager.getRoom(first.room.code)).not.toBeUndefined();
  });
});
