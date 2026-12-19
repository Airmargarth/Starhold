// Draws the world on a 2D canvas. Pure drawing: it reads the client's view of the game and changes nothing.
import { ENEMY, ITEMS, OBJ, type EnemyKind, type ItemId, type SkillId } from '../shared/data.ts';
import { CRATER, DECK, FUNGAL, GROUND, H, VOID, W, WALL, World, hash, type WorldObj } from '../shared/world.ts';
import type { GroundView } from '../shared/protocol.ts';
import { ICON } from './icons.ts';

export const T = 36;

export interface RPlayer { id: number; name: string; cb?: number; px: number; py: number; face: number; moving: boolean; walk: number; hp: number; max: number; anim: SkillId | null; animAt: number; w: ItemId | null; a: ItemId | null; h: ItemId | null; l: ItemId | null; swingAt: number; fight: boolean; me: boolean; say?: { text: string; until: number } }
export interface REnemy { id: number; kind: EnemyKind; px: number; py: number; face: number; hp: number; fight: boolean; swingAt: number; hx: number }
export interface RSplat { x: number; y: number; d: number; t: number }
export interface RBolt { x0: number; y0: number; x1: number; y1: number; t: number; c: string }
export interface Scene {
  world: World; camX: number; camY: number;
  players: RPlayer[]; enemies: REnemy[]; ground: GroundView[]; dep: Set<number>;
  hover: { x: number; y: number } | null; marker: { x: number; y: number; t: number } | null;
  splats: RSplat[]; bolts: RBolt[]; flash: number;
}

let ctx: CanvasRenderingContext2D;
let S: Scene;

