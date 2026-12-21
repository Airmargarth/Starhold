// Drawing the ground: floor tiles, walls, ruins, decorations and the starfield.
import { CRATER, DECK, FUNGAL, GLASS, GROUND, ICE, LAVA, MOSS, PLASMA, VOID, W, WALL, WATER, hash, type DecorKind } from '../../shared/world.ts';
import { S, ctx, frontOf, at, TW, TH, diamond, WALLH, shadow, blob } from '../render.ts';
import { drawSprite, sprite } from '../sprites.ts';
const texCache = new Map<string, HTMLImageElement>();
function tex(name: string): HTMLImageElement | null {
  let img = texCache.get(name);
  if (!img) { img = new Image(); img.src = `textures/tex_${name}.png`; texCache.set(name, img); }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** Textures as repeating patterns: filling a tile with one is much cheaper than clipping and drawing an image. */
const patCache = new Map<string, CanvasPattern>();
function pat(name: string): CanvasPattern | null {
  let p = patCache.get(name); if (p) return p;
  const img = tex(name); if (!img) return null;
  p = ctx.createPattern(img, 'repeat') ?? undefined; if (!p) return null;
  patCache.set(name, p); return p;
}
/** Fill the current path with a texture, anchored to this tile so it does not slide as the camera moves. */
function fillTex(p: CanvasPattern, x0: number, y0: number, sx: number, sy: number, ox: number, oy: number, alpha: number) {
  p.setTransform(new DOMMatrix().translate(x0, y0).scale(sx, sy).translate(-ox, -oy));
  ctx.globalAlpha *= alpha; ctx.fillStyle = p; ctx.fill(); ctx.globalAlpha /= alpha;
}

let starfield: HTMLImageElement | null = null;
export function drawStars(cw: number, ch: number, t: number) {
  if (!starfield) { starfield = new Image(); starfield.src = 'fx/starfield.webp'; }
  if (starfield.complete && starfield.naturalWidth > 0) {
    const w = 1280, h = 853, ox = -((S.camX * .12) % w), oy = -((S.camY * .12) % h);
    for (let x = ox - w; x < cw; x += w) for (let y = oy - h; y < ch; y += h) ctx.drawImage(starfield, x, y, w, h);
  }
  const ox = S.camX * .3, oy = S.camY * .3, G = 70;
  for (let gy = Math.floor(oy / G); gy <= (oy + ch) / G; gy++) for (let gx = Math.floor(ox / G); gx <= (ox + cw) / G; gx++) {
    const h = hash(gx + 999, gy - 77); if (h > .7) continue;
    const x = gx * G + hash(gx, gy) * G - ox, y = gy * G + hash(gy, gx) * G - oy, s = h < .08 ? 1.8 : 1, tw = .5 + .5 * Math.sin(t * 2 + h * 40);
    ctx.fillStyle = `rgba(220,215,255,${.35 + tw * .5})`; ctx.fillRect(x, y, s, s);
  }
}
export function drawFloor(x: number, y: number, cx: number, cy: number) {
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
  const TEX: Record<number, string> = { [GROUND]: 'ground', [CRATER]: 'crater', [FUNGAL]: 'fungal', [ICE]: 'ice', [MOSS]: 'moss', [GLASS]: 'glass', [WATER]: 'water', [PLASMA]: 'plasma', [LAVA]: 'lava', [DECK]: 'deck' };
  // the texture over the tile's own colour: deck plating lines up tile to tile, natural ground takes a random patch per tile
  const tp = TEX[t] ? pat(TEX[t]) : null, aligned = t === DECK;
  if (tp) fillTex(tp, cx - TW / 2, cy - TH / 2, TW / 150, TH / 150, aligned ? 40 : hash(x * 7, y * 3) * 100, aligned ? 40 : hash(y * 5, x * 11) * 100, aligned ? .55 : .58);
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
/** Fill a wall face polygon with the wall texture, darkened for the shaded side. */
function wallFace(pts: [number, number][], x: number, y: number, dark: number, texName = 'hull') {
  ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
  const tp = pat(texName);
  if (!tp) { ctx.fill(); return; }
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  fillTex(tp, x0, y0, w / 150, h / 150, ((x + y) % 4) * 32, 30, 1);
  ctx.fillStyle = `rgba(10,14,24,${dark})`; ctx.fill();
}
export function drawWall(x: number, y: number, cx: number, cy: number, fade: boolean) {
  if (S.world.ruinWall[y * W + x]) return drawRuin(x, y, cx, cy, fade);
  const top = cy - WALLH;
  if (fade) ctx.globalAlpha = .28;
  // left (south-west) face, right (south-east) face, then the top
  const [lx, ly] = frontOf(x, y, 'l'), [rx, ry] = frontOf(x, y, 'r'), leftOpen = at(lx, ly) !== WALL, rightOpen = at(rx, ry) !== WALL;
  if (leftOpen) { ctx.fillStyle = '#1b252a'; wallFace([[cx - TW / 2, cy], [cx, cy + TH / 2], [cx, top + TH / 2], [cx - TW / 2, top]], x, y, .3); }
  if (rightOpen) { ctx.fillStyle = '#2a3940'; wallFace([[cx, cy + TH / 2], [cx + TW / 2, cy], [cx + TW / 2, top], [cx, top + TH / 2]], x, y, .12); }
  if (leftOpen && (x + y) % 3 === 0) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx - TW / 2 + 10, cy - 12); ctx.lineTo(cx - 10, cy + TH / 2 - 7); ctx.lineTo(cx - 10, cy + TH / 2 - 10); ctx.lineTo(cx - TW / 2 + 10, cy - 15); ctx.fill(); }
  if (rightOpen && (x + y) % 3 === 1) { ctx.fillStyle = '#5fd4c4aa'; ctx.beginPath(); ctx.moveTo(cx + 10, cy + TH / 2 - 7); ctx.lineTo(cx + TW / 2 - 10, cy - 12); ctx.lineTo(cx + TW / 2 - 10, cy - 15); ctx.lineTo(cx + 10, cy + TH / 2 - 10); ctx.fill(); }
  ctx.fillStyle = '#4a636a'; diamond(cx, top, TW / 2 + .5, TH / 2 + .3); ctx.fill();
  ctx.strokeStyle = '#6a8a92'; ctx.lineWidth = 1; diamond(cx, top, TW / 2 - 3, TH / 2 - 1.5); ctx.stroke();
  ctx.globalAlpha = 1;
}
/** Old stone walls: weathered, uneven heights, no lights. */
export function drawRuin(x: number, y: number, cx: number, cy: number, fade: boolean) {
  const hgt = WALLH * (.45 + .55 * hash(x * 3, y * 7)), top = cy - hgt;
  const tone = S.world.id === 'umbra' ? [275, 22] : S.world.id === 'vesper' ? [150, 20] : S.world.id === 'zenith' ? [265, 18] : [35, 12];
  if (fade) ctx.globalAlpha = .28;
  const [lx, ly] = frontOf(x, y, 'l'), [rx, ry] = frontOf(x, y, 'r');
  const lo = !S.world.ruinWall[ly * W + lx] || at(lx, ly) !== WALL, ro = !S.world.ruinWall[ry * W + rx] || at(rx, ry) !== WALL;
  if (lo) { ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,20%)`; wallFace([[cx - TW / 2, cy], [cx, cy + TH / 2], [cx, top + TH / 2], [cx - TW / 2, top]], x, y, .5, 'wall'); }
  if (ro) { ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,28%)`; wallFace([[cx, cy + TH / 2], [cx + TW / 2, cy], [cx + TW / 2, top], [cx, top + TH / 2]], x, y, .28, 'wall'); }
  // mortar lines
  ctx.strokeStyle = '#0000003a'; ctx.lineWidth = 1;
  for (let k = 8; k < hgt; k += 9) { ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy - k); ctx.lineTo(cx, cy + TH / 2 - k); ctx.lineTo(cx + TW / 2, cy - k); ctx.stroke(); }
  ctx.fillStyle = `hsl(${tone[0]},${tone[1]}%,38%)`; diamond(cx, top, TW / 2 + .5, TH / 2 + .3); ctx.fill();
  if (S.world.id === 'vesper') { ctx.fillStyle = '#2e7a5299'; ctx.beginPath(); ctx.ellipse(cx - 6, top + 2, 16, 6, 0, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}

/** Scenery. Drawn at real iso size around the tile centre (cx, cy). */
export function drawDecor(k: DecorKind, x: number, y: number, cx: number, cy: number, t: number, fade: boolean) {
  const u = hash(x * 3 + 1, y * 5 + 2) - .5, v = hash(y * 3 + 7, x * 5 + 1) - .5, ox = cx + u * 18, oy = cy + v * 8;
  if (k && sprite('decor_' + k)) {
    const H: Record<string, number> = { bigshroom: 92, tree: 96, spire: 84, basalt: 72, gate: 78, shard: 64, prism: 58, vent: 56, boulder: 48, beacon: 52, bloom: 46, fern: 44, reeds: 48, shrooms: 40, bones: 34, drift: 36, debris: 30, pebbles: 24 };
    shadow(ox, oy + 13, (H[k] ?? 44) * .36, 7);
    drawSprite(ctx, 'decor_' + k, ox, oy, { h: H[k] ?? 44, flip: u > 0, alpha: fade ? .35 : 1, bob: k === 'prism' ? Math.sin(t * 1.6 + x) * 3 - 4 : 0 });
    return;
  }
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
export const DECOR_LIGHT: Partial<Record<DecorKind, [number, string, number]>> = {
  bigshroom: [80, '#c89aff', .6], basalt: [50, '#ff7a3a', .5], vent: [45, '#ff7a3a', .5], shard: [80, '#ff9ad8', .65], tree: [50, '#7dffb0', .35],
  beacon: [36, '#ff4a4a', .45], bloom: [30, '#ffd25a', .35], prism: [34, '#ff9ad8', .4], shrooms: [36, '#5fd4c4', .4], spire: [40, '#9ee8ff', .35],
};
export const TALL = new Set<DecorKind>(['tree', 'bigshroom', 'shard', 'spire', 'beacon', 'basalt', 'boulder']);
