/**
 * Room lifecycle and server-authoritative actions (§ lobby, auth, protocol,
 * server-authoritative, reconnect/resume, persistence, hardening).
 *
 * Every action is validated through `core/`; illegal actions are rejected
 * with an error and leave the state untouched. After every mutation the room
 * is persisted and each connected client receives a filtered view.
 */
import { randomUUID } from 'node:crypto';
import type {
  CompletedTrick,
  GameState,
  MatchState,
  MatchSettings,
  PlayerView,
  Seat,
  Suit,
} from '@forty-two/core';
import {
  applyBid,
  applyHandResult,
  applyNelloDoublesChoice,
  applyPlay,
  createMatch,
  firstDealerDraw,
  handResult,
  nextDealer,
  projectView,
  startHand,
  IllegalMoveError,
  type Rng,
} from '@forty-two/core';
import type { ClientMessage, ServerMessage } from './protocol.js';
import type { Db, StoredRoom } from './db.js';

export interface RoomPlayer {
  seat: Seat;
  name: string;
  token: string;
  connected: boolean;
  ready: boolean;
  socketId: string | null;
}

export interface Room {
  code: string;
  hostSeat: Seat;
  players: (RoomPlayer | null)[];
  settings: MatchSettings;
  match: MatchState | null;
  hand: GameState | null;
  phase: 'lobby' | 'playing' | 'match-over';
  pendingTrumpCall: Suit | null;
  createdAt: number;
  updatedAt: number;
  lastActivityAt: number;
}

/** Sends a message to one socket. Implemented by the socket layer. */
export interface RoomSender {
  sendToSocket(socketId: string, message: ServerMessage): void;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const CODE_LENGTH = 5;
const LOBBY_EXPIRY_MS = 30 * 60 * 1000;
const INACTIVE_ROOM_EXPIRY_MS = 24 * 60 * 60 * 1000;

export interface JoinResult {
  room: Room;
  seat: Seat;
  token: string;
  resumed: boolean;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private sockets = new Map<string, { roomCode: string; seat: Seat }>();
  private readonly db: Db;
  private readonly rng: Rng;
  private readonly sender: RoomSender;

  constructor(db: Db, sender: RoomSender, rng: Rng = Math.random) {
    this.db = db;
    this.sender = sender;
    this.rng = rng;
    for (const stored of db.allRooms()) {
      const room = stored as Room;
      room.lastActivityAt = room.lastActivityAt ?? room.updatedAt;
      for (const player of room.players) {
        if (player !== null) {
          player.connected = false;
          player.socketId = null;
        }
      }
      this.rooms.set(room.code, room);
      this.persist(room);
    }
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  roomCount(): number {
    return this.rooms.size;
  }

  private makeCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('room code collision');
  }

  private newRoom(hostName: string): Room {
    const now = Date.now();
    const token = randomUUID();
    const host: RoomPlayer = {
      seat: 0,
      name: hostName,
      token,
      connected: true,
      ready: false,
      socketId: null,
    };
    const room: Room = {
      code: this.makeCode(),
      hostSeat: 0,
      players: [host, null, null, null],
      settings: { allPassMode: 'thrown-in' },
      match: null,
      hand: null,
      phase: 'lobby',
      pendingTrumpCall: null,
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    };
    this.rooms.set(room.code, room);
    return room;
  }

  private findPlayerByToken(token: string): { room: Room; seat: Seat } | null {
    for (const room of this.rooms.values()) {
      for (const player of room.players) {
        if (player !== null && player.token === token) {
          return { room, seat: player.seat };
        }
      }
    }
    return null;
  }

