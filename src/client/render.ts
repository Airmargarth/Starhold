// Draws the world on a 2D canvas. Pure drawing: it reads the client's view of the game and changes nothing.
import { ACCENT, PETS, ENEMY, ITEMS, OBJ, SKIN, SUIT, type EnemyKind, type ItemId, type SkillId } from '../shared/data.ts';
import { drawGlyph } from './glyph.ts';
import { GLYPH_COUNT } from '../shared/glyphs.ts';
import { CRATER, DECK, DECOR, FUNGAL, GLASS, GROUND, H, ICE, LAVA, MOSS, PLASMA, VOID, W, WALL, WATER, World, hash, type DecorKind, type WorldObj } from '../shared/world.ts';
import type { GroundView } from '../shared/protocol.ts';
import { ICON, tankArt } from './icons.ts';
import { drawLighting, drawParticles, fxImg, fxTinted, type Light } from './fx.ts';
import { drawObj, VEYL, drawObstacle, drawGate, drawGateArt, drawTurret, drawEvent } from './draw/objects.ts';
import { drawEnemy } from './draw/enemies.ts';
import { drawHeld, drawTool } from './draw/held.ts';
import { drawStars, drawFloor, drawWall, drawDecor, DECOR_LIGHT, TALL } from './draw/scenery.ts';
import { drawSprite, sprite } from './sprites.ts';

export const T = 36;         // size the character and object drawings were made for
export const TW = 72, TH = 36; // isometric tile: diamond width and height
export const WALLH = 34;              // how tall outpost walls stand
const SPR = 1.35;              // sprites were drawn for 36px tiles; scale them up for the iso grid
/** Draw a sprite scaled up around the point it stands on. */
export function big(cx: number, cy: number, f: () => void) { ctx.save(); ctx.translate(cx, cy); ctx.scale(SPR, SPR); ctx.translate(-cx, -cy); f(); ctx.restore(); }

