// Draws the world on a 2D canvas. Pure drawing: it reads the client's view of the game and changes nothing.
import { ENEMY, ITEMS, OBJ, type EnemyKind, type ItemId, type SkillId } from '../shared/data.ts';
import { CRATER, DECK, FUNGAL, GROUND, H, VOID, W, WALL, World, hash, type WorldObj } from '../shared/world.ts';
import type { GroundView } from '../shared/protocol.ts';
import { ICON } from './icons.ts';

export const T = 36;         // size the character and object drawings were made for
export const TW = 72, TH = 36; // isometric tile: diamond width and height
const WALLH = 34;              // how tall outpost walls stand
const SPR = 1.35;              // sprites were drawn for 36px tiles; scale them up for the iso grid
/** Draw a sprite scaled up around the point it stands on. */
function big(cx: number, cy: number, f: () => void) { ctx.save(); ctx.translate(cx, cy); ctx.scale(SPR, SPR); ctx.translate(-cx, -cy); f(); ctx.restore(); }

/** World tile coordinates (the centre of tile x,y is x+.5, y+.5) to isometric screen space, before the camera. */
export const isoX = (wx: number, wy: number) => (wx - wy) * TW / 2;
export const isoY = (wx: number, wy: number) => (wx + wy) * TH / 2;
/** Camera offset that puts an entity standing on tile (px,py) in the middle of a cw×ch view. */
export function camFor(px: number, py: number, cw: number, ch: number) { return { x: isoX(px + .5, py + .5) - cw / 2, y: isoY(px + .5, py + .5) - ch / 2 - 10 }; }
/** Screen point (after the camera) back to the tile under it on the ground. */
export function screenToTile(sx: number, sy: number, camX: number, camY: number) {
  const ix = (sx + camX) / (TW / 2), iy = (sy + camY) / (TH / 2);
  return { x: Math.floor((ix + iy) / 2), y: Math.floor((iy - ix) / 2) };
}
/** Screen-space boxes of everything clickable drawn last frame, front-most last, so tall sprites can be clicked. */
export const hitBoxes: { x0: number; y0: number; x1: number; y1: number; tx: number; ty: number; d: number }[] = [];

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
/** Screen centre of something standing on tile (px,py). */
const scr = (px: number, py: number) => [isoX(px + .5, py + .5) - S.camX, isoY(px + .5, py + .5) - S.camY] as const;
const lastSx = new Map<string, number>(), faceOf = new Map<string, number>();
/** Which way a sprite faces on screen, from how it last moved across the screen. */
function screenFace(key: string, sx: number, fallback: number) { const l = lastSx.get(key); lastSx.set(key, sx); if (l !== undefined && Math.abs(sx - l) > .3) faceOf.set(key, Math.sign(sx - l)); return faceOf.get(key) ?? fallback; }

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
function diamond(cx: number, cy: number, w = TW / 2, h = TH / 2) { ctx.beginPath(); ctx.moveTo(cx, cy - h); ctx.lineTo(cx + w, cy); ctx.lineTo(cx, cy + h); ctx.lineTo(cx - w, cy); ctx.closePath(); }
const at = (x: number, y: number) => S.world.tile(x, y);
function drawFloor(x: number, y: number, cx: number, cy: number) {
  const i = y * W + x, t = S.world.map[i], sh = S.world.shade[i];
  // cliff faces where the ground drops into a chasm, on the two edges that face the viewer
  if (t !== WALL) {
    const D = 22;
    if (at(x, y + 1) === VOID) { ctx.fillStyle = '#211b2b'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, cy + TH / 2 + D); ctx.lineTo(cx - TW / 2, cy + D); ctx.fill(); }
    if (at(x + 1, y) === VOID) { ctx.fillStyle = '#2c2438'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, cy + D); ctx.lineTo(cx, cy + TH / 2 + D); ctx.fill(); }
  }
  if (t === GROUND) ctx.fillStyle = `hsl(270,13%,${27 + sh * 6}%)`;
  else if (t === CRATER) ctx.fillStyle = `hsl(266,15%,${19 + sh * 4}%)`;
  else if (t === FUNGAL) ctx.fillStyle = `hsl(285,22%,${17 + sh * 5}%)`;
  else ctx.fillStyle = '#26323a';
  diamond(cx, cy, TW / 2 + .6, TH / 2 + .4); ctx.fill();
  // light from the top-left: brighten the upper edges a touch
  ctx.strokeStyle = '#ffffff0c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy - TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.stroke();
  const u = hash(x, y) - .5, v = hash(y, x) - .5, u2 = hash(x + 5, y) - .5, v2 = hash(y + 5, x) - .5;
  if (t === GROUND) {
    ctx.fillStyle = `hsla(270,20%,${sh > .5 ? 45 : 16}%,.55)`;
    ctx.fillRect(cx + (u - v) * TW / 2 * .8, cy + (u + v) * TH / 2 * .8, 3, 2); ctx.fillRect(cx + (u2 - v2) * TW / 2 * .8, cy + (u2 + v2) * TH / 2 * .8, 2, 2);
  } else if (t === CRATER) {
    if (sh < .3) { ctx.strokeStyle = '#ffffff16'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, 18, 8, 0, 3.4, 6.1); ctx.stroke(); }
  } else if (t === FUNGAL) {
    ctx.fillStyle = u > 0 ? '#5fd4c455' : '#b07ae055'; ctx.beginPath(); ctx.ellipse(cx + (u - v) * TW * .35, cy + (u + v) * TH * .35, 2 + v2 * 2 + 1, 1.2 + v2 + .5, 0, 0, 7); ctx.fill();
  } else if (t === DECK) {
    ctx.strokeStyle = '#364750'; diamond(cx, cy, TW / 2 - 5, TH / 2 - 2.5); ctx.stroke();
    if ((x + y) % 5 === 0) { ctx.fillStyle = '#5fd4c430'; diamond(cx, cy, 8, 4); ctx.fill(); }
  }
}
function drawWall(x: number, y: number, cx: number, cy: number, fade: boolean) {
  const top = cy - WALLH;
  if (fade) ctx.globalAlpha = .28;
  // left (south-west) face, right (south-east) face, then the top
  const leftOpen = at(x, y + 1) !== WALL, rightOpen = at(x + 1, y) !== WALL;
  if (leftOpen) { ctx.fillStyle = '#1b252a'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, top + TH / 2); ctx.lineTo(cx - TW / 2, top); ctx.fill(); }
  if (rightOpen) { ctx.fillStyle = '#2a3940'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, top); ctx.lineTo(cx, top + TH / 2); ctx.fill(); }
  if (leftOpen && (x + y) % 3 === 0) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx - TW / 2 + 10, cy - 12); ctx.lineTo(cx - 10, cy + TH / 2 - 7); ctx.lineTo(cx - 10, cy + TH / 2 - 10); ctx.lineTo(cx - TW / 2 + 10, cy - 15); ctx.fill(); }
  if (rightOpen && (x + y) % 3 === 1) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx + 10, cy + TH / 2 - 7); ctx.lineTo(cx + TW / 2 - 10, cy - 12); ctx.lineTo(cx + TW / 2 - 10, cy - 15); ctx.lineTo(cx + 10, cy + TH / 2 - 10); ctx.fill(); }
  ctx.fillStyle = '#4a636a'; diamond(cx, top, TW / 2 + .5, TH / 2 + .3); ctx.fill();
  ctx.strokeStyle = '#6a8a92'; ctx.lineWidth = 1; diamond(cx, top, TW / 2 - 3, TH / 2 - 1.5); ctx.stroke();
  ctx.globalAlpha = 1;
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
  const [cx, cy] = scr(p.px, p.py);
  p = { ...p, face: screenFace('p' + p.id, cx + S.camX, p.face) };
  const w = p.w ? ITEMS[p.w] : null, ar = p.a ? ITEMS[p.a] : null, hm = p.h ? ITEMS[p.h] : null, lg = p.l ? ITEMS[p.l] : null;
  let tool: Tool | null = null;
  if (p.anim) { const slow = p.anim === 'forage' || p.anim === 'cook' || p.anim === 'tailor'; tool = { c: p.anim === 'mining' ? '#ffd25a' : p.anim === 'forage' ? '#5fd4c4' : p.anim === 'tailor' ? '#e8dcb0' : p.anim === 'cook' || p.anim === 'fab' || p.anim === 'refine' ? '#c8c2d6' : '#ff6b4a', w: 3, l: 12, a: Math.sin(t * (slow ? 6 : 20)) * (p.anim === 'forage' ? .6 : .15) }; }
  else if (w) { const sw = Math.max(0, 1 - (now - p.swingAt) / 300), sh = w.icon[0]; tool = sh === 'gun' ? { c: w.icon[1], w: 5, l: 12, a: .25 - sw * .5 } : { c: w.icon[1], w: sh === 'lance' ? 3 : sh === 'maul' ? 6 : 4, l: sh === 'lance' ? 20 : sh === 'maul' ? 16 : 14, a: -.6 + sw * 1.6 }; }
  drawHuman(cx, cy, ar ? ar.icon[1] : SUITS[p.id % SUITS.length], p.me ? '#5fd4c4' : '#ffd25a', p.face, p.moving ? p.walk : 0, tool, hm?.icon[1], lg?.icon[1]);
  if (p.anim && p.animAt >= 0) {
    const o = S.world.objs[p.animAt]; if (o) { const [tx, ty] = scr(o.x, o.y);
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
  const [cx, cy] = scr(e.px, e.py), sw = Math.max(0, 1 - (now - e.swingAt) / 300), f = screenFace('e' + e.id, cx + S.camX, e.face || 1);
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
  // tiles that can show up on screen: invert the four corners, with a margin for tall things
  const corners = [[0, 0], [cw, 0], [0, ch], [cw, ch]].map(([a, b]) => screenToTile(a, b, camX, camY));
  const x0 = Math.max(0, Math.min(...corners.map(c => c.x)) - 2), x1 = Math.min(W - 1, Math.max(...corners.map(c => c.x)) + 3);
  const y0 = Math.max(0, Math.min(...corners.map(c => c.y)) - 2), y1 = Math.min(H - 1, Math.max(...corners.map(c => c.y)) + 3);
  const vis = (cx: number, cy: number) => cx > -TW && cx < cw + TW && cy > -TH * 2 && cy < ch + WALLH + TH * 2;
  // ground, back to front
  for (let d = x0 + y0; d <= x1 + y1; d++) for (let x = Math.max(x0, d - y1); x <= Math.min(x1, d - y0); x++) {
    const y = d - x, tt = world.map[y * W + x]; if (tt === VOID || tt === WALL) continue;
    const [cx, cy] = scr(x, y); if (vis(cx, cy)) drawFloor(x, y, cx, cy);
  }
  if (S.hover) { const [hx, hy] = scr(S.hover.x, S.hover.y); ctx.strokeStyle = '#ffd25aaa'; ctx.lineWidth = 1.5; diamond(hx, hy, TW / 2 - 2, TH / 2 - 1); ctx.stroke(); }
  if (S.marker) { const a = 1 - (now - S.marker.t) / 700; if (a > 0) { const [mx, my] = scr(S.marker.x, S.marker.y); ctx.strokeStyle = `rgba(255,107,74,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - 8, my - 4); ctx.lineTo(mx + 8, my + 4); ctx.moveTo(mx + 8, my - 4); ctx.lineTo(mx - 8, my + 4); ctx.stroke(); } }
  // everything with height, sorted by depth (x+y) so nearer things cover farther ones
  const me = S.players.find(p => p.me);
  const [mex, mey] = me ? scr(me.px, me.py) : [-1e4, -1e4];
  const items: [number, () => void][] = [];
  hitBoxes.length = 0;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const i = y * W + x, [cx, cy] = scr(x, y); if (!vis(cx, cy)) continue;
    if (world.map[i] === WALL) {
      // walls between you and the camera turn see-through so you never lose your pilot behind them
      const fade = !!me && x + y > me.px + me.py && Math.abs(cx - mex) < TW * 1.6 && cy - mey > -10 && cy - mey < TH * 4;
      items.push([x + y, () => drawWall(x, y, cx, cy, fade)]);
    }
    const k = world.objAt[i];
    if (k >= 0) { const o = world.objs[k]; items.push([x + y + .01, () => big(cx, cy, () => drawObj(o, cx - T / 2, cy - T / 2 + 2, t))]); hitBoxes.push({ x0: cx - 26, y0: cy - 46, x1: cx + 26, y1: cy + 16, tx: x, ty: y, d: x + y }); }
  }
  for (const g of S.ground) { const [cx, cy] = scr(g.x, g.y); items.push([g.x + g.y - .2, () => { ctx.globalAlpha = g.mine ? 1 : .45; ctx.drawImage(ICON[g.item].c, cx - 10, cy - 12, 20, 20); ctx.globalAlpha = 1; }]); }
  for (const e of S.enemies) {
    const [cx, cy] = scr(e.px, e.py), bigE = e.kind === 'queen', big2 = big;
    items.push([e.px + e.py + .02, () => big2(cx, cy, () => drawEnemy(e, t, now))]);
    hitBoxes.push({ x0: cx - (bigE ? 54 : 24), y0: cy - (bigE ? 70 : 48), x1: cx + (bigE ? 54 : 24), y1: cy + 18, tx: Math.round(e.px), ty: Math.round(e.py), d: e.px + e.py + .02 });
  }
  for (const p of S.players) {
    const [cx, cy] = scr(p.px, p.py);
    items.push([p.px + p.py + .03, () => big(cx, cy, () => drawPlayer(p, t, now))]);
    if (!p.me) hitBoxes.push({ x0: cx - 16, y0: cy - 42, x1: cx + 16, y1: cy + 18, tx: Math.round(p.px), ty: Math.round(p.py), d: p.px + p.py + .03 });
  }
  items.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());
  hitBoxes.sort((a, b) => a.d - b.d);
  for (const b of S.bolts) {
    const [ax, ay] = scr(b.x0, b.y0), [bx, by] = scr(b.x1, b.y1), k = Math.min(1, (now - b.t) / 220);
    const x0 = ax, y0 = ay - 10, x1 = bx, y1 = by - 10;
    const hx = x0 + (x1 - x0) * k, hy = y0 + (y1 - y0) * k, tx = x0 + (x1 - x0) * Math.max(0, k - .25), ty = y0 + (y1 - y0) * Math.max(0, k - .25);
    ctx.save(); ctx.shadowColor = b.c; ctx.shadowBlur = 10; ctx.strokeStyle = b.c; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const s of S.splats) { const [sx, sy0] = scr(s.x, s.y), sy = sy0 - 22 - (now - s.t) / 60; ctx.fillStyle = s.d ? '#c8202a' : '#2e64c8'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(String(s.d), sx, sy + 1); }
  // soft vignette for depth
  const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .35, cw / 2, ch / 2, Math.max(cw, ch) * .75);
  vg.addColorStop(0, '#00000000'); vg.addColorStop(1, '#0000008a'); ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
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
