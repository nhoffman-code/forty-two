/**
 * SQLite persistence (§ persistence): rooms, hand snapshots for resume, and
 * match history. The room row holds the full room state as JSON so a server
 * restart resumes every game exactly where it left off.
 */
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { GameState, HandResult, MatchState, MatchSettings, Seat, Suit } from '@forty-two/core';

export interface StoredPlayer {
  seat: Seat;
  name: string;
  token: string;
  connected: boolean;
  ready: boolean;
  socketId: string | null;
}

export interface StoredRoom {
  code: string;
  hostSeat: Seat;
  players: (StoredPlayer | null)[];
  settings: MatchSettings;
  match: MatchState | null;
  hand: GameState | null;
  phase: 'lobby' | 'playing' | 'match-over';
  pendingTrumpCall: Suit | null;
  createdAt: number;
  updatedAt: number;
  lastActivityAt: number;
}

export interface Db {
  saveRoom(room: StoredRoom): void;
  loadRoom(code: string): StoredRoom | null;
  allRooms(): StoredRoom[];
  deleteRoom(code: string): void;
  saveHandSnapshot(roomCode: string, handNumber: number, hand: GameState): void;
  saveHandResult(roomCode: string, result: HandResult): void;
  loadMatchHistory(roomCode: string): HandResult[];
  close(): void;
}

export function openDb(path: string): Db {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hand_snapshots (
      room_code TEXT NOT NULL,
      hand_number INTEGER NOT NULL,
      state TEXT NOT NULL,
      PRIMARY KEY (room_code, hand_number)
    );
    CREATE TABLE IF NOT EXISTS match_history (
      room_code TEXT NOT NULL,
      hand_number INTEGER NOT NULL,
      result TEXT NOT NULL,
      PRIMARY KEY (room_code, hand_number)
    );
  `);

  const insertRoom = db.prepare(
    'INSERT INTO rooms (code, state, created_at, updated_at) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT(code) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at',
  );
  const selectRoom = db.prepare('SELECT state FROM rooms WHERE code = ?');
  const selectAll = db.prepare('SELECT state FROM rooms ORDER BY created_at');
  const deleteRoom = db.prepare('DELETE FROM rooms WHERE code = ?');
  const deleteSnapshots = db.prepare('DELETE FROM hand_snapshots WHERE room_code = ?');
  const insertSnapshot = db.prepare(
    'INSERT INTO hand_snapshots (room_code, hand_number, state) VALUES (?, ?, ?) ' +
      'ON CONFLICT(room_code, hand_number) DO UPDATE SET state = excluded.state',
  );
  const insertResult = db.prepare(
    'INSERT INTO match_history (room_code, hand_number, result) VALUES (?, ?, ?) ' +
      'ON CONFLICT(room_code, hand_number) DO UPDATE SET result = excluded.result',
  );
  const selectResults = db.prepare(
    'SELECT result FROM match_history WHERE room_code = ? ORDER BY hand_number',
  );
  const deleteResults = db.prepare('DELETE FROM match_history WHERE room_code = ?');

  return {
    saveRoom(room) {
      insertRoom.run(room.code, JSON.stringify(room), room.createdAt, room.updatedAt);
    },
    loadRoom(code) {
      const row = selectRoom.get(code) as { state: string } | undefined;
      return row ? (JSON.parse(row.state) as StoredRoom) : null;
    },
    allRooms() {
      const rows = selectAll.all() as { state: string }[];
      return rows.map((row) => JSON.parse(row.state) as StoredRoom);
    },
    deleteRoom(code) {
      deleteRoom.run(code);
      deleteSnapshots.run(code);
      deleteResults.run(code);
    },
    saveHandSnapshot(roomCode, handNumber, hand) {
      insertSnapshot.run(roomCode, handNumber, JSON.stringify(hand));
    },
    saveHandResult(roomCode, result) {
      insertResult.run(roomCode, result.handNumber, JSON.stringify(result));
    },
    loadMatchHistory(roomCode) {
      const rows = selectResults.all(roomCode) as { result: string }[];
      return rows.map((row) => JSON.parse(row.result) as HandResult);
    },
    close() {
      db.close();
    },
  };
}
