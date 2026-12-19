// The map. It is generated from a fixed seed, so the server and every client build the same world.
import type { EnemyKind, ObjType } from './data.ts';

export const W = 120, H = 90, TICK_MS = 600;
export const VOID = 0, GROUND = 1, DECK = 2, WALL = 3, CRATER = 4, FUNGAL = 5, LAVA = 6, ICE = 7;
export const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function hash(x: number, y: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) => vnoise(x, y) * .6 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * .3 + vnoise(x * 4.3 + 1, y * 4.3 + 9) * .1;

export interface WorldObj { id: number; type: ObjType; x: number; y: number }
export interface EnemySpawn { id: number; kind: EnemyKind; x: number; y: number }
export type PadId = 'outpost' | 'bazaar' | 'ember' | 'frost';
export const PAD_NAMES: Record<PadId, string> = { outpost: 'Haven Outpost', bazaar: 'Scrapyard Bazaar', ember: 'Ember Flats camp', frost: 'Frost Rift camp' };

export class World {
  map = new Uint8Array(W * H);
  shade = new Float32Array(W * H);
  objAt = new Int16Array(W * H).fill(-1);
  objs: WorldObj[] = [];
  spawns: EnemySpawn[] = [];
  pads: { id: PadId; obj: WorldObj }[] = [];
  private seed = 4242;

