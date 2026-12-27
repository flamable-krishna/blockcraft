// BLOCKCRAFT - Production server (static frontend + WebSocket multiplayer on one origin)
// Run with: node server/production.js
// Env: PORT (default 8081), HOST (default 0.0.0.0), MAX_PLAYERS (default 20)

import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT || 8081);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS || 20);
const WORLD_SIZE = 64;
const WORLD_HEIGHT = 64;
const MAX_BLOCK_ID = 23;
const SAVE_DIR = join(ROOT, 'server', 'worlds');

if (!existsSync(SAVE_DIR)) mkdirSync(SAVE_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

const rooms = new Map();

function getRoom(name, seed, mode) {
  const key = String(name || 'Main World').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 24) || 'Main World';
  let room = rooms.get(key);
  if (!room) {
    room = { name: key, players: new Map(), edits: new Map(), seed: seed || key, mode: mode || 'survival' };
    const file = join(SAVE_DIR, key + '.json');
    if (existsSync(file)) {
      try {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        if (data.seed) room.seed = data.seed;
        room.edits = new Map(Object.entries(data.edits || {}));
      } catch (e) { console.warn('Could not load', file, e.message); }
    }
    rooms.set(key, room);
  }
  return room;
}

function persistRoom(room) {
  try {
    writeFileSync(join(SAVE_DIR, room.name + '.json'), JSON.stringify({
      seed: room.seed, mode: room.mode, edits: Object.fromEntries(room.edits)
    }));
  } catch (e) { console.warn('Could not save room', e.message); }
}

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function broadcast(room, obj, exceptId = null) {
  const msg = JSON.stringify(obj);
  for (const [id, p] of room.players) {
    if (id !== exceptId && p.ws.readyState === 1) p.ws.send(msg);
  }
}

let nextId = 1;
const httpServer = createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/health' || urlPath === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({
      name: 'BlockCraft Server',
      status: 'ok',
      online: [...rooms.values()].reduce((n, r) => n + r.players.size, 0),
      maxPlayersPerWorld: MAX_PLAYERS,
      rooms: [...rooms.values()].map(r => ({ name: r.name, players: r.players.size }))
    }));
    return;
  }
  let rel = normalize(urlPath).replace(/^([\\/])+/, '');
  if (!rel || rel.endsWith(sep)) rel += 'index.html';
  const file = join(ROOT, rel);
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  res.end(readFileSync(file));
});

const wss = new WebSocketServer({ noServer: true });

httpServer.on('upgrade', (req, socket, head) => {
  const path = (req.url || '').split('?')[0];
  if (path !== '/ws' && path !== '/') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  let player = null;
  let room = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const safeName = String(msg.name || 'Player').replace(/[<>\r\n]/g, '').slice(0, 16) || 'Player';
      room = getRoom(msg.worldName, msg.seed, msg.mode);
      if (room.players.size >= MAX_PLAYERS) {
        send(ws, { type: 'error', message: `This world is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).` });
        ws.close();
        return;
      }
      const id = 'p' + (nextId++);
      player = {
        id, name: safeName,
        pos: [Number(msg.pos?.[0]) || 32, Number(msg.pos?.[1]) || 30, Number(msg.pos?.[2]) || 32],
        yaw: Number(msg.yaw) || 0, pitch: Number(msg.pitch) || 0,
        flying: !!msg.flying,
        color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')
      };
      room.players.set(id, { ws, player });
      send(ws, {
        type: 'welcome',
        id, seed: room.seed, mode: room.mode, maxPlayers: MAX_PLAYERS,
        players: [...room.players.values()].map(p => p.player),
        edits: [...room.edits.entries()].map(([k, v]) => {
          const [x, y, z] = k.split(',').map(Number);
          return [x, y, z, Number(v)];
        })
      });
      broadcast(room, { type: 'player_join', player }, id);
      broadcast(room, { type: 'chat', name: 'Server', text: `${safeName} joined the world`, system: true });
      console.log(`[${room.name}] ${safeName} joined (${room.players.size}/${MAX_PLAYERS})`);
      return;
    }

    if (!player || !room) return;

    switch (msg.type) {
      case 'player_move': {
        const p = room.players.get(player.id)?.player;
        if (!p) return;
        if (Array.isArray(msg.pos) && msg.pos.length === 3) {
          p.pos = msg.pos.map((v) => Math.max(-50, Math.min(WORLD_HEIGHT + 100, Number(v) || 0)));
        }
        if (typeof msg.yaw === 'number') p.yaw = msg.yaw;
        if (typeof msg.pitch === 'number') p.pitch = msg.pitch;
        if (typeof msg.flying === 'boolean') p.flying = msg.flying;
        broadcast(room, { type: 'player_move', id: player.id, pos: p.pos, yaw: p.yaw, pitch: p.pitch, flying: p.flying }, player.id);
        break;
      }
      case 'block_change': {
        const x = Math.floor(Number(msg.x)), y = Math.floor(Number(msg.y)), z = Math.floor(Number(msg.z));
        const id = Math.floor(Number(msg.id));
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(id)) return;
        if (x < 0 || x >= WORLD_SIZE || z < 0 || z >= WORLD_SIZE || y < 0 || y >= WORLD_HEIGHT || id < 0 || id > MAX_BLOCK_ID) return;
        room.edits.set(`${x},${y},${z}`, id);
        broadcast(room, { type: 'block_change', x, y, z, id, by: player.id });
        break;
      }
      case 'chat': {
        const text = String(msg.text || '').replace(/[<>\r\n]/g, '').slice(0, 120);
        if (!text.trim()) return;
        broadcast(room, { type: 'chat', id: player.id, name: player.name, text });
        break;
      }
    }
  });

  ws.on('close', () => {
    if (!player || !room) return;
    room.players.delete(player.id);
    broadcast(room, { type: 'player_leave', id: player.id });
    broadcast(room, { type: 'chat', name: 'Server', text: `${player.name} left the world`, system: true });
    persistRoom(room);
    console.log(`[${room.name}] ${player.name} left (${room.players.size}/${MAX_PLAYERS})`);
  });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`BlockCraft production server: http://${HOST}:${PORT}  (WebSocket: /ws)`);
  console.log(`Max players per world: ${MAX_PLAYERS}`);
});