const shadow = (cx: number, cy: number, rx: number, ry = rx * .4) => { ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
function blob(cx: number, cy: number, r: number, sv: number, pts = 8) {
  ctx.beginPath();
  for (let i = 0; i < pts; i++) { const a = i / pts * Math.PI * 2, rr = r * (.78 + hash(sv, i) * .35), x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * .82; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath();
}
function bar(cx: number, y: number, f: number) { ctx.fillStyle = '#600'; ctx.fillRect(cx - 14, y, 28, 4); ctx.fillStyle = '#3f3'; ctx.fillRect(cx - 14, y, 28 * Math.max(0, f), 4); }

function drawStars(cw: number, ch: number, t: number) {
  const ox = S.camX * .3, oy = S.camY * .3, G = 70;
  for (let gy = Math.floor(oy / G); gy <= (oy + ch) / G; gy++) for (let gx = Math.floor(ox / G); gx <= (ox + cw) / G; gx++) {
    const h = hash(gx + 999, gy - 77); if (h > .7) continue;
    const x = gx * G + hash(gx, gy) * G - ox, y = gy * G + hash(gy, gx) * G - oy, s = h < .08 ? 1.8 : 1, tw = .5 + .5 * Math.sin(t * 2 + h * 40);
    ctx.fillStyle = `rgba(220,215,255,${.35 + tw * .5})`; ctx.fillRect(x, y, s, s);
  }
}
function drawFloor(x: number, y: number, sx: number, sy: number) {
  const m = S.world.map, i = y * W + x, t = m[i], sh = S.world.shade[i];
  if (t === GROUND) { ctx.fillStyle = `hsl(270,13%,${27 + sh * 6}%)`; ctx.fillRect(sx, sy, T + 1, T + 1); ctx.fillStyle = `hsla(270,20%,${sh > .5 ? 45 : 16}%,.55)`; ctx.fillRect(sx + hash(x, y) * 30, sy + hash(y, x) * 30, 3, 3); ctx.fillRect(sx + hash(x + 5, y) * 30, sy + hash(y + 5, x) * 30, 2, 2); }
  else if (t === CRATER) { ctx.fillStyle = `hsl(266,15%,${19 + sh * 4}%)`; ctx.fillRect(sx, sy, T + 1, T + 1); if (sh < .25) { ctx.strokeStyle = '#ffffff14'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx + T / 2, sy + T / 2, 12, 8, 0, 3.4, 6.1); ctx.stroke(); } }
  else if (t === FUNGAL) { ctx.fillStyle = `hsl(285,22%,${17 + sh * 5}%)`; ctx.fillRect(sx, sy, T + 1, T + 1); const h1 = hash(x, y * 3), h2 = hash(y, x * 3); ctx.fillStyle = h1 > .5 ? '#5fd4c455' : '#b07ae055'; ctx.beginPath(); ctx.arc(sx + h1 * 30 + 3, sy + h2 * 30 + 3, 1.5 + h2 * 1.5, 0, 7); ctx.fill(); }
  else if (t === DECK) { ctx.fillStyle = '#26323a'; ctx.fillRect(sx, sy, T + 1, T + 1); ctx.strokeStyle = '#364750'; ctx.lineWidth = 1; ctx.strokeRect(sx + 2.5, sy + 2.5, T - 5, T - 5); if ((x + y) % 5 === 0) { ctx.fillStyle = '#5fd4c430'; ctx.fillRect(sx + 6, sy + T / 2 - 1, T - 12, 2); } }
  if (t !== VOID && t !== WALL && y + 1 < H && m[i + W] === VOID) { const g = ctx.createLinearGradient(0, sy + T, 0, sy + T + 16); g.addColorStop(0, '#2c2438'); g.addColorStop(1, '#2c243800'); ctx.fillStyle = g; ctx.fillRect(sx, sy + T, T + 1, 16); }
}
function drawWall(x: number, sx: number, sy: number) {
  ctx.fillStyle = '#141c21'; ctx.fillRect(sx, sy + T - 12, T + 1, 12);
  ctx.fillStyle = '#43595f'; ctx.fillRect(sx, sy - 12, T + 1, T);
  ctx.fillStyle = '#55707a'; ctx.fillRect(sx, sy - 12, T + 1, 3);
  if (x % 3 === 0) { ctx.fillStyle = '#5fd4c4aa'; ctx.fillRect(sx + T / 2 - 5, sy + T - 8, 10, 3); }
}
function drawObj(o: WorldObj, sx: number, sy: number, t: number) {
  const cx = sx + T / 2, cy = sy + T / 2, d = OBJ[o.type], dep = S.dep.has(o.id);
  if (o.type === 'ferrite' || o.type === 'cobalt' || o.type === 'titanium') {
    if (dep) { ctx.fillStyle = '#5c5466'; blob(cx - 6, cy + 6, 6, o.x + o.y, 6); ctx.fill(); blob(cx + 7, cy + 4, 4, o.x * 3, 6); ctx.fill(); return; }
    shadow(cx, cy + 10, 15);
    const c = o.type === 'ferrite' ? ['#7a4a38', '#a85d3a', '#e09a6a'] : o.type === 'cobalt' ? ['#334a78', '#4a6fc2', '#9cc0ff'] : ['#2e2a36', '#4a4656', '#eef2ff'];
    ctx.fillStyle = c[0]; blob(cx, cy, 16, o.x * 7 + o.y); ctx.fill(); ctx.fillStyle = c[1]; blob(cx - 2, cy - 3, 11, o.y * 5 + o.x); ctx.fill();
    ctx.fillStyle = c[2]; for (let k = 0; k < 4; k++) ctx.fillRect(cx - 8 + hash(o.x, k) * 14, cy - 8 + hash(k, o.y) * 12, 3, 3);
    return;
  }
  if (o.type === 'xenite') {
    if (dep) { ctx.fillStyle = '#3a5c56'; blob(cx, cy + 6, 7, o.x, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); ctx.save(); ctx.shadowColor = '#6ff0c8'; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3 + o.x);
    for (const [ox, h, w] of [[-7, 22, 7], [3, 30, 8], [10, 18, 6]]) {
      ctx.fillStyle = '#3fbfa0'; ctx.beginPath(); ctx.moveTo(cx + ox - w, cy + 10); ctx.lineTo(cx + ox, cy + 10 - h); ctx.lineTo(cx + ox + w, cy + 10); ctx.fill();
      ctx.fillStyle = '#b8ffe9'; ctx.beginPath(); ctx.moveTo(cx + ox - 2, cy + 8); ctx.lineTo(cx + ox, cy + 12 - h); ctx.lineTo(cx + ox + 1, cy + 8); ctx.fill();
    }
    ctx.restore(); return;
  }
  if (o.type === 'wreck' || o.type === 'hulk') {
    const k = o.type === 'hulk' ? 1.5 : 1;
    if (dep) { ctx.fillStyle = '#3d3f48'; ctx.fillRect(cx - 8 * k, cy + 2, 16 * k, 6); return; }
    shadow(cx, cy + 10, 16 * k); ctx.save(); ctx.translate(cx, cy); ctx.rotate((hash(o.x, o.y) - .5) * .8);
    ctx.fillStyle = '#5a5e6b'; ctx.fillRect(-15 * k, -7 * k, 30 * k, 14 * k); ctx.fillStyle = '#7d8292'; ctx.fillRect(-15 * k, -7 * k, 30 * k, 4 * k);
    ctx.fillStyle = '#2a2c33'; ctx.fillRect(-6 * k, -2 * k, 8 * k, 7 * k);
    ctx.fillStyle = '#8a8f9c'; ctx.beginPath(); ctx.moveTo(10 * k, -7 * k); ctx.lineTo(19 * k, -14 * k); ctx.lineTo(16 * k, -5 * k); ctx.fill();
    if (Math.sin(t * 4 + o.x) > .3) { ctx.fillStyle = '#ff6b4a'; ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 8; ctx.fillRect(-12 * k, -4 * k, 3, 3); }
    ctx.restore(); return;
  }
  if (o.type === 'glowcap') {
    if (dep) { ctx.fillStyle = '#3a4a50'; for (let k = 0; k < 3; k++) ctx.fillRect(cx - 8 + k * 7, cy + 6, 3, 4); return; }
    shadow(cx, cy + 10, 13); ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 8 + 3 * Math.sin(t * 2 + o.x);
    for (const [ox, oy, r] of [[-7, 2, 6], [5, -2, 8], [9, 7, 4], [-2, 8, 4]]) { ctx.fillStyle = '#d9e8ef'; ctx.fillRect(cx + ox - 1.5, cy + oy, 3, 8); ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r * .6, 0, Math.PI, 0); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'sporepod') {
    if (dep) { ctx.fillStyle = '#4a3a58'; blob(cx, cy + 6, 7, o.y, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); const b = Math.sin(t * 3 + o.x) * 1.5;
    for (const [ox, oy, r] of [[-7, 3, 7], [6, 1, 8], [0, -6, 6]]) { ctx.fillStyle = '#6a3d8c'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy + b, r, r * 1.2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#d6a8ff'; ctx.beginPath(); ctx.arc(cx + ox - 2, cy + oy - 3 + b, 2, 0, 7); ctx.fill(); }
    return;
  }
  if (o.type === 'silkweed') {
    if (dep) { ctx.fillStyle = '#5a5448'; ctx.fillRect(cx - 6, cy + 6, 12, 3); return; }
    shadow(cx, cy + 11, 11); ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) { const bx = cx - 9 + k * 3, sw = Math.sin(t * 2 + k + o.x) * 4; ctx.beginPath(); ctx.moveTo(bx, cy + 10); ctx.quadraticCurveTo(bx + sw * .5, cy - 2, bx + sw, cy - 12 - (k % 3) * 3); ctx.stroke(); }
    ctx.fillStyle = '#fff6'; ctx.beginPath(); ctx.arc(cx + Math.sin(t * 2) * 4, cy - 13, 2, 0, 7); ctx.fill(); return;
  }
  if (o.type === 'refinery') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3a3640'; ctx.beginPath(); ctx.moveTo(cx - 15, cy + 12); ctx.lineTo(cx - 11, cy - 16); ctx.lineTo(cx + 11, cy - 16); ctx.lineTo(cx + 15, cy + 12); ctx.fill();
    ctx.fillStyle = '#26222c'; ctx.fillRect(cx - 4, cy - 26, 8, 12);
    const p = .5 + .5 * Math.sin(t * 2.5); ctx.save(); ctx.shadowColor = '#ff8f3a'; ctx.shadowBlur = 14 * p; ctx.fillStyle = `rgb(255,${140 + 60 * p | 0},60)`; ctx.beginPath(); ctx.ellipse(cx, cy - 2, 8, 6, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ffffff22'; ctx.beginPath(); ctx.arc(cx + Math.sin(t) * 2, cy - 30 - (t * 10 % 8), 3, 0, 7); ctx.fill(); return;
  }
  if (o.type === 'loom') {
    shadow(cx, cy + 12, 15); ctx.fillStyle = '#6b4f3a'; ctx.fillRect(cx - 14, cy - 16, 3, 28); ctx.fillRect(cx + 11, cy - 16, 3, 28); ctx.fillRect(cx - 14, cy - 16, 28, 3); ctx.fillRect(cx - 14, cy + 4, 28, 3);
    ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 1; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(cx - 10 + k * 3.4, cy - 13); ctx.lineTo(cx - 10 + k * 3.4, cy + 4); ctx.stroke(); }
    const sh = Math.sin(t * 3) * 8; ctx.fillStyle = '#ff6b4a'; ctx.fillRect(cx + sh - 3, cy - 6, 6, 3); return;
  }
  if (o.type === 'galley') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#4a4552'; ctx.fillRect(cx - 16, cy - 14, 32, 26); ctx.fillStyle = '#5e5868'; ctx.fillRect(cx - 16, cy - 14, 32, 6);
    ctx.save(); ctx.shadowColor = '#ff8f3a'; ctx.shadowBlur = 10; for (const ox of [-8, 8]) { const f = 3 + 2 * Math.sin(t * 9 + ox); ctx.fillStyle = '#ff8f3a'; ctx.beginPath(); ctx.ellipse(cx + ox, cy - 13, 5, f, 0, Math.PI, 0); ctx.fill(); } ctx.restore();
    ctx.fillStyle = '#2a2730'; ctx.fillRect(cx - 12, cy - 2, 24, 10); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx - 10, cy + 2, 3, 2); return;
  }
  if (o.type === 'locker') { shadow(cx, cy + 12, 14); ctx.fillStyle = '#34444e'; ctx.fillRect(cx - 13, cy - 20, 26, 32); ctx.fillStyle = '#4a5f6b'; ctx.fillRect(cx - 13, cy - 20, 26, 5); ctx.fillStyle = '#5fd4c4'; ctx.fillRect(cx - 9, cy - 10, 18, 2); ctx.fillRect(cx - 9, cy - 2, 18, 2); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + 6, cy + 4, 3, 3); return; }
  if (o.type === 'fab') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3c3a48'; ctx.fillRect(cx - 16, cy - 18, 32, 30); ctx.fillStyle = '#55526a'; ctx.fillRect(cx - 16, cy - 18, 32, 5);
    const p = .5 + .5 * Math.sin(t * 3); ctx.save(); ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 10 * p; ctx.fillStyle = `rgb(255,${120 + 60 * p | 0},70)`; ctx.fillRect(cx - 10, cy - 8, 20, 10); ctx.restore();
    ctx.fillStyle = '#2a2833'; ctx.fillRect(cx - 12, cy + 4, 24, 4); return;
  }
  if (o.type === 'med') { shadow(cx, cy + 12, 16); ctx.fillStyle = '#3a4852'; ctx.beginPath(); ctx.roundRect(cx - 16, cy - 12, 32, 24, 12); ctx.fill(); ctx.fillStyle = '#5fd4c466'; ctx.beginPath(); ctx.roundRect(cx - 12, cy - 8, 24, 14, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(cx - 1.5, cy - 6, 3, 10); ctx.fillRect(cx - 5, cy - 2.5, 10, 3); return; }
  if (d.npc) drawHuman(cx, cy, d.npc, '#6b4f3a', 1, 0, null);
}

