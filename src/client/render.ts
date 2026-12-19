// Draws the world on a 2D canvas. Pure drawing: it reads the client's view of the game and changes nothing.
import { ENEMY, ITEMS, OBJ, type EnemyKind, type ItemId, type SkillId } from '../shared/data.ts';
import { CRATER, DECK, DECOR, FUNGAL, GLASS, GROUND, H, ICE, LAVA, MOSS, PLASMA, VOID, W, WALL, WATER, World, hash, type DecorKind, type WorldObj } from '../shared/world.ts';
import type { GroundView } from '../shared/protocol.ts';
import { ICON } from './icons.ts';
import { drawLighting, drawParticles, type Light } from './fx.ts';

export const T = 36;         // size the character and object drawings were made for
export const TW = 72, TH = 36; // isometric tile: diamond width and height
const WALLH = 34;              // how tall outpost walls stand
const SPR = 1.35;              // sprites were drawn for 36px tiles; scale them up for the iso grid
/** Draw a sprite scaled up around the point it stands on. */
function big(cx: number, cy: number, f: () => void) { ctx.save(); ctx.translate(cx, cy); ctx.scale(SPR, SPR); ctx.translate(-cx, -cy); f(); ctx.restore(); }

// ---- camera rotation: the world is turned in 90° steps before it is projected ----
let rot = 0;
export const getRot = () => rot;
export function setRot(r: number) { rot = ((r % 4) + 4) % 4; }
/** World coordinates (continuous) to rotated coordinates. */
function rotPt(u: number, v: number): [number, number] {
  return rot === 0 ? [u, v] : rot === 1 ? [H - v, u] : rot === 2 ? [W - u, H - v] : [v, W - u];
}
/** Rotated coordinates back to world coordinates. */
function unrot(a: number, b: number): [number, number] {
  return rot === 0 ? [a, b] : rot === 1 ? [b, H - a] : rot === 2 ? [W - a, H - b] : [W - b, a];
}
/** The world tile that sits in front-left / front-right of a tile, as the camera currently sees it. */
function frontOf(x: number, y: number, side: 'l' | 'r'): [number, number] {
  const [a, b] = rotPt(x + .5, y + .5), [u, v] = side === 'l' ? unrot(a, b + 1) : unrot(a + 1, b);
  return [Math.floor(u), Math.floor(v)];
}
/** Depth of a world point for draw ordering: bigger is nearer the camera. */
const depth = (u: number, v: number) => { const [a, b] = rotPt(u, v); return a + b; };
/** World tile coordinates (the centre of tile x,y is x+.5, y+.5) to isometric screen space, before the camera. */
export const isoX = (wx: number, wy: number) => { const [a, b] = rotPt(wx, wy); return (a - b) * TW / 2; };
export const isoY = (wx: number, wy: number) => { const [a, b] = rotPt(wx, wy); return (a + b) * TH / 2; };
/** Camera offset that puts an entity standing on tile (px,py) in the middle of a cw×ch view. */
export function camFor(px: number, py: number, cw: number, ch: number) { return { x: isoX(px + .5, py + .5) - cw / 2, y: isoY(px + .5, py + .5) - ch / 2 - 10 }; }
/** Screen point (after the camera) back to the tile under it on the ground. */
export function screenToTile(sx: number, sy: number, camX: number, camY: number) {
  const ix = (sx + camX) / (TW / 2), iy = (sy + camY) / (TH / 2);
  const [u, v] = unrot((ix + iy) / 2, (iy - ix) / 2);
  return { x: Math.floor(u), y: Math.floor(v) };
}
/** Screen direction of world north, for the compass. */
export function northAngle() { return Math.atan2(isoY(0, -1) - isoY(0, 0), isoX(0, -1) - isoX(0, 0)); }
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
  splats: RSplat[]; bolts: RBolt[]; flash: number; dark: number; gateLit: boolean; superLit: boolean;
}

