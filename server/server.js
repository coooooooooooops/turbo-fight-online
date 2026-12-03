// Turbo server: serves the static app and brokers online matches.
//   - Rooms with short codes (host creates, guest joins)
//   - WebRTC signaling relay (offer/answer/ICE)
//   - Relay fallback for game packets when a peer-to-peer connection can't be made
// It never sees or stores any ROM data: each player loads their own copy in the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const PORT = +(process.env.PORT || 8080);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};

export function createServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/healthz') { res.end('ok'); return; }
    let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      const ext = path.extname(file);
      // Block accidentally-placed ROM files from ever being served.
      if (['.smc', '.sfc', '.zip', '.fig', '.swc'].includes(ext.toLowerCase())) { res.writeHead(403); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4 * 1024 * 1024 });
  const rooms = new Map(); // code -> { host, guest }
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => { let c; do { c = Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(''); } while (rooms.has(c)); return c; };
  const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const peerOf = ws => { const r = rooms.get(ws.room); if (!r) return null; return r.host === ws ? r.guest : r.host; };

  wss.on('connection', ws => {
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      switch (m.type) {
        case 'create': {
          leave(ws);
          const code = newCode();
          rooms.set(code, { host: ws, guest: null });
          ws.room = code; ws.role = 'host';
          send(ws, { type: 'created', code });
          break;
        }
        case 'join': {
          const code = String(m.code || '').toUpperCase().trim();
          const r = rooms.get(code);
          if (!r) return send(ws, { type: 'error', error: 'Room not found. Check the code.' });
          if (r.guest) return send(ws, { type: 'error', error: 'That room is already full.' });
          leave(ws);
          r.guest = ws; ws.room = code; ws.role = 'guest';
          send(ws, { type: 'joined', code });
          send(r.host, { type: 'peer-joined' });
          break;
        }
        case 'signal': case 'relay':
          send(peerOf(ws), { type: m.type, data: m.data });
          break;
        case 'leave': leave(ws); break;
      }
    });
    ws.on('close', () => leave(ws));
  });

  function leave(ws) {
    const code = ws.room; if (!code) return;
    const r = rooms.get(code); ws.room = null;
    if (!r) return;
    const other = r.host === ws ? r.guest : r.host;
    send(other, { type: 'peer-left' });
    if (r.host === ws) { rooms.delete(code); if (other) other.room = null; }
    else r.guest = null;
  }

  const hb = setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000);
  server.on('close', () => clearInterval(hb));
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  createServer().listen(PORT, () => console.log(`Turbo running at http://localhost:${PORT}`));
}