interface Tool { c: string; w: number; l: number; a: number }
function drawHuman(cx: number, cy: number, suit: string, visor: string, face: number, walk: number, tool: Tool | null, helm?: string, legs?: string) {
  shadow(cx, cy + 13, 10); const lg = Math.sin(walk) * 4;
  ctx.fillStyle = legs || '#2a2438'; ctx.fillRect(cx - 6, cy + 2, 5, 11 + lg * .3); ctx.fillRect(cx + 1, cy + 2, 5, 11 - lg * .3);
  ctx.fillStyle = '#3a3350'; ctx.fillRect(cx - face * 10 - 2, cy - 10, 6, 13);
  ctx.fillStyle = suit; ctx.beginPath(); ctx.roundRect(cx - 8, cy - 12, 16, 16, 4); ctx.fill();
  if (helm) ctx.fillStyle = helm;
  ctx.beginPath(); ctx.arc(cx, cy - 17, 8, 0, 7); ctx.fill();
  if (helm) { ctx.fillStyle = '#0005'; ctx.fillRect(cx - 8, cy - 18, 16, 2); }
  ctx.fillStyle = visor; ctx.beginPath(); ctx.ellipse(cx + face * 3, cy - 17, 4.5, 4, 0, 0, 7); ctx.fill();
  if (tool) { ctx.save(); ctx.translate(cx + face * 7, cy - 4); ctx.rotate(face * tool.a); ctx.strokeStyle = tool.c; ctx.lineWidth = tool.w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(face * tool.l, -4); ctx.stroke(); ctx.restore(); }
}
const SUITS = ['#e8e4f0', '#ffd2a8', '#c8e8ff', '#e6c8ff', '#d4f5c8', '#ffc8d6'];
function drawPlayer(p: RPlayer, t: number, now: number) {
  const cx = p.px * T - S.camX + T / 2, cy = p.py * T - S.camY + T / 2;
  const w = p.w ? ITEMS[p.w] : null, ar = p.a ? ITEMS[p.a] : null, hm = p.h ? ITEMS[p.h] : null, lg = p.l ? ITEMS[p.l] : null;
  let tool: Tool | null = null;
  if (p.anim) { const slow = p.anim === 'forage' || p.anim === 'cook' || p.anim === 'tailor'; tool = { c: p.anim === 'mining' ? '#ffd25a' : p.anim === 'forage' ? '#5fd4c4' : p.anim === 'tailor' ? '#e8dcb0' : p.anim === 'cook' || p.anim === 'fab' || p.anim === 'refine' ? '#c8c2d6' : '#ff6b4a', w: 3, l: 12, a: Math.sin(t * (slow ? 6 : 20)) * (p.anim === 'forage' ? .6 : .15) }; }
  else if (w) { const sw = Math.max(0, 1 - (now - p.swingAt) / 300), sh = w.icon[0]; tool = sh === 'gun' ? { c: w.icon[1], w: 5, l: 12, a: .25 - sw * .5 } : { c: w.icon[1], w: sh === 'lance' ? 3 : sh === 'maul' ? 6 : 4, l: sh === 'lance' ? 20 : sh === 'maul' ? 16 : 14, a: -.6 + sw * 1.6 }; }
  drawHuman(cx, cy, ar ? ar.icon[1] : SUITS[p.id % SUITS.length], p.me ? '#5fd4c4' : '#ffd25a', p.face, p.moving ? p.walk : 0, tool, hm?.icon[1], lg?.icon[1]);
  if (p.anim && p.animAt >= 0) {
    const o = S.world.objs[p.animAt]; if (o) { const tx = o.x * T - S.camX + T / 2, ty = o.y * T - S.camY + T / 2;
      for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#ffd25a' : '#ff6b4a'; ctx.fillRect(tx - (tx - cx) * .35 + (Math.random() - .5) * 12, ty - (ty - cy) * .35 + (Math.random() - .5) * 12, 2, 2); } }
  }
  if (p.fight || p.hp < p.max) bar(cx, cy - 32, p.hp / p.max);
  ctx.font = '600 12px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000a'; ctx.fillText(p.name, cx + 1, cy - 35); ctx.fillStyle = p.me ? '#5fd4c4' : '#fff'; ctx.fillText(p.name, cx, cy - 36);
  if (p.say && p.say.until > now) {
    ctx.font = '700 14px Inter,sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(p.say.text, cx + 1, cy - 51); ctx.fillStyle = '#ffd25a'; ctx.fillText(p.say.text, cx, cy - 52);
  }
}
function drawEnemy(e: REnemy, t: number, now: number) {
  const cx = e.px * T - S.camX + T / 2, cy = e.py * T - S.camY + T / 2, sw = Math.max(0, 1 - (now - e.swingAt) / 300), f = e.face || 1;
  if (e.kind === 'drone') {
    const b = Math.sin(t * 3 + e.hx) * 3; shadow(cx, cy + 12, 10);
    ctx.fillStyle = '#8f95a3'; ctx.beginPath(); ctx.ellipse(cx, cy - 6 + b, 13, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#bfc4cf'; ctx.beginPath(); ctx.ellipse(cx, cy - 9 + b, 9, 4, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.fillStyle = '#ff4a4a'; ctx.shadowColor = '#f44'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(cx + f * 5, cy - 5 + b, 2.5 + sw * 2, 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#bfc4cf'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 13, cy - 6 + b); ctx.lineTo(cx - 18, cy - 12 + b); ctx.moveTo(cx + 13, cy - 6 + b); ctx.lineTo(cx + 18, cy - 12 + b); ctx.stroke();
  } else if (e.kind === 'crawler') {
    shadow(cx, cy + 10, 15); ctx.strokeStyle = '#3b2350'; ctx.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) { const lx = -9 + k * 6, w = Math.sin(t * 10 + k) * 3; ctx.beginPath(); ctx.moveTo(cx + lx, cy); ctx.lineTo(cx + lx - 5, cy + 9 + w); ctx.moveTo(cx + lx, cy); ctx.lineTo(cx + lx + 4, cy - 9 - w); ctx.stroke(); }
    ctx.fillStyle = '#6b3d8c'; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8f5bb5'; ctx.beginPath(); ctx.ellipse(cx - 2, cy - 3, 9, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d6ff5a'; ctx.fillRect(cx + f * 10 - 1, cy - 3, 3, 3); ctx.fillRect(cx + f * 7 - 1, cy - 5, 2, 2);
  } else if (e.kind === 'stalker') {
    const sway = Math.sin(t * 4 + e.hx) * 2; shadow(cx, cy + 12, 11);
    ctx.strokeStyle = '#5a3a70'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 5, cy + 12); ctx.lineTo(cx - 3 + sway, cy - 4); ctx.moveTo(cx + 5, cy + 12); ctx.lineTo(cx + 3 + sway, cy - 4); ctx.stroke();
    ctx.fillStyle = '#7d4fa0'; ctx.beginPath(); ctx.ellipse(cx + sway, cy - 10, 8, 11, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 10; ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(cx + sway, cy - 22, 12, 6, 0, Math.PI, 0); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#7d4fa0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 6 + sway, cy - 10); ctx.lineTo(cx + f * (14 + sw * 6) + sway, cy - 4 + sw * 4); ctx.stroke();
    ctx.fillStyle = '#ff6b8a'; ctx.fillRect(cx + f * 3 + sway - 1, cy - 13, 3, 3);
  } else if (e.kind === 'golem') {
    const b = sw * 3; shadow(cx, cy + 14, 17);
    ctx.fillStyle = '#4a4656'; ctx.fillRect(cx - 11, cy + 2, 8, 12); ctx.fillRect(cx + 3, cy + 2, 8, 12);
    ctx.fillStyle = '#5e5a6c'; ctx.beginPath(); ctx.moveTo(cx - 16, cy + 4); ctx.lineTo(cx - 13, cy - 22); ctx.lineTo(cx + 13, cy - 24); ctx.lineTo(cx + 16, cy + 4); ctx.fill();
    ctx.fillStyle = '#4a4656'; ctx.fillRect(cx - 9, cy - 32, 18, 11);
    ctx.save(); ctx.shadowColor = '#eef2ff'; ctx.shadowBlur = 10; ctx.fillStyle = '#eef2ff'; ctx.fillRect(cx - 5 + f * 2, cy - 28, 10, 3);
    ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 16); ctx.lineTo(cx, cy - 8); ctx.lineTo(cx + 5, cy - 14); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#5e5a6c'; ctx.fillRect(cx + f * 16 - 4, cy - 18 + b, 8, 18);
  } else if (e.kind === 'queen') {
    const pulse = 1 + Math.sin(t * 2) * .04 + sw * .12; shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy - 6); ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#4a2a60'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) { const a = -Math.PI * .1 + k * Math.PI / 5, w = Math.sin(t * 3 + k) * 4; ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(Math.cos(a) * 30, 10 + w, Math.cos(a) * 40, 22 + w); ctx.stroke(); }
    ctx.fillStyle = '#5a3270'; ctx.beginPath(); ctx.ellipse(0, 4, 30, 20, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d4fa0'; ctx.beginPath(); ctx.ellipse(0, -2, 22, 14, 0, 0, 7); ctx.fill();
    ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 14;
    for (const [ox, oy, r] of [[-14, -14, 7], [2, -20, 9], [16, -12, 6]]) { ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(ox, oy, r, r * .7, 0, Math.PI, 0); ctx.fill(); }
    ctx.shadowColor = '#ff6b4a'; ctx.fillStyle = '#ff6b4a'; for (const ox of [-8, -3, 3, 8]) { ctx.beginPath(); ctx.arc(ox + f * 4, 0, 2.2, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000a'; ctx.fillText('The Hollow Queen', cx + 1, cy - 55); ctx.fillStyle = '#ff6b8a'; ctx.fillText('The Hollow Queen', cx, cy - 56);
  } else {
    shadow(cx, cy + 13, 14); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(cx - 10, cy, 6, 13); ctx.fillRect(cx + 4, cy, 6, 13);
    ctx.fillStyle = '#7a7f8c'; ctx.fillRect(cx - 13, cy - 22, 26, 24); ctx.fillStyle = '#5c606c'; ctx.fillRect(cx - 13, cy - 6, 26, 4);
    ctx.fillStyle = '#2b2d35'; ctx.fillRect(cx - 8, cy - 30, 16, 10);
    ctx.save(); ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff6b4a'; ctx.fillRect(cx - 6 + f * 2, cy - 27, 12, 3); ctx.restore();
    ctx.save(); ctx.translate(cx + f * 14, cy - 14); ctx.rotate(f * (-.3 + sw)); ctx.fillStyle = '#9096a4'; ctx.fillRect(-3, 0, 6, 16); ctx.restore();
  }
  const full = ENEMY[e.kind].hp;
  if (e.kind === 'queen') { ctx.fillStyle = '#600'; ctx.fillRect(cx - 40, cy - 50, 80, 6); ctx.fillStyle = '#3f3'; ctx.fillRect(cx - 40, cy - 50, 80 * Math.max(0, e.hp / full), 6); }
  else if (e.fight || e.hp < full) bar(cx, cy - (e.kind === 'sentinel' || e.kind === 'stalker' || e.kind === 'golem' ? 40 : 28), e.hp / full);
}

export function render(c: CanvasRenderingContext2D, scene: Scene, cw: number, ch: number, t: number) {
  ctx = c; S = scene;
  const now = performance.now(), { camX, camY, world } = S;
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, cw, ch);
  drawStars(cw, ch, t);
  const x0 = Math.max(0, Math.floor(camX / T) - 1), x1 = Math.min(W - 1, Math.ceil((camX + cw) / T) + 1);
  const y0 = Math.max(0, Math.floor(camY / T) - 1), y1 = Math.min(H - 1, Math.ceil((camY + ch) / T) + 2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (world.map[y * W + x] !== VOID) drawFloor(x, y, x * T - camX, y * T - camY);
  if (S.hover) { ctx.strokeStyle = '#ffd25a88'; ctx.lineWidth = 1.5; ctx.strokeRect(S.hover.x * T - camX + 1.5, S.hover.y * T - camY + 1.5, T - 3, T - 3); }
  if (S.marker) { const a = 1 - (now - S.marker.t) / 700; if (a > 0) { const mx = S.marker.x * T - camX + T / 2, my = S.marker.y * T - camY + T / 2; ctx.strokeStyle = `rgba(255,107,74,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - 6, my - 6); ctx.lineTo(mx + 6, my + 6); ctx.moveTo(mx + 6, my - 6); ctx.lineTo(mx - 6, my + 6); ctx.stroke(); } }
  // y-sorted pass: walls, ground items, objects and characters row by row
  const rows: Record<number, (() => void)[]> = {};
  const put = (y: number, f: () => void) => (rows[y] ||= []).push(f);
  for (const e of S.enemies) put(Math.round(e.py), () => drawEnemy(e, t, now));
  for (const p of S.players) put(Math.round(p.py), () => drawPlayer(p, t, now));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) if (world.map[y * W + x] === WALL) drawWall(x, x * T - camX, y * T - camY);
    for (const g of S.ground) if (g.y === y) { ctx.globalAlpha = g.mine ? 1 : .45; ctx.drawImage(ICON[g.item].c, g.x * T - camX + 8, y * T - camY + 10, 20, 20); ctx.globalAlpha = 1; }
    for (let x = x0; x <= x1; x++) { const k = world.objAt[y * W + x]; if (k >= 0) drawObj(world.objs[k], x * T - camX, y * T - camY, t); }
    rows[y]?.forEach(f => f());
  }
  for (const b of S.bolts) {
    const k = Math.min(1, (now - b.t) / 220), x0 = b.x0 * T - camX + T / 2, y0 = b.y0 * T - camY + T / 2 - 6, x1 = b.x1 * T - camX + T / 2, y1 = b.y1 * T - camY + T / 2 - 6;
    const hx = x0 + (x1 - x0) * k, hy = y0 + (y1 - y0) * k, tx = x0 + (x1 - x0) * Math.max(0, k - .25), ty = y0 + (y1 - y0) * Math.max(0, k - .25);
    ctx.save(); ctx.shadowColor = b.c; ctx.shadowBlur = 10; ctx.strokeStyle = b.c; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const s of S.splats) { const sx = s.x * T - camX + T / 2, sy = s.y * T - camY - 4; ctx.fillStyle = s.d ? '#c8202a' : '#2e64c8'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(String(s.d), sx, sy + 1); }
  const fl = 1 - (now - S.flash) / 1500; if (fl > 0) { ctx.fillStyle = `rgba(95,212,196,${fl * .5})`; ctx.fillRect(0, 0, cw, ch); }
}

// ---------- minimap ----------
let mbase: HTMLCanvasElement | null = null;
export function drawMini(m: CanvasRenderingContext2D, world: World, players: RPlayer[], enemies: REnemy[]) {
  if (!mbase) {
    mbase = document.createElement('canvas'); mbase.width = 160; mbase.height = 120; const g = mbase.getContext('2d')!;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = world.map[y * W + x]; g.fillStyle = t === VOID ? '#05070d' : t === DECK ? '#3a5058' : t === WALL ? '#6a8a92' : t === CRATER ? '#2c2538' : t === FUNGAL ? '#3a2448' : '#463d55'; g.fillRect(x * 2, y * 2, 2, 2); }
    const col: Record<string, string> = { ferrite: '#c06a3e', cobalt: '#5584dc', xenite: '#6ff0c8', wreck: '#8a8f9c', hulk: '#8a8f9c', glowcap: '#5fd4c4', sporepod: '#b07ae0', silkweed: '#e8dcb0', titanium: '#eef2ff' };
    for (const o of world.objs) { g.fillStyle = col[o.type] || '#ffd25a'; g.fillRect(o.x * 2, o.y * 2, 2, 2); }
  }
  m.drawImage(mbase, 0, 0);
  for (const e of enemies) { m.fillStyle = e.kind === 'queen' ? '#ff6b8a' : '#ff4a4a'; const s = e.kind === 'queen' ? 4 : 2; m.fillRect(Math.round(e.px) * 2 - (s - 2) / 2, Math.round(e.py) * 2 - (s - 2) / 2, s, s); }
  for (const p of players) { m.fillStyle = p.me ? '#fff' : '#ffd25a'; m.fillRect(Math.round(p.px) * 2 - 1, Math.round(p.py) * 2 - 1, 4, 4); }
}
