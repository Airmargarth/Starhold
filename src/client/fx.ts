// Particles, lighting and the day/night cycle. Everything here is client-side decoration: the server never sees it.

// ---------- particles ----------
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; c: string; s: number; glow: boolean; grav: number; kind: string }
const parts: P[] = [];
const MAX_PARTS = 600;
/** Particle density from the settings: 1 is everything, 0 is none. */
export const fxOpts = { density: 1 };
function add(p: Partial<P> & { x: number; y: number }) {
  if (fxOpts.density < 1 && Math.random() >= fxOpts.density) return;
  if (parts.length >= MAX_PARTS) parts.shift();
  parts.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 1, max: 1, c: '#fff', s: 2, glow: false, grav: 0, kind: 'glow', ...p, });
}
const r = (a: number, b: number) => a + Math.random() * (b - a);

/** x,y are world tile coordinates (tile centre is x+.5), z is height in pixels. */
export const fx = {
  sparks(x: number, y: number, c: string, n = 6, z = 12) {
    for (let i = 0; i < n; i++) add({ kind: 'spark', x: x + r(.3, .7), y: y + r(.3, .7), z, vx: r(-1.2, 1.2), vy: r(-1.2, 1.2), vz: r(40, 110), grav: 260, life: r(.3, .6), c, s: r(1.5, 2.5), glow: true });
  },
  motes(x: number, y: number, c: string, n = 4) {
    for (let i = 0; i < n; i++) add({ kind: 'glow', x: x + r(.2, .8), y: y + r(.2, .8), z: r(4, 14), vx: r(-.2, .2), vy: r(-.2, .2), vz: r(10, 28), life: r(.8, 1.4), c, s: r(1.5, 3), glow: true });
  },
  steam(x: number, y: number, n = 2) {
    for (let i = 0; i < n; i++) add({ kind: 'smoke', x: x + r(.35, .65), y: y + r(.35, .65), z: 22, vx: r(-.1, .1), vy: r(-.1, .1), vz: r(14, 24), life: r(1, 1.6), c: '#d8d4e8', s: r(3, 5) });
  },
  dust(x: number, y: number) {
    for (let i = 0; i < 3; i++) add({ kind: 'smoke', x: x + r(.4, .6), y: y + r(.4, .6), z: 1, vx: r(-.4, .4), vy: r(-.4, .4), vz: r(4, 10), life: r(.35, .6), c: '#9a8fb0', s: r(1.5, 2.5) });
  },
  burst(x: number, y: number, c: string, n = 14) {
    for (let i = 0; i < n; i++) add({ kind: 'shard', x: x + .5, y: y + .5, z: r(8, 20), vx: r(-2, 2), vy: r(-2, 2), vz: r(30, 120), grav: 220, life: r(.5, .9), c, s: r(2, 3.5), glow: c !== '#5a5e6b' });
  },
  ring(x: number, y: number, c: string) {
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; add({ kind: 'spark', x: x + .5, y: y + .5, z: 10, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, vz: 30, life: .9, c, s: 2.5, glow: true }); }
  },
  spore(x: number, y: number) {
    add({ kind: 'glow', x, y, z: r(2, 30), vx: r(-.15, .15), vy: r(-.15, .15), vz: r(2, 8), life: r(2.5, 4.5), c: Math.random() < .5 ? '#5fd4c4' : '#c89aff', s: r(1.2, 2.2), glow: true });
  },
};

