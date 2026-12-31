/**
 * Server entry point: Express + socket.io on one port, health check,
 * per-socket and per-IP rate limiting, and the join/reconnect handshake.
 */
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { openDb, type Db } from './db.js';
import { RoomManager, type RoomSender } from './rooms.js';
import { validateClientMessage, type ServerMessage } from './protocol.js';
import { clientIpFromRequest, IpLimiter, TokenBucket } from './rate-limit.js';
import { createDevModeRouter } from './dev-mode.js';

const PORT = Number(process.env.PORT ?? 3001);
const DB_PATH = process.env.DB_PATH ?? 'data/rooms.sqlite';
const ORIGIN = process.env.ORIGIN ?? '';
// Per-IP join budget. E2E drives many joins from localhost, so it raises this.
const IP_JOIN_LIMIT = Number(process.env.IP_JOIN_LIMIT ?? 10);

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = express();
app.use(cors(ORIGIN.length > 0 ? { origin: ORIGIN.split(',') } : {}));
app.use(express.json({ limit: '1kb' }));
app.use('/api/dev-mode', createDevModeRouter());
app.get('/healthz', (_req, res) => {
  res.json({ ok: true, uptime: process.uptime(), rooms: manager.roomCount() });
});

// Serve the built client when present (single origin for prod and E2E).
const serverDir = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(serverDir, '../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: ORIGIN.length > 0 ? { origin: ORIGIN.split(',') } : {},
});

const db: Db = openDb(DB_PATH);
const sender: RoomSender = {
  sendToSocket(socketId, message) {
    io.to(socketId).emit('message', message);
  },
};
const manager = new RoomManager(db, sender);
const ipLimiter = new IpLimiter(IP_JOIN_LIMIT);

io.on('connection', (socket) => {
  const bucket = new TokenBucket(30, 10);

  const send = (message: ServerMessage) => socket.emit('message', message);

  socket.on('message', (raw: unknown) => {
    const parsed = validateClientMessage(raw);
    if (!parsed.ok) {
      send({ type: 'error', message: parsed.error });
      return;
    }
    const msg = parsed.message;

    if (msg.type === 'join' || msg.type === 'reconnect') {
      const ip = clientIpFromRequest(
        socket.handshake.address,
        socket.handshake.headers['x-forwarded-for'],
      );
      if (!ipLimiter.allow(ip)) {
        send({ type: 'error', message: 'too many join attempts' });
        return;
      }
      try {
        if (msg.type === 'join') {
          const result = manager.join(msg.name, msg.roomCode, msg.token, socket.id);
          send({
            type: 'joined',
            seat: result.seat,
            roomCode: result.room.code,
            token: result.token,
          });
          send({ type: 'state', view: manager.viewForSeat(result.room, result.seat) });
        } else {
          const result = manager.reconnect(msg.token, socket.id);
          if (result === null) {
            send({
              type: 'error',
              message: 'session not found — join a new game',
              code: 'no_session',
            });
            return;
          }
          send({
            type: 'joined',
            seat: result.seat,
            roomCode: result.room.code,
            token: result.token,
          });
          send({ type: 'state', view: manager.viewForSeat(result.room, result.seat) });
        }
      } catch (err) {
        send({ type: 'error', message: err instanceof Error ? err.message : 'join failed' });
      }
      return;
    }

    if (!bucket.take()) {
      send({ type: 'error', message: 'slow down' });
      return;
    }
    manager.handle(socket.id, msg);
  });

  socket.on('disconnect', () => {
    manager.disconnect(socket.id);
  });
});

// Lobby expiry sweep every five minutes.
setInterval(() => manager.sweep(), 5 * 60 * 1000).unref();

server.listen(PORT, () => {
  console.log(`[forty-two] listening on http://localhost:${PORT}`);
});

export { app, server, io, manager, db, ipLimiter };