  /** Join a new room or an existing one; resume a seat when the token matches. */
  join(
    name: string,
    roomCode: string | undefined,
    token: string | undefined,
    socketId: string,
  ): JoinResult {
    let room: Room;
    let seat: Seat;
    let playerToken: string;
    let resumed = false;
    let resumedReady = false;

    if (roomCode !== undefined) {
      const found = this.rooms.get(roomCode);
      if (!found) throw new IllegalMoveError(`room ${roomCode} not found`);
      room = found;
      if (token !== undefined) {
        const existing = room.players.find((p) => p !== null && p.token === token);
        if (existing) {
          seat = existing.seat;
          playerToken = existing.token;
          resumed = true;
          resumedReady = existing.ready;
        } else {
          throw new IllegalMoveError('session is not in this room');
        }
      } else {
        const free = this.emptySeat(room);
        if (free === null) throw new IllegalMoveError('room is full');
        seat = free;
        playerToken = randomUUID();
      }
    } else {
      room = this.newRoom(name);
      seat = 0;
      const host = room.players[0];
      if (host == null) throw new IllegalMoveError('new room has no host');
      playerToken = host.token;
    }

    const previousSocketId = room.players[seat]?.socketId;
    if (previousSocketId != null && previousSocketId !== socketId) {
      this.sockets.delete(previousSocketId);
    }
    const player: RoomPlayer = {
      seat,
      name,
      token: playerToken,
      connected: true,
      ready: resumed ? resumedReady : false,
      socketId,
    };
    room.players[seat] = player;
    this.sockets.set(socketId, { roomCode: room.code, seat });
    this.touch(room);
    this.persist(room);
    // Broadcast so the other players see the seat fill (lobby) or the seat
    // come back online (resume after a disconnect).
    this.broadcast(room);
    return { room, seat, token: playerToken, resumed };
  }

  private emptySeat(room: Room): Seat | null {
    for (let seat = 0; seat < 4; seat++) {
      if (room.players[seat] === null) return seat as Seat;
    }
    return null;
  }

  private touch(room: Room): void {
    room.updatedAt = Date.now();
    room.lastActivityAt = Date.now();
  }

  private persist(room: Room): void {
    this.db.saveRoom(room as StoredRoom);
    if (room.hand !== null) {
      this.db.saveHandSnapshot(room.code, room.hand.handNumber, room.hand);
    }
  }

  private meta(room: Room) {
    return {
      names: room.players.map((p) => p?.name ?? ''),
      connected: room.players.map((p) => p?.connected ?? false),
      ready: room.players.map((p) => p?.ready ?? false),
      hostSeat: room.hostSeat,
      allPassMode: room.settings.allPassMode,
    };
  }

  /** Build the filtered view for one seat (public info + own hand only). */
  viewForSeat(room: Room, seat: Seat): PlayerView {
    return projectView(room.hand, room.match, seat, this.meta(room));
  }

  /** Send the filtered state to every connected player. */
  broadcast(room: Room): void {
    for (const player of room.players) {
      if (player !== null && player.connected && player.socketId !== null) {
        this.sender.sendToSocket(player.socketId, {
          type: 'state',
          view: this.viewForSeat(room, player.seat),
        });
      }
    }
  }

  private emitRoom(room: Room, message: ServerMessage): void {
    for (const player of room.players) {
      if (player !== null && player.connected && player.socketId !== null) {
        this.sender.sendToSocket(player.socketId, message);
      }
    }
  }

  private error(socketId: string, message: string, code?: string): void {
    this.sender.sendToSocket(socketId, {
      type: 'error',
      message,
      ...(code !== undefined ? { code } : {}),
    });
  }

  locate(socketId: string): { room: Room; seat: Seat } | null {
    const loc = this.sockets.get(socketId);
    if (!loc) return null;
    const room = this.rooms.get(loc.roomCode);
    if (!room) return null;
    return { room, seat: loc.seat };
  }

  /** Dispatch a validated client message. */
  handle(socketId: string, msg: ClientMessage): void {
    if (msg.type === 'join' || msg.type === 'reconnect') {
      // Handled by the socket layer (needs the join result).
      return;
    }
    const loc = this.locate(socketId);
    if (loc === null) {
      this.error(socketId, 'not in a room');
      return;
    }
    try {
      switch (msg.type) {
        case 'ready':
          this.onReady(loc, socketId, msg.ready);
          break;
        case 'setSettings':
          this.onSetSettings(loc, socketId, msg.allPassMode);
          break;
        case 'start':
          this.onStart(loc, socketId);
          break;
        case 'kick':
          this.onKick(loc, socketId, msg.seat);
          break;
        case 'swapSeat':
          this.onSwapSeat(loc, socketId, msg.seat);
          break;
        case 'bid':
          this.onBid(loc, socketId, msg.value, msg.nello ?? false);
          break;
        case 'pass':
          this.onPass(loc, socketId);
          break;
        case 'callTrump':
          this.onCallTrump(loc, socketId, msg.suit);
          break;
        case 'playTile':
          this.onPlayTile(loc, socketId, msg.tile, msg.trumpCall);
          break;
        case 'nelloDoublesChoice':
          this.onNelloDoubles(loc, socketId, msg.mode);
          break;
        case 'leave':
          this.onLeave(loc, socketId);
          break;
        case 'exit':
          this.onExit(loc, socketId);
          break;
        case 'abandonHand':
          this.onAbandonHand(loc, socketId);
          break;
      }
    } catch (err) {
      if (err instanceof IllegalMoveError) {
        this.error(socketId, err.message);
      } else {
        throw err;
      }
    }
  }

