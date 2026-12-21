// The maps. Each world is generated from a fixed seed, so the server and every client build the same one.
import type { EnemyKind, ObjType } from './data.ts';
import type { CaveId } from './caves.ts';

export const W = 150, H = 110, TICK_MS = 600;
export const VOID = 0, GROUND = 1, DECK = 2, WALL = 3, CRATER = 4, FUNGAL = 5, LAVA = 6, ICE = 7, MOSS = 8, WATER = 9, GLASS = 10, PLASMA = 11;
export const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export type WorldId = 'kessra' | 'vesper' | 'zenith' | 'umbra';
export const WORLDS: Record<WorldId, { name: string; blurb: string; levels: string }> = {
  kessra: { name: 'Kessra', blurb: 'The dusty moon where every pilot starts.', levels: 'levels 1–60' },
  vesper: { name: 'Vesper', blurb: 'A glowing jungle moon, thick with life and danger.', levels: 'levels 60–80' },
  zenith: { name: 'Zenith', blurb: 'A shattered crystal world at the edge of known space.', levels: 'levels 80–99' },
  umbra: { name: 'Umbra', blurb: 'A world whose sun was eaten. Only the brave and the well-armed come here.', levels: 'levels 100–150' },
};
export const WORLD_ORDER: WorldId[] = ['kessra', 'vesper', 'zenith', 'umbra'];
/** Group dungeons: the Derelict, at three difficulties. They run in arenas named after their final boss. */
export type DungeonTier = 'normal' | 'hard' | 'nightmare';
export const DUNGEONS: Record<DungeonTier, { name: string; boss: EnemyKind; rec: string; rooms: [EnemyKind, number][][] }> = {
  normal: { name: 'The Derelict', boss: 'overseer', rec: 'combat 60+', rooms: [[['sentinel', 4]], [['golem', 3], ['hound', 2]], [['wraith', 4]], [['hound', 3], ['golem', 2]]] },
  hard: { name: 'The Derelict (hard)', boss: 'overseer_mk2', rec: 'combat 90+', rooms: [[['stinger', 4]], [['brute', 3], ['shade', 2]], [['seraph', 4]], [['devourer', 3], ['shade', 2]]] },
  nightmare: { name: 'The Derelict (nightmare)', boss: 'overseer_omega', rec: 'combat 120+', rooms: [[['voidling', 5]], [['nightstalker', 4]], [['eclipse_knight', 3], ['voidling', 2]], [['abyss_titan', 2], ['eclipse_knight', 1]]] },
};
export const dungeonOf = (boss: string) => (Object.keys(DUNGEONS) as DungeonTier[]).find(t => DUNGEONS[t].boss === boss) ?? null;
/** Boss fights happen in their own small maps, one per group: 'arena_queen', 'arena_sovereign' and so on. */
export type ArenaId = `arena_${EnemyKind}`;
export type MapId = WorldId | ArenaId | `cave_${CaveId}`;
export const isArena = (id: string): id is ArenaId => id.startsWith('arena_');
export const caveOf = (id: string) => id.startsWith('cave_') ? id.slice(5) as CaveId : null;
/** A private map: a boss arena, the Derelict or a cave. */
export const isInstance = (id: string) => isArena(id) || !!caveOf(id);
export const ARENA_CENTER: [number, number] = [75, 55], ARENA_R = 11;
/** Agility courses: a row of platforms joined by obstacles. A lap is every obstacle, in order. */
export const COURSES: Record<string, { name: string; world: WorldId; lvl: number; xp: number; lap: number; near: string }> = {
  k_run: { name: 'Lantern Run', world: 'kessra', lvl: 1, xp: 25, lap: 120, near: 'Lantern Hollow' },
  k_rift: { name: 'Rift Run', world: 'kessra', lvl: 30, xp: 80, lap: 500, near: 'the Frost Rift camp' },
  v_canopy: { name: 'Canopy Run', world: 'vesper', lvl: 50, xp: 160, lap: 1000, near: 'Verdant Landing' },
  z_prism: { name: 'Prism Run', world: 'zenith', lvl: 75, xp: 300, lap: 2000, near: 'Zenith Spire' },
};
/** Agility level needed for each glyph's shrine, by glyph number. */
export const SHRINE_LVL = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 48, 51, 54, 57, 60, 63, 66, 70, 72, 76, 80, 84, 88, 91, 94, 97];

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

/** Scenery: purely decoration, but the solid kinds block walking like a rock would. Index 0 means nothing. */
export const DECOR = ['', 'pebbles', 'boulder', 'bones', 'debris', 'beacon', 'shrooms', 'bigshroom', 'basalt', 'vent', 'spire', 'drift', 'fern', 'tree', 'bloom', 'reeds', 'shard', 'prism', 'gate'] as const;
export type DecorKind = typeof DECOR[number];
const SOLID = new Set<DecorKind>(['boulder', 'beacon', 'bigshroom', 'basalt', 'spire', 'tree', 'shard', 'gate']);
const DK = (k: DecorKind) => DECOR.indexOf(k);

export interface WorldObj {
  id: number; type: ObjType; x: number; y: number;
  boss?: EnemyKind;                                  // lairs
  glyph?: number; plates?: [number, number][];       // glyph shrines
  course?: string; idx?: number; to?: [number, number]; from?: [number, number]; // agility obstacles
  debris?: number;                                   // space debris
  cave?: CaveId; risk?: number; hidden?: boolean;    // cave entrances and what is inside; extra slip chance; sites that no map shows
  tier?: DungeonTier;                                // dungeon hatches
}
export interface EnemySpawn { id: number; kind: EnemyKind; x: number; y: number; room?: number }
export type PadId = 'outpost' | 'bazaar' | 'ember' | 'frost' | 'landing' | 'grove' | 'spire' | 'rim' | 'lastlight' | 'abyss';
export const PAD_NAMES: Record<PadId, string> = {
  outpost: 'Haven Outpost', bazaar: 'Scrapyard Bazaar', ember: 'Ember Flats camp', frost: 'Frost Rift camp',
  landing: 'Verdant Landing', grove: 'Lumen Grove camp', spire: 'Zenith Spire', rim: 'Starcore Rim camp', lastlight: 'Last Light', abyss: 'Abyss camp',
};
export const PAD_WORLD: Record<PadId, WorldId> = { outpost: 'kessra', bazaar: 'kessra', ember: 'kessra', frost: 'kessra', landing: 'vesper', grove: 'vesper', spire: 'zenith', rim: 'zenith', lastlight: 'umbra', abyss: 'umbra' };

