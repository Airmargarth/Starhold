// Starhold server: serves the built game from ./dist and runs the multiplayer world on /ws.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { TICK_MS } from '../shared/world.ts';
import type { C2S } from '../shared/protocol.ts';
import { Universe, type Player } from './game.ts';
import { checkAuth, clientIp, noteAuth, sweepAuth } from './throttle.ts';
import { backupStore, flushStore, flushStoreAsync, issueToken, loadStore, login, loginToken, register, revokeToken } from './store.ts';

const PORT = Number(process.env.PORT) || 2567;
const DIST = join(process.cwd(), 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp' };

loadStore();
backupStore();
setInterval(backupStore, 60 * 60 * 1000);
const game = new Universe();

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname === '/health') { res.end('ok'); return; }
    let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
    if (!file.startsWith(DIST + sep) && file !== DIST) { res.writeHead(403).end(); return; }
    const st = await stat(file).catch(() => null);
    if (!st || st.isDirectory()) file = join(DIST, 'index.html');
    const body = await readFile(file);
    // The page itself is never cached, so players always pick up a new version; the hashed assets can be cached for good.
    const cache = file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : file.includes(`${sep}portraits${sep}`) || file.includes(`${sep}sprites${sep}`) ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not built yet. Run "npm run build" first, or use "npm run dev:client" while developing.');
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
http.on('upgrade', (req, socket, head) => {
  if (new URL(req.url || '/', 'http://x').pathname !== '/ws') { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});

wss.on('connection', (ws: WebSocket, req: import('node:http').IncomingMessage) => {
  const ip = clientIp(req.headers, req.socket.remoteAddress);
  let player: Player | null = null, token = '';
  let authing = false;
  let budget = 30, lastRefill = Date.now();
  ws.on('message', async raw => {
    // simple flood protection: about 15 messages a second, bursts up to 30
    const now = Date.now(); budget = Math.min(30, budget + (now - lastRefill) * .015); lastRefill = now;
    if (--budget < 0) return;
    let m: C2S;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!player) {
      if (m.t !== 'auth' || authing) return;
      authing = true;
      const name = String(m.name ?? '').trim(), pass = String(m.pass ?? ''), mode = String(m.mode);
      // failed sign-ins are counted per account and per address across all connections (throttle.ts)
      const wait = checkAuth(ip, name, mode);
      if (wait) { authing = false; ws.send(JSON.stringify({ t: 'authFail', reason: wait, mode: m.mode })); return; }
      const acc = m.mode === 'register' ? await register(name, pass) : m.mode === 'token' ? loginToken(name, pass) : await login(name, pass);
      authing = false;
      noteAuth(ip, name, mode, typeof acc !== 'string');
      if (typeof acc === 'string') { ws.send(JSON.stringify({ t: 'authFail', reason: acc, mode: m.mode })); return; }
      if (ws.readyState !== WebSocket.OPEN) return;
      token = m.mode === 'token' ? pass : issueToken(acc.name);
      player = game.join(ws, acc.name, acc.save, token);
      void flushStoreAsync();
      return;
    }
    if (m.t === 'logout') { revokeToken(player.name, token); void flushStoreAsync(); ws.close(); return; }
    try { game.handle(player, m); } catch (err) { console.error('Bad message from', player.name, err); }
  });
  ws.on('close', () => { if (player) game.leave(player); });
});

setInterval(() => {
  try { game.tick(); } catch (err) { console.error('Tick failed', err); }
  if (game.tk % 25 === 0) { game.persistAll(); void flushStoreAsync(); }
  if (game.tk % 1000 === 0) sweepAuth();
}, TICK_MS);

function shutdown() { console.log('Saving and shutting down...'); game.persistAll(); flushStore(); process.exit(0); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

http.listen(PORT, () => console.log(`Starhold server running on http://localhost:${PORT}`));