export function updateParticles(dt: number) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.grav * dt;
    if (p.z < 0) { p.z = 0; p.vz *= -.3; p.vx *= .6; p.vy *= .6; }
  }
}
// Pixel-art effect sprites (public/fx/fx_<kind>.png), white so they tint to any colour.
const fxImgs = new Map<string, HTMLImageElement>();
const tintCache = new Map<string, HTMLCanvasElement>();
export function fxImg(kind: string): HTMLImageElement | null {
  let img = fxImgs.get(kind);
  if (!img) { img = new Image(); img.src = `fx/fx_${kind}.png`; fxImgs.set(kind, img); }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** A tinted copy of an fx sprite, cached per kind+colour. */
export function fxTinted(kind: string, c: string): HTMLCanvasElement | null {
  const img = fxImg(kind); if (!img) return null;
  const key = kind + c; let t = tintCache.get(key);
  if (!t) {
    t = document.createElement('canvas'); t.width = t.height = 160;
    const g = t.getContext('2d')!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(0, 0, 160, 160);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0);
    tintCache.set(key, t);
  }
  return t;
}
export function drawParticles(ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => readonly [number, number]) {
  ctx.save();
  for (const p of parts) {
    const [sx, sy] = toScreen(p.x - .5, p.y - .5), a = Math.min(1, p.life / (p.max * .5));
    ctx.globalAlpha = a;
    const spr = fxTinted(p.kind, p.c);
    if (spr) { const d = p.s * (p.kind === 'smoke' ? 7 : 6); ctx.drawImage(spr, sx - d / 2, sy - p.z - d / 2, d, d); }
    else { if (p.glow) { ctx.shadowColor = p.c; ctx.shadowBlur = 6; } else ctx.shadowBlur = 0; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(sx, sy - p.z, p.s, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

// ---------- lighting ----------
export interface Light { x: number; y: number; r: number; c: string; k: number }
let lc: HTMLCanvasElement | null = null;

/** Darken the scene, then cut holes where lights are, then add a little coloured glow. dark is 0..1. */
export function drawLighting(ctx: CanvasRenderingContext2D, cw: number, ch: number, dark: number, lights: Light[]) {
  if (dark < .02) return;
  if (!lc) lc = document.createElement('canvas');
  const w = Math.ceil(cw / 2), h = Math.ceil(ch / 2); // half resolution is plenty for soft light
  if (lc.width !== w || lc.height !== h) { lc.width = w; lc.height = h; }
  const l = lc.getContext('2d')!;
  l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, w, h);
  l.fillStyle = `rgba(6,4,18,${dark})`; l.fillRect(0, 0, w, h);
  l.globalCompositeOperation = 'destination-out';
  for (const L of lights) {
    const x = L.x / 2, y = L.y / 2, rr = L.r / 2;
    if (x < -rr || y < -rr || x > w + rr || y > h + rr) continue;
    const g = l.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, `rgba(0,0,0,${L.k})`); g.addColorStop(.55, `rgba(0,0,0,${L.k * .55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g; l.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  ctx.drawImage(lc, 0, 0, cw, ch);
  // coloured bloom, stronger the darker it is
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const L of lights) {
    if (L.c === '#fff') continue;
    const rr = L.r * .6; if (L.x < -rr || L.y < -rr || L.x > cw + rr || L.y > ch + rr) continue;
    const spr = fxTinted('glow', L.c);
    if (spr) { ctx.globalAlpha = .5 * dark * L.k; ctx.drawImage(spr, L.x - rr, L.y - rr, rr * 2, rr * 2); ctx.globalAlpha = 1; }
    else { const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, rr); g.addColorStop(0, hexA(L.c, .22 * dark * L.k)); g.addColorStop(1, hexA(L.c, 0)); ctx.fillStyle = g; ctx.fillRect(L.x - rr, L.y - rr, rr * 2, rr * 2); }
  }
  ctx.restore();
}
function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a.toFixed(3)})`;
}

// ---------- day and night ----------
/** A 20-minute cycle on the wall clock, so every player sees the same time of day. 0 = noon, .5 = midnight. */
export const DAY_MS = 20 * 60 * 1000;
export function dayPhase(now = Date.now()) { return (now % DAY_MS) / DAY_MS; }
/** 0 at noon, 1 at midnight, with longer days than nights. */
export function nightness(phase = dayPhase()) { const c = (1 - Math.cos(phase * Math.PI * 2)) / 2; return Math.max(0, Math.min(1, (c - .25) / .6)); }
export function timeLabel(phase = dayPhase()) {
  const hour = (phase * 24 + 12) % 24, h = Math.floor(hour), m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${nightness(phase) > .5 ? 'Night' : nightness(phase) > .05 ? (hour < 12 ? 'Dawn' : 'Dusk') : 'Day'}`;
}
