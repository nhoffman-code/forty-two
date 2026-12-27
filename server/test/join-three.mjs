/** Join room RHEZB as three more players and ready them up. */
import { io } from 'socket.io-client';

const URL = 'http://localhost:3001';
const CODE = process.argv[2] ?? 'RHEZB';

function connect(name) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ['websocket'] });
    let joined = null;
    socket.on('message', (msg) => {
      if (msg.type === 'joined') joined = msg;
      if (msg.type === 'error') console.log(`  [${name}] error:`, msg.message);
    });
    socket.on('connect', () => {
      socket.emit('message', { type: 'join', name, roomCode: CODE });
      const timer = setInterval(() => {
        if (joined) {
          clearInterval(timer);
          resolve({ socket, joined });
        }
      }, 20);
      setTimeout(() => {
        clearInterval(timer);
        reject(new Error(`${name}: no joined`));
      }, 3000);
    });
    socket.on('connect_error', reject);
  });
}

const players = [];
for (const name of ['Bob', 'Cid', 'Dee']) {
  const p = await connect(name);
  players.push(p);
}
console.log('joined seats:', players.map((p) => p.joined.seat).join(','));
for (const p of players) p.socket.emit('message', { type: 'ready', ready: true });
await new Promise((r) => setTimeout(r, 300));
console.log('ready sent — holding connections open');
// Keep the sockets open (open connections hold the event loop) so the room
// stays populated while the browser host clicks start.