  private requireHost(loc: { room: Room; seat: Seat }, socketId: string): void {
    if (loc.seat !== loc.room.hostSeat) this.error(socketId, 'only the host can do that');
  }

  private onReady(loc: { room: Room; seat: Seat }, socketId: string, ready: boolean): void {
    const { room } = loc;
    const player = room.players[loc.seat];
    if (player == null) return;
    player.ready = ready;
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  private onSetSettings(
    loc: { room: Room; seat: Seat },
    socketId: string,
    allPassMode: 'thrown-in' | 'left-on',
  ): void {
    this.requireHost(loc, socketId);
    if (loc.seat !== loc.room.hostSeat) return;
    if (loc.room.phase !== 'lobby') {
      this.error(socketId, 'settings can only change in the lobby');
      return;
    }
    loc.room.settings.allPassMode = allPassMode;
    this.touch(loc.room);
    this.persist(loc.room);
    this.broadcast(loc.room);
  }

  private onStart(loc: { room: Room; seat: Seat }, socketId: string): void {
    this.requireHost(loc, socketId);
    if (loc.seat !== loc.room.hostSeat) return;
    const { room } = loc;
    if (room.phase === 'playing') {
      this.error(socketId, 'a game is already running');
      return;
    }
    if (room.phase === 'lobby') {
      const filled = room.players.every((p) => p !== null);
      // The host is implicitly ready — they start the game.
      const ready = room.players.every(
        (p, seat) => p !== null && p.connected && (seat === room.hostSeat || p.ready),
      );
      if (!filled) {
        this.error(socketId, 'all four seats must be filled');
        return;
      }
      if (!ready) {
        this.error(socketId, 'every player must be ready and connected');
        return;
      }
      const dealer = firstDealerDraw(this.rng).dealer;
      room.match = createMatch(room.settings, dealer);
      room.hand = startHand(room.match, this.rng);
      room.phase = 'playing';
    } else {
      // Match-over has no ready-up flow, but all four players must be present
      // and connected so the rematch cannot start in a stalled state.
      const filled = room.players.every((player) => player !== null);
      if (!filled) {
        this.error(socketId, 'all four seats must be filled');
        return;
      }
      const connected = room.players.every((player) => player !== null && player.connected);
      if (!connected) {
        this.error(socketId, 'every player must be connected');
        return;
      }
      // match-over → rematch: reset the match, keep seats and settings.
      room.match = createMatch(room.settings, firstDealerDraw(this.rng).dealer);
      room.hand = startHand(room.match, this.rng);
      room.phase = 'playing';
    }
    room.pendingTrumpCall = null;
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  private onKick(loc: { room: Room; seat: Seat }, socketId: string, seat: number): void {
    this.requireHost(loc, socketId);
    if (loc.seat !== loc.room.hostSeat) return;
    const { room } = loc;
    if (room.phase !== 'lobby') {
      this.error(socketId, 'players can only be kicked in the lobby');
      return;
    }
    const target = room.players[seat];
    if (target === null || target === undefined) {
      this.error(socketId, 'that seat is empty');
      return;
    }
    if (target.socketId !== null) {
      this.sockets.delete(target.socketId);
      this.sender.sendToSocket(target.socketId, { type: 'error', message: 'kicked by the host' });
    }
    room.players[seat] = null;
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  private onSwapSeat(loc: { room: Room; seat: Seat }, socketId: string, seat: number): void {
    this.requireHost(loc, socketId);
    if (loc.seat !== loc.room.hostSeat) return;
    const { room } = loc;
    if (room.phase !== 'lobby') {
      this.error(socketId, 'seats can only be swapped in the lobby');
      return;
    }
    const host = room.players[room.hostSeat];
    const other = room.players[seat];
    if (host == null || other == null) {
      this.error(socketId, 'that seat is empty');
      return;
    }
    const hostSeat = host.seat;
    // Swap the seats while keeping host identity on the host player.
    room.players[seat] = { ...host, seat: seat as Seat };
    room.players[hostSeat] = { ...other, seat: hostSeat, ready: other.ready };
    room.hostSeat = seat as Seat;
    const swappedHost = room.players[room.hostSeat];
    if (swappedHost !== null && swappedHost !== undefined) {
      room.players[room.hostSeat] = { ...swappedHost, ready: false };
    }
    const hostLoc = this.sockets.get(host.socketId ?? '');
    const otherLoc = this.sockets.get(other.socketId ?? '');
    if (hostLoc) hostLoc.seat = seat as Seat;
    if (otherLoc) otherLoc.seat = hostSeat;
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  private onBid(
    loc: { room: Room; seat: Seat },
    socketId: string,
    value: number,
    nello: boolean,
  ): void {
    const { room } = loc;
    const hand = room.hand;
    if (hand === null || hand.phase !== 'bidding') {
      this.error(socketId, 'bidding is not open');
      return;
    }
    if (loc.seat !== hand.bidTurn) {
      this.error(socketId, 'not your bid turn');
      return;
    }
    const before = hand.phase;
    applyBid(hand, loc.seat, { kind: 'bid', value, nello });
    this.afterHandAction(room, socketId, before);
  }

  private onPass(loc: { room: Room; seat: Seat }, socketId: string): void {
    const { room } = loc;
    const hand = room.hand;
    if (hand === null || hand.phase !== 'bidding') {
      this.error(socketId, 'bidding is not open');
      return;
    }
    if (loc.seat !== hand.bidTurn) {
      this.error(socketId, 'not your bid turn');
      return;
    }
    const before = hand.phase;
    applyBid(hand, loc.seat, { kind: 'pass' });
    this.afterHandAction(room, socketId, before);
  }

  private onCallTrump(loc: { room: Room; seat: Seat }, socketId: string, suit: Suit): void {
    const { room } = loc;
    const hand = room.hand;
    if (hand === null || hand.phase !== 'playing') {
      this.error(socketId, 'the hand is not being played');
      return;
    }
    const contract = hand.contract;
    if (
      contract === null ||
      contract.nello ||
      hand.trumpCall !== null ||
      hand.currentTrick.length > 0 ||
      loc.seat !== contract.declarer
    ) {
      this.error(socketId, 'you can only call trumps on your first lead');
      return;
    }
    room.pendingTrumpCall = suit;
    this.touch(room);
    this.persist(room);
  }

  private onPlayTile(
    loc: { room: Room; seat: Seat },
    socketId: string,
    tile: { a: number; b: number },
    trumpCall: Suit | undefined,
  ): void {
    const { room } = loc;
    const hand = room.hand;
    if (hand === null || hand.phase !== 'playing') {
      this.error(socketId, 'the hand is not being played');
      return;
    }
    const before = hand.phase;
    const beforeTricks = hand.completedTricks.length;
    const call = trumpCall ?? room.pendingTrumpCall ?? undefined;
    applyPlay(hand, loc.seat, { a: tile.a, b: tile.b }, call);
    room.pendingTrumpCall = null;
    this.afterHandAction(room, socketId, before, beforeTricks);
  }

  private onNelloDoubles(
    loc: { room: Room; seat: Seat },
    socketId: string,
    mode: 'high' | 'own',
  ): void {
    const { room } = loc;
    const hand = room.hand;
    if (hand === null || hand.phase !== 'nello-doubles') {
      this.error(socketId, 'no Nello doubles choice pending');
      return;
    }
    if (loc.seat !== hand.declarer) {
      this.error(socketId, 'only the declarer chooses the doubles mode');
      return;
    }
    const before = hand.phase;
    applyNelloDoublesChoice(hand, loc.seat, mode);
    this.afterHandAction(room, socketId, before);
  }

  private onLeave(loc: { room: Room; seat: Seat }, socketId: string): void {
    this.disconnect(socketId);
  }

  private onExit(loc: { room: Room; seat: Seat }, socketId: string): void {
    const { room, seat } = loc;
    this.sockets.delete(socketId);
    room.players[seat] = null;

    if (room.players.every((player) => player === null)) {
      this.rooms.delete(room.code);
      this.db.deleteRoom(room.code);
      return;
    }

    if (room.hostSeat === seat) {
      const connectedHost = room.players.findIndex((player) => player !== null && player.connected);
      const nextHost =
        connectedHost >= 0 ? connectedHost : room.players.findIndex((player) => player !== null);
      room.hostSeat = nextHost as Seat;
    }
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  private onAbandonHand(loc: { room: Room; seat: Seat }, socketId: string): void {
    this.requireHost(loc, socketId);
    if (loc.seat !== loc.room.hostSeat) return;
    const { room } = loc;
    if (room.phase !== 'playing' || room.hand === null || room.match === null) {
      this.error(socketId, 'no hand to abandon');
      return;
    }
    // The deal passes, no score (§ reconnect/resume).
    room.match.dealer = nextDealer(room.match.dealer);
    room.match.handNumber += 1;
    room.hand = startHand(room.match, this.rng);
    room.pendingTrumpCall = null;
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
  }

  /**
   * Shared post-action handling: emit trick/hand/match events, auto-deal the
   * next hand, then persist and broadcast.
   */
  private afterHandAction(
    room: Room,
    socketId: string,
    beforePhase: GameState['phase'],
    beforeTricks = -1,
  ): void {
    const hand = room.hand;
    if (hand === null) return;
    const events: ServerMessage[] = [];
    if (beforeTricks >= 0 && hand.completedTricks.length > beforeTricks) {
      const trick = hand.completedTricks[hand.completedTricks.length - 1] as CompletedTrick;
      events.push({ type: 'trickComplete', trick });
    }
    if (hand.phase === 'hand-over' && beforePhase !== 'hand-over') {
      const result = handResult(hand);
      events.push({ type: 'handComplete', result });
      this.db.saveHandResult(room.code, result);
      if (room.match !== null) {
        // applyHandResult records history, advances the dealer, and awards
        // marks (thrown-in hands score nothing but still pass the deal).
        applyHandResult(room.match, result);
        if (room.match.winner !== null) {
          room.phase = 'match-over';
          events.push({
            type: 'matchComplete',
            winner: room.match.winner,
            marks: { ...room.match.marks },
          });
        }
      }
      if (room.phase === 'playing' && room.match !== null) {
        // Auto-deal the next hand so play never stalls.
        room.hand = startHand(room.match, this.rng);
        room.pendingTrumpCall = null;
      }
    }
    this.touch(room);
    this.persist(room);
    for (const event of events) this.emitRoom(room, event);
    this.broadcast(room);
  }

  /** Mark a socket disconnected; the seat is held and the hand pauses. */
  disconnect(socketId: string): void {
    const loc = this.sockets.get(socketId);
    this.sockets.delete(socketId);
    if (!loc) return;
    const room = this.rooms.get(loc.roomCode);
    if (!room) return;
    const player = room.players[loc.seat];
    if (player != null && player.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
      this.touch(room);
      this.persist(room);
      this.broadcast(room);
    }
  }

  /** Reconnect a token to its held seat. */
  reconnect(token: string, socketId: string): JoinResult | null {
    const found = this.findPlayerByToken(token);
    if (!found) return null;
    const { room, seat } = found;
    const player = room.players[seat];
    if (player == null) return null;
    if (player.socketId !== null && player.socketId !== socketId) {
      this.sockets.delete(player.socketId);
    }
    player.connected = true;
    player.socketId = socketId;
    this.sockets.set(socketId, { roomCode: room.code, seat });
    this.touch(room);
    this.persist(room);
    this.broadcast(room);
    return { room, seat, token: player.token, resumed: true };
  }

  /** Expire abandoned lobbies and inactive rooms (§ hardening). */
  sweep(now = Date.now()): string[] {
    const expired: string[] = [];
    for (const room of this.rooms.values()) {
      const allDown = room.players.every((p) => p === null || !p.connected);
      const threshold = room.phase === 'lobby' ? LOBBY_EXPIRY_MS : INACTIVE_ROOM_EXPIRY_MS;
      if (allDown && now - room.lastActivityAt > threshold) {
        expired.push(room.code);
      }
    }
    for (const code of expired) {
      this.rooms.delete(code);
      this.db.deleteRoom(code);
    }
    return expired;
  }
}