  constructor() { this.generate(); }

  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  tile(x: number, y: number) { return x < 0 || y < 0 || x >= W || y >= H ? VOID : this.map[y * W + x]; }
  private setT(x: number, y: number, t: number) { if (x > 1 && y > 1 && x < W - 2 && y < H - 2) this.map[y * W + x] = t; }
  private carve(cx: number, cy: number, r: number, t = GROUND) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.setT(x, y, t);
  }
  private corridor(pts: [number, number][]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let s = 0; s <= n; s++) { const t = s / n, w = Math.sin(t * Math.PI * 2) * 2; this.carve(ax + (bx - ax) * t + w * .3, ay + (by - ay) * t + w * .3, 1.6); }
    }
  }
  private generate() {
    const m = this.map;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; this.shade[i] = hash(x * 3 + 1, y * 5 + 2);
      if (x < 2 || y < 2 || x > W - 3 || y > H - 3) { m[i] = VOID; continue; }
      const n = fbm(x / 9, y / 9); m[i] = n < .32 ? VOID : n > .68 ? CRATER : GROUND;
    }
    for (let y = 21; y <= 39; y++) for (let x = 3; x <= 25; x++) this.setT(x, y, GROUND);
    this.corridor([[23, 30], [32, 28], [50, 20], [68, 10]]);
    this.corridor([[14, 38], [30, 48], [60, 46], [50, 20]]);
    this.corridor([[14, 22], [24, 12], [50, 20]]);
    this.carve(32, 28, 5); this.carve(50, 20, 5); this.carve(68, 10, 5); this.carve(30, 48, 6); this.carve(60, 46, 6, CRATER); this.carve(24, 12, 4);
    // Haven Outpost
    for (let y = 24; y <= 36; y++) for (let x = 6; x <= 22; x++) m[y * W + x] = (x === 6 || x === 22 || y === 24 || y === 36) ? WALL : DECK;
    for (const [x, y] of [[22, 29], [22, 30], [22, 31], [13, 36], [14, 36], [14, 24]]) m[y * W + x] = DECK;
    for (const [t, x, y] of [['locker', 8, 26], ['locker', 8, 28], ['fab', 8, 31], ['med', 8, 34], ['galley', 11, 34], ['marrow', 13, 33], ['refinery', 11, 26], ['loom', 16, 26], ['trader', 19, 26], ['vale', 19, 34]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.cluster('ferrite', 32, 28, 9, 5); this.cluster('cobalt', 50, 20, 7, 5); this.cluster('xenite', 68, 10, 5, 4);
    this.cluster('wreck', 30, 48, 7, 6); this.cluster('hulk', 60, 46, 4, 5); this.cluster('ferrite', 24, 12, 3, 3);
    this.spawn('drone', 30, 48, 7, 6); this.spawn('crawler', 60, 46, 6, 6); this.spawn('sentinel', 68, 10, 3, 5);
    // Added later: the glowcap meadow, the Fungal Caverns (north-west) and the Hollow Queen's lair (south-west).
    // New areas go at the end so the rest of the map keeps its layout.
    this.carve(15, 19, 3); this.corridor([[14, 22], [8, 12]]); this.carve(8, 12, 6, FUNGAL);
    this.corridor([[14, 38], [11, 51]]); this.carve(11, 51, 5, CRATER);
    this.cluster('glowcap', 16, 19, 4, 3); this.cluster('glowcap', 9, 13, 3, 5); this.cluster('sporepod', 6, 10, 5, 4);
    this.spawn('stalker', 8, 12, 5, 5); this.spawn('queen', 11, 51, 1, 0);
    // Added later: silkweed near the meadow and caverns, and Titan Ridge east of the crawler craters.
    this.cluster('silkweed', 18, 18, 4, 3); this.cluster('silkweed', 11, 15, 3, 3);
    this.carve(73, 32, 4); this.corridor([[66, 40], [73, 32]]);
    this.cluster('titanium', 73, 32, 5, 4); this.spawn('golem', 73, 33, 4, 4);
    this.expansion();
  }
  /** The map grew from 80×60 to 120×90: the Bazaar to the south, Ember Flats to the east, the Frost Rift to the south-east. */
  private expansion() {
    const m = this.map;
    // a transit pad inside Haven Outpost
    this.addPad('outpost', 16, 32);
    // ---- Scrapyard Bazaar: an open-air market south of the wreck field ----
    this.corridor([[30, 50], [36, 58], [44, 64]]); this.corridor([[14, 40], [20, 56], [36, 66]]);
    for (let y = 63; y <= 76; y++) for (let x = 35; x <= 53; x++) this.setT(x, y, GROUND);
    for (let y = 65; y <= 74; y++) for (let x = 37; x <= 51; x++) m[y * W + x] = DECK;
    // stall counters
    for (const [x0, y0] of [[38, 66], [43, 66], [48, 66]] as [number, number][]) for (let x = x0; x < x0 + 3; x++) m[y0 * W + x] = WALL;
    for (const [t, x, y] of [['kade', 39, 67], ['rho', 44, 67], ['fen', 49, 67], ['locker', 38, 73], ['galley', 50, 73]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.addPad('bazaar', 44, 72);
    // the aurium quarry and its rats
    this.corridor([[40, 76], [34, 81]]); this.carve(33, 81, 5, CRATER);
    this.cluster('aurium', 33, 81, 7, 4); this.spawn('rat', 34, 80, 6, 5);
    this.cluster('glowcap', 55, 70, 3, 3); this.cluster('silkweed', 56, 66, 3, 3);
    // ---- the eastern road: crawler craters -> Iridium Shelf -> Ember Flats ----
    this.corridor([[64, 46], [78, 46], [90, 48]]); this.carve(91, 48, 5);
    this.cluster('iridium', 91, 48, 6, 4); this.spawn('sentinel', 92, 48, 3, 4);
    this.corridor([[77, 32], [86, 28]]); this.corridor([[90, 44], [90, 30]]);
    // Ember Flats: scorched ground broken up by lava pools
    this.carve(97, 20, 9);
    for (let y = 10; y <= 30; y++) for (let x = 87; x <= 107; x++) {
      if ((x - 97) ** 2 + (y - 20) ** 2 > 81) continue;
      const h = hash(x * 7 + 3, y * 11 + 5), edge = Math.hypot(x - 97, y - 20);
      if (h < .16 && edge > 2.5 && Math.abs(x - 97) + Math.abs(y - 20) > 3) m[y * W + x] = LAVA;
    }
    for (let y = 26; y <= 30; y++) for (let x = 84; x <= 89; x++) m[y * W + x] = DECK;
    this.addObj('tal', 86, 27); this.addPad('ember', 88, 29);
    this.cluster('emberite', 98, 18, 7, 6); this.cluster('emberroot', 92, 16, 4, 3);
    this.spawn('hound', 98, 19, 6, 6);
    // ---- Frost Rift: ice fields to the south-east ----
    this.corridor([[52, 72], [70, 72], [86, 70]]); this.corridor([[91, 52], [92, 62], [94, 68]]);
    this.carve(101, 75, 10, ICE); this.carve(110, 82, 5, ICE);
    for (let y = 66; y <= 71; y++) for (let x = 84; x <= 90; x++) m[y * W + x] = DECK;
    this.addObj('iska', 86, 67); this.addPad('frost', 88, 70);
    this.cluster('cryonite', 102, 76, 7, 6); this.cluster('frostberry', 95, 73, 5, 4);
    this.spawn('wraith', 101, 76, 6, 6); this.spawn('warden', 110, 82, 1, 0);
  }
  private addPad(id: PadId, x: number, y: number) { this.addObj('pad', x, y); this.pads.push({ id, obj: this.objs[this.objs.length - 1] }); }
  private addObj(type: ObjType, x: number, y: number) { const id = this.objs.length; this.objAt[y * W + x] = id; this.objs.push({ id, type, x, y }); }
  walkable(x: number, y: number) { const t = this.tile(x, y); return t === GROUND || t === DECK || t === CRATER || t === FUNGAL || t === ICE; }
  passable(x: number, y: number) { return this.walkable(x, y) && this.objAt[y * W + x] < 0; }
  private openAround(x: number, y: number) { let n = 0; for (const [dx, dy] of DIRS) if (this.passable(x + dx, y + dy)) n++; return n; }
  private cluster(type: ObjType, cx: number, cy: number, n: number, r: number) {
    for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
      const x = Math.round(cx + (this.rnd() * 2 - 1) * r), y = Math.round(cy + (this.rnd() * 2 - 1) * r);
      if (this.passable(x, y) && this.openAround(x, y) >= 7) { this.addObj(type, x, y); k++; }
    }
  }
  private spawn(kind: EnemyKind, cx: number, cy: number, n: number, r: number) {
    for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
      const x = Math.round(cx + (this.rnd() * 2 - 1) * r), y = Math.round(cy + (this.rnd() * 2 - 1) * r);
      if (this.passable(x, y) && !this.spawns.some(s => s.x === x && s.y === y)) { this.spawns.push({ id: this.spawns.length, kind, x, y }); k++; }
    }
  }

  /** A* over the tile grid with 8-way movement and no corner cutting. Returns the steps after the start, or null. */
  findPath(sx: number, sy: number, goal: (x: number, y: number) => boolean, hx: number, hy: number): [number, number][] | null {
    if (goal(sx, sy)) return [];
    const N = W * H, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap: [number, number][] = [];
    const push = (f: number, i: number) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (x: number, y: number) => { const dx = Math.abs(x - hx), dy = Math.abs(y - hy); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
    const s = sy * W + sx; g[s] = 0; push(h(sx, sy), s); let n = 0;
    while (heap.length && n++ < 9000) {
      const i = pop()[1]; if (closed[i]) continue; closed[i] = 1;
      const x = i % W, y = (i / W) | 0;
      if (goal(x, y)) { const out: [number, number][] = []; let c = i; while (c !== s) { out.push([c % W, (c / W) | 0]); c = from[c]; } return out.reverse(); }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy; if (!this.passable(nx, ny)) continue;
        if (dx && dy && (!this.passable(x + dx, y) || !this.passable(x, y + dy))) continue;
        const j = ny * W + nx; if (closed[j]) continue;
        const ng = g[i] + (dx && dy ? 1.414 : 1);
        if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + h(nx, ny), j); }
      }
    }
    return null;
  }
}
/** Line of sight for shots: only walls block it (you can shoot over chasms and past rocks). */
export function los(world: World, ax: number, ay: number, bx: number, by: number) {
  let x = ax, y = ay; const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1; let err = dx + dy;
  for (;;) {
    if ((x !== ax || y !== ay) && (x !== bx || y !== by) && world.tile(x, y) === WALL) return false;
    if (x === bx && y === by) return true;
    const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; }
  }
}
export const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