export class World {
  map = new Uint8Array(W * H);
  shade = new Float32Array(W * H);
  objAt = new Int16Array(W * H).fill(-1);
  /** Scenery on each tile (an index into DECOR), whether it blocks, and which walls are old ruins rather than outpost walls. */
  decor = new Uint8Array(W * H);
  block = new Uint8Array(W * H);
  ruinWall = new Uint8Array(W * H);
  objs: WorldObj[] = [];
  spawns: EnemySpawn[] = [];
  pads: { id: PadId; obj: WorldObj }[] = [];
  /** Where pilots arriving by spacegate appear: next to this world's gate. */
  gate: WorldObj | null = null;
  /** Pressure plates around glyph shrines: the shrine's object id, or -1. */
  plateAt = new Int16Array(W * H).fill(-1);
  /** Each course's obstacles, in order. */
  courses: Record<string, WorldObj[]> = {};
  /** Dungeons: where the crew starts, and the tiles of each door (opened as rooms are cleared). */
  start: [number, number] | null = null;
  doors: number[][] = [];
  /** A fingerprint of everything the server and the page must agree on: if they differ, the page is out of date. */
  sig() { let h = 2166136261; const mix = (n: number) => { h = Math.imul(h ^ n, 16777619) >>> 0; }; for (const o of this.objs) { for (const c of o.type) mix(c.charCodeAt(0)); mix(o.x); mix(o.y); } mix(this.spawns.length); return h.toString(36); }
  /** Places that were built on top of something else (checked by the tests). */
  clashes: string[] = [];
  private seed = 4242;

  constructor(public id: MapId = 'kessra') {
    if (isArena(id)) { const b = id.slice(6) as EnemyKind, t = dungeonOf(b); if (t) this.dungeon(t); else this.arena(b); return; }
    const cv = caveOf(id); if (cv) { this.cave(cv); return; }
    if (id === 'vesper') { this.seed = 9137; this.vesper(); }
    else if (id === 'zenith') { this.seed = 31337; this.zenith(); }
    else if (id === 'umbra') { this.seed = 77777; this.umbra(); }
    else this.kessra();
    this.decorate(id === 'kessra' ? 11 : id === 'vesper' ? 23 : id === 'zenith' ? 37 : 49);
  }
  /** A boss arena: a round floor with the way out at the south edge. */
  private arena(boss: EnemyKind) {
    const t = boss === 'queen' ? FUNGAL : boss === 'warden' ? ICE : boss === 'hydra' || boss === 'colossus' ? MOSS : boss === 'sovereign' ? GLASS : CRATER;
    const [cx, cy] = ARENA_CENTER;
    for (let i = 0; i < W * H; i++) this.shade[i] = hash(i % W * 3 + 1, ((i / W) | 0) * 5 + 2);
    this.carve(cx, cy, ARENA_R + .5, t);
    const edge = boss === 'hydra' ? WATER : boss === 'sovereign' ? PLASMA : boss === 'warden' ? ICE : 0;
    if (edge) for (let y = cy - 14; y <= cy + 14; y++) for (let x = cx - 14; x <= cx + 14; x++) { const d = Math.hypot(x - cx, y - cy); if (d > ARENA_R + .5 && d < ARENA_R + 3) this.map[y * W + x] = edge === ICE ? WALL : edge; }
    this.addObj('exit', cx, cy + ARENA_R);
    this.spawns.push({ id: 0, kind: boss, x: cx, y: cy - 3 });
  }

  /** A cave: chambers in a row going east, joined by obstacles, with the tablet and the cache in the last one. */
  private cave(id: CaveId) {
    for (let i = 0; i < W * H; i++) this.shade[i] = hash(i % W * 3 + 1, ((i / W) | 0) * 5 + 2);
    const [widths, kinds]: [number[], ObjType[]] = id === 'hollow' ? [[7, 7, 11], ['ag_pipe', 'ag_gap']] : [[7, 9, 7, 11], ['ag_rope', 'ag_log', 'ag_wall']];
    const cy = 55, r = 3, set = (x: number, y: number, t: number) => { this.map[y * W + x] = t; if (t === WALL) this.ruinWall[y * W + x] = 1; };
    let x = 50; const mids: number[] = [];
    this.start = [x + 2, cy];
    widths.forEach((w, i) => {
      const last = i === widths.length - 1, floor = last ? DECK : i % 2 ? GROUND : CRATER;
      for (let yy = cy - r - 1; yy <= cy + r + 1; yy++) for (let xx = x - 1; xx <= x + w; xx++) if (this.map[yy * W + xx] === VOID) set(xx, yy, Math.abs(yy - cy) > r || (i === 0 && xx < x) || (last && xx === x + w) ? WALL : xx >= x && xx < x + w ? floor : VOID);
      mids.push(x + (w >> 1));
      if (!last) {
        const px = x + w - 1, k = kinds[i], solid = k === 'ag_wall' || k === 'ag_pipe';
        for (let yy = cy - r; yy <= cy + r; yy++) for (let xx = px + 1; xx <= px + 2; xx++) set(xx, yy, solid ? WALL : VOID);
        this.caveHop(k, id, [px, cy], [px + 3, cy], [px + 1, cy]);
      }
      x += w + 2;
    });
    const end = mids[mids.length - 1];
    this.addObj('exit', 51, cy - 2); this.addObj('exit', end + 4, cy + 2);
    this.addObj('tablet', end - 1, cy - 2); this.addObj('cave_vault', end + 3, cy - 2);
    for (const o of this.objs) o.cave = id;
    if (id === 'cache') {
      // a ledge to the north, for pilots who trust their legs
      const bx = mids[1], y0 = cy - r;
      for (let yy = y0 - 6; yy <= y0 - 3; yy++) for (let xx = bx - 2; xx <= bx + 2; xx++) set(xx, yy, CRATER);
      for (let xx = bx - 1; xx <= bx + 1; xx++) for (let yy = y0 - 2; yy <= y0 - 1; yy++) { set(xx, yy, VOID); this.ruinWall[yy * W + xx] = 0; }
      this.caveHop('ag_gap', id, [bx, y0], [bx, y0 - 3], [bx, y0 - 1], .22);
      this.addObj('cave_bonus', bx, y0 - 5); this.objs[this.objs.length - 1].cave = id;
    }
  }
  private caveHop(kind: ObjType, cave: CaveId, from: [number, number], to: [number, number], at: [number, number], risk?: number) {
    this.addObj(kind, at[0], at[1]); const o = this.objs[this.objs.length - 1];
    o.cave = cave; o.from = from; o.to = to; o.risk = risk;
    this.map[at[1] * W + at[0]] = VOID; this.ruinWall[at[1] * W + at[0]] = 0;
  }

