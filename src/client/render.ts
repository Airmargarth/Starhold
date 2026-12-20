// Draws the world on a 2D canvas. Pure drawing: it reads the client's view of the game and changes nothing.
import { ACCENT, PETS, ENEMY, ITEMS, OBJ, SKIN, SUIT, type EnemyKind, type ItemId, type SkillId } from '../shared/data.ts';
import { drawGlyph } from './glyph.ts';
import { GLYPH_COUNT } from '../shared/glyphs.ts';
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

export interface RPlayer { bk?: ItemId | null; id: number; name: string; cb?: number; px: number; py: number; face: number; moving: boolean; walk: number; hp: number; max: number; anim: SkillId | null; animAt: number; w: ItemId | null; a: ItemId | null; h: ItemId | null; l: ItemId | null; o?: ItemId | null; swingAt: number; fight: boolean; me: boolean; say?: { text: string; until: number }; look?: number[]; ag?: number; hop?: number; hopAt?: number; mate?: boolean; cleave?: [number, number]; cleaveAt?: number; offAt?: number; pet?: ItemId | null; petX?: number; petY?: number; petT?: number }
export interface REnemy { mhp?: number; id: number; kind: EnemyKind; px: number; py: number; face: number; hp: number; fight: boolean; swingAt: number; hx: number }
export interface RSplat { x: number; y: number; d: number; t: number; dodge?: boolean }
export interface RBolt { x0: number; y0: number; x1: number; y1: number; t: number; c: string }
export interface Scene {
  world: World; camX: number; camY: number;
  players: RPlayer[]; enemies: REnemy[]; ground: GroundView[]; dep: Set<number>;
  hover: { x: number; y: number } | null; marker: { x: number; y: number; t: number } | null;
  splats: RSplat[]; bolts: RBolt[]; flash: number; dark: number;
  /** Per pilot: whether the two buried gates stand on their pedestals yet, which glyphs and debris pods they have. */
  ringUp: boolean; superUp: boolean; glyphs: Set<number>; debris: Set<number>;
  /** Telegraphed boss attacks, in local time (ms). */
  teles: { tiles: number[]; t0: number; t1: number }[];
  turrets: { x: number; y: number }[];
  /** Gates dialling right now: the glyphs, whether a gate answered, and when it began (ms). */
  dials: Map<number, { glyphs: number[]; ok: boolean; t0: number }>;
  /** A glyph shrine puzzle in progress (times in ms). */
  puzzle: { shrine: number; seq: number[]; idx: number; go: number; until: number; t0: number; end?: string } | null;
  /** Where the current quest step wants you to walk. */
  goal: { x: number; y: number } | null;
  /** Your own random event, and a meteor falling right now (ms). */
  ev: { kind: 'bunny' | 'meteor' | 'rift'; x: number; y: number; n: number; px: number; py: number } | null;
  meteorFall: { x: number; y: number; t0: number } | null;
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
function bar(cx: number, y: number, f: number) { ctx.fillStyle = '#600'; ctx.fillRect(cx - 14, y, 28, 4); ctx.fillStyle = '#3f3'; ctx.fillRect(cx - 14, y, 28 * Math.max(0, Math.min(1, f)), 4); }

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
  const tone = S.world.id === 'umbra' ? [275, 22] : S.world.id === 'vesper' ? [150, 20] : S.world.id === 'zenith' ? [265, 18] : [35, 12];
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
      const c = S.world.id === 'umbra' ? '#4a3a68' : S.world.id === 'zenith' ? '#8a7ab8' : S.world.id === 'vesper' ? '#4a5a50' : '#5a5066';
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
    case 'gate': {
      // a dungeon door: a shimmering red force field between two posts
      ctx.globalAlpha = fade ? .35 : 1; ctx.fillStyle = '#3a3e48'; ctx.fillRect(cx - 3, cy - 34, 6, 38);
      ctx.save(); ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = 12; ctx.fillStyle = `rgba(255,${70 + 40 * Math.sin(t * 6 + x) | 0},70,.55)`; ctx.fillRect(cx - 18, cy - 30, 36, 30); ctx.restore();
      ctx.strokeStyle = '#ffb0a0aa'; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { const yy = cy - 28 + ((t * 20 + k * 8) % 28); ctx.beginPath(); ctx.moveTo(cx - 16, yy); ctx.lineTo(cx + 16, yy); ctx.stroke(); }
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
  if (o.type === 'xenite' || o.type === 'emberite' || o.type === 'cryonite' || o.type === 'solarite' || o.type === 'starcore' || o.type === 'aetherium' || o.type === 'umbrite') {
    const [base, hi, glow] = o.type === 'aetherium' ? ['#3a8ab8', '#e8fbff', '#7ad8ff'] : o.type === 'umbrite' ? ['#2a1a48', '#b8a0ff', '#6a4aa8'] : o.type === 'xenite' ? ['#3fbfa0', '#b8ffe9', '#6ff0c8'] : o.type === 'emberite' ? ['#c8401a', '#ffd25a', '#ff7a3a'] : o.type === 'solarite' ? ['#c8941a', '#fff4c8', '#ffd25a'] : o.type === 'starcore' ? ['#c84a9a', '#ffffff', '#ff9ad8'] : ['#6ab8d8', '#f2fdff', '#9ee8ff'];
    if (dep) { ctx.fillStyle = o.type === 'emberite' ? '#4a2a22' : o.type === 'cryonite' ? '#4a6070' : '#3a5c56'; blob(cx, cy + 6, 7, o.x, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3 + o.x);
    for (const [ox, h, w] of (o.type === 'cryonite' ? [[-6, 30, 5], [3, 40, 6], [10, 24, 5]] : [[-7, 22, 7], [3, 30, 8], [10, 18, 6]])) {
      ctx.fillStyle = base; ctx.beginPath(); ctx.moveTo(cx + ox - w, cy + 10); ctx.lineTo(cx + ox, cy + 10 - h); ctx.lineTo(cx + ox + w, cy + 10); ctx.fill();
      ctx.fillStyle = hi; ctx.beginPath(); ctx.moveTo(cx + ox - 2, cy + 8); ctx.lineTo(cx + ox, cy + 12 - h); ctx.lineTo(cx + ox + 1, cy + 8); ctx.fill();
    }
    ctx.restore(); return;
  }
  if (o.type === 'wreck' || o.type === 'hulk' || o.type === 'cruiser' || o.type === 'ark' || o.type === 'relic') {
    const k = o.type === 'hulk' ? 1.5 : o.type === 'wreck' ? 1 : o.type === 'relic' ? 1.2 : 1.7;
    const [body, top, fin, blink] = o.type === 'relic' ? ['#3a3648', '#5a5470', '#6a6488', '#7ad8ff'] : o.type === 'cruiser' ? ['#3e4a46', '#56665e', '#6a7a70', '#7dffb0'] : o.type === 'ark' ? ['#8a7a5a', '#c8b88a', '#e8dcb0', '#ff9ad8'] : ['#5a5e6b', '#7d8292', '#8a8f9c', '#ff6b4a'];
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
  if (o.type === 'emberroot') {
    if (dep) { ctx.fillStyle = '#3a2a24'; ctx.fillRect(cx - 6, cy + 6, 12, 3); return; }
    shadow(cx, cy + 11, 11); ctx.fillStyle = '#4a2a22'; blob(cx, cy + 8, 9, o.x, 7); ctx.fill();
    ctx.strokeStyle = '#ff8f3a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) { const bx = cx - 8 + k * 4, sw = Math.sin(t * 2 + k) * 2; ctx.beginPath(); ctx.moveTo(bx, cy + 8); ctx.quadraticCurveTo(bx + sw, cy - 2, bx + sw * 2, cy - 8 - (k % 2) * 4); ctx.stroke(); }
    return;
  }
  if (o.type === 'voidbloom') {
    if (dep) { ctx.fillStyle = '#2a1e3a'; blob(cx, cy + 6, 7, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 11); ctx.strokeStyle = '#3a2a5a'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(cx - 4 + k * 4, cy + 10); ctx.lineTo(cx - 6 + k * 6, cy - 4 - k % 2 * 4); ctx.stroke(); }
    ctx.save(); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 10 + 4 * Math.sin(t * 2 + o.x); ctx.fillStyle = '#b48aff';
    for (let k = 0; k < 3; k++) { const fx = cx - 6 + k * 6, fy = cy - 6 - k % 2 * 4; for (let pp = 0; pp < 5; pp++) { const a = pp / 5 * Math.PI * 2 + t * .5; ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 3, fy + Math.sin(a) * 2, 2.5, 1.5, a, 0, 7); ctx.fill(); } }
    ctx.restore(); return;
  }
  if (o.type === 'tanks') {
    // a rack of glowing tanks
    shadow(cx, cy + 12, 18); ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 18, cy - 26, 36, 4); ctx.fillRect(cx - 18, cy + 4, 36, 6); ctx.fillRect(cx - 18, cy - 26, 3, 36); ctx.fillRect(cx + 15, cy - 26, 3, 36);
    const cols = ['#ff6b4a', '#ffd25a', '#7dffb0', '#6ab8ff', '#c89aff'];
    cols.forEach((c, k) => { const x = cx - 13 + k * 6; ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 6 + 3 * Math.sin(t * 2 + k); ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, cy - 20, 4, 22, 2); ctx.fill(); ctx.restore(); });
    return;
  }
  if (o.type === 'void_tear') {
    ctx.save(); ctx.translate(cx, cy - 14); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 16; ctx.fillStyle = '#05030a';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(6 + Math.sin(t * 2) * 2, 0, 0, 16); ctx.quadraticCurveTo(-6 - Math.sin(t * 2) * 2, 0, 0, -16); ctx.fill();
    ctx.strokeStyle = '#b48aff'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); return;
  }
  if (o.type === 'light_altar') {
    shadow(cx, cy + 10, 12); ctx.fillStyle = '#4a4458'; ctx.fillRect(cx - 9, cy - 4, 18, 14); ctx.fillStyle = '#5a5470'; ctx.fillRect(cx - 11, cy - 7, 22, 4);
    ctx.fillStyle = '#2a2638'; ctx.fillRect(cx - 3, cy - 14, 6, 7); ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 6 + 4 * Math.sin(t); ctx.fillStyle = '#ffe08a55'; ctx.beginPath(); ctx.arc(cx, cy - 15, 3, 0, 7); ctx.fill(); ctx.restore(); return;
  }
  if (o.type === 'vael_forge') {
    shadow(cx, cy + 10, 15); ctx.fillStyle = '#2a2638'; ctx.fillRect(cx - 14, cy - 2, 28, 12); ctx.fillStyle = '#1a1622'; ctx.fillRect(cx - 9, cy - 10, 18, 8); ctx.fillRect(cx - 12, cy - 12, 24, 3);
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 4 + 3 * Math.sin(t * .7); ctx.fillStyle = '#ff7a3a44'; ctx.fillRect(cx - 10, cy + 2, 20, 4); ctx.restore(); return;
  }
  if (o.type === 'derelict') {
    // a round hatch set in a slab of hull plating, red light leaking round the rim
    shadow(cx, cy + 10, 18); ctx.fillStyle = '#3a3e48'; ctx.beginPath(); ctx.ellipse(cx, cy + 4, 18, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#545b69'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 13, 6.5, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 2); ctx.strokeStyle = '#ff6b4a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 13, 6.5, 0, 0, 7); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 9, cy + 2); ctx.lineTo(cx + 9, cy + 2); ctx.moveTo(cx, cy - 3); ctx.lineTo(cx, cy + 7); ctx.stroke();
    ctx.fillStyle = '#ffd25a'; for (const sx of [-15, 15]) ctx.fillRect(cx + sx - 1, cy + 3, 2, 2); return;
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
  if (o.type === 'mesh') {
    // the mesh press: two rollers drawing glowing metal thread onto a frame
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 15, cy - 4, 30, 16); ctx.fillStyle = '#545b69'; ctx.fillRect(cx - 15, cy - 4, 30, 4);
    ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 14, cy - 22, 4, 20); ctx.fillRect(cx + 10, cy - 22, 4, 20); ctx.fillRect(cx - 14, cy - 23, 28, 3);
    const r = t * 4; for (const ry of [-17, -9]) { ctx.fillStyle = '#8a92a3'; ctx.fillRect(cx - 10, ry + cy - 2, 20, 4); ctx.fillStyle = '#5a6070'; for (let k = 0; k < 4; k++) ctx.fillRect(cx - 9 + ((k * 5 + r * 3) % 18), ry + cy - 2, 1.5, 4); }
    ctx.save(); ctx.shadowColor = '#ffb35a'; ctx.shadowBlur = 8; ctx.strokeStyle = '#ffcf8a'; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(cx - 8 + k * 4, cy - 15); ctx.lineTo(cx - 8 + k * 4, cy - 2); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#b08a6a'; ctx.fillRect(cx - 9, cy + 1, 18, 6); ctx.strokeStyle = '#0004'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(cx - 9 + k * 3, cy + 1); ctx.lineTo(cx - 6 + k * 3, cy + 7); ctx.stroke(); }
    return;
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
  if (o.type === 'shrine') return drawShrine(o, cx, cy, t);
  if (o.type === 'debris') return drawDebris(o, cx, cy, t);
  if (o.type === 'lair') return drawLair(o, cx, cy, t);
  if (o.type === 'exit') { ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 16; ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy - 6, 12, 18, 0, Math.PI, 0); ctx.stroke(); ctx.globalAlpha = .25 + .15 * Math.sin(t * 3); ctx.fillStyle = '#7dffb0'; ctx.fill(); ctx.restore(); return; }
  if (o.type === 'market') {
    // a holo-terminal with scrolling prices
    shadow(cx, cy + 12, 15); ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 4, cy - 6, 8, 18); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 10, cy + 8, 20, 4);
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 12; ctx.fillStyle = '#1a1a24'; ctx.fillRect(cx - 16, cy - 30, 32, 24); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 16, cy - 30, 32, 24); ctx.restore();
    ctx.fillStyle = '#ffd25a'; ctx.font = '700 6px monospace'; ctx.textAlign = 'left';
    for (let k = 0; k < 4; k++) { const y = cy - 24 + ((k * 6 + t * 6) % 22); ctx.globalAlpha = .9; ctx.fillStyle = k % 2 ? '#7dffb0' : '#ffd25a'; ctx.fillRect(cx - 13, y, 12 + (k * 7) % 9, 2); ctx.fillRect(cx + 4, y, 6, 2); }
    ctx.globalAlpha = 1; return;
  }
  if (o.type === 'hydro') {
    // a row of glowing planters under grow lamps
    shadow(cx, cy + 12, 17); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 17, cy - 2, 34, 12); ctx.fillStyle = '#545b69'; ctx.fillRect(cx - 17, cy - 2, 34, 3);
    for (let k = 0; k < 3; k++) { const x = cx - 12 + k * 12, h = 6 + ((k * 5 + Math.floor(t)) % 3); ctx.fillStyle = '#2a1e14'; ctx.fillRect(x - 4, cy - 4, 8, 3);
      ctx.strokeStyle = '#5fd47a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, cy - 4); ctx.lineTo(x + Math.sin(t + k) * 1.5, cy - 4 - h); ctx.stroke();
      ctx.fillStyle = ['#5fd4c4', '#ff9ad8', '#ffd25a'][k]; ctx.beginPath(); ctx.arc(x + Math.sin(t + k) * 1.5, cy - 5 - h, 2.5, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 16, cy - 26, 2, 24); ctx.fillRect(cx + 14, cy - 26, 2, 24); ctx.fillRect(cx - 16, cy - 27, 32, 3);
    ctx.save(); ctx.shadowColor = '#c89aff'; ctx.shadowBlur = 10; ctx.fillStyle = '#e0c8ff'; ctx.fillRect(cx - 12, cy - 24, 24, 2); ctx.restore(); return;
  }
  if (o.type === 'board') {
    shadow(cx, cy + 12, 14); ctx.fillStyle = '#4a3a2a'; ctx.fillRect(cx - 12, cy - 4, 3, 16); ctx.fillRect(cx + 9, cy - 4, 3, 16);
    ctx.fillStyle = '#6b4f3a'; ctx.fillRect(cx - 15, cy - 24, 30, 22); ctx.fillStyle = '#e8dcb0'; ctx.fillRect(cx - 12, cy - 21, 10, 8); ctx.fillRect(cx + 1, cy - 20, 10, 7); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx - 8, cy - 11, 12, 7);
    ctx.fillStyle = '#c8202a'; ctx.beginPath(); ctx.arc(cx - 7, cy - 21, 1.5, 0, 7); ctx.arc(cx + 6, cy - 20, 1.5, 0, 7); ctx.fill(); return;
  }
  if (VEYL.has(o.type)) return drawVeyl(cx, cy, d.npc!, t + o.x);
  if (o.type.startsWith('vexa')) {
    // Collector Vexa: a long violet coat and a glowing case of wares
    shadow(cx + 12, cy + 12, 8); ctx.fillStyle = '#3a2a4a'; ctx.fillRect(cx + 6, cy - 2, 14, 12); ctx.fillStyle = '#d8b04a'; ctx.fillRect(cx + 6, cy - 2, 14, 2); ctx.fillRect(cx + 12, cy + 2, 2, 3);
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 10 + 4 * Math.sin(t * 3); ctx.fillStyle = '#ffe08a'; ctx.fillRect(cx + 9, cy - 4, 8, 2); ctx.restore();
    drawHuman(cx, cy, '#6a3a8a', '#ffd25a', 1, 0, null); return;
  }
  if (d.npc) drawHuman(cx, cy, d.npc, '#6b4f3a', 1, 0, null);
}
const VEYL = new Set(['ilun', 'sareth', 'oma', 'sol']);
/** The Veyl: tall, slender, faintly glowing, with three eyes and a light that drifts around them. */
function drawVeyl(cx: number, cy: number, col: string, t: number) {
  const fl = Math.sin(t * 1.6) * 2; shadow(cx, cy + 12, 10);
  ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 14;
  const g = ctx.createLinearGradient(0, cy - 30 + fl, 0, cy + 12); g.addColorStop(0, col); g.addColorStop(1, '#1a1a2e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 9, cy + 12); ctx.quadraticCurveTo(cx - 6, cy - 10 + fl, cx - 3, cy - 22 + fl); ctx.lineTo(cx + 3, cy - 22 + fl); ctx.quadraticCurveTo(cx + 6, cy - 10 + fl, cx + 9, cy + 12); ctx.fill();
  ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.ellipse(cx, cy - 31 + fl, 6, 9, 0, 0, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = col; for (const [ex, ey] of [[-2.5, -32], [2.5, -32], [0, -36]]) { ctx.beginPath(); ctx.arc(cx + ex, cy + ey + fl, 1.3, 0, 7); ctx.fill(); }
  ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 4, cy - 14 + fl); ctx.quadraticCurveTo(cx - 14, cy - 6 + fl, cx - 11, cy + 2 + fl); ctx.moveTo(cx + 4, cy - 14 + fl); ctx.quadraticCurveTo(cx + 14, cy - 6 + fl, cx + 11, cy + 2 + fl); ctx.stroke();
  ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fillStyle = '#fff';
  for (let k = 0; k < 3; k++) { const a = t * 1.2 + k * 2.1; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 14, cy - 20 + Math.sin(a * 1.3) * 8, 1.6, 0, 7); ctx.fill(); }
  ctx.restore();
}
function drawShrine(o: WorldObj, cx: number, cy: number, t: number) {
  const known = S.glyphs.has(o.glyph!); shadow(cx, cy + 12, 14);
  ctx.fillStyle = '#3a3448'; ctx.beginPath(); ctx.moveTo(cx - 13, cy + 10); ctx.lineTo(cx - 9, cy - 30); ctx.lineTo(cx + 9, cy - 30); ctx.lineTo(cx + 13, cy + 10); ctx.fill();
  ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.moveTo(cx - 9, cy - 30); ctx.lineTo(cx, cy - 36); ctx.lineTo(cx + 9, cy - 30); ctx.fill();
  ctx.fillStyle = '#2a2436'; ctx.fillRect(cx - 15, cy + 6, 30, 6);
  const glow = known ? .8 + .2 * Math.sin(t * 2) : .35 + .15 * Math.sin(t * 1.3 + o.x);
  ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = known ? 14 : 6; ctx.globalAlpha = glow;
  drawGlyph(ctx, o.glyph!, cx, cy - 12, 15, known ? '#c8f0ff' : '#6a8ab8', 1.8); ctx.restore();
}
function drawDebris(o: WorldObj, cx: number, cy: number, t: number) {
  const open = S.debris.has(o.debris!); shadow(cx, cy + 10, 16);
  ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(-.35 + hash(o.x, o.y) * .3);
  ctx.fillStyle = '#5a5e6b'; ctx.beginPath(); ctx.roundRect(-15, -7, 30, 14, 6); ctx.fill();
  ctx.fillStyle = '#7d8292'; ctx.fillRect(-13, -7, 26, 3); ctx.fillStyle = '#c06a3e'; ctx.fillRect(-4, -7, 3, 14);
  if (open) { ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.ellipse(4, -3, 9, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7d8292'; ctx.save(); ctx.translate(6, -8); ctx.rotate(-.8); ctx.fillRect(-9, -2, 18, 3); ctx.restore(); }
  else if (Math.sin(t * 3 + o.x) > 0) { ctx.fillStyle = '#ffd25a'; ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillRect(9, -3, 3, 3); }
  ctx.restore();
}
const LAIR: Partial<Record<EnemyKind, [string, string]>> = { queen: ['#3a2448', '#c89aff'], warden: ['#4a6070', '#9ee8ff'], hydra: ['#1e3a2e', '#7dffb0'], sovereign: ['#3a2a5a', '#ffe08a'] };
function drawLair(o: WorldObj, cx: number, cy: number, t: number) {
  const [rock, glow] = LAIR[o.boss!] ?? ['#333', '#fff']; shadow(cx, cy + 12, 22);
  ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(cx - 22, cy + 12); ctx.quadraticCurveTo(cx - 24, cy - 26, cx, cy - 32); ctx.quadraticCurveTo(cx + 24, cy - 26, cx + 22, cy + 12); ctx.fill();
  ctx.save(); const p = .6 + .4 * Math.sin(t * 2); ctx.shadowColor = glow; ctx.shadowBlur = 18 * p;
  const g = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 4, 16); g.addColorStop(0, glow); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 12, cy + 12); ctx.quadraticCurveTo(cx - 13, cy - 16, cx, cy - 18); ctx.quadraticCurveTo(cx + 13, cy - 16, cx + 12, cy + 12); ctx.fill(); ctx.restore();
  if (o.boss === 'sovereign') for (let k = 0; k < 8; k++) { const a = Math.PI + k / 7 * Math.PI; drawGlyph(ctx, 18 + k, cx + Math.cos(a) * 19, cy - 8 + Math.sin(a) * 22, 6, S.glyphs.has(18 + k) ? '#ffe08a' : '#6a5a3a', 1); }
}
/** Agility obstacles span the gap to the next platform, so they are drawn at true size in screen space. */
function drawObstacle(o: WorldObj, cx: number, cy: number, t: number) {
  const [ax, ay] = scr(o.from![0], o.from![1]), [bx, by] = scr(o.to![0], o.to![1]);
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  if (o.type === 'ag_log') {
    ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax, ay + 2); ctx.lineTo(bx, by + 2); ctx.stroke();
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#a88a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay - 2); ctx.lineTo(bx, by - 2); ctx.stroke();
  } else if (o.type === 'ag_rope') {
    for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.fillStyle = '#4a4458'; ctx.fillRect(px - 2, py - 40, 4, 40); }
    ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = 10; ctx.strokeStyle = '#8ad8ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax, ay - 38); ctx.quadraticCurveTo(mx, my - 22 + Math.sin(t * 2) * 2, bx, by - 38); ctx.stroke(); ctx.restore();
  } else if (o.type === 'ag_gap') {
    ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = 8; ctx.strokeStyle = '#8ad8ff88'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -t * 12;
    ctx.beginPath(); ctx.moveTo(ax, ay - 4); ctx.quadraticCurveTo(mx, my - 40, bx, by - 4); ctx.stroke(); ctx.restore();
    for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.fillStyle = '#4a4458'; ctx.fillRect(px - 2, py - 16, 4, 16); ctx.fillStyle = '#8ad8ff'; ctx.beginPath(); ctx.arc(px, py - 18, 3, 0, 7); ctx.fill(); }
  } else if (o.type === 'ag_wall') {
    const top = cy - WALLH * 1.2;
    ctx.fillStyle = '#3e3a48'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, top + TH / 2); ctx.lineTo(cx - TW / 2, top); ctx.fill();
    ctx.fillStyle = '#4a4658'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, top); ctx.lineTo(cx, top + TH / 2); ctx.fill();
    ctx.fillStyle = '#5a5668'; diamond(cx, top, TW / 2, TH / 2); ctx.fill();
    ctx.fillStyle = '#ffd25a'; for (let k = 0; k < 8; k++) ctx.fillRect(cx - 26 + hash(o.x, k) * 52, top + 6 + hash(k, o.y) * (WALLH * 1.1), 4, 3);
  } else if (o.type === 'ag_pipe') {
    ctx.strokeStyle = '#2a2833'; ctx.lineWidth = 18; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(ax, ay - 6); ctx.lineTo(bx, by - 6); ctx.stroke();
    ctx.strokeStyle = '#5a5e6b'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(ax, ay - 6); ctx.lineTo(bx, by - 6); ctx.stroke();
    ctx.strokeStyle = '#8a8f9c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, ay - 11); ctx.lineTo(bx, by - 11); ctx.stroke();
    ctx.fillStyle = '#111'; for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.ellipse(px, py - 6, 4, 7, 0, 0, 7); ctx.fill(); }
  }
}
/** The stargate: a stepped pedestal with a ring standing on it, or, before the story raises it, the ring half-buried in rubble. */
function drawGate(o: WorldObj, cx: number, cy: number, t: number, now: number) {
  const sup = o.type === 'supergate', k = sup ? 1.9 : 1.45, raised = sup ? S.superUp : (S.ringUp || S.world.id !== 'kessra');
  const accent = sup ? '#ff9ad8' : '#6ab8ff', R = 46 * k;
  // the pedestal: three stone steps rising toward the ring
  for (let i = 0; i < 3; i++) {
    const w = (TW * 1.1 - i * 14) * k, h = (TH * 1.1 - i * 7) * k, y = cy - i * 8 * k + 6;
    ctx.fillStyle = i % 2 ? '#3a3648' : '#443f54'; ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx, y + h / 2); ctx.lineTo(cx + w / 2, y); ctx.lineTo(cx + w / 2, y + 8 * k); ctx.lineTo(cx, y + h / 2 + 8 * k); ctx.lineTo(cx - w / 2, y + 8 * k); ctx.fill();
    ctx.fillStyle = i % 2 ? '#4e4862' : '#565070'; diamond(cx, y, w / 2, h / 2); ctx.fill();
  }
  const top = cy - 22 * k;
  if (!raised) {
    // fallen: the ring lies tilted in the rubble, half sunk, with stones piled in front of the steps
    ctx.save(); ctx.translate(cx + 4, top - 2); ctx.rotate(-.18); ctx.scale(1, .5);
    ctx.strokeStyle = '#2e2e3a'; ctx.lineWidth = 15 * k; ctx.beginPath(); ctx.arc(0, 0, R * .85, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#5a5a70'; ctx.lineWidth = 11 * k; ctx.beginPath(); ctx.arc(0, 0, R * .85, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = .55; for (let g = 0; g < GLYPH_COUNT; g += 2) { const a = g / GLYPH_COUNT * Math.PI * 2; drawGlyph(ctx, g, Math.cos(a) * R * .85, Math.sin(a) * R * .85, 7 * k, '#9a9ab8', 1); }
    ctx.restore();
    for (let r = 0; r < 22; r++) { ctx.fillStyle = r % 3 ? '#5a5466' : r % 2 ? '#4a4458' : '#3e3a48'; blob(cx - 34 * k + hash(o.x, r) * 60 * k, cy + 6 + hash(r, o.y) * 22 - (r % 4) * 5, (5 + hash(r, r) * 7) * k * .8, r + o.x, 6); ctx.fill(); }
        return;
  }
  const dl = S.dials.get(o.id), el = dl ? now - dl.t0 : 1e9, step = 600;
  // ring rotation: during a dial, turn to bring each glyph of the address up to the top chevron in turn
  let rot = t * .05, locked = 0;
  if (dl && el < 7 * step + 300) {
    const k7 = Math.min(6, Math.floor(el / step)), f = Math.min(1, (el - k7 * step) / (step * .65));
    const ang = (g: number) => -Math.PI / 2 - g / GLYPH_COUNT * Math.PI * 2;
    const from = k7 === 0 ? ang(dl.glyphs[0]) + Math.PI : ang(dl.glyphs[k7 - 1]), to = ang(dl.glyphs[k7]);
    rot = from + (to - from) * (f * f * (3 - 2 * f)); locked = k7 + (f >= 1 ? 1 : 0);
  } else if (dl && el < 11 * step + 1500) { rot = -Math.PI / 2 - dl.glyphs[6] / GLYPH_COUNT * Math.PI * 2; locked = 7; }
  const open = !!dl && dl.ok && el >= 7 * step + 300 && el < 11 * step + 1500;
  const failed = !!dl && !dl.ok && el >= 7 * step && el < 7 * step + 1500;
  const ry = top - R + 4;
  // supports on the pedestal
  ctx.fillStyle = '#2e2a3a'; ctx.fillRect(cx - R * .55, top - 12, 8 * k, 16); ctx.fillRect(cx + R * .55 - 8 * k, top - 12, 8 * k, 16);
  ctx.save(); ctx.translate(cx, ry);
  if (open) {
    const kw = Math.min(1, (el - 7 * step - 300) / 500), g = ctx.createRadialGradient(0, 0, 2, 0, 0, R - 8);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.35, sup ? '#ffc8ec' : '#a8e0ff'); g.addColorStop(.8, sup ? '#ff9ad8cc' : '#3a8affcc'); g.addColorStop(1, sup ? '#ff9ad855' : '#2a6aff55');
    ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 30; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, (R - 7) * (kw < 1 ? .6 + kw * .5 : 1), 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 1.5; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, (R - 9) * ((t * .5 + i / 4) % 1), 0, 7); ctx.stroke(); }
  } else { ctx.fillStyle = '#0a0c14aa'; ctx.beginPath(); ctx.arc(0, 0, R - 7, 0, 7); ctx.fill(); }
  // the ring, with the glyph band turning inside it
  ctx.strokeStyle = '#4e4e62'; ctx.lineWidth = 12 * k; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#2e2e3e'; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, 7); ctx.stroke();
  for (let g = 0; g < GLYPH_COUNT; g++) {
    const a = rot + g / GLYPH_COUNT * Math.PI * 2, lit = !!dl && dl.glyphs.slice(0, locked).includes(g);
    drawGlyph(ctx, g, Math.cos(a) * (R - 1), Math.sin(a) * (R - 1), 6 * k, lit ? '#ffffff' : '#7a7a96', .9);
  }
  ctx.strokeStyle = '#8a8aa8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R + 6 * k, 0, 7); ctx.stroke();
  // seven chevrons around the rim; the top one is the master chevron
  for (let c = 0; c < 7; c++) {
    const a = -Math.PI / 2 + c / 7 * Math.PI * 2, on = c < locked;
    ctx.save(); ctx.rotate(a); ctx.translate(R + 6 * k, 0);
    ctx.fillStyle = failed ? (Math.floor(el / 150) % 2 ? '#ff4a4a' : '#5a2020') : on ? accent : '#3a3a4e';
    if (on && !failed) { ctx.shadowColor = accent; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.moveTo(4 * k, 0); ctx.lineTo(-5 * k, -5 * k); ctx.lineTo(-5 * k, 5 * k); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
/** An Engineer's turret. */
function drawTurret(cx: number, cy: number, t: number) {
  shadow(cx, cy + 8, 10); ctx.fillStyle = '#3a3e48'; for (const a of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx + a * 9, cy + 8); ctx.lineTo(cx + a * 9 + 2, cy + 8); ctx.fill(); }
  ctx.fillStyle = '#545b69'; ctx.beginPath(); ctx.arc(cx, cy - 8, 7, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(cx, cy - 8); ctx.rotate(Math.sin(t * 1.5) * .8); ctx.fillStyle = '#6a6e7a'; ctx.fillRect(0, -2, 12, 4); ctx.restore();
  ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.arc(cx, cy - 8, 2.5, 0, 7); ctx.fill(); ctx.restore();
}
/** Your private random events: a space bunny, a meteor, a rift. */
function drawEvent(ev: NonNullable<Scene['ev']>, cx: number, cy: number, t: number) {
  if (ev.kind === 'bunny') {
    const hop = Math.abs(Math.sin(t * 5)) * 6; shadow(cx, cy + 12, 9);
    ctx.fillStyle = '#f4f0ff'; ctx.beginPath(); ctx.ellipse(cx, cy + 2 - hop, 10, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 7, cy - 6 - hop, 6, 0, 7); ctx.fill();
    for (const ex of [4, 9]) { ctx.beginPath(); ctx.ellipse(cx + ex, cy - 17 - hop, 2.2, 7, ex === 4 ? -.2 : .2, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffb8d8'; for (const ex of [4, 9]) { ctx.beginPath(); ctx.ellipse(cx + ex, cy - 17 - hop, 1, 5, ex === 4 ? -.2 : .2, 0, 7); ctx.fill(); }
    ctx.save(); ctx.strokeStyle = '#8ad8ffaa'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx + 7, cy - 7 - hop, 9, 0, 7); ctx.stroke(); ctx.restore(); // its little space helmet
    ctx.fillStyle = '#1a1420'; ctx.fillRect(cx + 9, cy - 8 - hop, 1.6, 1.6); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 10, cy - hop, 3, 0, 7); ctx.fill();
  } else if (ev.kind === 'meteor') {
    shadow(cx, cy + 10, 22); ctx.fillStyle = '#2a1e1a'; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 24, 10, 0, 0, 7); ctx.fill();
    ctx.save(); const p = .6 + .4 * Math.sin(t * 3); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 18 * p;
    ctx.fillStyle = '#4a3a36'; blob(cx, cy - 6, 15 + ev.n, 77, 8); ctx.fill();
    ctx.fillStyle = `rgba(255,${120 + 80 * p | 0},60,.9)`; for (let k = 0; k < 6; k++) ctx.fillRect(cx - 10 + hash(k, 3) * 20, cy - 16 + hash(3, k) * 18, 3, 3);
    ctx.restore();
    ctx.fillStyle = '#ffffff22'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx + Math.sin(t + k) * 4, cy - 24 - ((t * 12 + k * 9) % 20), 3, 0, 7); ctx.fill(); }
  } else {
    ctx.save(); ctx.translate(cx, cy - 16); ctx.rotate(t * .8); ctx.shadowColor = '#c89aff'; ctx.shadowBlur = 20;
    for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI * 2 / 3); ctx.strokeStyle = k % 2 ? '#c89aff' : '#8ad8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 1.3); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 4 + Math.sin(t * 4) * 1.5, 0, 7); ctx.fill(); ctx.restore();
  }
}
/** Floor decals: shrine plates, the red tiles of boss attacks, and the quest marker. */
function drawOverlays(cells: [number, number, number, number, number][], now: number) {
  const red = new Map<number, number>();
  for (const tl of S.teles) { const f = Math.max(0, Math.min(1, (now - tl.t0) / Math.max(1, tl.t1 - tl.t0))); for (const i of tl.tiles) red.set(i, Math.max(red.get(i) ?? 0, f)); }
  const z = S.puzzle, zObj = z ? S.world.objs[z.shrine] : null;
  const showK = z ? Math.floor((now - z.t0) / 600) : -1; // during the show phase, plate seq[showK] lights
  for (const [x, y, cx, cy] of cells) {
    const i = y * W + x, pl = S.world.plateAt[i];
    if (pl >= 0) {
      const sh = S.world.objs[pl], k = sh.plates!.findIndex(([px, py]) => px === x && py === y);
      let c = '#3a4a6a', glow = 0;
      if (z && zObj === sh) {
        if (now < z.go) { if (showK >= 0 && showK < z.seq.length && z.seq[showK] === k) { c = '#ffffff'; glow = 1; } }
        else if (z.seq.slice(0, z.idx).includes(k)) { c = '#7dffb0'; glow = .7; }
        else { c = '#8ad8ff'; glow = .25; }
      }
      ctx.save(); if (glow) { ctx.shadowColor = c; ctx.shadowBlur = 16 * glow; }
      ctx.fillStyle = c; ctx.globalAlpha = glow ? .9 : .7; diamond(cx, cy, TW / 2 - 10, TH / 2 - 5); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#8ad8ff88'; ctx.lineWidth = 1.5; diamond(cx, cy, TW / 2 - 14, TH / 2 - 7); ctx.stroke(); ctx.restore();
    }
    const r = red.get(i);
    if (r !== undefined) {
      const pulse = .5 + .5 * Math.sin(now / 70);
      ctx.fillStyle = `rgba(255,${40 + (1 - r) * 40 | 0},40,${.18 + r * .45 + pulse * .08})`; diamond(cx, cy, TW / 2 - 1, TH / 2 - .5); ctx.fill();
      ctx.strokeStyle = `rgba(255,90,90,${.5 + r * .5})`; ctx.lineWidth = 1.5; diamond(cx, cy, (TW / 2 - 3) * (1 - r * .6), (TH / 2 - 1.5) * (1 - r * .6)); ctx.stroke();
    }
  }
  if (S.goal) {
    const [gx, gy] = scr(S.goal.x, S.goal.y), b = Math.sin(now / 250) * 4;
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 12; ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; diamond(gx, gy, TW / 2 - 6, TH / 2 - 3); ctx.stroke();
    ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.moveTo(gx, gy - 14 + b); ctx.lineTo(gx - 7, gy - 26 + b); ctx.lineTo(gx + 7, gy - 26 + b); ctx.fill(); ctx.restore();
  }
}
/** While crossing an obstacle, a pilot travels from one platform to the next over 1.2 s, with a jump arc. */
function hopPos(p: RPlayer, now: number) {
  if (p.hop === undefined || p.hop < 0 || p.hopAt === undefined) return;
  const o = S.world.objs[p.hop]; if (!o?.from) return;
  const f = Math.min(1, (now - p.hopAt) / 1200);
  p.px = o.from[0] + (o.to![0] - o.from[0]) * f; p.py = o.from[1] + (o.to![1] - o.from[1]) * f; p.moving = true;
}
const auraColor = (p: RPlayer) => p.look ? ACCENT[p.look[2]] ?? '#8ad8ff' : '#8ad8ff';