let ctx: CanvasRenderingContext2D;
let S: Scene;
/** Screen centre of something standing on tile (px,py). */
const scr = (px: number, py: number) => [isoX(px + .5, py + .5) - S.camX, isoY(px + .5, py + .5) - S.camY] as const;
const lastPos = new Map<string, [number, number]>(), faceOf = new Map<string, [number, boolean]>();
/** Which way a sprite faces on screen (left/right, and whether we see its back), from how it last moved. */
function screenFace(key: string, sx: number, sy: number, fallback: number): [number, boolean] {
  const l = lastPos.get(key); lastPos.set(key, [sx, sy]);
  if (l && Math.hypot(sx - l[0], sy - l[1]) > .3) faceOf.set(key, [Math.sign(sx - l[0]) || (faceOf.get(key)?.[0] ?? fallback), sy < l[1] - .1]);
  return faceOf.get(key) ?? [fallback, false];
}
/** Point a sprite toward a screen position (its target) without moving it. */
function faceToward(key: string, sx: number, sy: number, tx: number, ty: number) { faceOf.set(key, [Math.sign(tx - sx) || 1, ty < sy - 4]); }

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
    const [lx, ly] = frontOf(x, y, 'l'), [rx, ry] = frontOf(x, y, 'r');
    if (at(lx, ly) === VOID) { ctx.fillStyle = '#211b2b'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, cy + TH / 2 + D); ctx.lineTo(cx - TW / 2, cy + D); ctx.fill(); }
    if (at(rx, ry) === VOID) { ctx.fillStyle = '#2c2438'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, cy + D); ctx.lineTo(cx, cy + TH / 2 + D); ctx.fill(); }
  }
  if (t === GROUND) ctx.fillStyle = `hsl(270,13%,${27 + sh * 6}%)`;
  else if (t === CRATER) ctx.fillStyle = `hsl(266,15%,${19 + sh * 4}%)`;
  else if (t === FUNGAL) ctx.fillStyle = `hsl(285,22%,${17 + sh * 5}%)`;
  else if (t === ICE) ctx.fillStyle = `hsl(200,30%,${62 + sh * 10}%)`;
  else if (t === MOSS) ctx.fillStyle = `hsl(${158 + sh * 14},34%,${20 + sh * 6}%)`;
  else if (t === GLASS) ctx.fillStyle = `hsl(${262 + sh * 20},22%,${34 + sh * 10}%)`;
  else if (t === WATER) { const p = .5 + .5 * Math.sin(performance.now() / 900 + x * .5 + y * .3); ctx.fillStyle = `hsl(196,60%,${16 + p * 6}%)`; }
  else if (t === PLASMA) { const p = .5 + .5 * Math.sin(performance.now() / 500 + x * .6 - y * .4); ctx.fillStyle = `hsl(${300 + p * 20},90%,${48 + p * 10}%)`; }
  else if (t === LAVA) { const pulse = .5 + .5 * Math.sin(performance.now() / 600 + x * .7 + y * .4); ctx.fillStyle = `hsl(${18 + pulse * 10},100%,${45 + pulse * 10}%)`; }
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
  } else if (t === MOSS) {
    ctx.fillStyle = sh > .6 ? '#7dffb033' : '#0a2a1f66'; ctx.beginPath(); ctx.ellipse(cx + u * 34, cy + v * 12, 5, 2.5, 0, 0, 7); ctx.fill();
    if (sh > .85) { ctx.fillStyle = '#a8fff0aa'; ctx.beginPath(); ctx.arc(cx + u2 * 30, cy + v2 * 10, 1.5, 0, 7); ctx.fill(); }
  } else if (t === GLASS) {
    ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx + u * 30 - 10, cy + v * 10 + 3); ctx.lineTo(cx + u * 30, cy + v * 10 - 4); ctx.lineTo(cx + u * 30 + 9, cy + v * 10 + 2); ctx.stroke();
    if (sh > .75) { ctx.fillStyle = '#ff9ad855'; diamond(cx + u2 * 28, cy + v2 * 10, 5, 2.5); ctx.fill(); }
  } else if (t === WATER) {
    ctx.strokeStyle = '#7dffb022'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx + u * 24, cy + v * 8, 10, 3, 0, 0, 7); ctx.stroke();
  } else if (t === PLASMA) {
    ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.ellipse(cx + u * 30, cy + v * 12, 3 + sh * 4, 1.5 + sh * 2, 0, 0, 7); ctx.fill();
  } else if (t === ICE) {
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx + u * 30 - 8, cy + v * 10); ctx.lineTo(cx + u * 30 + 6, cy + v * 10 - 3); ctx.stroke();
    if (sh > .7) { ctx.fillStyle = '#ffffff88'; ctx.fillRect(cx + u2 * 40, cy + v2 * 14, 2, 2); }
  } else if (t === LAVA) {
    ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.ellipse(cx + u * 30, cy + v * 12, 4 + sh * 4, 2 + sh * 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a1e0a55'; ctx.beginPath(); ctx.ellipse(cx - u2 * 28, cy - v2 * 10, 6, 3, 0, 0, 7); ctx.fill();
  } else if (t === DECK) {
    ctx.strokeStyle = '#364750'; diamond(cx, cy, TW / 2 - 5, TH / 2 - 2.5); ctx.stroke();
    if ((x + y) % 5 === 0) { ctx.fillStyle = '#5fd4c430'; diamond(cx, cy, 8, 4); ctx.fill(); }
  }
}
function drawWall(x: number, y: number, cx: number, cy: number, fade: boolean) {
  if (S.world.ruinWall[y * W + x]) return drawRuin(x, y, cx, cy, fade);
  const top = cy - WALLH;
  if (fade) ctx.globalAlpha = .28;
  // left (south-west) face, right (south-east) face, then the top
  const [lx, ly] = frontOf(x, y, 'l'), [rx, ry] = frontOf(x, y, 'r'), leftOpen = at(lx, ly) !== WALL, rightOpen = at(rx, ry) !== WALL;
  if (leftOpen) { ctx.fillStyle = '#1b252a'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, top + TH / 2); ctx.lineTo(cx - TW / 2, top); ctx.fill(); }
  if (rightOpen) { ctx.fillStyle = '#2a3940'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, top); ctx.lineTo(cx, top + TH / 2); ctx.fill(); }
  if (leftOpen && (x + y) % 3 === 0) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx - TW / 2 + 10, cy - 12); ctx.lineTo(cx - 10, cy + TH / 2 - 7); ctx.lineTo(cx - 10, cy + TH / 2 - 10); ctx.lineTo(cx - TW / 2 + 10, cy - 15); ctx.fill(); }
  if (rightOpen && (x + y) % 3 === 1) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx + 10, cy + TH / 2 - 7); ctx.lineTo(cx + TW / 2 - 10, cy - 12); ctx.lineTo(cx + TW / 2 - 10, cy - 15); ctx.lineTo(cx + 10, cy + TH / 2 - 10); ctx.fill(); }
  ctx.fillStyle = '#4a636a'; diamond(cx, top, TW / 2 + .5, TH / 2 + .3); ctx.fill();
  ctx.strokeStyle = '#6a8a92'; ctx.lineWidth = 1; diamond(cx, top, TW / 2 - 3, TH / 2 - 1.5); ctx.stroke();
  ctx.globalAlpha = 1;
}
/** Old stone walls: weathered, uneven heights, no lights. */
function drawRuin(x: number, y: number, cx: number, cy: number, fade: boolean) {
  const hgt = WALLH * (.45 + .55 * hash(x * 3, y * 7)), top = cy - hgt;
  const tone = S.world.id === 'vesper' ? [150, 20] : S.world.id === 'zenith' ? [265, 18] : [35, 12];
  if (fade) ctx.globalAlpha = .28;
  const [lx, ly] = frontOf(x, y, 'l'), [rx, ry] = frontOf(x, y, 'r');
  const lo = !S.world.ruinWall[ly * W + lx] || at(lx, ly) !== WALL, ro = !S.world.ruinWall[ry * W + rx] || at(rx, ry) !== WALL;
  if (lo) { ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,20%)`; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, top + TH / 2); ctx.lineTo(cx - TW / 2, top); ctx.fill(); }
  if (ro) { ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,28%)`; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, top); ctx.lineTo(cx, top + TH / 2); ctx.fill(); }
  // mortar lines
  ctx.strokeStyle = '#0000003a'; ctx.lineWidth = 1;
  for (let k = 8; k < hgt; k += 9) { ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy - k); ctx.lineTo(cx, cy + TH / 2 - k); ctx.lineTo(cx + TW / 2, cy - k); ctx.stroke(); }
  ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,38%)`; diamond(cx, top, TW / 2 + .5, TH / 2 + .3); ctx.fill();
  if (S.world.id === 'vesper') { ctx.fillStyle = '#2e7a5299'; ctx.beginPath(); ctx.ellipse(cx - 6, top + 2, 16, 6, 0, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}

/** Scenery. Drawn at real iso size around the tile centre (cx, cy). */
function drawDecor(k: DecorKind, x: number, y: number, cx: number, cy: number, t: number, fade: boolean) {
  const u = hash(x * 3 + 1, y * 5 + 2) - .5, v = hash(y * 3 + 7, x * 5 + 1) - .5, ox = cx + u * 18, oy = cy + v * 8;
  if (fade) ctx.globalAlpha = .35;
  switch (k) {
    case 'pebbles': {
      const c = S.world.id === 'zenith' ? '#8a7ab8' : S.world.id === 'vesper' ? '#4a5a50' : '#5a5066';
      for (let n = 0; n < 4; n++) { ctx.fillStyle = n % 2 ? c : '#00000044'; const px = ox + (hash(x, n) - .5) * 30, py = oy + (hash(n, y) - .5) * 12; ctx.beginPath(); ctx.ellipse(px, py, 3 + hash(x + n, y) * 3, 2, 0, 0, 7); ctx.fill(); }
      break;
    }
    case 'boulder': {
      shadow(ox, oy + 4, 22, 8); const dark = S.world.id === 'kessra' ? ['#3a3344', '#4e465c', '#5e566e'] : ['#2e3a36', '#3e4e48', '#4e6058'];
      ctx.fillStyle = dark[0]; blob(ox, oy - 8, 20, x * 7 + y, 9); ctx.fill(); ctx.fillStyle = dark[1]; blob(ox - 3, oy - 12, 14, y * 5 + x, 8); ctx.fill();
      ctx.fillStyle = dark[2]; blob(ox - 6, oy - 16, 6, x + y * 3, 6); ctx.fill(); break;
    }
    case 'bones': {
      ctx.strokeStyle = '#d8d0c0aa'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox - 18, oy + 2); ctx.lineTo(ox + 16, oy - 2); ctx.stroke();
      for (let n = -2; n <= 2; n++) { ctx.beginPath(); ctx.arc(ox + n * 6, oy, 7, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
      ctx.fillStyle = '#d8d0c0aa'; ctx.beginPath(); ctx.ellipse(ox + 20, oy - 3, 5, 3.5, 0, 0, 7); ctx.fill(); break;
    }
    case 'debris': {
      for (let n = 0; n < 3; n++) { ctx.save(); ctx.translate(ox + (hash(x, n) - .5) * 28, oy + (hash(n, y) - .5) * 10); ctx.rotate(hash(x + n, y) * 3); ctx.fillStyle = n === 1 ? '#7a4a38' : '#5a5e6b'; ctx.fillRect(-6, -2, 12, 4); ctx.fillStyle = '#ffffff22'; ctx.fillRect(-6, -2, 12, 1); ctx.restore(); }
      break;
    }
    case 'beacon': {
      shadow(cx, cy + 3, 10, 4); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(cx - 2, cy - 44, 4, 46); ctx.fillStyle = '#5a5e6b';
      ctx.beginPath(); ctx.moveTo(cx - 10, cy + 2); ctx.lineTo(cx, cy - 10); ctx.lineTo(cx + 10, cy + 2); ctx.fill();
      ctx.strokeStyle = '#8a8f9c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx + 5, cy - 34, 8, 4, -.5, 0, Math.PI); ctx.stroke();
      if ((t * 1.3 + x) % 2 < .4) { ctx.save(); ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff4a4a'; ctx.beginPath(); ctx.arc(cx, cy - 46, 3, 0, 7); ctx.fill(); ctx.restore(); }
      break;
    }
    case 'shrooms': {
      ctx.save(); ctx.shadowBlur = 6;
      for (let n = 0; n < 3; n++) { const px = ox + (hash(x, n) - .5) * 24, py = oy + (hash(n, y) - .5) * 8, c = hash(x + n, y + n) > .5 ? '#5fd4c4' : '#c89aff', r = 3 + hash(n, x) * 3; ctx.shadowColor = c; ctx.fillStyle = '#d9e8ef'; ctx.fillRect(px - 1, py - r, 2, r); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(px, py - r, r, r * .6, 0, Math.PI, 0); ctx.fill(); }
      ctx.restore(); break;
    }
    case 'bigshroom': {
      shadow(cx, cy + 3, 20, 7); const c = hash(x, y) > .5 ? '#9a5ad0' : '#3fa8a0', sw = Math.sin(t * .8 + x) * 1.5;
      ctx.fillStyle = '#c8c0d8'; ctx.beginPath(); ctx.moveTo(cx - 5, cy + 2); ctx.quadraticCurveTo(cx - 2 + sw, cy - 20, cx - 3 + sw, cy - 38); ctx.lineTo(cx + 4 + sw, cy - 38); ctx.quadraticCurveTo(cx + 4 + sw, cy - 20, cx + 6, cy + 2); ctx.fill();
      ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 14; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx + sw, cy - 38, 26, 13, 0, Math.PI, 0); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#00000033'; ctx.beginPath(); ctx.ellipse(cx + sw, cy - 38, 26, 5, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#ffffffaa'; for (let n = 0; n < 5; n++) { ctx.beginPath(); ctx.arc(cx + sw - 16 + n * 8, cy - 44 - (n % 2) * 4, 2, 0, 7); ctx.fill(); }
      break;
    }
    case 'basalt': {
      shadow(cx, cy + 3, 18, 6);
      for (const [dx, h] of [[-9, 22 + u * 10], [0, 34 + v * 12], [9, 18 + u * 8]] as [number, number][]) {
        ctx.fillStyle = '#1e1a22'; ctx.fillRect(cx + dx - 5, cy - h, 10, h + 2); ctx.fillStyle = '#2e2832'; ctx.fillRect(cx + dx - 5, cy - h, 10, 3);
        ctx.fillStyle = `rgba(255,${110 + 40 * Math.sin(t * 2 + dx) | 0},40,.8)`; ctx.fillRect(cx + dx - 1, cy - h * .6, 2, h * .4);
      }
      break;
    }
    case 'vent': {
      ctx.fillStyle = '#1e1a22'; ctx.beginPath(); ctx.ellipse(ox, oy, 12, 5, 0, 0, 7); ctx.fill();
      const p = .5 + .5 * Math.sin(t * 3 + x); ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 8; ctx.fillStyle = `rgba(255,${120 + 80 * p | 0},50,.9)`; ctx.beginPath(); ctx.ellipse(ox, oy, 6, 2.5, 0, 0, 7); ctx.fill(); ctx.restore(); break;
    }
    case 'spire': {
      shadow(cx, cy + 3, 14, 5); ctx.save(); ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 8;
      for (const [dx, h, w] of [[-6, 30, 6], [3, 48 + u * 10, 8], [10, 22, 5]] as [number, number, number][]) { ctx.fillStyle = '#a8d8ec'; ctx.beginPath(); ctx.moveTo(cx + dx - w, cy + 2); ctx.lineTo(cx + dx, cy - h); ctx.lineTo(cx + dx + w, cy + 2); ctx.fill(); ctx.fillStyle = '#f2fdffcc'; ctx.beginPath(); ctx.moveTo(cx + dx - 2, cy); ctx.lineTo(cx + dx, cy - h + 4); ctx.lineTo(cx + dx + 1, cy); ctx.fill(); }
      ctx.restore(); break;
    }
    case 'drift': { ctx.fillStyle = '#f2fdffaa'; ctx.beginPath(); ctx.ellipse(ox, oy, 16, 5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.ellipse(ox - 4, oy - 2, 8, 2.5, 0, 0, 7); ctx.fill(); break; }
    case 'fern': {
      ctx.strokeStyle = hash(x, y) > .5 ? '#3e9a6a' : '#2e7a52'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let n = 0; n < 6; n++) { const a = -Math.PI / 2 + (n - 2.5) * .38, sw = Math.sin(t * 1.4 + n + x) * .06; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.quadraticCurveTo(ox + Math.cos(a + sw) * 10, oy + Math.sin(a + sw) * 12, ox + Math.cos(a + sw) * 18, oy + Math.sin(a + sw) * 10 + 4); ctx.stroke(); }
      break;
    }
    case 'tree': {
      shadow(cx, cy + 3, 26, 9); const sw = Math.sin(t * .6 + x * .3) * 2;
      ctx.fillStyle = '#2a3a30'; ctx.beginPath(); ctx.moveTo(cx - 6, cy + 2); ctx.lineTo(cx - 3 + sw * .3, cy - 40); ctx.lineTo(cx + 3 + sw * .3, cy - 40); ctx.lineTo(cx + 6, cy + 2); ctx.fill();
      ctx.fillStyle = '#163a2c'; blob(cx + sw, cy - 50, 26, x * 5 + y, 10); ctx.fill(); ctx.fillStyle = '#1e5a40'; blob(cx - 4 + sw, cy - 56, 19, y * 7 + x, 9); ctx.fill(); ctx.fillStyle = '#2e7a52'; blob(cx - 8 + sw, cy - 62, 10, x + y, 8); ctx.fill();
      ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 8; ctx.fillStyle = '#c8ffd8';
      for (let n = 0; n < 3; n++) { ctx.beginPath(); ctx.arc(cx + sw - 14 + hash(x, n) * 28, cy - 40 - hash(n, y) * 20, 2, 0, 7); ctx.fill(); }
      ctx.restore(); break;
    }
    case 'bloom': {
      ctx.strokeStyle = '#3e9a6a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy - 9); ctx.stroke();
      const c = hash(x, y) > .5 ? '#ffd25a' : '#ff9ad8'; ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 8; ctx.fillStyle = c;
      for (let n = 0; n < 5; n++) { const a = n / 5 * Math.PI * 2 + t * .2; ctx.beginPath(); ctx.ellipse(ox + Math.cos(a) * 3, oy - 10 + Math.sin(a) * 1.5, 2.5, 1.5, a, 0, 7); ctx.fill(); }
      ctx.restore(); break;
    }
    case 'reeds': {
      ctx.strokeStyle = '#5a8a5a'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      for (let n = 0; n < 7; n++) { const bx = ox - 10 + n * 3.4, sw = Math.sin(t * 1.6 + n + y) * 2; ctx.beginPath(); ctx.moveTo(bx, oy + 2); ctx.lineTo(bx + sw, oy - 10 - (n % 3) * 4); ctx.stroke(); }
      ctx.fillStyle = '#7a5a3a'; ctx.fillRect(ox - 4, oy - 16, 2, 5); break;
    }
    case 'shard': {
      shadow(cx, cy + 3, 18, 6); ctx.save(); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 14;
      for (const [dx, h, w, c] of [[-8, 28, 7, '#8a6ac8'], [2, 52 + u * 12, 10, '#c89aff'], [11, 24, 6, '#ff9ad8']] as [number, number, number, string][]) {
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(cx + dx - w, cy + 2); ctx.lineTo(cx + dx - w * .6, cy - h * .8); ctx.lineTo(cx + dx, cy - h); ctx.lineTo(cx + dx + w * .6, cy - h * .8); ctx.lineTo(cx + dx + w, cy + 2); ctx.fill();
        ctx.fillStyle = '#ffffff88'; ctx.beginPath(); ctx.moveTo(cx + dx - 2, cy - 2); ctx.lineTo(cx + dx, cy - h + 3); ctx.lineTo(cx + dx + 1, cy - 2); ctx.fill();
      }
      ctx.restore(); break;
    }
    case 'prism': {
      const b = Math.sin(t * 1.5 + x + y) * 3; ctx.fillStyle = '#00000044'; ctx.beginPath(); ctx.ellipse(ox, oy + 2, 6, 2, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 10; ctx.translate(ox, oy - 14 + b); ctx.rotate(t * .7 + x);
      ctx.fillStyle = '#ffd8f0'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 0); ctx.lineTo(0, 6); ctx.lineTo(-4, 0); ctx.fill(); ctx.restore(); break;
    }
  }
  ctx.globalAlpha = 1;
}
const DECOR_LIGHT: Partial<Record<DecorKind, [number, string, number]>> = {
  bigshroom: [80, '#c89aff', .6], basalt: [50, '#ff7a3a', .5], vent: [45, '#ff7a3a', .5], shard: [80, '#ff9ad8', .65], tree: [50, '#7dffb0', .35],
  beacon: [36, '#ff4a4a', .45], bloom: [30, '#ffd25a', .35], prism: [34, '#ff9ad8', .4], shrooms: [36, '#5fd4c4', .4], spire: [40, '#9ee8ff', .35],
};
const TALL = new Set<DecorKind>(['tree', 'bigshroom', 'shard', 'spire', 'beacon', 'basalt', 'boulder']);

function drawObj(o: WorldObj, sx: number, sy: number, t: number) {
  const cx = sx + T / 2, cy = sy + T / 2, d = OBJ[o.type], dep = S.dep.has(o.id);
  if (o.type === 'ferrite' || o.type === 'cobalt' || o.type === 'titanium' || o.type === 'aurium' || o.type === 'iridium' || o.type === 'viridium' || o.type === 'voidsteel') {
    if (dep) { ctx.fillStyle = '#5c5466'; blob(cx - 6, cy + 6, 6, o.x + o.y, 6); ctx.fill(); blob(cx + 7, cy + 4, 4, o.x * 3, 6); ctx.fill(); return; }
    shadow(cx, cy + 10, 15);
    const c = o.type === 'ferrite' ? ['#7a4a38', '#a85d3a', '#e09a6a'] : o.type === 'cobalt' ? ['#334a78', '#4a6fc2', '#9cc0ff'] : o.type === 'aurium' ? ['#6a5530', '#9a7c3a', '#ffe08a'] : o.type === 'iridium' ? ['#3a3258', '#5c4f8c', '#d8ccff'] : o.type === 'viridium' ? ['#1e4a34', '#2e7a52', '#7dffb0'] : o.type === 'voidsteel' ? ['#15121e', '#2a2438', '#b8a8ff'] : ['#2e2a36', '#4a4656', '#eef2ff'];
    ctx.fillStyle = c[0]; blob(cx, cy, 16, o.x * 7 + o.y); ctx.fill(); ctx.fillStyle = c[1]; blob(cx - 2, cy - 3, 11, o.y * 5 + o.x); ctx.fill();
    ctx.fillStyle = c[2]; for (let k = 0; k < 4; k++) ctx.fillRect(cx - 8 + hash(o.x, k) * 14, cy - 8 + hash(k, o.y) * 12, 3, 3);
    return;
  }
  if (o.type === 'xenite' || o.type === 'emberite' || o.type === 'cryonite' || o.type === 'solarite' || o.type === 'starcore') {
    const [base, hi, glow] = o.type === 'xenite' ? ['#3fbfa0', '#b8ffe9', '#6ff0c8'] : o.type === 'emberite' ? ['#c8401a', '#ffd25a', '#ff7a3a'] : o.type === 'solarite' ? ['#c8941a', '#fff4c8', '#ffd25a'] : o.type === 'starcore' ? ['#c84a9a', '#ffffff', '#ff9ad8'] : ['#6ab8d8', '#f2fdff', '#9ee8ff'];
    if (dep) { ctx.fillStyle = o.type === 'emberite' ? '#4a2a22' : o.type === 'cryonite' ? '#4a6070' : '#3a5c56'; blob(cx, cy + 6, 7, o.x, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3 + o.x);
    for (const [ox, h, w] of (o.type === 'cryonite' ? [[-6, 30, 5], [3, 40, 6], [10, 24, 5]] : [[-7, 22, 7], [3, 30, 8], [10, 18, 6]])) {
      ctx.fillStyle = base; ctx.beginPath(); ctx.moveTo(cx + ox - w, cy + 10); ctx.lineTo(cx + ox, cy + 10 - h); ctx.lineTo(cx + ox + w, cy + 10); ctx.fill();
      ctx.fillStyle = hi; ctx.beginPath(); ctx.moveTo(cx + ox - 2, cy + 8); ctx.lineTo(cx + ox, cy + 12 - h); ctx.lineTo(cx + ox + 1, cy + 8); ctx.fill();
    }
    ctx.restore(); return;
  }
  if (o.type === 'wreck' || o.type === 'hulk' || o.type === 'cruiser' || o.type === 'ark') {
    const k = o.type === 'hulk' ? 1.5 : o.type === 'wreck' ? 1 : 1.7;
    const [body, top, fin, blink] = o.type === 'cruiser' ? ['#3e4a46', '#56665e', '#6a7a70', '#7dffb0'] : o.type === 'ark' ? ['#8a7a5a', '#c8b88a', '#e8dcb0', '#ff9ad8'] : ['#5a5e6b', '#7d8292', '#8a8f9c', '#ff6b4a'];
    if (dep) { ctx.fillStyle = '#3d3f48'; ctx.fillRect(cx - 8 * k, cy + 2, 16 * k, 6); return; }
    shadow(cx, cy + 10, 16 * k); ctx.save(); ctx.translate(cx, cy); ctx.rotate((hash(o.x, o.y) - .5) * .8);
    ctx.fillStyle = body; ctx.fillRect(-15 * k, -7 * k, 30 * k, 14 * k); ctx.fillStyle = top; ctx.fillRect(-15 * k, -7 * k, 30 * k, 4 * k);
    ctx.fillStyle = '#2a2c33'; ctx.fillRect(-6 * k, -2 * k, 8 * k, 7 * k);
    ctx.fillStyle = fin; ctx.beginPath(); ctx.moveTo(10 * k, -7 * k); ctx.lineTo(19 * k, -14 * k); ctx.lineTo(16 * k, -5 * k); ctx.fill();
    if (o.type === 'cruiser') { ctx.fillStyle = '#2e7a52aa'; ctx.beginPath(); ctx.ellipse(-8 * k, -6 * k, 8 * k, 3 * k, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(4 * k, -12 * k, 3 * k, 6 * k); }
    if (o.type === 'ark') { ctx.fillStyle = '#c89aff66'; ctx.fillRect(-12 * k, -5 * k, 6 * k, 3 * k); ctx.fillRect(4 * k, -5 * k, 6 * k, 3 * k); }
    if (Math.sin(t * 4 + o.x) > .3) { ctx.fillStyle = blink; ctx.shadowColor = blink; ctx.shadowBlur = 8; ctx.fillRect(-12 * k, -4 * k, 3, 3); }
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
  if (o.type === 'lumen') {
    if (dep) { ctx.fillStyle = '#2a4a40'; ctx.fillRect(cx - 3, cy - 4, 6, 14); return; }
    shadow(cx, cy + 12, 14); ctx.fillStyle = '#2a4a40'; ctx.fillRect(cx - 3, cy - 14, 6, 26);
    ctx.fillStyle = '#1e5a48'; blob(cx, cy - 20, 15, o.x * 5, 9); ctx.fill();
    ctx.save(); ctx.shadowColor = '#a8fff0'; ctx.shadowBlur = 8; ctx.strokeStyle = '#a8fff0'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) { const bx = cx - 12 + k * 5, sw = Math.sin(t * 1.5 + k + o.y) * 2; ctx.beginPath(); ctx.moveTo(bx, cy - 16); ctx.lineTo(bx + sw, cy - 2 - (k % 3) * 3); ctx.stroke(); }
    ctx.restore(); return;
  }
  if (o.type === 'glowfruit') {
    if (dep) { ctx.fillStyle = '#1e4a34'; blob(cx, cy + 4, 9, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 13); ctx.fillStyle = '#1e4a34'; blob(cx, cy, 14, o.x * 3, 9); ctx.fill(); ctx.fillStyle = '#2e7a52'; blob(cx - 2, cy - 4, 10, o.y * 5, 8); ctx.fill();
    ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 10; ctx.fillStyle = '#c8ffd8';
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(cx - 9 + hash(o.x, k) * 18, cy - 9 + hash(k, o.y) * 14, 3, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'starbloom') {
    if (dep) { ctx.fillStyle = '#3a3048'; ctx.fillRect(cx - 1, cy - 2, 2, 12); return; }
    shadow(cx, cy + 11, 9); ctx.strokeStyle = '#6a5a8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy - 8); ctx.stroke();
    ctx.save(); ctx.translate(cx, cy - 10); ctx.rotate(t * .3); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 12;
    for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.fillStyle = k % 2 ? '#ff9ad8' : '#ffe0f4'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(3, -9); ctx.lineTo(0, -12); ctx.lineTo(-3, -9); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 7); ctx.fill(); ctx.restore(); return;
  }
  if (o.type === 'stargate' || o.type === 'supergate') {
    const big = o.type === 'supergate' ? 1.35 : 1, R = 24 * big, active = o.type === 'supergate' ? S.superLit : S.gateLit;
    shadow(cx, cy + 12, 26 * big, 9 * big);
    ctx.fillStyle = '#2a2a38'; ctx.fillRect(cx - 20 * big, cy + 4, 40 * big, 8);
    ctx.save(); ctx.translate(cx, cy - R + 6);
    if (active) { const g = ctx.createRadialGradient(0, 0, 2, 0, 0, R - 4); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.5, o.type === 'supergate' ? '#ff9ad899' : '#5fd4c499'); g.addColorStop(1, '#5fd4c400'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R - 4, R - 4, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1.5; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, (R - 6) * ((t * .4 + k / 3) % 1), 0, 7); ctx.stroke(); } }
    ctx.strokeStyle = '#5a5a70'; ctx.lineWidth = 7 * big; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#8a8aa8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R + 2.5 * big, 0, 7); ctx.stroke();
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2 + (active ? t * .2 : 0); ctx.fillStyle = active ? (o.type === 'supergate' ? '#ff9ad8' : '#5fd4c4') : '#3a3a4a'; ctx.beginPath(); ctx.arc(Math.cos(a) * R, Math.sin(a) * R, 2.5 * big, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'emberroot') {
    if (dep) { ctx.fillStyle = '#3a2a24'; ctx.fillRect(cx - 6, cy + 6, 12, 3); return; }
    shadow(cx, cy + 11, 11); ctx.fillStyle = '#4a2a22'; blob(cx, cy + 8, 9, o.x, 7); ctx.fill();
    ctx.strokeStyle = '#ff8f3a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) { const bx = cx - 8 + k * 4, sw = Math.sin(t * 2 + k) * 2; ctx.beginPath(); ctx.moveTo(bx, cy + 8); ctx.quadraticCurveTo(bx + sw, cy - 2, bx + sw * 2, cy - 8 - (k % 2) * 4); ctx.stroke(); }
    return;
  }
  if (o.type === 'frostberry') {
    if (dep) { ctx.fillStyle = '#4a6070'; blob(cx, cy + 6, 8, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 13); ctx.fillStyle = '#3a6878'; blob(cx, cy + 1, 13, o.x * 3, 9); ctx.fill(); ctx.fillStyle = '#5a8a9a'; blob(cx - 2, cy - 3, 9, o.y * 5, 8); ctx.fill();
    ctx.save(); ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 6; ctx.fillStyle = '#dff6ff';
    for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(cx - 9 + hash(o.x, k) * 18, cy - 8 + hash(k, o.y) * 14, 2.2, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'pad') {
    ctx.fillStyle = '#26323a'; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 17, 8, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 14; ctx.strokeStyle = '#5fd4c4'; ctx.lineWidth = 2;
    const pr = .6 + .4 * Math.sin(t * 2.5); ctx.beginPath(); ctx.ellipse(cx, cy + 6, 14, 6.5, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = pr * .5; ctx.beginPath(); ctx.ellipse(cx, cy + 6 - pr * 14, 10 * pr, 4.5 * pr, 0, 0, 7); ctx.stroke(); ctx.restore();
    return;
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
/** A pilot seen from the front or back, facing left (-1) or right (1). walk drives the stride; lunge pushes the body toward the target. */
function drawHuman(cx: number, cy: number, suit: string, visor: string, face: number, walk: number, tool: Tool | null, helm?: string, legs?: string, back = false, moving = false, lunge = 0) {
  const st = moving ? Math.sin(walk) : 0, bob = moving ? Math.abs(Math.cos(walk)) * 2 : 0;
  cx += face * lunge * 3; cy -= bob;
  shadow(cx, cy + 13 + bob, 10);
  // legs: alternate stride
  ctx.fillStyle = legs || '#2a2438';
  ctx.fillRect(cx - 6, cy + 2, 5, 11 + st * 2.5); ctx.fillRect(cx + 1, cy + 2, 5, 11 - st * 2.5);
  ctx.fillStyle = '#18141f'; ctx.fillRect(cx - 6, cy + 11 + st * 2.5, 5, 2); ctx.fillRect(cx + 1, cy + 11 - st * 2.5, 5, 2);
  // backpack: behind the body from the front, on top of it from the back
  const pack = () => { ctx.fillStyle = '#3a3350'; if (back) { ctx.fillRect(cx - 6, cy - 11, 12, 12); ctx.fillStyle = '#5fd4c466'; ctx.fillRect(cx - 4, cy - 8, 8, 2); } else ctx.fillRect(cx - face * 10 - 2, cy - 10, 6, 13); };
  if (!back) pack();
  // arms swing opposite to the legs
  ctx.fillStyle = suit; ctx.save(); ctx.filter = 'brightness(.8)';
  ctx.fillRect(cx - 11, cy - 10 - st * 2, 4, 11); ctx.fillRect(cx + 7, cy - 10 + st * 2, 4, 11); ctx.restore();
  ctx.fillStyle = suit; ctx.beginPath(); ctx.roundRect(cx - 8, cy - 12, 16, 16, 4); ctx.fill();
  if (back) pack();
  ctx.fillStyle = helm || suit; ctx.beginPath(); ctx.arc(cx, cy - 17, 8, 0, 7); ctx.fill();
  if (helm) { ctx.fillStyle = '#0005'; ctx.fillRect(cx - 8, cy - 18, 16, 2); }
  if (!back) { ctx.fillStyle = visor; ctx.beginPath(); ctx.ellipse(cx + face * 3, cy - 17, 4.5, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff88'; ctx.fillRect(cx + face * 3 - 2, cy - 19, 2, 2); }
  else { ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.arc(cx, cy - 16, 6, 0, Math.PI); ctx.fill(); }
  if (tool) {
    const draw = () => { ctx.save(); ctx.translate(cx + face * 9, cy - 4); ctx.rotate(face * tool.a); ctx.strokeStyle = tool.c; ctx.lineWidth = tool.w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(face * tool.l, -4); ctx.stroke(); ctx.restore(); };
    draw(); // tools are held in front either way: from behind they still show past the shoulder
  }
}
const SUITS = ['#e8e4f0', '#ffd2a8', '#c8e8ff', '#e6c8ff', '#d4f5c8', '#ffc8d6'];
function drawPlayer(p: RPlayer, t: number, now: number) {
  const [cx, cy] = scr(p.px, p.py);
  let [face, back] = screenFace('p' + p.id, cx + S.camX, cy + S.camY, p.face);
  if (!p.moving && p.animAt >= 0 && p.anim) { const o = S.world.objs[p.animAt]; if (o) { const [ox, oy] = scr(o.x, o.y); faceToward('p' + p.id, cx, cy, ox, oy); [face, back] = faceOf.get('p' + p.id)!; } }
  const w = p.w ? ITEMS[p.w] : null, ar = p.a ? ITEMS[p.a] : null, hm = p.h ? ITEMS[p.h] : null, lg = p.l ? ITEMS[p.l] : null;
  let tool: Tool | null = null;
  if (p.anim) { const slow = p.anim === 'forage' || p.anim === 'cook' || p.anim === 'tailor'; tool = { c: p.anim === 'mining' ? '#ffd25a' : p.anim === 'forage' ? '#5fd4c4' : p.anim === 'tailor' ? '#e8dcb0' : p.anim === 'cook' || p.anim === 'fab' || p.anim === 'refine' ? '#c8c2d6' : '#ff6b4a', w: 3, l: 12, a: Math.sin(t * (slow ? 6 : 20)) * (p.anim === 'forage' ? .6 : .15) }; }
  else if (w) { const sw = Math.max(0, 1 - (now - p.swingAt) / 300), sh = w.icon[0]; tool = sh === 'gun' ? { c: w.icon[1], w: 5, l: 12, a: .25 - sw * .5 } : { c: w.icon[1], w: sh === 'lance' ? 3 : sh === 'maul' ? 6 : 4, l: sh === 'lance' ? 20 : sh === 'maul' ? 16 : 14, a: -.6 + sw * 1.6 }; }
  const lunge = w && !p.anim ? Math.max(0, 1 - (now - p.swingAt) / 250) : 0;
  drawHuman(cx, cy, ar ? ar.icon[1] : SUITS[p.id % SUITS.length], p.me ? '#5fd4c4' : '#ffd25a', face, p.walk, tool, hm?.icon[1], lg?.icon[1], back, p.moving, w?.range ? 0 : lunge);
  if (p.anim && p.animAt >= 0) {
    const o = S.world.objs[p.animAt]; if (o) { const [tx, ty] = scr(o.x, o.y);
      for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#ffd25a' : '#ff6b4a'; ctx.fillRect(tx - (tx - cx) * .35 + (Math.random() - .5) * 12, ty - (ty - cy) * .35 + (Math.random() - .5) * 12, 2, 2); } }
  }
}
/** Names, health bars and chat drawn after the lighting, so they stay readable at night. */
function drawPlayerTags(p: RPlayer, now: number) {
  const [cx, cy0] = scr(p.px, p.py), cy = cy0 - 14;
  if (p.fight || p.hp < p.max) bar(cx, cy - 34, p.hp / p.max);
  ctx.font = '600 12px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000a'; ctx.fillText(p.name, cx + 1, cy - 37); ctx.fillStyle = p.me ? '#5fd4c4' : '#fff'; ctx.fillText(p.name, cx, cy - 38);
  if (p.say && p.say.until > now) {
    ctx.font = '700 14px Inter,sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(p.say.text, cx + 1, cy - 53); ctx.fillStyle = '#ffd25a'; ctx.fillText(p.say.text, cx, cy - 54);
  }
}
function drawEnemyTags(e: REnemy) {
  const [cx, cy0] = scr(e.px, e.py), cy = cy0 - 14, full = ENEMY[e.kind].hp;
  if (ENEMY[e.kind].boss) {
    const nm = ENEMY[e.kind].name, top = e.kind === 'sovereign' ? 120 : e.kind === 'warden' || e.kind === 'hydra' ? 96 : 74;
    ctx.fillStyle = '#600'; ctx.fillRect(cx - 50, cy - top, 100, 7); ctx.fillStyle = '#3f3'; ctx.fillRect(cx - 50, cy - top, 100 * Math.max(0, e.hp / full), 7);
    ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#000a'; ctx.fillText(nm, cx + 1, cy - top - 5); ctx.fillStyle = ({ warden: '#9ee8ff', hydra: '#7dffb0', sovereign: '#ffe08a' } as Record<string, string>)[e.kind] ?? '#ff6b8a'; ctx.fillText(nm, cx, cy - top - 6);
  } else if (e.fight || e.hp < full) bar(cx, cy - (e.kind === 'sentinel' || e.kind === 'stalker' || e.kind === 'golem' ? 52 : 38), e.hp / full);
}
function drawEnemy(e: REnemy, t: number, now: number) {
  const [cx, cy] = scr(e.px, e.py), sw = Math.max(0, 1 - (now - e.swingAt) / 300), f = screenFace('e' + e.id, cx + S.camX, cy + S.camY, e.face || 1)[0];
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
  } else if (e.kind === 'rat') {
    const sc = Math.sin(t * 14 + e.hx) * 1.5; shadow(cx, cy + 10, 10);
    ctx.strokeStyle = '#8a6a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - f * 8, cy + 4); ctx.quadraticCurveTo(cx - f * 16, cy + 2, cx - f * 18, cy - 4 + sc); ctx.stroke();
    ctx.fillStyle = '#6a5a5a'; ctx.beginPath(); ctx.ellipse(cx, cy + 3, 10, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a6a6a'; ctx.beginPath(); ctx.ellipse(cx + f * 8, cy + 1, 5, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8a0a0'; ctx.beginPath(); ctx.arc(cx + f * 6, cy - 3, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(cx + f * 10 - 1, cy - 1, 2, 2);
  } else if (e.kind === 'hound') {
    const run = Math.sin(t * 10 + e.hx) * 3; shadow(cx, cy + 12, 16);
    ctx.fillStyle = '#3a1e1a'; for (const lx of [-9, -4, 4, 9]) ctx.fillRect(cx + lx - 1.5, cy + 2, 3, 10 + (lx < 0 ? run : -run) * .4);
    ctx.fillStyle = '#5a2a1e'; ctx.beginPath(); ctx.ellipse(cx, cy - 2, 14, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 10; ctx.strokeStyle = '#ff7a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 10, cy - 6); ctx.lineTo(cx - 3, cy - 3); ctx.lineTo(cx + 4, cy - 7); ctx.lineTo(cx + 9, cy - 4); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#5a2a1e'; ctx.beginPath(); ctx.ellipse(cx + f * 15, cy - 6 - sw * 2, 7, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + f * 18 - 1, cy - 8 - sw * 2, 2, 2);
    if (sw > .2) { ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffb35a'; ctx.beginPath(); ctx.arc(cx + f * 24, cy - 6, 4 * sw, 0, 7); ctx.fill(); ctx.restore(); }
  } else if (e.kind === 'wraith') {
    const fl = Math.sin(t * 2 + e.hx) * 4;
    ctx.save(); ctx.globalAlpha = .85; ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 16;
    const g = ctx.createLinearGradient(0, cy - 36 + fl, 0, cy + 10); g.addColorStop(0, '#e8fbff'); g.addColorStop(1, '#9ee8ff00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 12, cy + 10); ctx.quadraticCurveTo(cx - 16, cy - 20 + fl, cx, cy - 36 + fl); ctx.quadraticCurveTo(cx + 16, cy - 20 + fl, cx + 12, cy + 10); ctx.fill();
    ctx.restore(); ctx.fillStyle = '#1a3a4a'; ctx.fillRect(cx + f * 2 - 5, cy - 26 + fl, 3, 4); ctx.fillRect(cx + f * 2 + 2, cy - 26 + fl, 3, 4);
    ctx.strokeStyle = '#dff6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 8, cy - 14 + fl); ctx.lineTo(cx + f * (16 + sw * 8), cy - 6 + fl); ctx.stroke();
  } else if (e.kind === 'stinger') {
    const hov = Math.sin(t * 6 + e.hx) * 3, wing = Math.sin(t * 40) * 6; shadow(cx, cy + 12, 10);
    ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = '#d8fff0'; ctx.beginPath(); ctx.ellipse(cx - 6, cy - 18 + hov, 8, 4 + wing * .3, -.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + 6, cy - 18 + hov, 8, 4 - wing * .3, .5, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#2e7a52'; ctx.beginPath(); ctx.ellipse(cx, cy - 12 + hov, 7, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.ellipse(cx - f * 8, cy - 9 + hov, 7, 4, f * .4, 0, 7); ctx.fill(); ctx.fillStyle = '#1a2a1a'; ctx.fillRect(cx - f * 9 - 1, cy - 12 + hov, 2, 6);
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(cx + f * 5, cy - 14 + hov, 2, 2);
    ctx.strokeStyle = '#1a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - f * 14, cy - 8 + hov); ctx.lineTo(cx - f * (18 + sw * 6), cy - 4 + hov); ctx.stroke();
  } else if (e.kind === 'brute') {
    const b = sw * 4; shadow(cx, cy + 14, 18);
    ctx.fillStyle = '#2e4a2a'; ctx.fillRect(cx - 12, cy, 8, 13); ctx.fillRect(cx + 4, cy, 8, 13);
    ctx.fillStyle = '#4a6a3a'; ctx.beginPath(); ctx.ellipse(cx, cy - 10, 17, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a8a4a'; blob(cx - 2, cy - 18, 10, e.hx, 8); ctx.fill();
    ctx.fillStyle = '#4a6a3a'; ctx.beginPath(); ctx.ellipse(cx + f * 18, cy - 6 + b, 6, 10, f * .3, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + f * 6 - 1, cy - 16, 3, 3); ctx.fillRect(cx + f * 1 - 1, cy - 16, 3, 3);
  } else if (e.kind === 'shade') {
    const fl = Math.sin(t * 1.6 + e.hx) * 3;
    ctx.save(); ctx.globalAlpha = .9; const g = ctx.createRadialGradient(cx, cy - 16 + fl, 2, cx, cy - 16 + fl, 22); g.addColorStop(0, '#0a0a14'); g.addColorStop(1, '#0a0a1400'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy - 16 + fl, 22, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 10; ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.ellipse(cx + f * 2 - 5, cy - 18 + fl, 2.5, 1.5, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + f * 2 + 5, cy - 18 + fl, 2.5, 1.5, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#0a0a14'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + f * 10, cy - 10 + fl); ctx.quadraticCurveTo(cx + f * 18, cy - 4, cx + f * (20 + sw * 8), cy + 2); ctx.stroke();
  } else if (e.kind === 'hydra') {
    shadow(cx, cy + 16, 36, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.5, 1.5); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#1e5a3a'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 22, 11, 0, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) {
      const a = -1.1 + k * .55, sway = Math.sin(t * 2 + k * 1.3) * 3 + (k === 2 ? sw * 6 : 0), hx = cx + Math.sin(a) * 16 + sway, hy = cy - 22 - Math.cos(a) * 6;
      ctx.strokeStyle = '#2e7a52'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * 8, cy - 2); ctx.quadraticCurveTo(cx + Math.sin(a) * 14, cy - 10, hx, hy); ctx.stroke();
      ctx.fillStyle = '#2e7a52'; ctx.beginPath(); ctx.ellipse(hx, hy, 6, 4, a * .4, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd25a'; ctx.fillRect(hx + f * 2 - 1, hy - 2, 2, 2);
    }
    ctx.restore();
  } else if (e.kind === 'seraph') {
    const fl = Math.sin(t * 2 + e.hx) * 3, beat = Math.sin(t * 5) * 4;
    ctx.save(); ctx.globalAlpha = .7; ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 12; ctx.fillStyle = '#e8dcff';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * 4, cy - 18 + fl); ctx.lineTo(cx + s * (22 + beat), cy - 30 + fl); ctx.lineTo(cx + s * 14, cy - 10 + fl); ctx.fill(); }
    ctx.restore(); shadow(cx, cy + 12, 10);
    ctx.fillStyle = '#c8b8f0'; ctx.beginPath(); ctx.moveTo(cx, cy - 30 + fl); ctx.lineTo(cx + 7, cy - 14 + fl); ctx.lineTo(cx, cy + 4 + fl); ctx.lineTo(cx - 7, cy - 14 + fl); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(cx, cy - 28 + fl); ctx.lineTo(cx + 3, cy - 16 + fl); ctx.lineTo(cx - 2, cy - 16 + fl); ctx.fill();
    ctx.strokeStyle = '#ff9ad8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 6, cy - 14 + fl); ctx.lineTo(cx + f * (16 + sw * 6), cy - 4 + fl); ctx.stroke();
  } else if (e.kind === 'devourer') {
    const pulse = 1 + Math.sin(t * 3 + e.hx) * .08 + sw * .25; shadow(cx, cy + 12, 16);
    ctx.save(); ctx.translate(cx, cy - 12);
    ctx.fillStyle = '#2a1e3a'; ctx.beginPath(); ctx.arc(0, 0, 16 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(f * 2, 0, 10 * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ff9ad8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(f * 2, 0, 10 * pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff'; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + t; ctx.beginPath(); ctx.moveTo(f * 2 + Math.cos(a) * 10 * pulse, Math.sin(a) * 10 * pulse); ctx.lineTo(f * 2 + Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(f * 2 + Math.cos(a + .2) * 10 * pulse, Math.sin(a + .2) * 10 * pulse); ctx.fill(); }
    ctx.restore();
  } else if (e.kind === 'sovereign') {
    shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.8, 1.8); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#3a2a5a'; ctx.beginPath(); ctx.moveTo(cx - 14, cy + 10); ctx.lineTo(cx - 9, cy - 20); ctx.lineTo(cx + 9, cy - 20); ctx.lineTo(cx + 14, cy + 10); ctx.fill();
    ctx.fillStyle = '#e8dcff'; ctx.fillRect(cx - 8, cy - 20, 16, 14);
    ctx.fillStyle = '#c8b8f0'; ctx.beginPath(); ctx.arc(cx, cy - 26, 7, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(cx - 7, cy - 31); for (let k = 0; k < 5; k++) { ctx.lineTo(cx - 7 + k * 3.5 + 1.75, cy - 38); ctx.lineTo(cx - 7 + (k + 1) * 3.5, cy - 31); } ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ff9ad8'; ctx.fillRect(cx - 4 + f * 1.5, cy - 27, 8, 2);
    ctx.save(); ctx.translate(cx + f * 14, cy - 14); ctx.rotate(f * (-.6 + sw * 1.4)); ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffffff'; ctx.fillRect(-1.5, -22, 3, 24); ctx.fillStyle = '#ffe08a'; ctx.fillRect(-5, 0, 10, 3); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'warden') {
    const pulse = 1 + sw * .08; shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse * 1.5, pulse * 1.5); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#4a6070'; ctx.fillRect(cx - 12, cy + 2, 9, 12); ctx.fillRect(cx + 3, cy + 2, 9, 12);
    ctx.fillStyle = '#7aa8c0'; ctx.beginPath(); ctx.moveTo(cx - 18, cy + 4); ctx.lineTo(cx - 14, cy - 24); ctx.lineTo(cx + 14, cy - 26); ctx.lineTo(cx + 18, cy + 4); ctx.fill();
    ctx.fillStyle = '#b8e4f8'; ctx.beginPath(); ctx.moveTo(cx - 14, cy - 24); ctx.lineTo(cx - 6, cy - 36); ctx.lineTo(cx, cy - 26); ctx.lineTo(cx + 7, cy - 38); ctx.lineTo(cx + 14, cy - 26); ctx.fill();
    ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#dff6ff'; ctx.fillRect(cx - 7 + f * 2, cy - 20, 14, 3);
    ctx.fillStyle = '#9ee8ff'; ctx.beginPath(); ctx.arc(cx, cy - 8, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#7aa8c0'; ctx.fillRect(cx + f * 19 - 4, cy - 20 + sw * 4, 8, 22);
    ctx.restore();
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
  } else {
    shadow(cx, cy + 13, 14); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(cx - 10, cy, 6, 13); ctx.fillRect(cx + 4, cy, 6, 13);
    ctx.fillStyle = '#7a7f8c'; ctx.fillRect(cx - 13, cy - 22, 26, 24); ctx.fillStyle = '#5c606c'; ctx.fillRect(cx - 13, cy - 6, 26, 4);
    ctx.fillStyle = '#2b2d35'; ctx.fillRect(cx - 8, cy - 30, 16, 10);
    ctx.save(); ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff6b4a'; ctx.fillRect(cx - 6 + f * 2, cy - 27, 12, 3); ctx.restore();
    ctx.save(); ctx.translate(cx + f * 14, cy - 14); ctx.rotate(f * (-.3 + sw)); ctx.fillStyle = '#9096a4'; ctx.fillRect(-3, 0, 6, 16); ctx.restore();
  }
}

// what gives off light, and how much
const OBJ_LIGHT: Partial<Record<string, [number, string, number]>> = {
  xenite: [110, '#6ff0c8', .9], glowcap: [80, '#5fd4c4', .75], sporepod: [55, '#c89aff', .5], silkweed: [36, '#e8dcb0', .3],
  fab: [95, '#ff8f3a', .85], refinery: [110, '#ff8f3a', .95], galley: [90, '#ff8f3a', .85], med: [70, '#5fd4c4', .7], locker: [40, '#5fd4c4', .4],
  titanium: [40, '#eef2ff', .35], wreck: [34, '#ff6b4a', .4], hulk: [44, '#ff6b4a', .45], cruiser: [50, '#7dffb0', .45], ark: [60, '#ff9ad8', .5],
  emberite: [100, '#ff7a3a', .85], cryonite: [100, '#9ee8ff', .8], iridium: [40, '#b8a8ff', .4], aurium: [34, '#ffe08a', .35],
  emberroot: [40, '#ff8f3a', .4], frostberry: [44, '#9ee8ff', .45], pad: [90, '#5fd4c4', .85],
  viridium: [50, '#7dffb0', .45], solarite: [110, '#ffd25a', .9], voidsteel: [40, '#b8a8ff', .35], starcore: [120, '#ff9ad8', .95],
  lumen: [100, '#a8fff0', .85], glowfruit: [80, '#7dffb0', .75], starbloom: [70, '#ff9ad8', .7], stargate: [150, '#5fd4c4', .7], supergate: [190, '#ff9ad8', .8],
};
const ENEMY_LIGHT: Partial<Record<EnemyKind, [number, string, number]>> = { stinger: [40, '#ffd25a', .4], shade: [50, '#7dffb0', .5], hydra: [200, '#7dffb0', .9], seraph: [90, '#ff9ad8', .75], devourer: [70, '#ff9ad8', .6], sovereign: [240, '#ffe08a', .95], hound: [80, '#ff7a3a', .7], wraith: [90, '#9ee8ff', .75], warden: [200, '#9ee8ff', .9], drone: [40, '#ff4a4a', .5], sentinel: [60, '#ff6b4a', .6], golem: [60, '#eef2ff', .55], stalker: [60, '#5fd4c4', .6], queen: [190, '#c89aff', .9] };

export function render(c: CanvasRenderingContext2D, scene: Scene, cw: number, ch: number, t: number) {
  ctx = c; S = scene;
  const now = performance.now(), { camX, camY, world } = S;
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, cw, ch);
  drawStars(cw, ch, t);
  // visible cells in rotated space: invert the four corners, with a margin for tall things
  const corners = [[0, 0], [cw, 0], [0, ch], [cw, ch]].map(([sx, sy]) => { const ix = (sx + camX) / (TW / 2), iy = (sy + camY) / (TH / 2); return [(ix + iy) / 2, (iy - ix) / 2]; });
  const a0 = Math.floor(Math.min(...corners.map(c => c[0]))) - 2, a1 = Math.ceil(Math.max(...corners.map(c => c[0]))) + 3;
  const b0 = Math.floor(Math.min(...corners.map(c => c[1]))) - 2, b1 = Math.ceil(Math.max(...corners.map(c => c[1]))) + 3;
  const vis = (cx: number, cy: number) => cx > -TW && cx < cw + TW && cy > -TH * 2 && cy < ch + WALLH + TH * 2;
  const cells: [number, number, number, number, number][] = []; // world x, y, screen cx, cy, depth
  for (let d = a0 + b0; d <= a1 + b1; d++) for (let a = Math.max(a0, d - b1); a <= Math.min(a1, d - b0); a++) {
    const b = d - a, [u, v] = unrot(a + .5, b + .5), x = Math.floor(u), y = Math.floor(v);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const [cx, cy] = scr(x, y); if (vis(cx, cy)) cells.push([x, y, cx, cy, d]);
  }
  // ground, back to front
  for (const [x, y, cx, cy] of cells) { const tt = world.map[y * W + x]; if (tt !== VOID && tt !== WALL) drawFloor(x, y, cx, cy); }
  if (S.hover) { const [hx, hy] = scr(S.hover.x, S.hover.y); ctx.strokeStyle = '#ffd25aaa'; ctx.lineWidth = 1.5; diamond(hx, hy, TW / 2 - 2, TH / 2 - 1); ctx.stroke(); }
  if (S.marker) { const a = 1 - (now - S.marker.t) / 700; if (a > 0) { const [mx, my] = scr(S.marker.x, S.marker.y); ctx.strokeStyle = `rgba(255,107,74,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - 8, my - 4); ctx.lineTo(mx + 8, my + 4); ctx.moveTo(mx + 8, my - 4); ctx.lineTo(mx - 8, my + 4); ctx.stroke(); } }
  // everything with height, sorted by depth so nearer things cover farther ones
  const me = S.players.find(p => p.me), meD = me ? depth(me.px + .5, me.py + .5) : 1e9;
  const [mex, mey] = me ? scr(me.px, me.py) : [-1e4, -1e4];
  const items: [number, () => void][] = [], lights: Light[] = [];
  hitBoxes.length = 0;
  for (const [x, y, cx, cy, d] of cells) {
    const i = y * W + x;
    if (world.map[i] === WALL) {
      // walls between you and the camera turn see-through so you never lose your pilot behind them
      const fade = !!me && d + 1 > meD && Math.abs(cx - mex) < TW * 1.6 && cy - mey > -10 && cy - mey < TH * 4;
      items.push([d + 1, () => drawWall(x, y, cx, cy, fade)]);
      if ((x + y) % 3 === 0 && !world.ruinWall[i]) lights.push({ x: cx, y: cy - 14, r: 46, c: '#5fd4c4', k: .45 });
    } else if (world.map[i] === DECK && (x + y) % 6 === 0) lights.push({ x: cx, y: cy, r: 120, c: '#fff', k: .5 });
    else if (world.map[i] === LAVA && (x + y) % 2 === 0) lights.push({ x: cx, y: cy, r: 90, c: '#ff6a2a', k: .8 });
    else if (world.map[i] === PLASMA && (x + y) % 2 === 0) lights.push({ x: cx, y: cy, r: 90, c: '#ff5ad8', k: .8 });
    else if (world.map[i] === WATER && (x * 3 + y) % 7 === 0) lights.push({ x: cx, y: cy, r: 50, c: '#7dffb0', k: .35 });
    const dk = world.decor[i];
    if (dk) {
      const kind = DECOR[dk], tall = TALL.has(kind);
      const fade = tall && !!me && d + 1 > meD && Math.abs(cx - mex) < TW && cy - mey > -6 && cy - mey < TH * 3;
      items.push([d + (tall ? 1.005 : .9), () => drawDecor(kind, x, y, cx, cy, t, fade)]);
      const L = DECOR_LIGHT[kind]; if (L) lights.push({ x: cx, y: cy - (tall ? 24 : 6), r: L[0], c: L[1], k: L[2] });
    }
    const k = world.objAt[i];
    if (k >= 0) {
      const o = world.objs[k], L = OBJ_LIGHT[o.type];
      items.push([d + 1.01, () => big(cx, cy, () => drawObj(o, cx - T / 2, cy - T / 2 + 2, t))]);
      hitBoxes.push({ x0: cx - 26, y0: cy - 46, x1: cx + 26, y1: cy + 16, tx: x, ty: y, d: d + 1.01 });
      if (L && !S.dep.has(o.id)) lights.push({ x: cx, y: cy - 14, r: L[0] * (1 + .06 * Math.sin(t * 3 + o.x)), c: L[1], k: L[2] });
      if (OBJ[o.type].npc) lights.push({ x: cx, y: cy - 10, r: 60, c: '#fff', k: .5 });
    }
  }
  for (const g of S.ground) { const [cx, cy] = scr(g.x, g.y); items.push([depth(g.x + .5, g.y + .5) - .2, () => { ctx.globalAlpha = g.mine ? 1 : .45; ctx.drawImage(ICON[g.item].c, cx - 10, cy - 12, 20, 20); ctx.globalAlpha = 1; }]); }
  for (const e of S.enemies) {
    const [cx, cy] = scr(e.px, e.py), bigE = !!ENEMY[e.kind].boss, dd = depth(e.px + .5, e.py + .5) + .02;
    items.push([dd, () => big(cx, cy, () => drawEnemy(e, t, now))]);
    hitBoxes.push({ x0: cx - (bigE ? 54 : 24), y0: cy - (bigE ? 70 : 48), x1: cx + (bigE ? 54 : 24), y1: cy + 18, tx: Math.round(e.px), ty: Math.round(e.py), d: dd });
    const L = ENEMY_LIGHT[e.kind]; if (L) lights.push({ x: cx, y: cy - 20, r: L[0], c: L[1], k: L[2] });
  }
  for (const p of S.players) {
    const [cx, cy] = scr(p.px, p.py), dd = depth(p.px + .5, p.py + .5) + .03;
    items.push([dd, () => big(cx, cy, () => drawPlayer(p, t, now))]);
    if (!p.me) hitBoxes.push({ x0: cx - 16, y0: cy - 42, x1: cx + 16, y1: cy + 18, tx: Math.round(p.px), ty: Math.round(p.py), d: dd });
    lights.push({ x: cx, y: cy - 16, r: p.me ? 170 : 120, c: '#fff', k: p.me ? .95 : .8 }); // suit lamp
  }
  items.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());
  hitBoxes.sort((a, b) => a.d - b.d);
  for (const b of S.bolts) { const [bx, by] = scr(b.x1, b.y1), [ax, ay] = scr(b.x0, b.y0), k = Math.min(1, (now - b.t) / 220); lights.push({ x: ax + (bx - ax) * k, y: ay + (by - ay) * k - 10, r: 70, c: b.c, k: .9 }); }
  // darkness and light, then particles and bolts glowing on top
  drawLighting(ctx, cw, ch, S.dark, lights);
  drawParticles(ctx, scr);
  for (const b of S.bolts) {
    const [ax, ay] = scr(b.x0, b.y0), [bx, by] = scr(b.x1, b.y1), k = Math.min(1, (now - b.t) / 220);
    const x0 = ax, y0 = ay - 14, x1 = bx, y1 = by - 14;
    const hx = x0 + (x1 - x0) * k, hy = y0 + (y1 - y0) * k, tx = x0 + (x1 - x0) * Math.max(0, k - .25), ty = y0 + (y1 - y0) * Math.max(0, k - .25);
    ctx.save(); ctx.shadowColor = b.c; ctx.shadowBlur = 10; ctx.strokeStyle = b.c; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 7); ctx.fill(); ctx.restore();
  }
  // labels last so they read clearly in the dark
  for (const e of S.enemies) drawEnemyTags(e);
  for (const p of S.players) drawPlayerTags(p, now);
  ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const s of S.splats) { const [sx, sy0] = scr(s.x, s.y), sy = sy0 - 30 - (now - s.t) / 60; ctx.fillStyle = s.d ? '#c8202a' : '#2e64c8'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(String(s.d), sx, sy + 1); }
  // soft vignette for depth
  const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .35, cw / 2, ch / 2, Math.max(cw, ch) * .75);
  vg.addColorStop(0, '#00000000'); vg.addColorStop(1, '#0000008a'); ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
  const fl = 1 - (now - S.flash) / 1500; if (fl > 0) { ctx.fillStyle = `rgba(95,212,196,${fl * .5})`; ctx.fillRect(0, 0, cw, ch); }
}

