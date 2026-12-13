const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const Game = require('./public/game.js');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const TICK_MS = 120;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
               '.css': 'text/css; charset=utf-8' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  const file = path.normalize(path.join(PUBLIC, url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const rooms = new Map(); // код комнаты -> комната

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(room) {
  const msg = { type: 'state', status: room.status, countdown: room.countdown, game: room.game };
  room.players.forEach(p => send(p, msg));
}

function stopTimers(room) {
  clearInterval(room.tickTimer);
  clearInterval(room.countTimer);
  room.tickTimer = room.countTimer = null;
}

function startRound(room) {
  stopTimers(room);
  room.game = Game.createGame();
  room.rematch = [false, false];
  room.status = 'countdown';
  room.countdown = 3;
  broadcast(room);
  room.countTimer = setInterval(() => {
    room.countdown--;
    if (room.countdown > 0) return broadcast(room);
    clearInterval(room.countTimer);
    room.status = 'playing';
    broadcast(room);
    room.tickTimer = setInterval(() => {
      Game.step(room.game);
      if (room.game.over) { room.status = 'over'; stopTimers(room); }
      broadcast(room);
    }, TICK_MS);
  }, 1000);
}

wss.on('connection', ws => {
  ws.room = null;
  ws.player = null;

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'join' && !ws.room) {
      const code = String(msg.room || '').trim().slice(0, 20).toLowerCase() || 'default';
      let room = rooms.get(code);
      if (!room) {
        room = { code, players: [null, null], game: Game.createGame(), status: 'waiting',
                 countdown: 0, rematch: [false, false], tickTimer: null, countTimer: null };
        rooms.set(code, room);
      }
      const slot = room.players.indexOf(null);
      if (slot === -1) return send(ws, { type: 'error', message: 'Комната занята (уже играют двое).' });
      room.players[slot] = ws;
      ws.room = room;
      ws.player = slot;
      send(ws, { type: 'joined', player: slot, room: code });
      if (room.players[0] && room.players[1]) startRound(room);
      else broadcast(room);
    }

    if (!ws.room) return;
    const room = ws.room;

    if (msg.type === 'dir' && room.status !== 'over') {
      Game.setDir(room.game, ws.player, msg.dir);
    }
    if (msg.type === 'rematch' && room.status === 'over') {
      room.rematch[ws.player] = true;
      room.players.forEach(p => send(p, { type: 'rematch', ready: room.rematch }));
      if (room.rematch[0] && room.rematch[1]) startRound(room);
    }
  });

  ws.on('close', () => {
    const room = ws.room;
    if (!room) return;
    room.players[ws.player] = null;
    stopTimers(room);
    const other = room.players.find(p => p);
    if (!other) { rooms.delete(room.code); return; }
    room.status = 'waiting';
    room.game = Game.createGame();
    send(other, { type: 'opponent_left' });
    broadcast(room);
  });
});

server.listen(PORT, () => console.log(`Змейка запущена: http://localhost:${PORT}`));