// ---- camera rotation: the world is turned in 90° steps before it is projected ----
export let rot = 0;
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
export function frontOf(x: number, y: number, side: 'l' | 'r'): [number, number] {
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

export interface RPlayer { friend?: boolean; bk?: ItemId | null; id: number; name: string; cb?: number; px: number; py: number; face: number; moving: boolean; walk: number; hp: number; max: number; anim: SkillId | null; animAt: number; w: ItemId | null; a: ItemId | null; h: ItemId | null; l: ItemId | null; o?: ItemId | null; swingAt: number; fight: boolean; me: boolean; say?: { text: string; until: number }; look?: number[]; ag?: number; hop?: number; hopAt?: number; hopRev?: boolean; mate?: boolean; cleave?: [number, number]; cleaveAt?: number; offAt?: number; pet?: ItemId | null; petX?: number; petY?: number; petT?: number }
export interface REnemy { mhp?: number; id: number; kind: EnemyKind; px: number; py: number; face: number; hp: number; fight: boolean; swingAt: number; hx: number }
export interface RSplat { x: number; y: number; d: number; t: number; dodge?: boolean }
export interface RBolt { x0: number; y0: number; x1: number; y1: number; t: number; c: string }
export interface Scene {
  world: World; camX: number; camY: number;
  players: RPlayer[]; enemies: REnemy[]; ground: GroundView[]; dep: Set<number>;
  hover: { x: number; y: number } | null; marker: { x: number; y: number; t: number } | null;
  splats: RSplat[]; bolts: RBolt[]; flash: number; dark: number;
  /** Per pilot: whether the two buried gates stand on their pedestals yet, which glyphs and debris pods they have. */
  ringUp: boolean; superUp: boolean; caves: Set<string>; glyphs: Set<number>; debris: Set<number>;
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

export let ctx: CanvasRenderingContext2D;
export let S: Scene;
/** Screen centre of something standing on tile (px,py). */
export const scr = (px: number, py: number) => [isoX(px + .5, py + .5) - S.camX, isoY(px + .5, py + .5) - S.camY] as const;
const lastPos = new Map<string, [number, number]>(), faceOf = new Map<string, [number, boolean]>();
/** Which way a sprite faces on screen (left/right, and whether we see its back), from how it last moved. */
export function screenFace(key: string, sx: number, sy: number, fallback: number): [number, boolean] {
  const l = lastPos.get(key); lastPos.set(key, [sx, sy]);
  if (l && Math.hypot(sx - l[0], sy - l[1]) > .3) faceOf.set(key, [Math.sign(sx - l[0]) || (faceOf.get(key)?.[0] ?? fallback), sy < l[1] - .1]);
  return faceOf.get(key) ?? [fallback, false];
}
/** Point a sprite toward a screen position (its target) without moving it. */
function faceToward(key: string, sx: number, sy: number, tx: number, ty: number) { faceOf.set(key, [Math.sign(tx - sx) || 1, ty < sy - 4]); }

export const shadow = (cx: number, cy: number, rx: number, ry = rx * .4) => { ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
export function blob(cx: number, cy: number, r: number, sv: number, pts = 8) {
  ctx.beginPath();
  for (let i = 0; i < pts; i++) { const a = i / pts * Math.PI * 2, rr = r * (.78 + hash(sv, i) * .35), x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * .82; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath();
}
function bar(cx: number, y: number, f: number) {
  ctx.fillStyle = '#600'; ctx.fillRect(cx - 14, y, 28, 4); ctx.fillStyle = f > .35 ? '#3f3' : '#ff5a3a'; ctx.fillRect(cx - 14, y, 28 * Math.max(0, Math.min(1, f)), 4);
  const fr = fxImg('bar_frame'); if (fr) ctx.drawImage(fr, cx - 17, y - 5, 34, 14);
}
export function diamond(cx: number, cy: number, w = TW / 2, h = TH / 2) { ctx.beginPath(); ctx.moveTo(cx, cy - h); ctx.lineTo(cx + w, cy); ctx.lineTo(cx, cy + h); ctx.lineTo(cx - w, cy); ctx.closePath(); }
export const at = (x: number, y: number) => S.world.tile(x, y);
/** Floor decals: shrine plates, the red tiles of boss attacks, and the quest marker. */
/** Telegraph colour from the settings. Danger tiles are also striped and marked, so colour is never the only cue. */
export const teleOpts = { rgb: [255, 60, 40] as [number, number, number] };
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
      const [cr, cg, cb] = teleOpts.rgb;
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${.18 + r * .45 + pulse * .08})`; diamond(cx, cy, TW / 2 - 1, TH / 2 - .5); ctx.fill();
      // stripes and a ! mark: readable without telling colours apart
      ctx.save(); diamond(cx, cy, TW / 2 - 1, TH / 2 - .5); ctx.clip();
      ctx.strokeStyle = `rgba(20,0,10,${.3 + r * .3})`; ctx.lineWidth = 3; ctx.beginPath();
      for (let k = -TW; k <= TW; k += 10) { ctx.moveTo(cx + k - TH, cy + TH); ctx.lineTo(cx + k + TH, cy - TH); }
      ctx.stroke(); ctx.restore();
      ctx.strokeStyle = `rgba(255,255,255,${.5 + r * .5})`; ctx.lineWidth = 1.5; diamond(cx, cy, (TW / 2 - 3) * (1 - r * .6), (TH / 2 - 1.5) * (1 - r * .6)); ctx.stroke();
      const warn = fxImg('warning');
      if (warn) { ctx.save(); ctx.globalAlpha = .35 + r * .65; const d = 22 + pulse * 4; ctx.drawImage(warn, cx - d / 2, cy - d / 2, d, d); ctx.restore(); }
      else { ctx.font = '700 13px "Chakra Petch",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#000a'; ctx.strokeText('!', cx, cy + 1); ctx.fillStyle = '#fff'; ctx.fillText('!', cx, cy + 1); }
    }
  }
  if (S.goal) {
    const [gx, gy] = scr(S.goal.x, S.goal.y), b = Math.sin(now / 250) * 4;
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 12; ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; diamond(gx, gy, TW / 2 - 6, TH / 2 - 3); ctx.stroke();
    const qm = fxImg('quest_mark');
    if (qm) ctx.drawImage(qm, gx - 13, gy - 40 + b, 26, 26);
    else { ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.moveTo(gx, gy - 14 + b); ctx.lineTo(gx - 7, gy - 26 + b); ctx.lineTo(gx + 7, gy - 26 + b); ctx.fill(); }
    ctx.restore();
  }
}
/** While crossing an obstacle, a pilot travels from one platform to the next over 1.2 s, with a jump arc. */
function hopPos(p: RPlayer, now: number) {
  if (p.hop === undefined || p.hop < 0 || p.hopAt === undefined) return;
  const o = S.world.objs[p.hop]; if (!o?.from) return;
  const f0 = Math.min(1, (now - p.hopAt) / 1200), f = p.hopRev ? 1 - f0 : f0;
  p.px = o.from[0] + (o.to![0] - o.from[0]) * f; p.py = o.from[1] + (o.to![1] - o.from[1]) * f; p.moving = true;
}
const auraColor = (p: RPlayer) => p.look ? ACCENT[p.look[2]] ?? '#8ad8ff' : '#8ad8ff';

interface Tool { c: string; w: number; l: number; a: number }
/** A pilot seen from the front or back, facing left (-1) or right (1). walk drives the stride; lunge pushes the body toward the target. */
interface Style { skin: string; head: number; body: number; accent: string; off: ItemId | null; hop: string | null; offSwing?: number; tank?: string }
export function drawHuman(cx: number, cy: number, suit: string, visor: string, face: number, walk: number, tool: Tool | null, helm?: string, legs?: string, back = false, moving = false, lunge = 0, sty?: Style) {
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
  if (p.anim) { const slow = p.anim === 'forage' || p.anim === 'cook' || p.anim === 'tailor'; tool = { c: p.anim === 'mining' ? '#ffd25a' : p.anim === 'forage' ? '#5fd4c4' : p.anim === 'tailor' || p.anim === 'arch' ? '#e8dcb0' : p.anim === 'cook' || p.anim === 'fab' || p.anim === 'refine' ? '#c8c2d6' : '#ff6b4a', w: 3, l: 12, a: Math.sin(t * (slow ? 6 : 20)) * (p.anim === 'forage' ? .6 : .15) }; }
  else if (w) { const sw = Math.max(0, 1 - (now - p.swingAt) / 300), sh = w.icon[0]; tool = sh === 'gun' || sh === 'rifle' || sh === 'flamer' ? { c: w.icon[1], w: sh === 'gun' ? 5 : 6, l: sh === 'rifle' ? 20 : sh === 'flamer' ? 15 : 12, a: .25 - sw * .5 } : { c: w.icon[1], w: sh === 'lance' ? 3 : sh === 'maul' ? 6 : 4, l: sh === 'lance' ? 20 : sh === 'maul' ? 16 : 14, a: -.6 + sw * 1.6 }; }
  const lunge = w && !p.anim ? Math.max(0, 1 - (now - p.swingAt) / 250) : 0;
  const lk = p.look ?? [0, p.id % SUITS.length, 0, 0, 0, 2, 1];
  if (p.ag) drawAura(cx, cy, p, t);
  if (p.me) drawEventCompass(cx, cy, t);
  const hopType = p.hop !== undefined && p.hop >= 0 ? S.world.objs[p.hop]?.type ?? null : null;
  const pilotId = `pilot_${lk[4] ?? 0}_${lk[3] ?? 0}`;
  if (sprite(pilotId) && !hopType) {
    const bob = p.moving ? -Math.abs(Math.sin(p.walk)) * 3 : Math.sin(t * 2 + p.id) * .7;
    shadow(cx, cy + 14, 12);
    // pack / cape behind the sprite
    const pack = lk[6] ?? 1, scarfC = ACCENT[lk[2] ?? 0] ?? '#5fd4c4';
    const worn = p.bk && ITEMS[p.bk] ? tankArt(p.bk) ?? ICON[p.bk].c : null;
    if (worn) {
      // an earned tank is worn over whatever pack or cape they chose
      ctx.save(); ctx.translate(cx - face * 14, cy - 22 + bob); ctx.scale(face, 1); ctx.rotate(-.1); ctx.drawImage(worn, -21, -21, 42, 42); ctx.restore();
    } else if (pack === 3) { ctx.fillStyle = scarfC; ctx.globalAlpha = .85; ctx.beginPath(); ctx.moveTo(cx - face * 4, cy - 34 + bob); ctx.lineTo(cx - face * 17, cy + 12); ctx.lineTo(cx - face * 2, cy + 12); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
    else if (pack === 2 || (p.bk && ITEMS[p.bk])) { const c = p.bk && ITEMS[p.bk] ? ITEMS[p.bk].icon[1] : ACCENT[lk[2]] ?? '#5fd4c4'; ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 9; ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(cx - face * 15 - 3, cy - 32 + bob, 7, 17, 3); ctx.fill(); ctx.restore(); }
    else if (pack === 1) { ctx.fillStyle = '#4a3a2e'; ctx.beginPath(); ctx.roundRect(cx - face * 15 - 3, cy - 33 + bob, 8, 16, 2); ctx.fill(); ctx.fillStyle = scarfC; ctx.fillRect(cx - face * 15 - 3, cy - 29 + bob, 8, 2.5); }
    drawSprite(ctx, pilotId, cx + face * lunge * 4, cy, { h: 56, flip: face < 0, bob, lean: p.moving ? face * .05 : 0, filter: suitFilter(lk[1] ?? 0, ar?.icon[1]) });
    const hx = cx + face * (12 + lunge * 4), hy = cy - 7 + bob, ws = w?.icon[0], long = ws === 'rifle' || ws === 'flamer';
    const off = p.o && !p.anim ? ITEMS[p.o]?.icon[0] : null;
    if (off && off !== 'scope') drawHeld(ctx, p.o!, cx - face * 11, off === 'dagger' ? hy : hy - 3, off === 'dagger' ? -face : face, p.offAt && now >= p.offAt ? Math.max(0, 1 - (now - p.offAt) / 300) : 0);
    const swing = Math.max(0, 1 - (now - p.swingAt) / 300);
    if (w && !p.anim && drawHeld(ctx, p.w!, long ? cx + face * 5 : hx, long ? hy - 3 : hy, face, swing)) {
      if (off === 'scope') drawHeld(ctx, p.o!, hx + face * (9 - swing * 3), hy - 8 - swing * 3, face); // the sight sits on top of the gun
    } else if (p.anim && drawTool(ctx, p.anim, hx, hy, face, t)) { /* the tool is in hand */
    } else if (tool) { ctx.save(); ctx.translate(cx + face * 11, cy - 16 + bob); ctx.rotate(face * tool.a); ctx.strokeStyle = tool.c; ctx.lineWidth = tool.w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(face * tool.l, -4); ctx.stroke(); ctx.restore(); }
  } else {
    drawHuman(cx, cy, ar ? ar.icon[1] : SUIT[lk[1]] ?? SUITS[0], ACCENT[lk[2]] ?? '#5fd4c4', face, p.walk, hopType ? null : tool, hm?.icon[1], lg?.icon[1], back, p.moving, w?.range ? 0 : lunge,
      { tank: p.bk && ITEMS[p.bk] ? ITEMS[p.bk].icon[1] : undefined, skin: SKIN[lk[0]] ?? SKIN[0], head: lk[3], body: lk[4], accent: ACCENT[lk[2]] ?? '#5fd4c4', off: p.o ?? null, hop: hopType, offSwing: p.offAt && now >= p.offAt ? Math.max(0, 1 - (now - p.offAt) / 300) : 0 });
  }
  if (p.anim && p.animAt >= 0) {
    const o = S.world.objs[p.animAt]; if (o) { const [tx, ty] = scr(o.x, o.y);
      for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#ffd25a' : '#ff6b4a'; ctx.fillRect(tx - (tx - cx) * .35 + (Math.random() - .5) * 12, ty - (ty - cy) * .35 + (Math.random() - .5) * 12, 2, 2); } }
  }
}
/**
 * Your own random event (space bunny, meteor, rift, treasure drone): a gold ring at your feet with a chevron
 * that stays locked on the event's direction, so it can be found even off screen. It fades once you are close.
 */
function drawEventCompass(cx: number, cy: number, t: number) {
  const bot = S.enemies.find(e => e.kind === 'goldbot');
  const tx = bot ? bot.px : S.ev?.px, ty = bot ? bot.py : S.ev?.py;
  if (tx === undefined || ty === undefined) return;
  const [ex, ey] = scr(tx, ty), dx = ex - cx, dy = ey - cy, dist = Math.hypot(dx, dy);
  const fade = Math.max(0, Math.min(1, (dist - 40) / 60)); if (!fade) return;
  const a = Math.atan2(dy, dx), rx = 30, ry = 14, gy = cy + 13, pulse = .5 + .5 * Math.sin(t * 5);
  ctx.save(); ctx.globalAlpha = fade;
  ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 10 + pulse * 8;
  ctx.strokeStyle = `rgba(255,210,90,${.55 + pulse * .3})`; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  // the chevron sits on the ring and points outwards, toward the event
  const px = cx + Math.cos(a) * rx, py = gy + Math.sin(a) * ry;
  ctx.translate(px, py); ctx.rotate(a); ctx.translate(4 + pulse * 3, 0);
  ctx.fillStyle = '#ffd25a'; ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-3, -8); ctx.lineTo(0, 0); ctx.lineTo(-3, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
/** Tint the neutral cream pilot sprite toward the chosen suit (or armour) colour. */
const SUIT_FILTER = ['saturate(.35) brightness(1.12)', 'sepia(.5) saturate(1.4) hue-rotate(-12deg)', 'hue-rotate(155deg) saturate(1.1) brightness(1.05)', 'hue-rotate(215deg) saturate(1.15)', 'hue-rotate(65deg) saturate(1.2)', 'hue-rotate(300deg) saturate(1.25)', 'hue-rotate(175deg) saturate(.55) brightness(.8)', 'saturate(.25) brightness(.55)', 'sepia(.7) saturate(1.8) hue-rotate(-18deg) brightness(.9)', 'hue-rotate(105deg) saturate(1.1) brightness(.85)'];
export const suitFilter = (suit: number, armour?: string) => armour ? undefined : SUIT_FILTER[suit % SUIT_FILTER.length];
/** The character creator's preview: a big pilot walking on the spot. */
export function previewPilot(c: CanvasRenderingContext2D, l: { skin: number; suit: number; accent: number; head: number; body: number; scarf?: number; pack?: number }, t: number) {
  const id = `pilot_${l.body}_${l.head}`, bob = -Math.abs(Math.sin(t * 7)) * 7;
  if (sprite(id)) {
    const scarfC = ACCENT[l.accent] ?? '#5fd4c4';
    if ((l.pack ?? 1) === 3) { c.fillStyle = scarfC; c.globalAlpha = .85; c.beginPath(); c.moveTo(168, 118 + bob); c.lineTo(128, 392); c.lineTo(176, 392); c.closePath(); c.fill(); c.globalAlpha = 1; }
    else if ((l.pack ?? 1) === 2) { c.save(); c.shadowColor = ACCENT[l.accent]; c.shadowBlur = 22; c.fillStyle = ACCENT[l.accent]; c.beginPath(); c.roundRect(112, 150 + bob, 26, 92, 10); c.fill(); c.restore(); }
    else if ((l.pack ?? 1) === 1) { c.fillStyle = '#4a3a2e'; c.beginPath(); c.roundRect(108, 146 + bob, 30, 88, 8); c.fill(); c.fillStyle = scarfC; c.fillRect(108, 166 + bob, 30, 9); }
    drawSprite(c, id, 180, 378, { h: 300, bob, filter: suitFilter(l.suit) });
    return;
  }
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

// what gives off light, and how much
const OBJ_LIGHT: Partial<Record<string, [number, string, number]>> = {
  tablet: [80, '#8ad8ff', .6], cave_vault: [90, '#ffe08a', .6], cave_bonus: [60, '#ffe08a', .5], exit: [90, '#dff6ff', .5],
  xenite: [110, '#6ff0c8', .9], glowcap: [80, '#5fd4c4', .75], sporepod: [55, '#c89aff', .5], silkweed: [36, '#e8dcb0', .3],
  fab: [95, '#ff8f3a', .85], refinery: [110, '#ff8f3a', .95], galley: [90, '#ff8f3a', .85], med: [70, '#5fd4c4', .7], locker: [40, '#5fd4c4', .4],
  titanium: [40, '#eef2ff', .35], wreck: [34, '#ff6b4a', .4], hulk: [44, '#ff6b4a', .45], cruiser: [50, '#7dffb0', .45], ark: [60, '#ff9ad8', .5],
  emberite: [100, '#ff7a3a', .85], cryonite: [100, '#9ee8ff', .8], aetherium: [100, '#7ad8ff', .8], umbrite: [90, '#6a4aa8', .75], voidbloom: [50, '#b48aff', .5], derelict: [60, '#ff4a4a', .5], iridium: [40, '#b8a8ff', .4], aurium: [34, '#ffe08a', .35],
  emberroot: [40, '#ff8f3a', .4], frostberry: [44, '#9ee8ff', .45], pad: [90, '#5fd4c4', .85],
  viridium: [50, '#7dffb0', .45], solarite: [110, '#ffd25a', .9], voidsteel: [40, '#b8a8ff', .35], starcore: [120, '#ff9ad8', .95],
  lumen: [100, '#a8fff0', .85], glowfruit: [80, '#7dffb0', .75], starbloom: [70, '#ff9ad8', .7],
};
const ENEMY_LIGHT: Partial<Record<EnemyKind, [number, string, number]>> = { stinger: [40, '#ffd25a', .4], shade: [50, '#7dffb0', .5], hydra: [200, '#7dffb0', .9], seraph: [90, '#ff9ad8', .75], devourer: [70, '#ff9ad8', .6], sovereign: [240, '#ffe08a', .95], hound: [80, '#ff7a3a', .7], wraith: [90, '#9ee8ff', .75], warden: [200, '#9ee8ff', .9], drone: [40, '#ff4a4a', .5], goldbot: [90, '#ffd25a', .8], empress: [200, '#ffd25a', .9], overseer: [150, '#ff6b4a', .85], overseer_mk2: [180, '#ffd25a', .9], overseer_omega: [220, '#ff4aff', .95], voidling: [40, '#b48aff', .4], nightstalker: [30, '#ff4a6a', .3], eclipse_knight: [40, '#ffd25a', .35], behemoth: [220, '#ff7a3a', .9], leviathan: [240, '#6ab8ff', .95], starwyrm: [280, '#ff9ad8', 1], sentinel: [60, '#ff6b4a', .6], golem: [60, '#eef2ff', .55], stalker: [60, '#5fd4c4', .6], queen: [190, '#c89aff', .9], guardian: [200, '#6ab8ff', .9], colossus: [240, '#ff9ad8', .95] };

export function render(c: CanvasRenderingContext2D, scene: Scene, cw: number, ch: number, t: number) {
  ctx = c; S = scene;
  const now = performance.now(), { camX, camY, world } = S;
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, cw, ch);
  if (S.world.id.startsWith('cave_')) { ctx.fillStyle = '#07050b'; ctx.fillRect(0, 0, cw, ch); } // underground: rock, not sky
  else drawStars(cw, ch, t);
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
      else if (o.type === 'stargate' || o.type === 'supergate') items.push([d + 1.01, () => {
        const up = o.type === 'supergate' ? S.superUp : S.ringUp || S.world.id !== 'kessra';
        if (!up || !drawGateArt(o, cx, cy, t, now)) drawGate(o, cx, cy, t, now);
      }]);
      else if (OBJ[o.type].npc) items.push([d + 1.01, () => { shadow(cx, cy + 14, 13); if (!drawSprite(ctx, o.type, cx, cy, { h: VEYL.has(o.type) ? 66 : 58 })) big(cx, cy, () => drawObj(o, cx - T / 2, cy - T / 2 + 2, t)); }]);
      else items.push([d + 1.01, () => {
        const H: Record<string, number> = { cruiser: 118, ark: 118, hulk: 92, tanks: 84, void_tear: 92, lair: 88, shrine: 80, relic: 84, vael_forge: 72, derelict: 76, light_altar: 68, hydro: 66, market: 64, board: 60, pad: 44, debris: 52, wreck: 54 };
        const dep = S.dep.has(o.id);
        shadow(cx, cy + 14, 16);
        if (!drawSprite(ctx, 'obj_' + o.type, cx, cy, { h: H[o.type] ?? 56, alpha: dep ? .38 : 1, filter: dep ? 'grayscale(.8) brightness(.7)' : undefined }))
          big(cx, cy, () => drawObj(o, cx - T / 2, cy - T / 2 + 2, t));
      }]);
      hitBoxes.push({ x0: cx - 26, y0: cy - 46, x1: cx + 26, y1: cy + 16, tx: x, ty: y, d: d + 1.01 });
      if (L && !S.dep.has(o.id)) lights.push({ x: cx, y: cy - 14, r: L[0] * (1 + .06 * Math.sin(t * 3 + o.x)), c: L[1], k: L[2] });
      if (OBJ[o.type].npc) npcTags.push([cx, cy, OBJ[o.type].name, VEYL.has(o.type)]);
      if (OBJ[o.type].npc) lights.push({ x: cx, y: cy - 10, r: VEYL.has(o.type) ? 110 : 60, c: VEYL.has(o.type) ? OBJ[o.type].npc! : '#fff', k: VEYL.has(o.type) ? .8 : .5 });
      if (o.type === 'shrine') lights.push({ x: cx, y: cy - 20, r: S.glyphs.has(o.glyph!) ? 110 : 60, c: '#8ad8ff', k: S.glyphs.has(o.glyph!) ? .8 : .4 });
      if ((o.type === 'stargate' && (S.ringUp || S.world.id !== 'kessra')) || (o.type === 'supergate' && S.superUp)) { const dl = S.dials.get(o.id), el = dl ? now - dl.t0 : 1e9; /* the ring is dark until someone dials it: a faint light while the chevrons lock, full once it opens */ if (el < 11 * 600 + 1500) { const on = dl!.ok && el >= 7 * 600 + 300; lights.push({ x: cx, y: cy - 40, r: on ? 260 : 120, c: o.type === 'supergate' ? '#ff9ad8' : '#6ab8ff', k: on ? 1 : .5 }); } }
    }
  }
  for (const tr of S.turrets) { const [cx, cy] = scr(tr.x, tr.y); items.push([depth(tr.x + .5, tr.y + .5) + .02, () => drawTurret(cx, cy, t)]); lights.push({ x: cx, y: cy - 14, r: 60, c: '#ffd25a', k: .6 }); }
  if (S.ev) { const ev = S.ev, [cx, cy] = scr(ev.px, ev.py); items.push([depth(ev.px + .5, ev.py + .5) + .02, () => drawEvent(ev, cx, cy, t)]); hitBoxes.push({ x0: cx - 22, y0: cy - 40, x1: cx + 22, y1: cy + 16, tx: ev.x, ty: ev.y, d: depth(ev.x + .5, ev.y + .5) + .02 });
    lights.push({ x: cx, y: cy - 12, r: 120, c: ev.kind === 'meteor' ? '#ff9a5a' : ev.kind === 'rift' ? '#c89aff' : '#ffffff', k: .8 }); }
  for (const g of S.ground) { const [cx, cy] = scr(g.x, g.y); items.push([depth(g.x + .5, g.y + .5) - .2, () => { ctx.globalAlpha = g.mine ? 1 : .45; ctx.drawImage(ICON[g.item].c, cx - 10, cy - 12, 20, 20); ctx.globalAlpha = 1; }]); }
  for (const e of S.enemies) {
    const [cx, cy] = scr(e.px, e.py), bigE = !!ENEMY[e.kind].boss, dd = depth(e.px + .5, e.py + .5) + .02;
    items.push([dd, () => {
      if (sprite(e.kind)) {
        const sw = Math.max(0, 1 - (now - e.swingAt) / 350), ph = t * 2.2 + e.hx;
        const FLY = e.kind === 'drone' || e.kind === 'goldbot' || e.kind === 'stinger' || e.kind === 'seraph' || e.kind === 'shade' || e.kind === 'devourer' || e.kind === 'wraith';
        const h = bigE
          ? ENEMY[e.kind].world ? 148 : e.kind === 'empress' || e.kind === 'sovereign' || e.kind === 'colossus' ? 126 : e.kind.startsWith('overseer') ? 118 : e.kind === 'warden' || e.kind === 'hydra' || e.kind === 'guardian' ? 104 : 86
          : ({ abyss_titan: 110, eclipse_knight: 82, golem: 79, brute: 74, sentinel: 74, stalker: 77, seraph: 74, shade: 70, devourer: 65, nightstalker: 48, hound: 53, crawler: 50, stinger: 53, voidling: 60, wraith: 67, drone: 46, goldbot: 50, rat: 41 } as Record<string, number>)[e.kind] ?? 62;
        shadow(cx, cy + 15, h * .38);
        // dark outline pass so creatures read against any ground
        if (e.kind !== 'queen_echo') drawSprite(ctx, e.kind, cx + (e.face || 1) * sw * 10, cy + 1, { h: h * 1.07, flip: (e.face || 1) < 0, alpha: .55, silhouette: true });
        drawSprite(ctx, e.kind, cx + (e.face || 1) * sw * 10, cy, {
          h, flip: (e.face || 1) < 0,
          bob: Math.sin(ph * (FLY ? 2.4 : 1)) * (FLY ? 5 : 3) - (FLY ? 10 : 0) - sw * 6,
          squash: 1 + Math.sin(ph * 1.7) * .025 + sw * .07,
          lean: Math.sin(ph * .8) * .035 + (e.face || 1) * sw * .14,
          filter: sw > .55 ? 'brightness(1.35)' : undefined, alpha: e.kind === 'queen_echo' ? .6 + Math.sin(t * 3) * .1 : undefined,
        });
      } else big(cx, cy, () => drawEnemy(e, t, now));
    }]);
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
      items.push([depth(p.petX! + .5, p.petY! + .5) + .02, () => {
        shadow(qx, qy + 13, 9);
        if (!drawSprite(ctx, p.pet!, qx, qy, { h: 34, flip: p.face < 0, bob: mov ? -Math.abs(Math.sin(t * 9 + p.id)) * 3.5 : Math.sin(t * 2.4 + p.id) * 1.2 }))
          drawPet(pt.kind, pt.color, qx, qy, t, mov, p.face);
      }]);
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
      ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx + 120, sy - 190); ctx.lineTo(sx, sy); ctx.stroke();
      const met = fxImg('meteor'); if (met) ctx.drawImage(met, sx - 22, sy - 22, 44, 44); else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, 7); ctx.fill(); }
      ctx.restore(); }
  }
  for (const b of S.bolts) {
    const [ax, ay] = scr(b.x0, b.y0), [bx, by] = scr(b.x1, b.y1), k = Math.min(1, (now - b.t) / 220);
    const x0 = ax, y0 = ay - 14, x1 = bx, y1 = by - 14;
    const hx = x0 + (x1 - x0) * k, hy = y0 + (y1 - y0) * k, tx = x0 + (x1 - x0) * Math.max(0, k - .25), ty = y0 + (y1 - y0) * Math.max(0, k - .25);
    ctx.save(); ctx.shadowColor = b.c; ctx.shadowBlur = 10; ctx.strokeStyle = b.c; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
    const bolt = fxTinted('bolt', b.c);
    if (bolt) { ctx.translate(hx, hy); ctx.rotate(Math.atan2(hy - ty, hx - tx)); ctx.drawImage(bolt, -16, -10, 32, 20); }
    else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 7); ctx.fill(); }
    ctx.restore();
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
    const splat = fxImg(s.d ? 'splat_red' : 'splat_blue');
    if (splat) ctx.drawImage(splat, sx - 15, sy - 15, 30, 30);
    else { ctx.fillStyle = s.d ? '#c8202a' : '#2e64c8'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.fillText(String(s.d), sx, sy + 1);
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
    for (const o of world.objs) { if (o.type === 'debris' || o.type === 'void_tear' || o.type === 'light_altar' || o.type === 'vael_forge' || o.type === 'cave' || o.type.startsWith('dig_')) continue; /* hidden: players find pods on their own */ g.fillStyle = col[o.type] || '#ffd25a'; g.fillRect(o.x * 2, o.y * 2, 2, 2); }
  }
  m.drawImage(mbase, 0, 0);
  for (const e of enemies) { const boss = !!ENEMY[e.kind].boss; m.fillStyle = boss ? '#ff6b8a' : '#ff4a4a'; const s = boss ? 4 : 2; m.fillRect(Math.round(e.px) * 2 - (s - 2) / 2, Math.round(e.py) * 2 - (s - 2) / 2, s, s); }
  // other pilots in gold; online friends as bigger green dots with a dark rim, so they are easy to find; you on top in white
  for (const p of players) if (!p.me && !p.friend) { m.fillStyle = '#ffd25a'; m.fillRect(Math.round(p.px) * 2 - 1, Math.round(p.py) * 2 - 1, 4, 4); }
  for (const p of players) if (!p.me && p.friend) { const x = Math.round(p.px) * 2 + 1, y = Math.round(p.py) * 2 + 1; m.fillStyle = '#0b2a14'; m.beginPath(); m.arc(x, y, 4.5, 0, 7); m.fill(); m.fillStyle = '#4dff7a'; m.beginPath(); m.arc(x, y, 3.2, 0, 7); m.fill(); }
  for (const p of players) if (p.me) { m.fillStyle = '#fff'; m.fillRect(Math.round(p.px) * 2 - 1, Math.round(p.py) * 2 - 1, 4, 4); }
}