interface Tool { c: string; w: number; l: number; a: number }
/** A pilot seen from the front or back, facing left (-1) or right (1). walk drives the stride; lunge pushes the body toward the target. */
interface Style { skin: string; head: number; body: number; accent: string; off: ItemId | null; hop: string | null; offSwing?: number; tank?: string }
function drawHuman(cx: number, cy: number, suit: string, visor: string, face: number, walk: number, tool: Tool | null, helm?: string, legs?: string, back = false, moving = false, lunge = 0, sty?: Style) {
  const st = moving ? Math.sin(walk) : 0, bob = moving ? Math.abs(Math.cos(walk)) * 2 : 0;
  cx += face * lunge * 3; cy -= bob;
  // crossing an obstacle: a jump arc, a climb, or a crouch
  if (sty?.hop) { const f = (performance.now() % 1200) / 1200; cy -= sty.hop === 'ag_pipe' ? -6 : sty.hop === 'ag_log' ? 0 : Math.sin(f * Math.PI) * (sty.hop === 'ag_wall' ? 30 : 18); }
  shadow(cx, cy + 13 + bob, 10);
  if (sty?.body === 3 && !back) { ctx.fillStyle = suit; ctx.save(); ctx.filter = 'brightness(.7)'; ctx.beginPath(); ctx.moveTo(cx - 9, cy - 2); ctx.lineTo(cx - 11, cy + 11 - Math.abs(st) * 2); ctx.lineTo(cx + 11, cy + 11 - Math.abs(st) * 2); ctx.lineTo(cx + 9, cy - 2); ctx.fill(); ctx.restore(); }
  // legs: alternate stride
  ctx.fillStyle = legs || '#2a2438';
  ctx.fillRect(cx - 6, cy + 2, 5, 11 + st * 2.5); ctx.fillRect(cx + 1, cy + 2, 5, 11 - st * 2.5);
  ctx.fillStyle = '#18141f'; ctx.fillRect(cx - 6, cy + 11 + st * 2.5, 5, 2); ctx.fillRect(cx + 1, cy + 11 - st * 2.5, 5, 2);
  // backpack: behind the body from the front, on top of it from the back
  const pack = () => {
    if (sty?.tank) {
      // a skill tank: a glowing canister on the back
      const c = sty.tank, x = back ? cx - 5 : cx - face * 10 - 3, w = back ? 10 : 7, pulse = .6 + .4 * Math.sin(performance.now() / 400);
      ctx.fillStyle = '#2a2638'; ctx.beginPath(); ctx.roundRect(x - 1, cy - 14, w + 2, 18, 3); ctx.fill();
      ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 10 * pulse; ctx.fillStyle = c; ctx.globalAlpha = .85; ctx.beginPath(); ctx.roundRect(x + 1, cy - 12, w - 2, 14, 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#ffffff66'; ctx.fillRect(x + 2, cy - 11, 1.5, 11); ctx.fillStyle = '#5a5470'; ctx.fillRect(x - 1, cy - 16, w + 2, 3);
      return;
    }
    ctx.fillStyle = '#3a3350'; if (back) { ctx.fillRect(cx - 6, cy - 11, 12, 12); ctx.fillStyle = '#5fd4c466'; ctx.fillRect(cx - 4, cy - 8, 8, 2); } else ctx.fillRect(cx - face * 10 - 2, cy - 10, 6, 13);
  };
  if (!back) pack();
  // arms swing opposite to the legs
  ctx.fillStyle = suit; ctx.save(); ctx.filter = 'brightness(.8)';
  ctx.fillRect(cx - 11, cy - 10 - st * 2, 4, 11); ctx.fillRect(cx + 7, cy - 10 + st * 2, 4, 11); ctx.restore();
  const bw = sty?.body === 2 ? 7 : 8;
  ctx.fillStyle = suit; ctx.beginPath(); ctx.roundRect(cx - bw, cy - 12, bw * 2, 16, 4); ctx.fill();
  if (sty?.body === 1) { ctx.fillStyle = suit; ctx.save(); ctx.filter = 'brightness(1.15)'; ctx.beginPath(); ctx.roundRect(cx - 12, cy - 13, 8, 6, 3); ctx.roundRect(cx + 4, cy - 13, 8, 6, 3); ctx.fill(); ctx.restore(); }
  if (sty?.body === 2) { ctx.fillStyle = sty.accent; ctx.fillRect(cx - 1, cy - 12, 2, 16); }
  if (sty?.body === 3) { ctx.fillStyle = '#0003'; ctx.fillRect(cx - 1, cy - 12, 2, 16); ctx.fillStyle = sty.accent; ctx.fillRect(cx - 7, cy - 3, 14, 2); }
  if (back) pack();
  const hd = sty?.head ?? 0;
  if (hd === 3 && !helm) {
    // open helmet: you can see their face
    ctx.fillStyle = suit; ctx.beginPath(); ctx.arc(cx, cy - 17, 8.5, 0, 7); ctx.fill();
    ctx.fillStyle = sty!.skin; ctx.beginPath(); ctx.arc(cx + (back ? 0 : face * 1.5), cy - 16.5, 5.8, 0, 7); ctx.fill();
    if (!back) { ctx.fillStyle = '#1a1420'; ctx.fillRect(cx + face * 3 - 1, cy - 18, 1.5, 2); ctx.fillRect(cx + face * .5 - 1, cy - 18, 1.5, 2); ctx.fillStyle = sty!.accent; ctx.fillRect(cx - 8, cy - 23, 16, 2); }
    else { ctx.fillStyle = suit; ctx.beginPath(); ctx.arc(cx, cy - 17, 7, 0, 7); ctx.fill(); }
  } else {
    ctx.fillStyle = helm || suit; ctx.beginPath(); ctx.arc(cx, cy - 17, 8, 0, 7); ctx.fill();
    if (helm) { ctx.fillStyle = '#0005'; ctx.fillRect(cx - 8, cy - 18, 16, 2); }
    if (!back) { ctx.fillStyle = visor; ctx.beginPath(); ctx.ellipse(cx + face * 3, cy - 17, 4.5, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff88'; ctx.fillRect(cx + face * 3 - 2, cy - 19, 2, 2); }
    else { ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.arc(cx, cy - 16, 6, 0, Math.PI); ctx.fill(); }
  }
  if (hd === 1) { ctx.fillStyle = sty!.accent; ctx.beginPath(); ctx.moveTo(cx - 2, cy - 24); ctx.quadraticCurveTo(cx - face * 2, cy - 31, cx - face * 8, cy - 27); ctx.lineTo(cx + 2, cy - 24); ctx.fill(); }
  if (hd === 2) { ctx.strokeStyle = '#8a8aa0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - face * 4, cy - 23); ctx.lineTo(cx - face * 7, cy - 32); ctx.stroke(); ctx.save(); ctx.fillStyle = sty!.accent; ctx.shadowColor = sty!.accent; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(cx - face * 7, cy - 33, 2, 0, 7); ctx.fill(); ctx.restore(); }
  // offhand: a shield or targe on the off arm, or a targeting sight
  if (sty?.off) {
    const it = ITEMS[sty.off], sh = it.icon[0], c = it.icon[1], ox = cx - face * 10, oy = cy - 4;
    const drawOff = () => {
      if (sh !== 'shield' && sh !== 'targe' && sh !== 'scope') {
        // an offhand weapon: a blade or a gun in the other hand, swinging just after the main hand
        const a = sty.offSwing ?? 0;
        ctx.save(); ctx.translate(ox, oy); ctx.rotate(-face * (sh === 'gun' ? .25 - a * .5 : -.6 + a * 1.6)); ctx.strokeStyle = c; ctx.lineCap = 'round';
        ctx.lineWidth = sh === 'gun' || sh === 'maul' ? 5 : 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-face * (sh === 'gun' ? 10 : sh === 'dagger' ? 9 : 13), -4); ctx.stroke(); ctx.restore(); return;
      }
      if (sh === 'scope') { ctx.fillStyle = '#2a2833'; ctx.fillRect(ox - 3, oy - 3, 6, 5); ctx.fillStyle = c; ctx.fillRect(ox - 2, oy - 2, 4, 2); return; }
      const r = sh === 'targe' ? 6 : 8;
      ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.ellipse(ox, oy + 1, r * .7 + 1, r + 1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(ox, oy, r * .7, r, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.ellipse(ox - 1, oy - 2, r * .3, r * .45, 0, 0, 7); ctx.fill();
    };
    if (!back) drawOff(); else { ctx.save(); ctx.globalAlpha = .9; drawOff(); ctx.restore(); }
  }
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
  else if (w) { const sw = Math.max(0, 1 - (now - p.swingAt) / 300), sh = w.icon[0]; tool = sh === 'gun' || sh === 'rifle' || sh === 'flamer' ? { c: w.icon[1], w: sh === 'gun' ? 5 : 6, l: sh === 'rifle' ? 20 : sh === 'flamer' ? 15 : 12, a: .25 - sw * .5 } : { c: w.icon[1], w: sh === 'lance' ? 3 : sh === 'maul' ? 6 : 4, l: sh === 'lance' ? 20 : sh === 'maul' ? 16 : 14, a: -.6 + sw * 1.6 }; }
  const lunge = w && !p.anim ? Math.max(0, 1 - (now - p.swingAt) / 250) : 0;
  const lk = p.look ?? [0, p.id % SUITS.length, 0, 0, 0];
  if (p.ag) drawAura(cx, cy, p, t);
  const hopType = p.hop !== undefined && p.hop >= 0 ? S.world.objs[p.hop]?.type ?? null : null;
  drawHuman(cx, cy, ar ? ar.icon[1] : SUIT[lk[1]] ?? SUITS[0], ACCENT[lk[2]] ?? '#5fd4c4', face, p.walk, hopType ? null : tool, hm?.icon[1], lg?.icon[1], back, p.moving, w?.range ? 0 : lunge,
    { tank: p.bk && ITEMS[p.bk] ? ITEMS[p.bk].icon[1] : undefined, skin: SKIN[lk[0]] ?? SKIN[0], head: lk[3], body: lk[4], accent: ACCENT[lk[2]] ?? '#5fd4c4', off: p.o ?? null, hop: hopType, offSwing: p.offAt && now >= p.offAt ? Math.max(0, 1 - (now - p.offAt) / 300) : 0 });
  if (p.anim && p.animAt >= 0) {
    const o = S.world.objs[p.animAt]; if (o) { const [tx, ty] = scr(o.x, o.y);
      for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#ffd25a' : '#ff6b4a'; ctx.fillRect(tx - (tx - cx) * .35 + (Math.random() - .5) * 12, ty - (ty - cy) * .35 + (Math.random() - .5) * 12, 2, 2); } }
  }
}
/** The character creator's preview: a big pilot walking on the spot. */
export function previewPilot(c: CanvasRenderingContext2D, l: { skin: number; suit: number; accent: number; head: number; body: number }, t: number) {
  const prev = ctx; ctx = c; c.save(); c.translate(180, 250); c.scale(5.5, 5.5);
  const face = Math.floor(t / 3) % 2 ? -1 : 1;
  drawHuman(0, 0, SUIT[l.suit], ACCENT[l.accent], face, t * 7, null, undefined, undefined, false, true, 0, { skin: SKIN[l.skin], head: l.head, body: l.body, accent: ACCENT[l.accent], off: null, hop: null });
  c.restore(); ctx = prev;
}
/** The Veyl's gift: a ring of light at your feet that grows with your Agility. */
function drawAura(cx: number, cy: number, p: RPlayer, t: number) {
  const L = p.ag!, c = auraColor(p), r = 12 + L * .3, pulse = 1 + Math.sin(t * 2.4 + p.id) * .06;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy + 12, 2, cx, cy + 12, r * pulse); g.addColorStop(0, c + '55'); g.addColorStop(1, c + '00');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy + 12, r * pulse, r * .45 * pulse, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = c + '99'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]); ctx.lineDashOffset = -t * 10;
  ctx.beginPath(); ctx.ellipse(cx, cy + 12, r * .8, r * .36, 0, 0, 7); ctx.stroke();
  ctx.setLineDash([]); ctx.shadowColor = c; ctx.shadowBlur = 6; ctx.fillStyle = c;
  const n = 2 + Math.floor(L / 25);
  for (let k = 0; k < n; k++) { const a = t * 1.4 + k / n * Math.PI * 2, h = (t * 18 + k * 9) % 26; ctx.globalAlpha = 1 - h / 26; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * .7, cy + 12 + Math.sin(a) * r * .3 - h, 1.4, 0, 7); ctx.fill(); }
  ctx.restore();
}
/** Names, health bars and chat drawn after the lighting, so they stay readable at night. */
function drawPlayerTags(p: RPlayer, now: number) {
  const [cx, cy0] = scr(p.px, p.py), cy = cy0 - 14;
  if (p.fight || p.hp < p.max) bar(cx, cy - 34, p.hp / p.max);
  ctx.font = '600 12px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000a'; ctx.fillText(p.name, cx + 1, cy - 37); ctx.fillStyle = p.me ? '#5fd4c4' : p.mate ? '#7dffb0' : '#fff'; ctx.fillText(p.name, cx, cy - 38);
  if (p.say && p.say.until > now) {
    ctx.font = '700 14px Inter,sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(p.say.text, cx + 1, cy - 53); ctx.fillStyle = '#ffd25a'; ctx.fillText(p.say.text, cx, cy - 54);
  }
}
function drawEnemyTags(e: REnemy) {
  const [cx, cy0] = scr(e.px, e.py), cy = cy0 - 14, full = e.mhp ?? ENEMY[e.kind].hp;
  if (ENEMY[e.kind].boss) {
    const nm = ENEMY[e.kind].name, top = ENEMY[e.kind].world ? 150 : e.kind.startsWith('overseer') ? 130 : e.kind === 'empress' ? 120 : e.kind === 'sovereign' || e.kind === 'colossus' ? 120 : e.kind === 'warden' || e.kind === 'hydra' || e.kind === 'guardian' ? 96 : 74;
    ctx.fillStyle = '#600'; ctx.fillRect(cx - 50, cy - top, 100, 7); ctx.fillStyle = '#3f3'; ctx.fillRect(cx - 50, cy - top, 100 * Math.max(0, e.hp / full), 7);
    ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#000a'; ctx.fillText(nm, cx + 1, cy - top - 5); ctx.fillStyle = ({ warden: '#9ee8ff', hydra: '#7dffb0', sovereign: '#ffe08a', guardian: '#6ab8ff', colossus: '#ff9ad8', behemoth: '#ffb35a', leviathan: '#8ad8ff', starwyrm: '#ff9ad8', empress: '#ffe08a', overseer: '#ff8a6a', overseer_mk2: '#ffd25a', overseer_omega: '#ff8aff' } as Record<string, string>)[e.kind] ?? '#ff6b8a'; ctx.fillText(nm, cx, cy - top - 6);
  } else if (e.fight || e.hp < full) bar(cx, cy - (e.kind === 'sentinel' || e.kind === 'stalker' || e.kind === 'golem' ? 52 : 38), e.hp / full);
}
function drawEnemy(e: REnemy, t: number, now: number) {
  const [cx, cy] = scr(e.px, e.py), sw = Math.max(0, 1 - (now - e.swingAt) / 300), f = screenFace('e' + e.id, cx + S.camX, cy + S.camY, e.face || 1)[0];
  if (e.kind === 'drone' || e.kind === 'goldbot') {
    const gold = e.kind === 'goldbot', b = Math.sin(t * 3 + e.hx) * 3; shadow(cx, cy + 12, 10);
    if (gold) { ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 16; }
    ctx.fillStyle = gold ? '#c8941a' : '#8f95a3'; ctx.beginPath(); ctx.ellipse(cx, cy - 6 + b, 13, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = gold ? '#ffe08a' : '#bfc4cf'; ctx.beginPath(); ctx.ellipse(cx, cy - 9 + b, 9, 4, 0, 0, 7); ctx.fill();
    if (gold) ctx.restore();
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
  } else if (e.kind === 'guardian' || e.kind === 'colossus') {
    // Builder constructs: a stone body with a glyph-lit core and orbiting ring plates
    const K = e.kind === 'colossus' ? 2.2 : 1.7, col = e.kind === 'colossus' ? '#ff9ad8' : '#6ab8ff';
    shadow(cx, cy + 16, 22 * K / 1.7, 8 * K / 1.7);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K, K); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#3a3648'; ctx.fillRect(cx - 10, cy - 2, 7, 13); ctx.fillRect(cx + 3, cy - 2, 7, 13);
    ctx.fillStyle = '#4e4862'; ctx.beginPath(); ctx.moveTo(cx - 13, cy); ctx.lineTo(cx - 10, cy - 24); ctx.lineTo(cx + 10, cy - 24); ctx.lineTo(cx + 13, cy); ctx.fill();
    ctx.fillStyle = '#5a5470'; ctx.fillRect(cx - 7, cy - 33, 14, 10);
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fillStyle = col; ctx.fillRect(cx - 5 + f * 1.5, cy - 30, 10, 2.5);
    drawGlyph(ctx, (Math.floor(t * 1.5) + e.hx) % 26, cx, cy - 13, 10, '#ffffff', 1.4); ctx.restore();
    for (let k = 0; k < 3; k++) { const a = t * (1.2 + sw) + k * 2.1; ctx.fillStyle = '#6a6488'; ctx.save(); ctx.translate(cx + Math.cos(a) * 18, cy - 14 + Math.sin(a) * 6); ctx.rotate(a); ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    ctx.strokeStyle = '#4e4862'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + f * 12, cy - 20); ctx.lineTo(cx + f * (20 + sw * 6), cy - 8 - sw * 6); ctx.stroke();
    ctx.restore();
  } else if (e.kind === 'voidling' || e.kind === 'nightstalker') {
    // shadow creatures: a dark blob with many eyes (voidlings), or a tall thin hunter (nightstalkers)
    const tall = e.kind === 'nightstalker', b = Math.sin(t * 4 + e.hx) * 2; shadow(cx, cy + 12, tall ? 12 : 14);
    ctx.save(); ctx.globalAlpha = tall ? .9 : 1; ctx.fillStyle = tall ? '#1a1228' : '#24183a';
    if (tall) { ctx.beginPath(); ctx.moveTo(cx - 6, cy + 10); ctx.lineTo(cx - 3, cy - 30 + b); ctx.lineTo(cx + 3, cy - 30 + b); ctx.lineTo(cx + 6, cy + 10); ctx.fill(); ctx.strokeStyle = '#1a1228'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx + f * 3, cy - 20); ctx.lineTo(cx + f * (12 + sw * 8), cy - 8 - sw * 6); ctx.stroke(); }
    else { ctx.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r = 12 + Math.sin(t * 5 + k * 2) * 2.5; ctx.lineTo(cx + Math.cos(a) * r, cy - 6 + Math.sin(a) * r * .8 + b); } ctx.fill(); }
    ctx.shadowColor = tall ? '#ff4a6a' : '#b48aff'; ctx.shadowBlur = 8; ctx.fillStyle = tall ? '#ff6a8a' : '#d8c0ff';
    for (const [ex, ey] of tall ? [[-1.5, -24], [1.5, -24]] : [[-5, -9], [0, -11], [5, -9], [-3, -4], [3, -4]]) { ctx.beginPath(); ctx.arc(cx + ex + f * 1.5, cy + ey + b, 1.6, 0, 7); ctx.fill(); }
    ctx.restore();
  } else if (e.kind === 'eclipse_knight' || e.kind === 'abyss_titan') {
    const big = e.kind === 'abyss_titan', K = big ? 1.9 : 1.15; shadow(cx, cy + 14, 14 * K, 6 * K);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    ctx.fillStyle = big ? '#2a2238' : '#1e1a2a'; ctx.fillRect(-7, -2, 5, 12); ctx.fillRect(2, -2, 5, 12);
    ctx.fillStyle = big ? '#3a2e50' : '#2e2840'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-8, -22); ctx.lineTo(8, -22); ctx.lineTo(10, 0); ctx.fill();
    ctx.fillStyle = big ? '#4a3a68' : '#3a3450'; ctx.fillRect(-6, -31, 12, 10);
    ctx.save(); ctx.shadowColor = big ? '#6a4aa8' : '#ffd25a'; ctx.shadowBlur = 10; ctx.fillStyle = big ? '#b8a0ff' : '#ffe08a'; ctx.fillRect(-1 , -28, 6, 2);
    if (!big) { ctx.beginPath(); ctx.arc(0, -34, 5, Math.PI, 0); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
    if (big) { ctx.fillStyle = '#4a3a68'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 11, -18, 5, 0, 7); ctx.fill(); } }
    else { ctx.save(); ctx.translate(9, -14); ctx.rotate(-.6 + sw * 1.4); ctx.fillStyle = '#c8c0e0'; ctx.fillRect(-1.5, -20, 3, 22); ctx.fillStyle = '#ffd25a'; ctx.fillRect(-4, 0, 8, 2.5); ctx.restore(); }
    ctx.restore();
  } else if (e.kind === 'empress') {
    shadow(cx, cy + 16, 36, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 1.9);
    ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 20; ctx.fillStyle = '#0a0612'; ctx.beginPath(); ctx.arc(0, -40, 14, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -40, 14, 0, 7); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#1a1028'; ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-7, -18); ctx.lineTo(7, -18); ctx.lineTo(14, 10); ctx.fill();
    ctx.fillStyle = '#2a1a40'; ctx.fillRect(-6, -18, 12, 12);
    ctx.fillStyle = '#d8c8f0'; ctx.beginPath(); ctx.arc(0, -24, 6, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-6 + k * 3, -29); ctx.lineTo(-4.5 + k * 3, -35); ctx.lineTo(-3 + k * 3, -29); ctx.fill(); } ctx.restore();
    ctx.fillStyle = '#ff4a6a'; ctx.fillRect(-3 + f * 1.5, -25, 6, 1.5);
    ctx.save(); ctx.translate(f * 12, -12); ctx.rotate(f * (-.5 + sw * 1.2)); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 12; ctx.fillStyle = '#b48aff'; ctx.fillRect(-1.5, -24, 3, 26); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'overseer' || e.kind === 'overseer_mk2' || e.kind === 'overseer_omega') {
    // the derelict's security AI: a floating eye in a ring of armour plates
    const K = e.kind === 'overseer' ? 1.6 : e.kind === 'overseer_mk2' ? 1.9 : 2.2, col = e.kind === 'overseer' ? '#ff6b4a' : e.kind === 'overseer_mk2' ? '#ffd25a' : '#ff4aff';
    const b = Math.sin(t * 2) * 3; shadow(cx, cy + 16, 18 * K, 6 * K);
    ctx.save(); ctx.translate(cx, cy - 24 * K + b); ctx.scale(K, K);
    for (let k = 0; k < 6; k++) { const a = t * .8 + k / 6 * Math.PI * 2; ctx.save(); ctx.rotate(a); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(13, -4, 6, 8); ctx.fillStyle = '#6a6e7a'; ctx.fillRect(13, -4, 6, 2); ctx.restore(); }
    ctx.fillStyle = '#2a2e36'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 16 + sw * 10; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(f * 2, 0, 5 + sw * 2, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f * 2.5, -1, 1.8, 0, 7); ctx.fill(); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'behemoth') {
    // a huge armoured beast of rock and molten seams
    const K = 2.4; shadow(cx, cy + 18, 46, 16);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    ctx.fillStyle = '#3a2a24'; for (const lx of [-11, -4, 5, 11]) ctx.fillRect(lx - 2.5, 0 + Math.sin(t * 4 + lx) * 1, 5, 10);
    ctx.fillStyle = '#5a4034'; ctx.beginPath(); ctx.ellipse(0, -6, 17, 11, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 10; ctx.strokeStyle = '#ff9a4a'; ctx.lineWidth = 1.2; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 6, -14); ctx.lineTo(-10 + k * 6 + Math.sin(k) * 2, -1); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#6a4a3c'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 6, -15); ctx.lineTo(-9 + k * 6, -22 - (k % 2) * 3); ctx.lineTo(-6 + k * 6, -15); ctx.fill(); }
    ctx.fillStyle = '#4a342a'; ctx.beginPath(); ctx.ellipse(16 + sw * 3, -6, 7, 6, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff5a2a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; ctx.fillRect(18 + sw * 3, -8, 2.5, 2); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'leviathan') {
    // a void serpent rising in coils
    const K = 2.2; shadow(cx, cy + 16, 44, 15);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    for (let k = 8; k >= 0; k--) { const a = t * 2 + k * .7, x = -14 + k * 3.2 + Math.sin(a) * 3, y = -2 - k * 2.4 + Math.cos(a) * 1.5, r = 5.5 - k * .25;
      ctx.fillStyle = k % 2 ? '#1e2a5a' : '#2a3a7a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    const hx = 14 + Math.sin(t * 2) * 2 + sw * 4, hy = -24;
    ctx.fillStyle = '#2a3a7a'; ctx.beginPath(); ctx.ellipse(hx, hy, 8, 5, -.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8f0ff'; for (const d of [-3, 0, 3]) { ctx.beginPath(); ctx.moveTo(hx + 4 + d, hy + 3); ctx.lineTo(hx + 5 + d, hy + 7); ctx.lineTo(hx + 6 + d, hy + 3); ctx.fill(); }
    ctx.save(); ctx.shadowColor = '#6ab8ff'; ctx.shadowBlur = 12; ctx.fillStyle = '#8ad8ff'; ctx.beginPath(); ctx.arc(hx + 3, hy - 2, 1.8, 0, 7); ctx.fill();
    for (let k = 0; k < 6; k++) { const a = t + k; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(Math.cos(a) * 20, -14 + Math.sin(a * 1.3) * 10, 1.2, 0, 7); ctx.fill(); } ctx.restore();
    ctx.restore();
  } else if (e.kind === 'starwyrm') {
    // a winged dragon of starfire
    const K = 2.5; shadow(cx, cy + 18, 50, 16);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    const flap = Math.sin(t * 3) * 6;
    ctx.save(); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#5a2a6a'; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-2, -14); ctx.lineTo(-14 * s2 - 4, -30 - flap); ctx.lineTo(-20 * s2, -16 - flap / 2); ctx.lineTo(-8 * s2, -10); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#3a1a4a'; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-26, 2, -30, -6 + Math.sin(t * 3) * 3); ctx.lineTo(-16, -8); ctx.fill();
    ctx.fillStyle = '#4a2a5a'; ctx.beginPath(); ctx.ellipse(-4, -8, 14, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a1a4a'; ctx.fillRect(-12, -2, 4, 10); ctx.fillRect(2, -2, 4, 10);
    ctx.strokeStyle = '#4a2a5a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(6, -12); ctx.quadraticCurveTo(12, -22, 16 + sw * 3, -24); ctx.stroke();
    ctx.fillStyle = '#5a2a6a'; ctx.beginPath(); ctx.ellipse(18 + sw * 3, -25, 6, 4, .2, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(20 + sw * 3, -26, 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(-14 + k * 4, -10 + Math.sin(k * 2 + t * 4) * 2, .9, 0, 7); ctx.fill(); }
    if (sw > 0) { ctx.globalAlpha = sw; ctx.fillStyle = '#ffb35a'; ctx.beginPath(); ctx.moveTo(23, -26); ctx.lineTo(40, -32); ctx.lineTo(40, -18); ctx.fill(); }
    ctx.restore(); ctx.restore();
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
  emberite: [100, '#ff7a3a', .85], cryonite: [100, '#9ee8ff', .8], aetherium: [100, '#7ad8ff', .8], umbrite: [90, '#6a4aa8', .75], voidbloom: [50, '#b48aff', .5], derelict: [60, '#ff4a4a', .5], iridium: [40, '#b8a8ff', .4], aurium: [34, '#ffe08a', .35],
  emberroot: [40, '#ff8f3a', .4], frostberry: [44, '#9ee8ff', .45], pad: [90, '#5fd4c4', .85],
  viridium: [50, '#7dffb0', .45], solarite: [110, '#ffd25a', .9], voidsteel: [40, '#b8a8ff', .35], starcore: [120, '#ff9ad8', .95],
  lumen: [100, '#a8fff0', .85], glowfruit: [80, '#7dffb0', .75], starbloom: [70, '#ff9ad8', .7], stargate: [150, '#5fd4c4', .7], supergate: [190, '#ff9ad8', .8],
};
const ENEMY_LIGHT: Partial<Record<EnemyKind, [number, string, number]>> = { stinger: [40, '#ffd25a', .4], shade: [50, '#7dffb0', .5], hydra: [200, '#7dffb0', .9], seraph: [90, '#ff9ad8', .75], devourer: [70, '#ff9ad8', .6], sovereign: [240, '#ffe08a', .95], hound: [80, '#ff7a3a', .7], wraith: [90, '#9ee8ff', .75], warden: [200, '#9ee8ff', .9], drone: [40, '#ff4a4a', .5], goldbot: [90, '#ffd25a', .8], empress: [200, '#ffd25a', .9], overseer: [150, '#ff6b4a', .85], overseer_mk2: [180, '#ffd25a', .9], overseer_omega: [220, '#ff4aff', .95], voidling: [40, '#b48aff', .4], nightstalker: [30, '#ff4a6a', .3], eclipse_knight: [40, '#ffd25a', .35], behemoth: [220, '#ff7a3a', .9], leviathan: [240, '#6ab8ff', .95], starwyrm: [280, '#ff9ad8', 1], sentinel: [60, '#ff6b4a', .6], golem: [60, '#eef2ff', .55], stalker: [60, '#5fd4c4', .6], queen: [190, '#c89aff', .9], guardian: [200, '#6ab8ff', .9], colossus: [240, '#ff9ad8', .95] };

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
  drawOverlays(cells, now);
  if (S.hover) { const [hx, hy] = scr(S.hover.x, S.hover.y); ctx.strokeStyle = '#ffd25aaa'; ctx.lineWidth = 1.5; diamond(hx, hy, TW / 2 - 2, TH / 2 - 1); ctx.stroke(); }
  if (S.marker) { const a = 1 - (now - S.marker.t) / 700; if (a > 0) { const [mx, my] = scr(S.marker.x, S.marker.y); ctx.strokeStyle = `rgba(255,107,74,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - 8, my - 4); ctx.lineTo(mx + 8, my + 4); ctx.moveTo(mx + 8, my - 4); ctx.lineTo(mx - 8, my + 4); ctx.stroke(); } }
  // everything with height, sorted by depth so nearer things cover farther ones
  const me = S.players.find(p => p.me), meD = me ? depth(me.px + .5, me.py + .5) : 1e9;
  const [mex, mey] = me ? scr(me.px, me.py) : [-1e4, -1e4];
  const items: [number, () => void][] = [], lights: Light[] = [], npcTags: [number, number, string, boolean][] = [];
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
      if (o.type.startsWith('ag_')) items.push([d + 1.01, () => drawObstacle(o, cx, cy, t)]);
      else if (o.type === 'stargate' || o.type === 'supergate') items.push([d + 1.01, () => drawGate(o, cx, cy, t, now)]);
      else items.push([d + 1.01, () => big(cx, cy, () => drawObj(o, cx - T / 2, cy - T / 2 + 2, t))]);
      hitBoxes.push({ x0: cx - 26, y0: cy - 46, x1: cx + 26, y1: cy + 16, tx: x, ty: y, d: d + 1.01 });
      if (L && !S.dep.has(o.id)) lights.push({ x: cx, y: cy - 14, r: L[0] * (1 + .06 * Math.sin(t * 3 + o.x)), c: L[1], k: L[2] });
      if (OBJ[o.type].npc) npcTags.push([cx, cy, OBJ[o.type].name, VEYL.has(o.type)]);
      if (OBJ[o.type].npc) lights.push({ x: cx, y: cy - 10, r: VEYL.has(o.type) ? 110 : 60, c: VEYL.has(o.type) ? OBJ[o.type].npc! : '#fff', k: VEYL.has(o.type) ? .8 : .5 });
      if (o.type === 'shrine') lights.push({ x: cx, y: cy - 20, r: S.glyphs.has(o.glyph!) ? 110 : 60, c: '#8ad8ff', k: S.glyphs.has(o.glyph!) ? .8 : .4 });
      if ((o.type === 'stargate' && (S.ringUp || S.world.id !== 'kessra')) || (o.type === 'supergate' && S.superUp)) { const dl = S.dials.get(o.id), on = dl && now - dl.t0 < 11 * 600 + 1500 && dl.ok; lights.push({ x: cx, y: cy - 40, r: on ? 260 : 120, c: '#6ab8ff', k: on ? 1 : .5 }); }
    }
  }
  for (const tr of S.turrets) { const [cx, cy] = scr(tr.x, tr.y); items.push([depth(tr.x + .5, tr.y + .5) + .02, () => drawTurret(cx, cy, t)]); lights.push({ x: cx, y: cy - 14, r: 60, c: '#ffd25a', k: .6 }); }
  if (S.ev) { const ev = S.ev, [cx, cy] = scr(ev.px, ev.py); items.push([depth(ev.px + .5, ev.py + .5) + .02, () => drawEvent(ev, cx, cy, t)]); hitBoxes.push({ x0: cx - 22, y0: cy - 40, x1: cx + 22, y1: cy + 16, tx: ev.x, ty: ev.y, d: depth(ev.x + .5, ev.y + .5) + .02 });
    lights.push({ x: cx, y: cy - 12, r: 120, c: ev.kind === 'meteor' ? '#ff9a5a' : ev.kind === 'rift' ? '#c89aff' : '#ffffff', k: .8 }); }
  for (const g of S.ground) { const [cx, cy] = scr(g.x, g.y); items.push([depth(g.x + .5, g.y + .5) - .2, () => { ctx.globalAlpha = g.mine ? 1 : .45; ctx.drawImage(ICON[g.item].c, cx - 10, cy - 12, 20, 20); ctx.globalAlpha = 1; }]); }
  for (const e of S.enemies) {
    const [cx, cy] = scr(e.px, e.py), bigE = !!ENEMY[e.kind].boss, dd = depth(e.px + .5, e.py + .5) + .02;
    items.push([dd, () => big(cx, cy, () => drawEnemy(e, t, now))]);
    hitBoxes.push({ x0: cx - (bigE ? 54 : 24), y0: cy - (bigE ? 70 : 48), x1: cx + (bigE ? 54 : 24), y1: cy + 18, tx: Math.round(e.px), ty: Math.round(e.py), d: dd });
    const L = ENEMY_LIGHT[e.kind]; if (L) lights.push({ x: cx, y: cy - 20, r: L[0], c: L[1], k: L[2] });
  }
  for (const p of S.players) {
    // pets trot along a step behind their pilot
    if (p.pet && PETS[p.pet]) {
      if (p.petX === undefined || Math.abs(p.petX - p.px) > 6 || Math.abs((p.petY ?? 0) - p.py) > 6) { p.petX = p.px - p.face; p.petY = p.py + .6; }
      const tx = p.px - p.face * .9, ty = p.py + .7, k = Math.min(1, (p.petT ? now - p.petT : 16) / 1000 * 4); p.petT = now;
      p.petX! += (tx - p.petX!) * k; p.petY! += (ty - p.petY!) * k;
      const [qx, qy] = scr(p.petX!, p.petY!), pt = PETS[p.pet], mov = Math.hypot(tx - p.petX!, ty - p.petY!) > .05;
      items.push([depth(p.petX! + .5, p.petY! + .5) + .02, () => drawPet(pt.kind, pt.color, qx, qy, t, mov, p.face)]);
      if (pt.kind === 'wisp' || pt.kind === 'orb') lights.push({ x: qx, y: qy - 10, r: 50, c: pt.color, k: .6 });
    }
    hopPos(p, now);
    const [cx, cy] = scr(p.px, p.py), dd = depth(p.px + .5, p.py + .5) + .03;
    if (p.ag) lights.push({ x: cx, y: cy, r: 40 + p.ag * .9, c: auraColor(p), k: .45 });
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
  if (S.meteorFall) {
    const m = S.meteorFall, k = (now - m.t0) / 900;
    if (k < 1) { const [tx, ty] = scr(m.x, m.y), sx = tx + 260 * (1 - k), sy = ty - 420 * (1 - k);
      ctx.save(); ctx.shadowColor = '#ff9a5a'; ctx.shadowBlur = 24; const g = ctx.createLinearGradient(sx + 120, sy - 190, sx, sy); g.addColorStop(0, '#ff9a5a00'); g.addColorStop(1, '#fff2c8');
      ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx + 120, sy - 190); ctx.lineTo(sx, sy); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, 7); ctx.fill(); ctx.restore(); }
  }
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
  // people you can talk to get their name above their head, in green
  ctx.font = '600 12px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (const [nx, ny, nm, tall] of npcTags) { const y = ny - (tall ? 66 : 52); ctx.fillStyle = '#000a'; ctx.fillText(nm, nx + 1, y + 1); ctx.fillStyle = '#7dffb0'; ctx.fillText(nm, nx, y); }
  // two-handed swings sweep an arc across the front and sides
  for (const p of S.players) {
    if (!p.cleave || p.cleaveAt === undefined) continue;
    const k = (now - p.cleaveAt) / 320; if (k > 1) continue;
    const [cx0, cy0] = scr(p.px, p.py), [fx, fy] = scr(p.px + p.cleave[0], p.py + p.cleave[1]), a = Math.atan2(fy - cy0, fx - cx0);
    ctx.save(); ctx.translate(cx0, cy0 - 6); ctx.scale(1, .55); ctx.strokeStyle = `rgba(255,240,200,${.8 * (1 - k)})`; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 58, a - Math.PI / 2, a - Math.PI / 2 + Math.PI * Math.min(1, k * 1.6)); ctx.stroke(); ctx.restore();
  }
  ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const s of S.splats) {
    const [sx, sy0] = scr(s.x, s.y), sy = sy0 - 30 - (now - s.t) / 60;
    if (s.dodge) { ctx.fillStyle = '#000a'; ctx.fillText('Dodge', sx + 1, sy + 2); ctx.fillStyle = '#8ad8ff'; ctx.fillText('Dodge', sx, sy + 1); continue; }
    ctx.fillStyle = s.d ? '#c8202a' : '#2e64c8'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(String(s.d), sx, sy + 1);
  }
  // soft vignette for depth
  const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .35, cw / 2, ch / 2, Math.max(cw, ch) * .75);
  vg.addColorStop(0, '#00000000'); vg.addColorStop(1, '#0000008a'); ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
  const fl = 1 - (now - S.flash) / 1500; if (fl > 0) { ctx.fillStyle = `rgba(95,212,196,${fl * .5})`; ctx.fillRect(0, 0, cw, ch); }
}

// ---------- minimap ----------
let mbase: HTMLCanvasElement | null = null;
export function resetMini() { mbase = null; }
/** Little companions. */
function drawPet(kind: string, c: string, cx: number, cy: number, t: number, moving: boolean, face: number) {
  const b = moving ? Math.abs(Math.sin(t * 10)) * 3 : Math.sin(t * 2) * 1;
  shadow(cx, cy + 6, 8); ctx.save(); ctx.translate(cx, cy); ctx.scale(face < 0 ? -1.4 : 1.4, 1.4);
  const eye = (x: number, y: number) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + .5, y, 1, 0, 7); ctx.fill(); };
  if (kind === 'bunny') { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -2 - b, 6, 5, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(4, -7 - b, 4, 0, 7); ctx.fill(); for (const ex of [2, 6]) { ctx.beginPath(); ctx.ellipse(ex, -14 - b, 1.4, 4.5, 0, 0, 7); ctx.fill(); } eye(5.5, -8 - b); ctx.strokeStyle = '#8ad8ffaa'; ctx.beginPath(); ctx.arc(4, -8 - b, 6, 0, 7); ctx.stroke(); }
  else if (kind === 'drone') { const y = -14 + Math.sin(t * 4) * 2; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, y, 7, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff6'; ctx.beginPath(); ctx.ellipse(0, y - 2, 4, 2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ff4a4a'; ctx.fillRect(3, y - 1, 2, 2); ctx.strokeStyle = '#ccc8'; ctx.beginPath(); ctx.moveTo(-9, y - 4); ctx.lineTo(9, y - 4); ctx.stroke(); }
  else if (kind === 'rock') { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-6, 0 - b); ctx.lineTo(-5, -8 - b); ctx.lineTo(2, -10 - b); ctx.lineTo(7, -5 - b); ctx.lineTo(6, 0 - b); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#0003'; ctx.fillRect(-4, -3 - b, 9, 3); eye(0, -6 - b); eye(4, -6 - b); }
  else if (kind === 'sprout') { ctx.fillStyle = '#d9e8ef'; ctx.fillRect(-2, -7 - b, 4, 7); ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 8; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -8 - b, 7, 5, 0, Math.PI, 0); ctx.fill(); ctx.restore(); eye(-1, -4 - b); eye(2, -4 - b); }
  else if (kind === 'bug') { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -4 - b, 7, 5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(-2, -6 - b, 4, 2, -.3, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.moveTo(1, -12 - b); ctx.lineTo(3, -9 - b); ctx.lineTo(5, -12 - b); ctx.lineTo(4, -8 - b); ctx.lineTo(2, -8 - b); ctx.fill(); eye(4, -5 - b); }
  else if (kind === 'blob') { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -3 - b, 7, 5, 0, 0, 7); ctx.fill(); for (const [hx, hy] of [[-4, -11], [0, -13], [4, -11]]) { ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(hx * .5, -6 - b); ctx.lineTo(hx, hy - b); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(hx, hy - b, 2.5, 0, 7); ctx.fill(); } ctx.lineWidth = 1; }
  else { const y = -14 + Math.sin(t * 3) * 3; ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 14; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, y, kind === 'orb' ? 5 : 4, 0, 7); ctx.fill(); if (kind === 'wisp') { ctx.globalAlpha = .6; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 6, y - 1, 5, 2.5, s * .4 + Math.sin(t * 12) * .3, 0, 7); ctx.fill(); } } ctx.restore(); }
  ctx.restore();
}
/** The minimap picture of a world (one 2×2 pixel block per tile), for the full-size world map too. */
export function miniBase() { return mbase; }
export function drawMini(m: CanvasRenderingContext2D, world: World, players: RPlayer[], enemies: REnemy[]) {
  if (!mbase) {
    mbase = document.createElement('canvas'); mbase.width = W * 2; mbase.height = H * 2; const g = mbase.getContext('2d')!;
    m.canvas.width = W * 2; m.canvas.height = H * 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = world.map[y * W + x]; g.fillStyle = t === VOID ? '#05070d' : t === DECK ? '#3a5058' : t === WALL ? '#6a8a92' : t === CRATER ? '#2c2538' : t === FUNGAL ? '#3a2448' : t === LAVA ? '#ff6a2a' : t === ICE ? '#8fb8d0' : t === MOSS ? '#24604a' : t === WATER ? '#0f2a3a' : t === GLASS ? '#5a4a78' : t === PLASMA ? '#ff5ad8' : '#463d55'; g.fillRect(x * 2, y * 2, 2, 2); if (world.block[y * W + x]) { g.fillStyle = '#0006'; g.fillRect(x * 2, y * 2, 2, 2); } }
    const col: Record<string, string> = { ferrite: '#c06a3e', cobalt: '#5584dc', xenite: '#6ff0c8', wreck: '#8a8f9c', hulk: '#8a8f9c', glowcap: '#5fd4c4', sporepod: '#b07ae0', silkweed: '#e8dcb0', titanium: '#eef2ff', aurium: '#e8c25a', iridium: '#b8a8ff', emberite: '#ff7a3a', cryonite: '#9ee8ff', emberroot: '#ff8f3a', frostberry: '#9ee8ff', pad: '#5fd4c4', viridium: '#7dffb0', solarite: '#ffd25a', voidsteel: '#b8a8ff', starcore: '#ff9ad8', lumen: '#a8fff0', glowfruit: '#7dffb0', starbloom: '#ff9ad8', stargate: '#ffffff', supergate: '#ffffff', cruiser: '#8a8f9c', ark: '#e8dcb0', shrine: '#8ad8ff', lair: '#ff6b8a', debris: '#ffd25a', ilun: '#8ad8ff', sareth: '#b8a0ff', oma: '#ffb8e0', ag_log: '#8ad8ff', ag_gap: '#8ad8ff', ag_rope: '#8ad8ff', ag_wall: '#8ad8ff', ag_pipe: '#8ad8ff', aetherium: '#7ad8ff', umbrite: '#8a6ad8', voidbloom: '#b48aff', relic: '#8a8f9c', derelict: '#ff4a4a', sol: '#8ad8ff' };
    for (const o of world.objs) { if (o.type === 'debris' || o.type === 'void_tear' || o.type === 'light_altar' || o.type === 'vael_forge') continue; /* hidden: players find pods on their own */ g.fillStyle = col[o.type] || '#ffd25a'; g.fillRect(o.x * 2, o.y * 2, 2, 2); }
  }
  m.drawImage(mbase, 0, 0);
  for (const e of enemies) { const boss = !!ENEMY[e.kind].boss; m.fillStyle = boss ? '#ff6b8a' : '#ff4a4a'; const s = boss ? 4 : 2; m.fillRect(Math.round(e.px) * 2 - (s - 2) / 2, Math.round(e.py) * 2 - (s - 2) / 2, s, s); }
  for (const p of players) { m.fillStyle = p.me ? '#fff' : '#ffd25a'; m.fillRect(Math.round(p.px) * 2 - 1, Math.round(p.py) * 2 - 1, 4, 4); }
}