  /** The Derelict: a start room, four rooms of enemies and the Overseer's core, joined by doors that open as each room is cleared. */
  private dungeon(tier: DungeonTier) {
    const D = DUNGEONS[tier], cy = 55;
    for (let i = 0; i < W * H; i++) this.shade[i] = hash(i % W * 3 + 1, ((i / W) | 0) * 5 + 2);
    const room = (x0: number, x1: number, y0: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.map[y * W + x] = (x === x0 || x === x1 || y === y0 || y === y1) ? WALL : DECK; };
    const xs: [number, number][] = [[6, 18], [26, 42], [50, 66], [74, 90], [98, 114]];
    xs.forEach(([a, b]) => room(a, b, cy - 6, cy + 6));
    for (let y = cy - 12; y <= cy + 12; y++) for (let x = 118; x <= 144; x++) { const d = Math.hypot(x - 131, y - cy); this.map[y * W + x] = d <= 11 ? DECK : d <= 12.2 ? WALL : this.map[y * W + x]; }
    // corridors, each with a door of three tiles across its middle
    const ends = [...xs.map(r => r[1]), 0]; const starts = [...xs.slice(1).map(r => r[0]), 119];
    for (let k = 0; k < 5; k++) {
      const a = ends[k], b = starts[k], door: number[] = [];
      for (let x = a; x <= b; x++) for (let y = cy - 2; y <= cy + 2; y++) this.map[y * W + x] = (y === cy - 2 || y === cy + 2) && x > a && x < b ? WALL : DECK;
      const mx = Math.round((a + b) / 2);
      if (k > 0) for (let y = cy - 1; y <= cy + 1; y++) { const i = y * W + mx; this.block[i] = 1; this.decor[i] = DK('gate'); door.push(i); }
      this.doors.push(door);
    }
    this.start = [12, cy + 3]; this.addObj('exit', 12, cy + 5);
    D.rooms.forEach((list, r) => { const [a, b] = xs[r + 1]; for (const [kind, n] of list) this.spawnIn(kind, (a + b) / 2, cy, n, 5, r + 1); });
    this.spawns.push({ id: this.spawns.length, kind: D.boss, x: 133, y: cy, room: 5 });
  }
  private spawnIn(kind: EnemyKind, cx: number, cy: number, n: number, r: number, room: number) {
    for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
      const x = Math.round(cx + (this.rnd() * 2 - 1) * r), y = Math.round(cy + (this.rnd() * 2 - 1) * (r - 1));
      if (this.passable(x, y) && !this.spawns.some(s => s.x === x && s.y === y)) { this.spawns.push({ id: this.spawns.length, kind, x, y, room }); k++; }
    }
  }

  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  tile(x: number, y: number) { return x < 0 || y < 0 || x >= W || y >= H ? VOID : this.map[y * W + x]; }
  private setT(x: number, y: number, t: number) { if (x > 1 && y > 1 && x < W - 2 && y < H - 2) this.map[y * W + x] = t; }
  private carve(cx: number, cy: number, r: number, t = GROUND) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.setT(x, y, t);
  }
  private corridor(pts: [number, number][], t = GROUND) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let s = 0; s <= n; s++) { const k = s / n, w = Math.sin(k * Math.PI * 2) * 2; this.carve(ax + (bx - ax) * k + w * .3, ay + (by - ay) * k + w * .3, 1.6, t); }
    }
  }
  /** Fill the map from noise: hole where it is low, the rough tile where it is high. */
  private base(hole: number, rough: number, holeT: number, groundT: number, roughT: number, off = 0) {
    const m = this.map;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; this.shade[i] = hash(x * 3 + 1 + off, y * 5 + 2);
      if (x < 2 || y < 2 || x > W - 3 || y > H - 3) { m[i] = VOID; continue; }
      const n = fbm(x / 9 + off, y / 9 + off * .7); m[i] = n < hole ? holeT : n > rough ? roughT : groundT;
    }
  }
  /** A walled building with openings. */
  private building(x0: number, y0: number, x1: number, y1: number, doors: [number, number][]) {
    const m = this.map;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * W + x] = (x === x0 || x === x1 || y === y0 || y === y1) ? WALL : DECK;
    for (const [x, y] of doors) m[y * W + x] = DECK;
  }
  /** Scatter impassable pools (lava, water, plasma) inside a circle, keeping its middle and a ring around it clear. */
  private pools(cx: number, cy: number, r: number, t: number, density: number, salt: number) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const d = Math.hypot(x - cx, y - cy); if (d > r || d < 2.5) continue;
      if (hash(x * 7 + salt, y * 11 + salt) < density) this.map[y * W + x] = t;
    }
  }

  // ======================================================================== Kessra
  private kessra() {
    const m = this.map;
    this.base(.32, .68, VOID, GROUND, CRATER);
    for (let y = 17; y <= 43; y++) for (let x = 2; x <= 34; x++) this.setT(x, y, GROUND);
    this.corridor([[30, 30], [40, 28], [50, 20], [68, 10]]);
    this.corridor([[14, 38], [30, 48], [60, 46], [50, 20]]);
    this.corridor([[14, 22], [24, 12], [50, 20]]);
    this.carve(40, 28, 5); this.carve(50, 20, 5); this.carve(68, 10, 5); this.carve(30, 48, 6); this.carve(60, 46, 6, CRATER); this.carve(24, 12, 4);
    // Haven Outpost: workshops down the west wall, the locker and the traders along the north,
    // the plaza (with the transit pad) in the middle, and the med bay and Bounty office in the east
    for (let y = 20; y <= 40; y++) for (let x = 4; x <= 30; x++) m[y * W + x] = (x === 4 || x === 30 || y === 20 || y === 40) ? WALL : DECK;
    for (const [x, y] of [[30, 29], [30, 30], [30, 31], [13, 40], [14, 40], [15, 40], [14, 20], [15, 20]]) m[y * W + x] = DECK;
    for (const [t, x, y] of [['refinery', 6, 23], ['fab', 6, 26], ['mesh', 6, 29], ['loom', 6, 32], ['galley', 6, 35], ['hydro', 6, 38], ['marrow', 9, 36],
      ['locker', 11, 22], ['locker', 13, 22], ['market', 18, 22], ['trader', 22, 22], ['vexa', 26, 22],
      ['kol', 27, 27], ['med', 27, 35], ['vale', 22, 36]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.cluster('ferrite', 40, 28, 9, 5); this.cluster('cobalt', 50, 20, 7, 5); this.cluster('xenite', 68, 10, 5, 4);
    this.cluster('wreck', 30, 48, 7, 6); this.cluster('hulk', 60, 46, 4, 5); this.cluster('ferrite', 24, 12, 3, 3);
    this.spawn('drone', 30, 48, 7, 6); this.spawn('crawler', 60, 46, 6, 6); this.spawn('sentinel', 68, 10, 3, 5);
    // the glowcap meadow, the Fungal Caverns (north-west) and the Hollow Queen's lair (south-west)
    this.carve(15, 15, 3); this.corridor([[14, 19], [8, 12]]); this.carve(8, 12, 6, FUNGAL);
    this.corridor([[14, 38], [11, 51]]); this.carve(11, 51, 5, CRATER);
    this.cluster('glowcap', 17, 15, 4, 3); this.cluster('glowcap', 9, 13, 3, 5); this.cluster('sporepod', 6, 10, 5, 4);
    this.spawn('stalker', 8, 12, 5, 5);
    // silkweed, and Titan Ridge east of the crawler craters
    this.cluster('silkweed', 22, 15, 4, 3); this.cluster('silkweed', 11, 15, 3, 3);
    this.carve(73, 32, 4); this.corridor([[66, 40], [73, 32]]);
    this.cluster('titanium', 73, 32, 5, 4); this.spawn('golem', 73, 33, 4, 4);
    this.addPad('outpost', 18, 34);
    // the Spacegate stands on a plateau just south-east of the outpost
    this.corridor([[31, 31], [34, 37]]); this.carve(35, 40, 3.5, CRATER); this.addGate('stargate', 35, 40);
    // ---- Scrapyard Bazaar, far to the south ----
    this.corridor([[30, 50], [36, 66], [44, 82]]); this.corridor([[14, 40], [20, 62], [36, 84]]);
    for (let y = 81; y <= 95; y++) for (let x = 35; x <= 53; x++) this.setT(x, y, GROUND);
    for (let y = 83; y <= 93; y++) for (let x = 37; x <= 51; x++) m[y * W + x] = DECK;
    for (const [x0, y0] of [[38, 84], [43, 84], [48, 84]] as [number, number][]) for (let x = x0; x < x0 + 3; x++) m[y0 * W + x] = WALL;
    for (const [t, x, y] of [['kade', 39, 85], ['rho', 44, 85], ['fen', 49, 85], ['locker', 38, 92], ['galley', 50, 92]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.addPad('bazaar', 44, 91);
    this.corridor([[40, 95], [30, 100]]); this.carve(28, 101, 5, CRATER);
    this.cluster('aurium', 28, 101, 7, 4); this.spawn('rat', 29, 100, 6, 5);
    this.cluster('glowcap', 57, 90, 3, 3); this.cluster('silkweed', 58, 85, 3, 3);
    // ---- the long eastern road: crawler craters -> Iridium Shelf -> Ember Flats ----
    this.corridor([[64, 46], [82, 50], [99, 56]]); this.carve(100, 56, 5);
    this.cluster('iridium', 100, 56, 6, 4); this.spawn('sentinel', 101, 56, 3, 4);
    this.corridor([[77, 32], [96, 26], [112, 26]]); this.corridor([[100, 51], [108, 38], [114, 29]]);
    // Ember Flats: scorched ground broken up by lava pools, far to the east
    this.carve(128, 20, 9); this.pools(128, 20, 9, LAVA, .16, 3);
    for (let y = 25; y <= 30; y++) for (let x = 111; x <= 117; x++) m[y * W + x] = DECK;
    this.addObj('tal', 113, 26); this.addPad('ember', 115, 29);
    this.cluster('emberite', 129, 18, 7, 6); this.cluster('emberroot', 122, 15, 4, 3);
    this.spawn('hound', 129, 19, 6, 6);
    // ---- Frost Rift: ice fields in the far south-east ----
    this.corridor([[52, 90], [80, 94], [104, 88]]); this.corridor([[100, 61], [106, 76], [108, 84]]);
    for (let y = 83; y <= 89; y++) for (let x = 103; x <= 110; x++) m[y * W + x] = DECK;
    this.addObj('iska', 105, 84); this.addPad('frost', 108, 88);
    this.corridor([[110, 87], [118, 90]], ICE); this.carve(125, 92, 9, ICE); this.carve(139, 100, 5, ICE); this.corridor([[130, 95], [137, 99]], ICE);
    this.cluster('cryonite', 126, 93, 7, 6); this.cluster('frostberry', 117, 90, 5, 3);
    this.spawn('wraith', 126, 93, 6, 6);
    // ---- landmarks between the camps ----
    // the Crashed Freighter, a wreck field in the middle of the map
    this.corridor([[82, 50], [86, 65]]); this.corridor([[86, 79], [84, 92]]); this.carve(86, 72, 7, CRATER);
    this.cluster('hulk', 86, 72, 6, 5); this.cluster('wreck', 86, 72, 4, 6); this.spawn('drone', 86, 72, 4, 6); this.spawn('crawler', 87, 73, 3, 5);
    // the Old Observatory: ruins on a hill in the north
    this.corridor([[96, 26], [95, 15]]); this.carve(95, 10, 6); this.ruin(89, 5, 101, 15);
    this.cluster('cobalt', 95, 10, 3, 4); this.cluster('xenite', 95, 9, 2, 3); this.spawn('sentinel', 95, 10, 3, 4);
    // the Western Badlands, below the Hollow Queen's lair
    this.corridor([[20, 62], [16, 70]]); this.carve(16, 72, 6);
    this.cluster('ferrite', 16, 72, 4, 5); this.cluster('aurium', 15, 73, 3, 5); this.cluster('silkweed', 17, 71, 3, 5); this.spawn('rat', 16, 72, 4, 5);
    // the Eastern Ridge: a second titanium dig past the Iridium Shelf
    this.corridor([[104, 56], [120, 54], [130, 56]]); this.carve(135, 56, 6, CRATER);
    this.cluster('titanium', 135, 56, 4, 5); this.cluster('iridium', 134, 55, 2, 5); this.spawn('golem', 135, 56, 3, 5);
    // the North Gully, a quiet spot above the outpost
    this.corridor([[24, 12], [42, 8]]); this.carve(42, 8, 4);
    this.cluster('glowcap', 42, 8, 3, 3); this.cluster('cobalt', 43, 8, 2, 3); this.cluster('silkweed', 41, 9, 2, 3); this.spawn('stalker', 42, 8, 2, 3);
    // odd nodes along the roads
    this.cluster('ferrite', 45, 47, 2, 3); this.cluster('silkweed', 66, 92, 2, 3); this.cluster('aurium', 36, 70, 2, 3); this.cluster('glowcap', 88, 52, 2, 3);
    this.cluster('emberroot', 112, 33, 2, 3); this.cluster('frostberry', 96, 90, 2, 3); this.cluster('wreck', 52, 30, 2, 3);
    // ---- the Veyl, Agility and the glyphs ----
    this.addObj('pip', 14, 28); this.addObj('board', 21, 28); this.addObj('tanks', 11, 30);
    this.placeNear('derelict', 36, 24).tier = 'normal';
    // Lantern Hollow: the Veyl camp, and the Lantern Run course beside it
    this.clear(38, 60, 5, 'Lantern Hollow'); this.carve(38, 60, 5, MOSS); this.addObj('ilun', 37, 59);
    this.course('k_run', 48, 60, ['ag_log', 'ag_gap', 'ag_wall', 'ag_rope', 'ag_pipe'], GROUND);
    this.corridor([[42, 61], [45, 61]]);
    this.course('k_rift', 111, 76, ['ag_gap', 'ag_log', 'ag_rope', 'ag_wall', 'ag_gap'], ICE);
    this.corridor([[104, 76], [108, 77]], ICE);
    for (const [g, x, y] of [[0, 56, 70], [1, 62, 26], [2, 55, 8], [3, 85, 42], [4, 120, 46], [5, 90, 100], [6, 140, 34], [7, 70, 101], [8, 8, 94]] as [number, number, number][]) this.shrine(g, x, y);
    this.corridor([[48, 66], [56, 70]]); this.corridor([[46, 8], [55, 8]]); this.corridor([[82, 50], [85, 42]]); this.corridor([[120, 54], [120, 46]]);
    this.corridor([[84, 92], [90, 100]]); this.corridor([[137, 30], [140, 34]]); this.corridor([[66, 92], [70, 101]]); this.corridor([[20, 88], [8, 94]]);
    // the boss lairs replace the old open-world bosses
    this.lair('queen', 11, 51); this.lair('warden', 139, 100);
    // five tumbled cargo pods
    [[46, 40], [100, 70], [128, 64], [20, 86], [110, 10]].forEach(([x, y], i) => { const o = this.placeNear('debris', x, y); o.debris = i; });
    // ---- Archaeology: dig sites and sealed caves. Added last, so nothing above moves ----
    this.placeNear('cave', 32, 57).cave = 'hollow'; this.placeNear('cave', 47, 21).cave = 'cache';
    for (const [x, y] of [[35, 65], [41, 66], [31, 61], [46, 33], [18, 76]]) this.placeNear('dig_mound', x, y);
    for (const [x, y] of [[50, 24], [60, 46], [74, 40], [30, 92]]) this.placeNear('dig_rubble', x, y);
    this.placeNear('dig_mound', 6, 70).hidden = true; this.placeNear('dig_rubble', 94, 14).hidden = true;
  }

  // ======================================================================== Vesper (mid game)
  private vesper() {
    this.base(.3, .7, WATER, MOSS, FUNGAL, 500);
    // Verdant Landing: a walled hub with the spacegate just north of it
    // laid out like Haven Outpost: workshops on the west wall, locker and traders on the north, the plaza in the middle
    for (let y = 38; y <= 72; y++) for (let x = 2; x <= 36; x++) this.setT(x, y, MOSS);
    this.building(4, 42, 34, 68, [[34, 54], [34, 55], [34, 56], [19, 68], [20, 68], [21, 68], [22, 68], [23, 68], [19, 42], [20, 42]]);
    for (const [t, x, y] of [['refinery', 6, 45], ['fab', 6, 48], ['mesh', 6, 51], ['loom', 6, 54], ['galley', 6, 57], ['hydro', 6, 60],
      ['locker', 11, 44], ['locker', 13, 44], ['market', 18, 44], ['oro', 24, 44], ['vexa_v', 28, 44], ['kol_v', 31, 49], ['med', 31, 64], ['lyss', 25, 64]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.addPad('landing', 19, 60);
    this.carve(19, 38, 3.5, CRATER); this.addGate('stargate', 19, 37);
    // Viridium jungle (east of the landing)
    this.corridor([[34, 55], [44, 48], [56, 40]]); this.carve(58, 40, 8);
    this.cluster('viridium', 58, 40, 8, 6); this.cluster('glowfruit', 62, 48, 5, 4); this.spawn('stinger', 58, 41, 7, 7);
    // Lumen Grove (south) with a small camp
    this.corridor([[20, 64], [30, 80], [46, 86]]); this.carve(56, 86, 8, FUNGAL);
    for (let y = 82; y <= 87; y++) for (let x = 40; x <= 46; x++) this.map[y * W + x] = DECK;
    this.addPad('grove', 43, 85);
    this.cluster('lumen', 57, 86, 7, 6); this.spawn('brute', 57, 87, 6, 6); this.cluster('glowfruit', 48, 92, 3, 3);
    // Solarite Highlands (north-east)
    this.corridor([[58, 34], [78, 26], [96, 28]]); this.carve(98, 28, 8, CRATER);
    this.cluster('solarite', 98, 28, 7, 6); this.spawn('shade', 98, 29, 6, 6);
    // the Hydra's swamp (south-east)
    this.corridor([[64, 88], [90, 84], [108, 80]]); this.corridor([[98, 36], [104, 60], [110, 76]]);
    this.carve(114, 80, 8); this.pools(114, 80, 8, WATER, .2, 17); this.lair('hydra', 114, 80);
    // the Super Spacegate site, far east
    this.corridor([[104, 30], [124, 40], [134, 54]]); this.corridor([[116, 74], [134, 58]]);
    this.carve(136, 55, 5, CRATER); this.addObj('supergate', 136, 55);
    // ---- landmarks ----
    // the wreck of the cruiser Long Dawn, north of the landing
    this.corridor([[19, 34], [30, 24], [42, 18]]); this.carve(42, 18, 6, CRATER);
    this.cluster('cruiser', 42, 18, 5, 5); this.spawn('stinger', 42, 18, 3, 5);
    // the Sunken Temple, in the middle of the jungle
    this.corridor([[64, 48], [80, 62], [90, 84]]); this.carve(80, 62, 7); this.ruin(74, 56, 86, 68);
    this.cluster('viridium', 80, 62, 3, 4); this.cluster('solarite', 80, 61, 2, 4); this.cluster('glowfruit', 79, 63, 2, 5);
    this.spawn('shade', 80, 62, 2, 4); this.spawn('stinger', 80, 62, 2, 5);
    // the Mire, south of the landing
    this.corridor([[26, 74], [20, 92]]); this.carve(20, 92, 5);
    this.cluster('lumen', 20, 92, 3, 4); this.cluster('glowfruit', 21, 91, 3, 4); this.spawn('brute', 20, 92, 2, 4);
    // the Northern Bloom, a fungal hollow in the far north-east
    this.corridor([[118, 37], [128, 18]]); this.carve(128, 16, 6, FUNGAL);
    this.cluster('solarite', 128, 16, 4, 5); this.cluster('lumen', 127, 17, 3, 5); this.spawn('shade', 128, 16, 3, 5);
    // a second cruiser down on the southern shore
    this.corridor([[90, 84], [100, 98]]); this.carve(100, 100, 5, CRATER);
    this.cluster('cruiser', 100, 100, 3, 4); this.spawn('brute', 100, 100, 2, 4);
    this.cluster('viridium', 75, 28, 2, 3); this.cluster('lumen', 70, 90, 2, 3); this.cluster('glowfruit', 40, 52, 2, 3);
    // ---- the Veyl and the glyphs ----
    this.addObj('sareth', 16, 52); this.addObj('board', 22, 52);
    this.placeNear('derelict', 36, 58).tier = 'hard';
    this.course('v_canopy', 38, 74, ['ag_rope', 'ag_log', 'ag_gap', 'ag_rope', 'ag_wall', 'ag_log'], MOSS, WATER);
    this.corridor([[20, 66], [32, 76]], MOSS);
    for (const [g, x, y] of [[9, 40, 30], [10, 70, 10], [11, 110, 10], [12, 140, 30], [13, 130, 100], [14, 60, 102], [15, 8, 80], [16, 86, 40], [17, 140, 80]] as [number, number, number][]) this.shrine(g, x, y, MOSS);
    this.corridor([[34, 28], [40, 30]], MOSS); this.corridor([[78, 26], [70, 10]], MOSS); this.corridor([[104, 28], [110, 10]], MOSS); this.corridor([[132, 50], [140, 30]], MOSS);
    this.corridor([[108, 80], [130, 100]], MOSS); this.corridor([[64, 88], [60, 102]], MOSS); this.corridor([[20, 70], [8, 80]], MOSS); this.corridor([[96, 36], [86, 40]], MOSS); this.corridor([[134, 58], [140, 80]], MOSS);
  }

  // ======================================================================== Zenith (late game)
  private zenith() {
    this.base(.34, .74, VOID, GLASS, CRATER, 900);
    // Zenith Spire: the hub, with the gate below it
    for (let y = 4; y <= 42; y++) for (let x = 2; x <= 38; x++) this.setT(x, y, GLASS);
    this.building(4, 6, 34, 32, [[34, 18], [34, 19], [34, 20], [19, 32], [20, 32], [21, 32]]);
    for (const [t, x, y] of [['refinery', 6, 9], ['fab', 6, 12], ['mesh', 6, 15], ['loom', 6, 18], ['galley', 6, 21], ['hydro', 6, 24],
      ['locker', 11, 8], ['locker', 13, 8], ['market', 18, 8], ['quill', 24, 8], ['vexa_z', 28, 8], ['kol_z', 31, 13], ['med', 31, 28], ['nyx', 25, 28]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.addPad('spire', 19, 24);
    this.carve(19, 37, 3.5, CRATER); this.addGate('stargate', 19, 38);
    // Voidsteel fields
    this.corridor([[34, 19], [46, 26], [60, 32]]); this.carve(62, 32, 8);
    this.cluster('voidsteel', 62, 32, 8, 6); this.cluster('starbloom', 52, 42, 5, 3); this.spawn('seraph', 62, 33, 7, 7);
    this.corridor([[19, 38], [36, 46], [50, 44]]);
    // the Starcore Rim (south-east) with a camp
    this.corridor([[66, 38], [84, 56], [96, 66]]); this.carve(104, 70, 8); this.pools(104, 70, 8, PLASMA, .14, 29);
    for (let y = 60; y <= 65; y++) for (let x = 86; x <= 92; x++) this.map[y * W + x] = DECK;
    this.addPad('rim', 89, 63);
    this.cluster('starcore', 105, 71, 7, 6); this.spawn('devourer', 105, 72, 7, 7); this.cluster('starbloom', 94, 74, 3, 3);
    // the Sovereign's throne, ringed with plasma
    this.corridor([[110, 76], [124, 88], [130, 94]]); this.carve(132, 96, 7, GLASS); this.pools(132, 96, 7, PLASMA, .12, 41);
    this.lair('sovereign', 132, 96);
    // ---- landmarks ----
    // the Fallen Ark, a crashed colony ship south of the gate
    this.corridor([[19, 38], [30, 56], [40, 70]]); this.carve(40, 70, 7, CRATER);
    this.cluster('ark', 40, 70, 5, 5); this.spawn('seraph', 40, 70, 3, 5); this.cluster('starbloom', 41, 71, 2, 5);
    // the Crystal Garden in the south
    this.corridor([[40, 70], [56, 84], [70, 92], [96, 76]]); this.carve(70, 92, 7, GLASS);
    this.cluster('starbloom', 70, 92, 4, 5); this.cluster('voidsteel', 71, 91, 3, 5); this.spawn('seraph', 70, 92, 3, 5);
    // the Northern Ruins, the oldest place on Zenith
    this.corridor([[66, 30], [88, 22], [110, 18]]); this.carve(110, 18, 8); this.ruin(103, 11, 117, 25);
    this.cluster('voidsteel', 110, 18, 3, 5); this.cluster('starcore', 110, 17, 3, 5); this.cluster('ark', 109, 19, 2, 6); this.spawn('devourer', 110, 18, 3, 5);
    // the East Flats
    this.corridor([[110, 24], [138, 40]]); this.carve(138, 40, 5);
    this.cluster('starcore', 138, 40, 2, 4); this.cluster('starbloom', 137, 41, 2, 4); this.spawn('devourer', 138, 40, 2, 4);
    this.cluster('starbloom', 36, 46, 2, 3); this.cluster('voidsteel', 80, 50, 2, 3);
    // ---- the Veyl and the glyphs ----
    this.addObj('oma', 16, 16); this.addObj('board', 22, 16);
    this.placeNear('derelict', 36, 24).tier = 'nightmare';
    this.course('z_prism', 42, 7, ['ag_gap', 'ag_rope', 'ag_gap', 'ag_wall', 'ag_rope', 'ag_gap'], GLASS);
    this.corridor([[34, 19], [38, 12]], GLASS);
    for (const [g, x, y] of [[18, 50, 56], [19, 90, 40], [20, 12, 62], [21, 140, 12], [22, 20, 100], [23, 80, 101], [24, 140, 62], [25, 60, 76]] as [number, number, number][]) this.shrine(g, x, y, GLASS);
    this.corridor([[36, 46], [50, 56]], GLASS); this.corridor([[84, 56], [90, 40]], GLASS); this.corridor([[30, 56], [12, 62]], GLASS); this.corridor([[138, 40], [140, 12]], GLASS);
    this.corridor([[56, 84], [20, 100]], GLASS); this.corridor([[70, 92], [80, 101]], GLASS); this.corridor([[124, 88], [140, 62]], GLASS); this.corridor([[56, 84], [60, 76]], GLASS);
    // a hidden place (not on any map): Vael's forge, in the oldest ruins
    this.placeNear('vael_forge', 112, 14);
  }

  // ======================================================================== Umbra (levels 100–150)
  private umbra() {
    this.base(.33, .7, VOID, CRATER, FUNGAL, 1300);
    // Last Light: the only lamp left on this world
    for (let y = 38; y <= 72; y++) for (let x = 2; x <= 36; x++) this.setT(x, y, CRATER);
    this.building(4, 42, 34, 68, [[34, 54], [34, 55], [34, 56], [19, 68], [20, 68], [21, 68], [22, 68], [23, 68], [19, 42], [20, 42]]);
    for (const [t, x, y] of [['refinery', 6, 45], ['fab', 6, 48], ['loom', 6, 51], ['galley', 6, 54], ['hydro', 6, 57],
      ['locker', 11, 44], ['locker', 13, 44], ['market', 18, 44], ['brin', 24, 44], ['kol_u', 31, 49], ['med', 31, 64], ['sol', 16, 52], ['board', 22, 52]] as [ObjType, number, number][]) this.addObj(t, x, y);
    this.addPad('lastlight', 19, 60);
    this.carve(19, 38, 3.5, CRATER); this.addGate('stargate', 19, 37);
    this.placeNear('derelict', 36, 60).tier = 'nightmare';
    // the Voidling Hollows (east of Last Light)
    this.corridor([[34, 55], [44, 48], [56, 40]]); this.carve(58, 40, 8, FUNGAL);
    this.cluster('aetherium', 58, 40, 7, 6); this.cluster('voidbloom', 62, 48, 4, 4); this.spawn('voidling', 58, 41, 7, 7);
    // the Gloomwood (south)
    this.corridor([[20, 64], [30, 80], [46, 86]]); this.carve(56, 86, 8, FUNGAL);
    this.cluster('voidbloom', 57, 86, 5, 6); this.cluster('relic', 50, 90, 3, 4); this.spawn('nightstalker', 57, 87, 6, 6);
    // the Eclipse Citadel, in ruins
    this.corridor([[64, 48], [80, 62]]); this.carve(80, 62, 8); this.ruin(73, 55, 87, 69);
    this.cluster('umbrite', 80, 62, 4, 4); this.spawn('eclipse_knight', 80, 62, 5, 5);
    // the Umbrite Deeps (north-east)
    this.corridor([[58, 34], [78, 26], [96, 28]]); this.carve(98, 28, 8, CRATER);
    this.cluster('umbrite', 98, 28, 7, 6); this.cluster('aetherium', 95, 31, 3, 5); this.spawn('nightstalker', 98, 29, 3, 6); this.spawn('eclipse_knight', 99, 27, 3, 6);
    // the Abyss: titans walk among plasma lakes (far east), with a small camp on the road
    this.corridor([[104, 30], [124, 40], [134, 54]]); this.carve(134, 58, 9); this.pools(134, 58, 9, PLASMA, .14, 53);
    for (let y = 43; y <= 48; y++) for (let x = 117; x <= 123; x++) this.map[y * W + x] = DECK;
    this.addPad('abyss', 120, 46);
    this.cluster('umbrite', 134, 58, 5, 6); this.spawn('abyss_titan', 134, 58, 5, 7);
    // the Empress's eclipse throne (south-east)
    this.corridor([[80, 62], [90, 84], [108, 80]]); this.corridor([[134, 66], [116, 78]]);
    this.carve(114, 82, 8, CRATER); this.pools(114, 82, 8, PLASMA, .12, 61); this.lair('empress', 114, 82);
    // the Relic Field (north)
    this.corridor([[19, 34], [30, 24], [42, 18]]); this.carve(42, 18, 6, CRATER);
    this.cluster('relic', 42, 18, 5, 5); this.cluster('voidbloom', 46, 20, 2, 4); this.spawn('voidling', 42, 18, 3, 5);
    this.cluster('aetherium', 70, 90, 2, 3); this.cluster('relic', 90, 46, 2, 3);
    // hidden places (not on any map)
    this.placeNear('void_tear', 84, 50); this.placeNear('light_altar', 63, 93);
  }

  /** Note anything already inside a circle we are about to build on. */
  private clear(x: number, y: number, r: number, what: string) {
    for (const o of this.objs) if (cheb(o.x, o.y, x, y) <= r) this.clashes.push(`${what} at ${x},${y} overlaps ${o.type} at ${o.x},${o.y}`);
    for (const s of this.spawns) if (cheb(s.x, s.y, x, y) <= r) this.clashes.push(`${what} at ${x},${y} overlaps ${s.kind} spawn at ${s.x},${s.y}`);
  }
  /** An agility course: platforms in a row going east, joined by obstacles over gaps. Only the first and last platforms touch the ground. */
  private course(id: string, x0: number, y0: number, kinds: ObjType[], floor: number, gapT = VOID) {
    const n = kinds.length, x1 = x0 + n * 5;
    for (const o of this.objs) if (o.x >= x0 - 5 && o.x <= x1 + 5 && o.y >= y0 - 4 && o.y <= y0 + 5) this.clashes.push(`course ${id} overlaps ${o.type} at ${o.x},${o.y}`);
    for (const sp of this.spawns) if (sp.x >= x0 - 5 && sp.x <= x1 + 5 && sp.y >= y0 - 4 && sp.y <= y0 + 5) this.clashes.push(`course ${id} overlaps ${sp.kind} spawn at ${sp.x},${sp.y}`);
    for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 2; x <= x1 + 2; x++) this.setT(x, y, Math.abs(y - y0) === 2 ? gapT : Math.abs(y - y0) === 3 ? floor : VOID);
    for (let y = y0 + 3; y <= y0 + 4; y++) for (let x = x0 - 4; x <= x1 + 4; x++) this.setT(x, y, floor); // the walk back
    for (let y = y0 - 1; y <= y0 + 1; y++) { for (let x = x0 - 4; x <= x0 - 2; x++) this.setT(x, y, floor); for (let x = x1 + 2; x <= x1 + 4; x++) this.setT(x, y, floor); }
    for (let x = x0 - 4; x <= x0 - 2; x++) for (let y = y0 - 1; y <= y0 + 4; y++) this.setT(x, y, floor);
    for (let x = x1 + 2; x <= x1 + 4; x++) for (let y = y0 - 1; y <= y0 + 4; y++) this.setT(x, y, floor);
    const list: WorldObj[] = [];
    for (let i = 0; i <= n; i++) for (let y = y0 - 1; y <= y0 + 1; y++) for (let x = x0 + i * 5 - 1; x <= x0 + i * 5 + 1; x++) this.setT(x, y, floor);
    for (let i = 0; i < n; i++) {
      const px = x0 + i * 5, solid = kinds[i] === 'ag_wall' || kinds[i] === 'ag_pipe';
      for (let y = y0 - 1; y <= y0 + 1; y++) for (let x = px + 2; x <= px + 3; x++) { this.setT(x, y, solid ? WALL : gapT); if (solid) this.ruinWall[y * W + x] = 1; }
      this.addObj(kinds[i], px + 2, y0);
      const o = this.objs[this.objs.length - 1]; o.course = id; o.idx = i; o.from = [px + 1, y0]; o.to = [px + 4, y0];
      // the obstacle's own tile must not count as a wall for drawing or sight lines
      this.map[y0 * W + px + 2] = gapT; this.ruinWall[y0 * W + px + 2] = 0;
      list.push(o);
    }
    this.courses[id] = list;
  }
  /** A glyph shrine on a small clearing, ringed by pressure plates. */
  private shrine(glyph: number, x: number, y: number, floor = GROUND) {
    this.clear(x, y, 6, 'shrine ' + glyph);
    this.carve(x, y, 6.2, floor);
    this.addObj('shrine', x, y); const o = this.objs[this.objs.length - 1]; o.glyph = glyph; o.plates = [];
    const n = 6;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + glyph, px = Math.round(x + Math.cos(a) * 4.4), py = Math.round(y + Math.sin(a) * 4.4);
      o.plates.push([px, py]); this.plateAt[py * W + px] = o.id;
    }
  }
  /** A boss's lair: step inside and the fight happens in its own arena. */
  private lair(boss: EnemyKind, x: number, y: number) { this.addObj('lair', x, y); this.objs[this.objs.length - 1].boss = boss; }
  /** Put an object on the nearest free tile to (x, y). */
  private placeNear(type: ObjType, x: number, y: number) {
    for (let r = 0; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (this.passable(x + dx, y + dy) && this.openAround(x + dx, y + dy) >= 7) { this.addObj(type, x + dx, y + dy); return this.objs[this.objs.length - 1]; }
    }
    this.carve(x, y, 2); this.addObj(type, x, y); return this.objs[this.objs.length - 1];
  }
  /** Old broken walls: a rectangle with gaps, always open in the middle of each side. */
  private ruin(x0: number, y0: number, x1: number, y1: number) {
    const mx = (x0 + x1) >> 1, my = (y0 + y1) >> 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
      if (Math.abs(x - mx) <= 1 || Math.abs(y - my) <= 1) continue;
      if (hash(x * 5 + 3, y * 9 + 1) < .38 || !this.groundAt(x, y)) continue;
      this.map[y * W + x] = WALL; this.ruinWall[y * W + x] = 1;
    }
  }
  /** Scatter scenery. Solid pieces stand alone, never next to each other, a wall, a node, a spawn or a doorway, so they can never cut a path. */
  private decorate(salt: number) {
    const near = new Uint8Array(W * H); // 1: within 2 tiles of an object, 2: within 3
    for (const o of this.objs) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = o.x + dx, y = o.y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x, r = Math.max(Math.abs(dx), Math.abs(dy)); near[i] = Math.max(near[i], r <= 2 ? 2 : 1);
    }
    const spawnNear = (x: number, y: number) => this.spawns.some(s => cheb(s.x, s.y, x, y) <= 1);
    const within = (x: number, y: number, r: number, f: (t: number, i: number) => boolean) => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && f(this.map[yy * W + xx], yy * W + xx)) return true; }
      return false;
    };
    for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
      const i = y * W + x, t = this.map[i];
      if (!this.groundAt(x, y) || t === DECK || near[i] === 2 || this.plateAt[i] >= 0) continue;
      const h = hash(x * 31 + salt, y * 17 + salt * 3);
      let flat: DecorKind | '' = '', solid: DecorKind | '' = '';
      if (t === GROUND || t === CRATER) {
        if (within(x, y, 3, tt => tt === LAVA)) { solid = h < .045 ? 'basalt' : ''; flat = h > .955 ? 'vent' : ''; }
        else { solid = h < .018 ? 'boulder' : h < .021 ? 'beacon' : ''; flat = h > .95 ? 'pebbles' : h > .94 ? 'debris' : h > .935 ? 'bones' : ''; }
      } else if (t === FUNGAL) { solid = h < .035 ? 'bigshroom' : ''; flat = h > .92 ? 'shrooms' : ''; }
      else if (t === ICE) { solid = h < .035 ? 'spire' : ''; flat = h > .94 ? 'drift' : ''; }
      else if (t === MOSS) {
        if (within(x, y, 1, tt => tt === WATER)) flat = h > .88 ? 'reeds' : '';
        else { solid = h < .05 ? 'tree' : ''; flat = h > .93 ? 'fern' : h > .9 ? 'bloom' : ''; }
      } else if (t === GLASS) { solid = h < .03 ? 'shard' : ''; flat = h > .95 ? 'prism' : h > .93 ? 'pebbles' : ''; }
      if (solid) {
        const ok = !near[i] && !spawnNear(x, y)
          && !within(x, y, 1, tt => !(tt === GROUND || tt === CRATER || tt === FUNGAL || tt === ICE || tt === MOSS || tt === GLASS))
          && !within(x, y, 2, (tt, j) => tt === WALL || tt === DECK || this.block[j] === 1 || this.plateAt[j] >= 0);
        if (ok) { this.decor[i] = DK(solid); this.block[i] = 1; continue; }
        flat = t === MOSS ? 'fern' : t === FUNGAL ? 'shrooms' : t === ICE ? 'drift' : t === GLASS ? 'prism' : 'pebbles';
      }
      if (flat) this.decor[i] = DK(flat);
    }
  }
  /** The nearest free tile to (x,y), for pilots whose saved spot is now blocked. */
  nearestOpen(x: number, y: number): [number, number] | null {
    for (let r = 1; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (this.passable(x + dx, y + dy)) return [x + dx, y + dy];
    }
    return null;
  }
  private addGate(type: ObjType, x: number, y: number) { this.addObj(type, x, y); this.gate = this.objs[this.objs.length - 1]; }
  private addPad(id: PadId, x: number, y: number) { this.addObj('pad', x, y); this.pads.push({ id, obj: this.objs[this.objs.length - 1] }); }
  private addObj(type: ObjType, x: number, y: number) { const id = this.objs.length; this.objAt[y * W + x] = id; this.objs.push({ id, type, x, y }); }
  /** The tile itself can be walked on, ignoring scenery. */
  private groundAt(x: number, y: number) { const t = this.tile(x, y); return t === GROUND || t === DECK || t === CRATER || t === FUNGAL || t === ICE || t === MOSS || t === GLASS; }
  walkable(x: number, y: number) { return this.groundAt(x, y) && !this.block[y * W + x]; }
  /** Courses join platforms with obstacles: these are the extra edges for reachability checks. */
  obstacles() { return Object.values(this.courses).flat(); }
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
  /** A free tile next to an object, for arrivals. */
  spotNear(o: WorldObj): [number, number] {
    for (let r = 1; r <= 3; r++) for (const [dx, dy] of DIRS) { const x = o.x + dx * r, y = o.y + dy * r; if (this.passable(x, y)) return [x, y]; }
    return [o.x, o.y + 1];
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
    while (heap.length && n++ < 20000) {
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