// ---------- minimap ----------
let mbase: HTMLCanvasElement | null = null;
export function resetMini() { mbase = null; }
export function drawMini(m: CanvasRenderingContext2D, world: World, players: RPlayer[], enemies: REnemy[]) {
  if (!mbase) {
    mbase = document.createElement('canvas'); mbase.width = W * 2; mbase.height = H * 2; const g = mbase.getContext('2d')!;
    m.canvas.width = W * 2; m.canvas.height = H * 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = world.map[y * W + x]; g.fillStyle = t === VOID ? '#05070d' : t === DECK ? '#3a5058' : t === WALL ? '#6a8a92' : t === CRATER ? '#2c2538' : t === FUNGAL ? '#3a2448' : t === LAVA ? '#ff6a2a' : t === ICE ? '#8fb8d0' : t === MOSS ? '#24604a' : t === WATER ? '#0f2a3a' : t === GLASS ? '#5a4a78' : t === PLASMA ? '#ff5ad8' : '#463d55'; g.fillRect(x * 2, y * 2, 2, 2); if (world.block[y * W + x]) { g.fillStyle = '#0006'; g.fillRect(x * 2, y * 2, 2, 2); } }
    const col: Record<string, string> = { ferrite: '#c06a3e', cobalt: '#5584dc', xenite: '#6ff0c8', wreck: '#8a8f9c', hulk: '#8a8f9c', glowcap: '#5fd4c4', sporepod: '#b07ae0', silkweed: '#e8dcb0', titanium: '#eef2ff', aurium: '#e8c25a', iridium: '#b8a8ff', emberite: '#ff7a3a', cryonite: '#9ee8ff', emberroot: '#ff8f3a', frostberry: '#9ee8ff', pad: '#5fd4c4', viridium: '#7dffb0', solarite: '#ffd25a', voidsteel: '#b8a8ff', starcore: '#ff9ad8', lumen: '#a8fff0', glowfruit: '#7dffb0', starbloom: '#ff9ad8', stargate: '#ffffff', supergate: '#ffffff', cruiser: '#8a8f9c', ark: '#e8dcb0' };
    for (const o of world.objs) { g.fillStyle = col[o.type] || '#ffd25a'; g.fillRect(o.x * 2, o.y * 2, 2, 2); }
  }
  m.drawImage(mbase, 0, 0);
  for (const e of enemies) { const boss = !!ENEMY[e.kind].boss; m.fillStyle = boss ? '#ff6b8a' : '#ff4a4a'; const s = boss ? 4 : 2; m.fillRect(Math.round(e.px) * 2 - (s - 2) / 2, Math.round(e.py) * 2 - (s - 2) / 2, s, s); }
  for (const p of players) { m.fillStyle = p.me ? '#fff' : '#ffd25a'; m.fillRect(Math.round(p.px) * 2 - 1, Math.round(p.py) * 2 - 1, 4, 4); }
}
