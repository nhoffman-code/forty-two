/** Smoke test: join a room over socket.io, ready up, start, bid, play a tile. */
import { io } from 'socket.io-client';

const URL = 'http://localhost:3001';

function connect(name, roomCode) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ['websocket'] });
    const states = [];
    let joined = null;
    socket.on('message', (msg) => {
      if (msg.type === 'joined') joined = msg;
      if (msg.type === 'state') states.push(msg.view);
      if (msg.type === 'error') console.log(`  [${name}] error:`, msg.message);
    });
    socket.on('connect', () => {
      socket.emit('message', { type: 'join', name, ...(roomCode ? { roomCode } : {}) });
      const timer = setInterval(() => {
        if (joined) {
          clearInterval(timer);
          resolve({ socket, joined, states });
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

const send = (p, msg) => p.socket.emit('message', msg);
const lastState = (p) => p.states[p.states.length - 1];

const p0 = await connect('Ann');
const code = p0.joined.roomCode;
console.log('room code:', code, 'host seat:', p0.joined.seat);
const players = [p0];
for (const name of ['Bob', 'Cid', 'Dee']) {
  const p = await connect(name, code);
  if (p.joined.roomCode !== code) throw new Error('wrong room');
  players.push(p);
}
console.log(
  'four players seated:',
  players.map((p) => `${p.joined.seat}:${p.joined.name ?? ''}`).join(' '),
);

for (const p of players) send(p, { type: 'ready', ready: true });
await new Promise((r) => setTimeout(r, 200));
send(players[0], { type: 'start' });
await new Promise((r) => setTimeout(r, 250));

const view0 = lastState(players[0]);
if (view0.phase !== 'bidding' || view0.handsCounts.join(',') !== '7,7,7,7') {
  throw new Error(
    'game did not start: ' + JSON.stringify({ phase: view0.phase, hands: view0.handsCounts }),
  );
}
console.log('phase:', view0.phase, 'dealer:', view0.dealer, 'bidTurn:', view0.bidTurn);
console.log('hand counts:', view0.handsCounts.join(','), 'yourHand:', view0.yourHand.length);

// Run the bidding round: first bidder bids 33, others pass.
const first = view0.bidTurn;
send(players[first], { type: 'bid', value: 33 });
await new Promise((r) => setTimeout(r, 100));
for (let i = 1; i < 4; i++) {
  const seat = (first + i) % 4;
  send(players[seat], { type: 'pass' });
  await new Promise((r) => setTimeout(r, 80));
}
await new Promise((r) => setTimeout(r, 150));
const view1 = lastState(players[0]);
console.log(
  'after bidding — declarer:',
  view1.declarer,
  'contract:',
  JSON.stringify(view1.contract),
  'phase:',
  view1.phase,
);

// Declarer leads with a trump call.
const declarer = view1.declarer;
const tile = lastState(players[declarer]).yourHand[0];
send(players[declarer], { type: 'playTile', tile: { a: tile.a, b: tile.b }, trumpCall: 6 });
await new Promise((r) => setTimeout(r, 150));
const view2 = lastState(players[0]);
console.log(
  'after lead — trumpCall:',
  view2.trumpCall,
  'currentTrick:',
  view2.currentTrick.length,
  'turn:',
  view2.turn,
);

console.log('SMOKE OK');
process.exit(0);
