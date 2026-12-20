// The authoritative game simulation. Everything that matters happens here, one tick every 600 ms.
// Browsers only send intentions ("walk there", "mine that"); the server decides what actually happens.
import { WebSocket } from 'ws';
import {
  CHARMS, TANKS, hasTank, tankOk, gradedId, BOUNTY_SHOP, CROPS, WORLD_BOSS, plotCount, CRAFT, ENEMY, EQUIP_SLOTS, GEMS, PETS, isNote, unnote, SKILLS, INV_SIZE, ITEMS, MAX_SOCKETS, MAX_UPGRADE, gemOf, isOffWeapon, mergeCost, parseItem, socketCost, upgradeCost, variantId, OBJ, SHOPS, SKILL_NAME, STATION_SKILL, START, burnChance, cleanLook, combatLevel, combatStats, enemyXpMul, isItem, levelOf, maxLevel, moveSpeed, rollRare,
  type EnemyKind, type EquipSlot, type ItemId, type Job, type ObjType, type PlayerSave, type QuestState, type SkillId, type Station, type UiKind,
} from '../shared/data.ts';
import { DUNGEONS, dungeonOf, type DungeonTier, H, TICK_MS, ARENA_CENTER, COURSES, DIRS, PAD_NAMES, SHRINE_LVL, W, WORLDS, WORLD_ORDER, World, cheb, isArena, los, type MapId, type PadId, type WorldId, type WorldObj } from '../shared/world.ts';
import { QUESTS, dayKey, jobText, lastDoneFor, makeJobs, questFor, stepNeed, stepText, weekKey, type Step } from '../shared/quests.ts';
import { ADDRESS, GLYPH_NAMES, GLYPH_WORLD, sameAddress } from '../shared/glyphs.ts';
import type { C2S, EventView, EnemyView, GroundView, PlayerView, S2C, Splat, TeleView, TradeView } from '../shared/protocol.ts';
import { accountName, allSaves, mail, meta, store, takeMail, touchMeta, updateOffline, type Listing } from './store.ts';
import { ACHIEVEMENTS, COLLECTABLE, totalLevel } from '../shared/extras.ts';
import { COMMON_JOBS, HEIR_CAP, HEIR_GROWTH, JOBS, JOB_PICK_LEVEL, JOB_SWITCH_COST, SCROLLS, SECRETS, abilitiesOf, familyOf, jobBonus, jobLevel, type AbilityId, type JobId } from '../shared/jobs.ts';

interface Enemy { markUntil?: number; markPct?: number; mhp?: number; owner?: number; until?: number; id: number; kind: EnemyKind; x: number; y: number; hx: number; hy: number; hp: number; cd: number; dead: boolean; resp: number; target: number | null; face: number; swing: boolean; dmg: Map<number, number>; teleAt: number; pat: number }
interface Ground { id: number; x: number; y: number; item: ItemId; q: number; exp: number; owner: number | null; publicAt: number }
interface Tele { id: number; tiles: Set<number>; from: number; at: number; dmg: [number, number] }
type Action =
  | { type: 'obj'; obj: WorldObj; started: boolean; alt: boolean }
  | { type: 'fight'; e: Enemy }
  | { type: 'take'; g: Ground }
  | { type: 'craft'; station: Station; idx: number; left: number; obj: WorldObj; next: number };
interface Trade { a: Player; b: Player; offer: Map<number, { slots: number[]; credits: number }>; ok: Set<number>; stage: 1 | 2 }
interface Puzzle { shrine: WorldObj; seq: number[]; idx: number; goAt: number; until: number }
export interface Arena { boss: EnemyKind; origin: Game; exit: [number, number]; won: number }

const TRADE_RANGE = 6;    // tiles
const MAX_FRIENDS = 50;
const PAD_FARE = 15;
const DIAL_TICKS = 11;    // seven chevrons, then the wormhole opens for a couple of seconds
/** Changes on every deploy, so browsers can tell when to reload. */
export const VERSION = process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) || Date.now().toString(36);

export class Player {
  path: [number, number][] = [];
  action: Action | null = null;
  cd = 0; face = 1; anim: SkillId | null = null; animAt = -1; swing = false; shotAt = -1; cleave: [number, number] | null = null; offSwing = false;
  ui: UiKind | null = null; uiQuest: string | null = null; uiNpc: ObjType | null = null; uiGate: WorldObj | null = null; dirty = true; lastChat = 0;
  tradeReq: { to: number; at: number } | null = null; trade: Trade | null = null;
  x: number; y: number;
  game!: Game;
  moveAcc = 0;
  // job abilities: when each is ready again, and what is active until when (ticks)
  cds: Partial<Record<AbilityId, number>> = {}; tauntUntil = 0; aegisUntil = 0; phaseUntil = 0; hasteUntil = 0; shatterUntil = 0; armoryUntil = 0; stabiliseAt = 0;
  hop: { obj: WorldObj; at: number } | null = null;
  course: { id: string; next: number } | null = null;
  puzzle: Puzzle | null = null;
  dial: { at: number; to: WorldId; gate: WorldObj } | null = null;
  auto = false; autoKind: { node?: ObjType; enemy?: EnemyKind } | null = null; autoLoot: number[] = [];
  confirm: { id: number; run: () => void } | null = null;
  groupInvite: { from: string; at: number } | null = null;
  achReady = false; ev: (EventView & { home: [number, number] }) | null = null; evAct = false; mini: number | null = null; active = 0;
  constructor(public id: number, public name: string, public save: PlayerSave, public ws: WebSocket) {
    [this.x, this.y] = save.pos;
  }
  lvl(s: SkillId) { return levelOf(this.save.xp[s] || 0, s); }
  get maxHp() { return this.lvl('hull'); }
  get speed() { return moveSpeed(this.lvl('agility'), this.save.agility); }
  stats() { return combatStats(this.save.xp, this.save.eq, this.lvl('agility'), this.save.agility, jobBonus(this.save, this.game?.home)); }
}

/** What a single world's Game needs from the rest of the universe. */
export interface Hub {
  all(): Iterable<Player>;
  broadcastAll(m: S2C): void;
  sendOnline(): void;
  transfer(p: Player, to: WorldId): void;
  startArena(leader: Player, boss: EnemyKind, from: Game, exit: [number, number]): void;
  leaveArena(p: Player, knockedOut: boolean): void;
  groupMates(p: Player): Player[];
  isLeader(p: Player): boolean;
  groupOp(p: Player, op: string, name: string): void;
  byName(name: string): Player | undefined;
  bountyKinds(p: Player): EnemyKind[];
  sendMarket(): void;
  wbossView(): Extract<S2C, { t: 'wboss' }>['b'];
}
const MARKET_TAX = .02, MARKET_MAX = 10, MARKET_DAYS = 7;
/** Gem types that drop: Insight gems (xp) are only ever found by luck while mining. */
const GEM_DROP = ['luck', 'fury', 'focus', 'guard'];
const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
let nextPlayer = 1; // ids are unique across all worlds
let nextConfirm = 1;
let nextDynEnemy = 100000;
/** Chance of a random event every 30 s of active play: about one an hour, more with Fortune gems. */
const EVENT_CHANCE = 1 / 120;

export class Game {
  world: World;
  hub: Hub;
  players = new Map<number, Player>();
  enemies: Enemy[];
  depleted = new Map<number, number>(); // object id -> respawn tick
  ground: Ground[] = [];
  splats: Splat[] = [];
  teles: Tele[] = [];
  tk = 0;
  private nextGround = 1; private nextTele = 1;

  constructor(public mapId: MapId = 'kessra', hub?: Hub, public arena: Arena | null = null) {
    this.world = new World(mapId);
    this.dtier = isArena(mapId) ? dungeonOf(mapId.slice(6)) : null;
    // on its own (as in some tests) a Game is its own little universe
    this.hub = hub ?? {
      all: () => this.players.values(), broadcastAll: m => this.broadcast(m), sendOnline: () => this.broadcast({ t: 'online', names: [...this.players.values()].map(p => p.name) }),
      transfer: () => {}, startArena: () => {}, leaveArena: () => {}, groupMates: () => [], isLeader: () => true, groupOp: () => {},
      byName: n => [...this.players.values()].find(p => p.name.toLowerCase() === n.toLowerCase()), bountyKinds: () => [...new Set(this.world.spawns.map(s => s.kind))],
      sendMarket: () => { for (const p of this.players.values()) if (p.ui === 'market') this.marketView(p); }, wbossView: () => null,
    };
    this.enemies = this.world.spawns.map(s => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, hx: s.x, hy: s.y, hp: ENEMY[s.kind].hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), teleAt: 0, pat: 0 }));
  }
  /** The real world this game belongs to: itself, or for an arena the world outside. */
  get home(): WorldId { return this.arena ? this.arena.origin.home : this.mapId as WorldId; }

  // ---------- connections ----------
  join(ws: WebSocket, name: string, save: PlayerSave, token = '') {
    save.world = this.home;
    if (!this.world.walkable(save.pos[0], save.pos[1])) save.pos = this.world.nearestOpen(save.pos[0], save.pos[1]) ?? this.respawnPoint();
    save.hp = Math.max(1, Math.min(levelOf(save.xp.hull, 'hull'), save.hp | 0));
    const p = new Player(nextPlayer++, name, save, ws);
    p.game = this; this.players.set(p.id, p);
    this.ensureJobs(p);
    this.send(p, { t: 'welcome', id: p.id, name, save: p.save, token, version: VERSION, map: this.mapId, sig: this.world.sig() });
    this.hub.broadcastAll({ t: 'msg', text: `${name} has landed on ${WORLDS[this.home].name}.`, c: 'g' });
    this.hub.sendOnline();
    for (const t of takeMail(name)) this.msg(p, t, 'y');
    // a limited job that went back to the pool while you were away
    const jj = save.job as JobId | null;
    if (jj && JOBS[jj].rarity !== 'common' && !(meta.jobs[jj] ?? []).includes(name)) { save.job = JOBS[jj].base ?? null; this.msg(p, `You were away too long: your place as ${JOBS[jj].name} went back to the pool.`, 'w'); }
    save.seen = Date.now();
    this.send(p, { t: 'wboss', b: this.hub.wbossView() });
    return p;
  }
  /** Where pilots appear after being knocked out, or if their saved spot is no longer walkable. */
  respawnPoint(): [number, number] {
    if (this.mapId === 'kessra') return [...START];
    const pad = this.world.pads[0]; return pad ? this.world.spotNear(pad.obj) : [...START];
  }
  /** Take a pilot out of this game quietly, to send them somewhere else. */
  release(p: Player) {
    this.cancelTrade(p, `${p.name} has gone.`);
    this.players.delete(p.id);
    p.puzzle = null; p.dial = null; p.hop = null; p.course = null; p.confirm = null;
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
  }
  /** Receive a pilot from elsewhere, at (x, y). */
  receive(p: Player, at: [number, number], note: string) {
    p.game = this; p.save.world = this.home; p.path = []; p.action = null; p.anim = null; p.ui = null; p.uiQuest = null; p.cd = 0; p.moveAcc = 0;
    p.cds = {}; p.tauntUntil = p.aegisUntil = p.phaseUntil = p.hasteUntil = p.shatterUntil = p.armoryUntil = 0;
    [p.x, p.y] = this.world.passable(at[0], at[1]) ? at : this.world.nearestOpen(at[0], at[1]) ?? this.respawnPoint();
    this.players.set(p.id, p);
    this.send(p, { t: 'world', id: this.mapId, save: p.save, sig: this.world.sig() }); this.send(p, { t: 'cds', cds: {}, tk: this.tk });
    if (note) this.msg(p, note, 'y');
    if (this.dtier && this.openDoors.length) this.send(p, { t: 'doors', open: this.openDoors });
  }
  // ---------- the Derelict: a group dungeon ----------
  dtier: DungeonTier | null = null; private droom = 1; private dscaled = false; private openDoors: number[] = [];
  private dungeonTick() {
    if (!this.dtier || !this.players.size) return;
    if (!this.dscaled) {
      // tougher for bigger groups: +30% health per extra pilot
      this.dscaled = true; const mult = .7 + .3 * this.players.size;
      for (const e of this.enemies) { e.mhp = Math.round(ENEMY[e.kind].hp * mult); e.hp = e.mhp; }
      this.broadcast({ t: 'msg', text: `${DUNGEONS[this.dtier].name}: clear each room to open the next door. The Overseer waits at the end.`, c: 'y' });
    }
    if (this.droom > 5) return;
    const inRoom = this.enemies.filter(e => this.world.spawns.find(s => s.id === e.id)?.room === this.droom);
    if (inRoom.length && inRoom.every(e => e.dead) && this.droom <= 4) {
      const door = this.world.doors[this.droom] ?? [];
      for (const i of door) { this.world.block[i] = 0; this.world.decor[i] = 0; }
      this.openDoors.push(...door); this.broadcast({ t: 'doors', open: this.openDoors });
      this.broadcast({ t: 'msg', text: this.droom === 4 ? 'The last door grinds open. The Overseer\'s core chamber lies ahead!' : `Room ${this.droom} clear. A door slides open.`, c: 'g' });
      this.droom++;
    }
  }
  private dungeonLoot(crew: Set<Player>) {
    const t = this.dtier!, tierN = t === 'normal' ? 1 : t === 'hard' ? 2 : 3;
    const unique = t === 'normal' ? 'overseer_core' : t === 'hard' ? 'overseer_visor' : 'omega_core';
    const mat = t === 'normal' ? 'titan_ingot' : t === 'hard' ? 'viridium_ingot' : 'aetherium_ingot';
    for (const p of crew) {
      const cr = [4000, 12000, 30000][tierN - 1] + Math.floor(Math.random() * 2000 * tierN); p.save.credits += cr;
      const types = GEM_DROP, gem = `gem_${types[Math.floor(Math.random() * types.length)]}_${Math.min(5, tierN + 1 + (Math.random() < .25 ? 1 : 0))}`; this.giveOrBank(p, gem);
      const n = 6 + Math.floor(Math.random() * 8); this.giveStack(p, mat, n);
      p.save.stats[`dungeon_${t}`] = (p.save.stats[`dungeon_${t}`] || 0) + 1; p.dirty = true;
      this.msg(p, `Derelict cleared! Your loot: ${cr.toLocaleString()} credits, a ${ITEMS[gem].name.toLowerCase()} and ${n} × ${ITEMS[mat].name.toLowerCase()}.`, 'y');
      if (Math.random() < (1 + p.stats().luck / 100) / 10) { this.giveOrBank(p, unique); this.send(p, { t: 'rare', item: unique }); this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} pulled ${ITEMS[unique].name} from the Derelict!`, c: 'r' }); }
      this.rollPet(p, 'pet_overseer', 60);
    }
  }
  /** Derelict hatches: confirm, then the leader takes the group in. */
  private derelict(p: Player, o: WorldObj) {
    const t = o.tier ?? 'normal', D = DUNGEONS[t];
    if (!this.hub.isLeader(p)) return this.msg(p, 'Only your group leader can open the hatch.', 'w');
    const mates = this.hub.groupMates(p).filter(q => q.game === this);
    this.ask(p, `Enter ${D.name}?`, `A dead ship full of its old security machines, and the ${ENEMY[D.boss].name} at the end (recommended ${D.rec}, best with a group of 3 to 5). Clear each of the four rooms to open the next door. Everyone who makes it to the end gets their own loot.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ' Going in alone is very hard.'}`,
      'Enter', 'Not yet', () => this.hub.startArena(p, D.boss, this, this.world.spotNear(o)));
  }
  leave(p: Player) {
    if (!this.players.has(p.id)) return;
    this.cancelTrade(p, `${p.name} left the game.`);
    this.persist(p);
    this.players.delete(p.id);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    this.hub.broadcastAll({ t: 'msg', text: `${p.name} has left.` });
  }
  persist(p: Player) {
    p.save.seen = Date.now();
    if (this.arena) { p.save.world = this.home; p.save.pos = [...this.arena.exit]; }
    else p.save.pos = [p.x, p.y];
    store(p.name, p.save);
  }
  persistAll() { for (const p of this.players.values()) this.persist(p); }

  send(p: Player, m: S2C) { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(m)); }
  broadcast(m: S2C) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  msg(p: Player, text: string, c?: 'g' | 'w' | 'y' | 'r') { this.send(p, { t: 'msg', text, c }); }
  private byName(name: string) { const n = name.toLowerCase(); for (const p of this.hub.all()) if (p.name.toLowerCase() === n) return p; return undefined; }
  private ask(p: Player, title: string, text: string, yes: string, no: string, run: () => void) {
    const id = nextConfirm++; p.confirm = { id, run };
    this.send(p, { t: 'confirm', id, title, text, yes, no });
  }

  // ---------- input ----------
  handle(p: Player, m: C2S) {
    switch (m.t) {
      case 'walk': if (int(m.x, 0, 999) && int(m.y, 0, 999)) { p.autoKind = null; p.evAct = false; this.walk(p, m.x, m.y); } break;
      case 'obj': if (int(m.id, 0, this.world.objs.length - 1)) this.useObj(p, this.world.objs[m.id], !!m.alt); break;
      case 'travel': if (p.ui === 'pads' && typeof m.to === 'string') this.travel(p, m.to as PadId); break;
      case 'dial': if (p.ui === 'gate' && Array.isArray(m.glyphs) && m.glyphs.length === 7 && m.glyphs.every(g => int(g, 0, 25))) this.dial(p, m.glyphs); break;
      case 'attack': { const e = this.enemies.find(e => e.id === m.id && !e.dead && (!e.owner || e.owner === p.id)); if (e) { p.autoKind = { enemy: e.kind }; this.attack(p, e); } break; }
      case 'take': { const g = this.ground.find(g => g.id === m.id); if (g) this.take(p, g); break; }
      case 'item': if (int(m.slot, 0, INV_SIZE - 1)) this.itemOp(p, m.slot, m.op); break;
      case 'unequip': if (EQUIP_SLOTS.includes(m.slot) && p.ui !== 'trade') this.unequip(p, m.slot); break;
      case 'withdraw': if (p.ui === 'bank' && isItem(m.item) && int(m.n, 1, 1e9)) this.withdraw(p, m.item, m.n, !!m.noted); break;
      case 'loadout': if (int(m.k, 0, 3) && p.ui !== 'trade') this.loadout(p, m.op, m.k); break;
      case 'hiscores': this.send(p, { t: 'hiscores', rows: hiscores() }); break;
      case 'market': if (p.ui === 'market') this.marketOp(p, m); break;
      case 'job': this.jobOp(p, m.op, m.id); break;
      case 'tank': if (p.ui === 'tanks') this.buyTank(p, m.id); break;
      case 'ability': if (typeof m.id === 'string') this.ability(p, m.id as AbilityId); break;
      case 'bounty': if (p.ui === 'bounty') this.bountyOp(p, m.op, m.id); break;
      case 'hydro': if (p.ui === 'hydro' && int(m.plot, 0, 5)) this.hydroOp(p, m.op, m.plot, m.slot); break;
      case 'pet': if (p.save.pet) { if (this.free(p) < 0) return this.cargoFull(p); this.addItem(p, p.save.pet, 1, false); p.save.pet = null; p.dirty = true; } break;
      case 'depositAll': if (p.ui === 'bank') { let any = false; p.save.inv.forEach((id, i) => { if (id) { const b = unnote(id); p.save.bank[b] = (p.save.bank[b] || 0) + this.qty(p, i); any = true; } }); p.save.inv.fill(null); p.save.invQ.fill(0); p.dirty = true; if (any) this.questEvent(p, { k: 'bank' }); } break;
      case 'sellCargo': if (p.ui === 'shop') this.sellCargo(p); break;
      case 'buy': if (p.ui === 'shop' && isItem(m.item)) this.buy(p, m.item); break;
      case 'craft': if (m.station in CRAFT && p.ui === m.station && int(m.idx, 0, CRAFT[m.station].length - 1) && int(m.n, 1, 28)) this.startCraft(p, m.station, m.idx, m.n); break;
      case 'quest': if (p.ui === 'quest' && typeof m.q === 'string' && QUESTS[m.q]) this.questOp(p, m.q, m.op); break;
      case 'confirm': { const c = p.confirm; p.confirm = null; if (c && c.id === m.id && m.yes) c.run(); break; }
      case 'style': if (m.v === 'attack' || m.v === 'strength' || m.v === 'defence') { p.save.style = m.v; p.dirty = true; } break;
      case 'auto': p.auto = !!m.on; if (!p.auto) p.autoLoot = []; this.send(p, { t: 'auto', on: p.auto }); this.msg(p, p.auto ? 'Auto mode on: you will keep gathering or fighting the same thing, and pick up your loot, until your cargo is full.' : 'Auto mode off.'); break;
      case 'look': if (m.look && typeof m.look === 'object') { p.save.look = cleanLook({ ...m.look, made: true }); p.dirty = true; } break;
      case 'chat': {
        // local testing only: "/event bunny" etc. when the server runs with DEV_EVENTS=1
        const dv = process.env.DEV_EVENTS === '1' && typeof m.text === 'string' ? /^\/event (bunny|meteor|rift|drone)$/.exec(m.text) : null;
        if (dv) { p.ev = null; this.startEvent(p, dv[1] as 'bunny'); break; }
        if (process.env.DEV_EVENTS === '1' && m.text === '/wboss') { const e = (this.hub as unknown as { spawnWorldBoss?: (w: WorldId) => Enemy | null }).spawnWorldBoss?.(this.home); if (e) { e.x = p.x + 4; e.y = p.y; e.hx = e.x; e.hy = e.y; } break; }
        this.chat(p, m.text); break;
      }
      case 'pm': this.pm(p, m.to, m.text); break;
      case 'friend': this.friend(p, m.op, m.name); break;
      case 'group': if (typeof m.name === 'string') this.hub.groupOp(p, m.op, m.name); break;
      case 'inspect': if (typeof m.name === 'string') this.inspect(p, m.name); break;
      case 'trade': this.tradeMsg(p, m); break;
      case 'forge': if (p.ui === 'fab' && int(m.slot, 0, INV_SIZE - 1)) this.forge(p, m.op, m.slot, m.gem, m.idx); break;
      case 'event': if (p.ev) { this.stop(p); p.evAct = true; } break;
      case 'minigame': if (p.mini !== null && Number.isFinite(m.score)) this.miniDone(p, m.score); break;
      case 'close': this.setUi(p, null); break;
    }
    if (m.t !== 'chat' && m.t !== 'pm') p.active = this.tk;
  }

  setUi(p: Player, kind: UiKind | null, q: string | null = null, npc: ObjType | null = null) {
    if (p.ui === kind && p.uiQuest === q && p.uiNpc === npc && kind !== 'quest') return;
    if (p.ui === 'trade' && kind !== 'trade') this.cancelTrade(p, `${p.name} declined the trade.`);
    p.ui = kind; p.uiQuest = q; p.uiNpc = npc;
    this.send(p, { t: 'ui', kind, q: q ?? undefined, npc: npc ?? undefined });
  }
  private stop(p: Player) { this.setUi(p, null); p.action = null; p.anim = null; }

  private walk(p: Player, x: number, y: number) {
    this.stop(p);
    if (p.hop) return;
    if (!this.world.passable(x, y)) {
      let best: [number, number] | null = null;
      for (let r = 1; r <= 3 && !best; r++) for (let dy = -r; dy <= r && !best; dy++) for (let dx = -r; dx <= r && !best; dx++) if (this.world.passable(x + dx, y + dy)) best = [x + dx, y + dy];
      if (!best) return this.msg(p, "You can't walk out into the void.");
      [x, y] = best;
    }
    const path = this.world.findPath(p.x, p.y, (a, b) => a === x && b === y, x, y);
    if (!path) return this.msg(p, "You can't reach that.");
    p.path = path;
  }
  private pathAdj(p: Player, x: number, y: number) {
    if (cheb(p.x, p.y, x, y) === 1) { p.path = []; return true; }
    const path = this.world.findPath(p.x, p.y, (a, b) => cheb(a, b, x, y) === 1, x, y);
    if (!path) { this.msg(p, "You can't reach that."); p.action = null; return false; }
    p.path = path; return true;
  }
  private useObj(p: Player, o: WorldObj, alt = false) {
    if (p.hop) return;
    this.stop(p); p.action = { type: 'obj', obj: o, started: false, alt };
    const d = OBJ[o.type]; if (d.skill && d.loot) p.autoKind = { node: o.type };
    // agility obstacles are only used from the start side
    if (o.from) { if (p.x === o.from[0] && p.y === o.from[1]) { p.path = []; return; } const path = this.world.findPath(p.x, p.y, (a, b) => a === o.from![0] && b === o.from![1], o.from[0], o.from[1]); if (!path) { this.msg(p, 'You need to start from the other side.'); p.action = null; return; } p.path = path; return; }
    this.pathAdj(p, o.x, o.y);
  }
  private attack(p: Player, e: Enemy) { if (p.hop) return; this.stop(p); p.action = { type: 'fight', e }; this.pathReach(p, e); }
  private inReach(p: Player, x: number, y: number, e: Enemy) {
    const r = p.stats().range, d = cheb(x, y, e.x, e.y);
    return r === 1 ? d === 1 : d >= 1 && d <= r && los(this.world, x, y, e.x, e.y);
  }
  private pathReach(p: Player, e: Enemy) {
    if (this.inReach(p, p.x, p.y, e)) { p.path = []; return true; }
    const path = this.world.findPath(p.x, p.y, (a, b) => this.inReach(p, a, b, e), e.x, e.y);
    if (!path) { this.msg(p, "You can't reach that."); p.action = null; return false; }
    p.path = path; return true;
  }
  private take(p: Player, g: Ground) {
    this.stop(p); p.action = { type: 'take', g };
    const path = this.world.findPath(p.x, p.y, (a, b) => a === g.x && b === g.y, g.x, g.y);
    if (path) p.path = path; else { this.msg(p, "You can't reach that."); p.action = null; }
  }

  // ---------- inventory ----------
  free(p: Player) { return p.save.inv.indexOf(null); }
  private freeCount(p: Player) { return p.save.inv.filter(x => x === null).length; }
  /** How many items a cargo slot holds: notes stack, everything else is one per slot. */
  qty(p: Player, i: number) { const id = p.save.inv[i]; return !id ? 0 : isNote(id) ? Math.max(1, p.save.invQ[i] || 1) : 1; }
  count(p: Player, id: ItemId) { let n = 0; p.save.inv.forEach((x, i) => { if (x === id) n += this.qty(p, i); }); return n; }
  /** Put items in the cargo hold. `log` is false for items that only changed hands (trades, the locker). */
  addItem(p: Player, id: ItemId, q = 1, log = true) {
    if (id === 'credits') { p.save.credits += q; p.dirty = true; return true; }
    if (log) this.logGet(p, id, q);
    if (isNote(id)) {
      let i = p.save.inv.indexOf(id);
      if (i < 0) { i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; p.save.invQ[i] = 0; }
      p.save.invQ[i] = (p.save.invQ[i] || 0) + q; p.dirty = true; return true;
    }
    for (let k = 0; k < q; k++) { const i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; p.save.invQ[i] = 0; }
    p.dirty = true; return true;
  }
  /** Give an item, or put it in the locker if the cargo hold is full. */
  giveOrBank(p: Player, id: ItemId, q = 1) {
    this.logGet(p, id, q);
    if (isNote(id)) { if (!this.addItem(p, id, q, false)) { p.save.bank[unnote(id)] = (p.save.bank[unnote(id)] || 0) + q; p.dirty = true; } return; }
    for (let k = 0; k < q; k++) {
      if (this.addItem(p, id, 1, false)) continue;
      p.save.bank[id] = (p.save.bank[id] || 0) + 1; p.dirty = true;
      if (k === 0) this.msg(p, `Your cargo is full, so the ${ITEMS[id].name.toLowerCase()} went to your locker.`);
    }
  }
  private removeItem(p: Player, id: ItemId, q = 1) {
    for (let i = 0; i < INV_SIZE && q > 0; i++) {
      if (p.save.inv[i] !== id) continue;
      const take = Math.min(q, this.qty(p, i)); q -= take;
      if (isNote(id) && p.save.invQ[i] > take) p.save.invQ[i] -= take; else { p.save.inv[i] = null; p.save.invQ[i] = 0; }
    }
    p.dirty = true;
  }
  /** Collection log: the first time (and how many times) you get something notable. */
  private logGet(p: Player, id: ItemId, q: number) {
    const b = unnote(id); if (!COLLECTABLE.has(b)) return;
    const first = !p.save.clog[b]; p.save.clog[b] = (p.save.clog[b] || 0) + q; p.dirty = true;
    if (first) this.msg(p, `New collection log entry: ${ITEMS[b].name}.`, 'r');
  }
  /** Job scrolls: very rare, from bosses, world bosses and the harder Derelict. They can be traded and sold. */
  private rollScroll(p: Player, kind: EnemyKind) {
    const E = ENEMY[kind], luck = 1 + p.stats().luck / 100;
    const epic = ['scroll_bulwark', 'scroll_lifeweaver', 'scroll_artificer', 'scroll_pathfinder', 'scroll_deadeye'], legend = ['scroll_voidwalker', 'scroll_lightwarden'];
    let pool: string[] | null = null;
    if (E.world) { if (Math.random() < luck / 250) pool = legend; }
    else if (kind === 'empress') { if (Math.random() < luck / 60) pool = legend; else if (Math.random() < luck / 30) pool = epic; }
    else if (kind === 'overseer_omega') { if (Math.random() < luck / 150) pool = legend; else if (Math.random() < luck / 60) pool = epic; }
    else if (Math.random() < luck / (kind === 'overseer' || kind === 'overseer_mk2' ? 90 : 120)) pool = epic;
    if (!pool) return;
    const id = pool[Math.floor(Math.random() * pool.length)]; this.giveOrBank(p, id); this.send(p, { t: 'rare', item: id });
    this.hub.broadcastAll({ t: 'msg', text: `★★ ${p.name} found a ${ITEMS[id].name}!`, c: 'r' });
  }
  /** Very rare pets. */
  rollPet(p: Player, pet: string, oneIn: number) {
    if (Math.random() >= (1 + p.stats().luck / 100) / oneIn) return;
    const owned = p.save.pet === pet || p.save.inv.includes(pet) || (p.save.bank[pet] ?? 0) > 0;
    this.giveOrBank(p, pet);
    this.msg(p, owned ? `You have a funny feeling you are being followed... another ${PETS[pet].name} joins you!` : `You have a funny feeling you are being followed... ${PETS[pet].name} wants to come with you! (Summon it from your cargo.)`, 'r');
    this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found a pet: ${PETS[pet].name}!`, c: 'r' });
  }
  /** Gear loadouts: save your gear to a slot, or put a saved set on (from cargo, and from the locker when you are at one). */
  private loadout(p: Player, op: string, k: number) {
    const L = p.save.loadouts;
    if (op === 'save') { L[k] = { name: L[k]?.name ?? `Set ${k + 1}`, eq: { ...p.save.eq } }; p.dirty = true; return this.msg(p, `Saved your gear to loadout ${k + 1}.`, 'g'); }
    if (op === 'clear') { L[k] = null; p.dirty = true; return; }
    const set = L[k]; if (!set) return this.msg(p, 'That loadout is empty. Save your current gear to it first.');
    const atBank = p.ui === 'bank', eq = p.save.eq, missing: string[] = [];
    const stash = (id: ItemId | null) => { if (!id) return true; if (atBank) { p.save.bank[id] = (p.save.bank[id] || 0) + 1; return true; } return this.addItem(p, id, 1, false); };
    // a two-handed weapon in the set means the offhand comes off first
    const wantW = set.eq.weapon;
    if (wantW && ITEMS[wantW]?.twoHand && eq.off && !set.eq.off) { if (stash(eq.off)) eq.off = null; }
    for (const slot of EQUIP_SLOTS) {
      const want = set.eq[slot]; if (!want || eq[slot] === want) continue;
      const it = ITEMS[want]; if (it.req && p.lvl(it.req[0]) < it.req[1]) { missing.push(`${it.name} (needs ${SKILL_NAME[it.req[0]]} ${it.req[1]})`); continue; }
      const i = p.save.inv.indexOf(want);
      if (i >= 0) { p.save.inv[i] = null; const old = eq[slot]; eq[slot] = want; if (old) { p.save.inv[i] = old; } continue; }
      if (atBank && (p.save.bank[want] ?? 0) > 0) { p.save.bank[want]--; if (!p.save.bank[want]) delete p.save.bank[want]; const old = eq[slot]; eq[slot] = want; stash(old); continue; }
      missing.push(it.name);
    }
    p.dirty = true;
    this.msg(p, missing.length ? `You put on loadout ${k + 1}, but couldn't find: ${missing.join(', ')}.${atBank ? '' : ' (At a locker, loadouts also take gear from storage.)'}` : `You put on loadout ${k + 1}.`, missing.length ? 'w' : 'g');
    this.questEvent(p, { k: 'equip' });
  }
  /** Achievements are checked every few seconds. */
  private achTick(p: Player) {
    // the first check after logging in catches up on everything already done, quietly, in one message
    const first = !p.achReady; p.achReady = true; let n = 0, cr = 0;
    for (const [k, S] of Object.entries(SECRETS)) if (!p.save.stats[`wh_${k}`] && S.trigger(p.save, q => p.lvl(q)) && (meta.jobs[S.job]?.length ?? 0) < JOBS[S.job].cap) { p.save.stats[`wh_${k}`] = 1; p.dirty = true; this.msg(p, S.whisper, 'r'); this.send(p, { t: 'rare', item: 'whisper' }); }
    for (const a of ACHIEVEMENTS) {
      if (p.save.ach.includes(a.id)) continue;
      const [have, need] = a.prog(p.save); if (have < need) continue;
      p.save.ach.push(a.id); p.save.credits += a.credits; p.dirty = true;
      if (first) { n++; cr += a.credits; continue; }
      this.msg(p, `Achievement unlocked: ${a.name}!${a.credits ? ` (+${a.credits.toLocaleString()} credits)` : ''}`, 'r');
      this.send(p, { t: 'rare', item: 'ach' });
      this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} earned the achievement "${a.name}".`, c: 'y' });
    }
    if (n) { this.msg(p, `You earned ${n} achievement${n === 1 ? '' : 's'} for things you had already done (+${cr.toLocaleString()} credits). See your log (L).`, 'r'); this.send(p, { t: 'rare', item: 'ach' }); }
  }
  private dropGround(x: number, y: number, item: ItemId, q: number, owner: number | null, life = 200) {
    const g = { id: this.nextGround++, x, y, item, q, exp: this.tk + life, owner, publicAt: owner === null ? 0 : this.tk + 60 };
    this.ground.push(g); return g;
  }

  private itemOp(p: Player, slot: number, op: string) {
    const id = p.save.inv[slot]; if (!id) return;
    if (p.ui === 'trade') { if (op === 'offer') this.tradeOffer(p, slot); return; }
    const it = ITEMS[id];
    if (op === 'eat' && it.heal) {
      if (p.save.hp >= p.maxHp) return this.msg(p, 'Your health is already full.');
      const fh = Math.round(it.heal * (p.save.job === 'lifeweaver' ? 1.35 : p.save.job === 'medic' ? 1.2 : 1));
      p.save.inv[slot] = null; p.save.hp = Math.min(p.maxHp, p.save.hp + fh); p.cd = Math.max(p.cd, 2); p.dirty = true;
      this.msg(p, `You eat the ${it.name.toLowerCase()}. It restores ${fh} health.`, 'g');
      this.questEvent(p, { k: 'eat' });
    } else if (op === 'equip' && it.slot && it.tank && !tankOk(p.save, id)) {
      return this.msg(p, `Only pilots who have earned it may wear the ${it.name}. (${TANKS.find(t => t.id === it.tank)!.what})`, 'w');
    } else if (op === 'equip' && it.slot) {
      if (it.req && p.lvl(it.req[0]) < it.req[1] - (it.grade && p.save.job === 'heir' ? 10 : 0)) return this.msg(p, `You need ${SKILL_NAME[it.req[0]]} level ${it.req[1]} to equip that.`, 'w');
      const eq = p.save.eq, wep = eq.weapon ? ITEMS[eq.weapon] : null;
      // two-handed weapons and offhands can't be used together: the other one goes back into the cargo
      if (it.slot === 'weapon' && it.twoHand && eq.off) {
        const before = eq.weapon; p.save.inv[slot] = before; eq.weapon = id;
        if (!this.addItem(p, eq.off, 1, false)) { eq.weapon = before; p.save.inv[slot] = id; return this.msg(p, 'You need a free cargo slot to take your offhand off first.', 'w'); }
        eq.off = null; p.dirty = true; this.msg(p, `You equip the ${it.name.toLowerCase()} in both hands.`); this.questEvent(p, { k: 'equip' }); return;
      }
      if (it.slot === 'off' && wep?.twoHand) {
        const before = eq.off; p.save.inv[slot] = before; eq.off = id;
        if (!this.addItem(p, eq.weapon!, 1, false)) { eq.off = before; p.save.inv[slot] = id; return this.msg(p, 'You need a free cargo slot to put your two-handed weapon away first.', 'w'); }
        eq.weapon = null; p.dirty = true; this.msg(p, `You equip the ${it.name.toLowerCase()}.`); this.questEvent(p, { k: 'equip' }); return;
      }
      p.save.inv[slot] = eq[it.slot]; eq[it.slot] = id; p.dirty = true;
      this.msg(p, `You equip the ${it.name.toLowerCase()}.`);
      this.questEvent(p, { k: 'equip' });
    } else if (op === 'offhand' && it.slot === 'weapon' && isOffWeapon(id) && it.req) {
      // dual wield: a one-handed weapon in the offhand
      if (p.lvl(it.req[0]) < it.req[1]) return this.msg(p, `You need ${SKILL_NAME[it.req[0]]} level ${it.req[1]} to wield that.`, 'w');
      const eq = p.save.eq;
      if (eq.weapon && ITEMS[eq.weapon].twoHand) {
        if (this.freeCount(p) < 1 && eq.off) return this.msg(p, 'You need a free cargo slot to put your two-handed weapon away first.', 'w');
        p.save.inv[slot] = eq.off; eq.off = id;
        if (!this.addItem(p, eq.weapon, 1, false)) { p.save.inv[p.save.inv.indexOf(null)] = eq.weapon; }
        eq.weapon = null;
      } else { p.save.inv[slot] = eq.off; eq.off = id; }
      p.dirty = true;
      const main = eq.weapon ? ITEMS[eq.weapon] : null;
      this.msg(p, main && !!main.range === !!it.range ? `You take the ${it.name.toLowerCase()} in your off hand. Dual wielding!` : `You take the ${it.name.toLowerCase()} in your off hand. It will strike once your main hand holds a matching ${it.range ? 'gun' : 'melee weapon'}.`);
      this.questEvent(p, { k: 'equip' });
    } else if (op === 'read' && SCROLLS[id]) {
      this.readScroll(p, id);
    } else if (op === 'summon' && it.pet) {
      p.save.inv[slot] = p.save.pet; p.save.invQ[slot] = 0; p.save.pet = id; p.dirty = true;
      this.msg(p, `${it.name} follows you now.`, 'g');
    } else if (op === 'drop') {
      const q = this.qty(p, slot); p.save.inv[slot] = null; p.save.invQ[slot] = 0; p.dirty = true; this.dropGround(p.x, p.y, id, q, null);
    } else if (op === 'dropAll') {
      const n = this.count(p, id); this.removeItem(p, id, n);
      if (isNote(id)) this.dropGround(p.x, p.y, id, n, null);
      else for (let k = 0; k < n; k++) this.dropGround(p.x, p.y, id, 1, null);
    } else if (op === 'sellAll' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "They won't pay for that.");
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.credits += it.value * n;
      this.msg(p, `You sell ${n} × ${it.name.toLowerCase()} for ${(it.value * n).toLocaleString()} credits.`);
    } else if (op === 'deposit' && p.ui === 'bank') {
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.bank[unnote(id)] = (p.save.bank[unnote(id)] || 0) + n;
      this.questEvent(p, { k: 'bank' });
    } else if (op === 'sell' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "They won't pay for that.");
      this.removeItem(p, id, 1); p.save.credits += it.value; p.dirty = true;
      this.msg(p, `You sell ${isNote(id) ? `one ${ITEMS[unnote(id)].name.toLowerCase()}` : `the ${it.name.toLowerCase()}`} for ${it.value} credits.`);
    }
  }
  private unequip(p: Player, slot: EquipSlot) {
    const id = p.save.eq[slot]; if (!id) return;
    if (this.free(p) < 0) return this.msg(p, 'No room in your cargo.', 'w');
    p.save.eq[slot] = null; this.addItem(p, id, 1, false);
  }
  private sellCargo(p: Player) {
    let total = 0, n = 0, kept = 0;
    // rare finds are kept: selling them should be a choice, not an accident
    p.save.inv.forEach((id, i) => { if (id && ITEMS[id].rare) { kept++; return; } if (id && ITEMS[id].value) { const q = this.qty(p, i); total += ITEMS[id].value * q; n += q; p.save.inv[i] = null; p.save.invQ[i] = 0; } });
    if (!n) return this.msg(p, 'Nothing in your cargo that they will buy.');
    p.save.credits += total; p.dirty = true;
    this.msg(p, `You sell ${n} item${n === 1 ? '' : 's'} for ${total.toLocaleString()} credits.`, 'g');
    if (kept) this.msg(p, `You keep your rare find${kept === 1 ? '' : 's'}. Sell ${kept === 1 ? 'it' : 'them'} one at a time if you really mean to.`);
  }
  private withdraw(p: Player, id: ItemId, want: number, noted = false) {
    const have = p.save.bank[id] || 0; if (!have) return;
    let k = 0; const n = Math.min(want, have);
    if (noted && isItem(`n:${id}`)) { if (this.addItem(p, `n:${id}`, n, false)) k = n; }
    else while (k < n && this.free(p) >= 0) { this.addItem(p, id, 1, false); k++; }
    if (!k) this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.bank[id] = have - k; if (!p.save.bank[id]) delete p.save.bank[id]; p.dirty = true;
  }
  private buy(p: Player, id: ItemId) {
    const entry = SHOPS[p.uiQuest as ObjType]?.stock.find(s => s[0] === id); if (!entry) return;
    const price = entry[1];
    if (p.save.credits < price) return this.msg(p, "You can't afford that.", 'w');
    if (this.free(p) < 0) return this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.credits -= price; this.addItem(p, id);
    this.msg(p, `You buy a ${ITEMS[id].name.toLowerCase()} for ${price} credits.`);
  }
  private hasAll(p: Player, need: Record<ItemId, number>) { return Object.entries(need).every(([n, q]) => this.count(p, n) >= q); }
  private startCraft(p: Player, station: Station, idx: number, n: number) {
    const r = CRAFT[station][idx], skill = STATION_SKILL[station];
    if (p.lvl(skill) < r.lvl) return this.msg(p, `You need ${SKILL_NAME[skill]} level ${r.lvl} to make that.`, 'w');
    if (!this.hasAll(p, r.need)) return this.msg(p, `You don't have the materials for ${ITEMS[r.out].name.toLowerCase()}.`, 'w');
    const obj = this.world.objs.find(o => o.type === station && cheb(o.x, o.y, p.x, p.y) === 1);
    if (!obj) return;
    this.setUi(p, null);
    const a = { type: 'craft' as const, station, idx, left: n, obj, next: this.tk + 2 };
    p.action = a;
    this.craftOne(p, a); // the first one is made straight away
  }
  /** The Heir of the First Forge: gear they make can come out graded, and each good piece makes them stronger. */
  private heirGrade(p: Player, out: ItemId): ItemId {
    if (p.save.job !== 'heir' || !ITEMS[out].slot) return out;
    const r = Math.random() / (1 + jobLevel(p.save) / 200 + p.stats().luck / 100);
    const g = r < .015 ? 4 : r < .08 ? 3 : r < .25 ? 2 : r < .6 ? 1 : 0;
    if (!g) return out;
    const id = gradedId(out, g, p.name), h = p.save.heir; h.g[g] = (h.g[g] || 0) + 1;
    const grow = HEIR_GROWTH[g];
    if (grow) { const k = (['acc', 'pow', 'def'] as const)[Math.floor(Math.random() * 3)]; h[k] = Math.min(HEIR_CAP, h[k] + grow); this.msg(p, `The forge answers you: your ${k === 'acc' ? 'accuracy' : k === 'pow' ? 'power' : 'armour'} grows by ${grow} for good (${h[k]}/${HEIR_CAP}).`, 'r'); }
    this.jobXp(p, [0, 60, 150, 400, 1500][g]); p.dirty = true;
    if (g >= 3) this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name}, Heir of the First Forge, has forged ${g === 4 ? 'a Legendary' : 'an Epic'} item: ${ITEMS[id].name}!`, c: g === 4 ? 'r' : 'y' });
    if (g === 4 && h.g[4] === 3) this.msg(p, 'Three Legendary works. Your forged weapons will now answer your call: you have learned Armory.', 'r');
    return id;
  }
  private craftOne(p: Player, a: Extract<Action, { type: 'craft' }>) {
    const r = CRAFT[a.station][a.idx], skill = STATION_SKILL[a.station];
    if (hasTank(p.save, skill) && Math.random() < .1) this.msg(p, 'Your tank hums: you keep your materials this time.');
    else for (const [n, q] of Object.entries(r.need)) this.removeItem(p, n, q);
    const name = ITEMS[r.out].name.toLowerCase();
    if (a.station === 'galley' && Math.random() < burnChance(p.lvl(skill), r.lvl)) { this.addItem(p, 'burnt_food'); this.msg(p, `You burn the ${name}.`); }
    else {
      const out = this.heirGrade(p, r.out);
      this.addItem(p, out); this.gainXp(p, skill, r.xp);
      const an = /s$/.test(name) ? '' : /^[aeiou]/.test(name) ? 'an ' : 'a ';
      this.msg(p, `You ${a.station === 'galley' ? 'cook' : a.station === 'refinery' ? 'refine' : 'make'} ${an}${name}.`);
      this.questEvent(p, { k: 'make', item: r.out });
      this.jobEvent(p, 'make', r.out);
    }
    a.left--;
    p.anim = skill; p.animAt = a.obj.id; p.face = Math.sign(a.obj.x - p.x) || p.face;
  }

  // ---------- quests ----------
  private *active(p: Player): Generator<[string, QuestState, Step]> {
    for (const [id, st] of Object.entries(p.save.quests)) { const d = QUESTS[id]; if (!st.done && d && d.steps[st.step]) yield [id, st, d.steps[st.step]]; }
  }
  /** Something happened that a quest step might be waiting for. */
  questEvent(p: Player, ev: { k: 'gather' | 'make'; item: ItemId } | { k: 'kill' | 'boss'; enemy: EnemyKind } | { k: 'lap'; course: string } | { k: 'equip' | 'eat' | 'bank' }) {
    for (const [id, st, s] of [...this.active(p)]) {
      const hit = s.k === ev.k && (
        ev.k === 'gather' || ev.k === 'make' ? (s as { item: ItemId }).item === ev.item
          : ev.k === 'kill' || ev.k === 'boss' ? (s as { enemy: EnemyKind }).enemy === ev.enemy
            : ev.k === 'lap' ? (s as { course: string }).course === ev.course : true);
      if (!hit) continue;
      st.n++; p.dirty = true;
      const need = stepNeed(s);
      if (st.n >= need) this.advance(p, id);
      else this.msg(p, `${QUESTS[id].name}: ${stepText(s, p.save)} (${st.n}/${need})`, 'g');
    }
  }
  private advance(p: Player, id: string) {
    const d = QUESTS[id], st = p.save.quests[id];
    st.step++; st.n = 0; p.dirty = true;
    if (st.step >= d.steps.length) return this.completeQuest(p, id);
    this.msg(p, `${d.name}: next, ${lcFirst(stepText(d.steps[st.step], p.save))}.`, 'g');
    this.autoSteps(p, id);
  }
  /** Steps that may already be done when you reach them, like knowing enough glyphs. */
  private autoSteps(p: Player, id: string) {
    const d = QUESTS[id], st = p.save.quests[id]; if (!st || st.done) return;
    const s = d.steps[st.step]; if (!s) return;
    if (s.k === 'glyph' && p.save.glyphs.length >= s.n) this.advance(p, id);
    else if (s.k === 'glyphs' && GLYPH_WORLD[s.world].every(g => p.save.glyphs.includes(g))) this.advance(p, id);
  }
  private completeQuest(p: Player, id: string) {
    const d = QUESTS[id], st = p.save.quests[id];
    st.done = true; p.save.credits += d.reward.credits;
    for (const [s, x] of d.reward.xp) this.gainXp(p, s, x);
    for (const it of d.reward.items) this.giveOrBank(p, it);
    this.msg(p, `Quest complete: ${d.name}! You receive ${d.reward.credits.toLocaleString()} credits${d.reward.items.length ? ' and ' + d.reward.items.map(i => ITEMS[i].name.toLowerCase()).join(', ') : ''}.`, 'y');
    this.hub.broadcastAll({ t: 'msg', text: `${p.name} has completed ${d.name}!`, c: 'y' });
    const u = d.unlock;
    if (u?.address) for (const w of u.address) if (!p.save.addresses.includes(w)) p.save.addresses.push(w);
    if (u?.raise && !p.save.raised.includes(u.raise)) p.save.raised.push(u.raise);
    if (u?.gate && !p.save.gates.includes(u.gate)) {
      p.save.gates.push(u.gate);
      this.msg(p, `The way to ${WORLDS[u.gate].name} is open. Dial its address at the stargate.`, 'y');
      this.hub.broadcastAll({ t: 'msg', text: `${p.name} has opened the way to ${WORLDS[u.gate].name}!`, c: 'y' });
    }
    p.dirty = true;
  }
  private startQuest(p: Player, id: string) {
    const d = QUESTS[id];
    p.save.quests[id] = { step: 0, n: 0 }; p.dirty = true;
    this.msg(p, `Quest started: ${d.name}. ${stepText(d.steps[0], p.save)}.`, 'g');
    if (d.unlock?.agility && !p.save.agility) {
      p.save.agility = true;
      this.msg(p, 'Ilun touches your shoulder, and a faint light settles around you. You can now train Agility.', 'y');
    }
    this.autoSteps(p, id);
  }
  /** Talk to someone: a step that needs them comes first, then a quest they offer, then their shop. */
  private talk(p: Player, npc: ObjType) {
    for (const [id, , s] of this.active(p)) if ((s.k === 'talk' || s.k === 'give') && s.npc === npc) return this.setUi(p, 'quest', id, npc);
    const offer = questFor(npc, p.save);
    if (offer) return this.setUi(p, 'quest', offer, npc);
    if (SHOPS[npc]) return this.setUi(p, 'shop', npc);
    const last = lastDoneFor(npc, p.save);
    if (last) return this.setUi(p, 'quest', last, npc);
    const busy = [...this.active(p)].find(([id]) => QUESTS[id].giver === npc);
    if (busy) return this.setUi(p, 'quest', busy[0], npc);
    this.msg(p, `${OBJ[npc].name} has nothing for you right now.`);
  }
  private questOp(p: Player, id: string, op: string) {
    const d = QUESTS[id], st = p.save.quests[id];
    if (op === 'accept') {
      if (st || questFor(p.uiNpc!, p.save) !== id) return;
      this.startQuest(p, id); this.setUi(p, null); return;
    }
    if (op === 'continue' && st && !st.done) {
      const s = d.steps[st.step];
      if ((s.k !== 'talk' && s.k !== 'give') || s.npc !== p.uiNpc) return;
      if (s.k === 'give') {
        if (!this.hasAll(p, s.items)) return this.msg(p, "You don't have everything yet.", 'w');
        for (const [n, c] of Object.entries(s.items)) this.removeItem(p, n, c);
      }
      this.advance(p, id);
      this.setUi(p, 'quest', id, p.uiNpc); // redraw: next step, or the thank-you
    }
  }
  private checkVisits(p: Player) {
    for (const [id, , s] of [...this.active(p)]) if (s.k === 'visit' && s.world === this.mapId && cheb(p.x, p.y, s.x, s.y) <= s.r) this.advance(p, id);
  }
  // ---------- daily and weekly jobs ----------
  ensureJobs(p: Player) {
    const j = p.save.jobs, d = dayKey(), w = weekKey();
    if (j.day !== d) { j.day = d; j.daily = makeJobs(p.save, p.name, d, false); p.dirty = true; }
    if (j.week !== w) { j.week = w; j.weekly = makeJobs(p.save, p.name, w, true); p.dirty = true; }
  }
  jobEvent(p: Player, kind: Job['kind'], target: string) {
    this.ensureJobs(p);
    for (const job of [...p.save.jobs.daily, ...p.save.jobs.weekly]) {
      if (job.done || job.kind !== kind || job.target !== target) continue;
      job.have++; p.dirty = true;
      if (job.have < job.n) { if (job.have % 5 === 0) this.msg(p, `Job: ${jobText(job)} (${job.have}/${job.n})`); continue; }
      job.done = true; p.save.credits += job.credits;
      const skill: SkillId = job.kind === 'kill' || job.kind === 'boss' ? (p.stats().ranged ? 'ranged' : p.save.style) : job.skill;
      this.gainXp(p, skill, job.xp);
      this.msg(p, `Job done: ${jobText(job)}! You earn ${job.credits.toLocaleString()} credits and ${job.xp.toLocaleString()} bonus ${SKILL_NAME[skill]} xp.`, 'y');
    }
  }

  // ---------- stargates ----------
  /** Is this gate standing on its pedestal for this pilot? Arrival gates always are; the two buried ones are raised by the story. */
  gateRaised(p: Player, o: WorldObj) {
    if (o.type === 'supergate') return p.save.raised.includes('vesper');
    return this.mapId !== 'kessra' || p.save.raised.includes('kessra');
  }
  private useGate(p: Player, o: WorldObj) {
    if (this.gateRaised(p, o)) { p.uiGate = o; return this.setUi(p, 'gate', o.type); }
    const boss: EnemyKind = o.type === 'supergate' ? 'colossus' : 'guardian';
    const ready = [...this.active(p)].some(([, , s]) => s.k === 'boss' && s.enemy === boss);
    if (!ready) return this.msg(p, o.type === 'supergate' ? 'The Super Stargate lies buried in rubble on its pedestal. Lyss and Elder Sareth will know when it can be raised.' : 'The ring lies half-buried in rubble on its pedestal. Ilun and Commander Vale will know when it can be raised.');
    if (!this.hub.isLeader(p)) return this.msg(p, 'Only your group leader can start a boss fight.', 'w');
    const mates = this.hub.groupMates(p).filter(q => q.game === this);
    this.ask(p, o.type === 'supergate' ? 'Raise the Super Stargate?' : 'Lift the ring?',
      `Lifting the ${o.type === 'supergate' ? 'Super Stargate' : 'ring'} out of the rubble will wake ${ENEMY[boss].name} and start a boss fight in its own arena.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ''} Bring food.`,
      'Lift it', 'Not yet', () => this.hub.startArena(p, boss, this, this.world.spotNear(o)));
  }
  private dial(p: Player, glyphs: number[]) {
    const gate = p.uiGate; if (!gate || cheb(p.x, p.y, gate.x, gate.y) > 3 || p.dial) return;
    if (!glyphs.every(g => p.save.glyphs.includes(g))) return this.msg(p, "You don't know all of those glyphs yet.", 'w');
    const to = WORLD_ORDER.find(w => w !== this.mapId && sameAddress(ADDRESS[w], glyphs));
    this.setUi(p, null);
    const fail = (why: string) => { this.broadcast({ t: 'dial', obj: gate.id, glyphs, ok: false }); this.msg(p, why, 'w'); };
    if (!to) return fail('The ring spins and the chevrons lock, but nothing answers. There is no gate at that address.');
    if (to !== 'kessra' && !p.save.gates.includes(to)) return fail(`The gate locks onto ${WORLDS[to].name}, but the other side is dormant. The story has not opened that route for you yet.`);
    if (to === 'zenith' && gate.type !== 'supergate' && this.mapId !== 'umbra') return fail('This gate is not strong enough to reach Zenith. Only the Super Stargate can.');
    if (to === 'umbra' && this.mapId !== 'zenith') return fail('Umbra is too far for this gate. Only a gate on Zenith can reach it.');
    if (!p.save.addresses.includes(to)) { p.save.addresses.push(to); p.dirty = true; }
    this.broadcast({ t: 'dial', obj: gate.id, glyphs, ok: true });
    this.msg(p, `Chevrons locking... the address of ${WORLDS[to].name}.`, 'y');
    p.dial = { at: this.tk + DIAL_TICKS, to, gate }; p.path = []; p.action = null;
  }

  // ---------- transit pads ----------
  private openPads(p: Player, o: WorldObj) {
    const pad = this.world.pads.find(x => x.obj === o); if (!pad) return;
    if (!p.save.pads.includes(pad.id)) { p.save.pads.push(pad.id); p.dirty = true; this.msg(p, `Transit pad linked: ${PAD_NAMES[pad.id]}. You can now travel here from any other pad.`, 'g'); }
    this.setUi(p, 'pads', pad.id);
  }
  private travel(p: Player, to: PadId) {
    const pad = this.world.pads.find(x => x.id === to);
    if (!pad || !p.save.pads.includes(to) || p.uiQuest === to) return;
    if (p.save.credits < PAD_FARE) return this.msg(p, `The pad needs ${PAD_FARE} credits of power.`, 'w');
    const spot = DIRS.map(([dx, dy]) => [pad.obj.x + dx, pad.obj.y + dy]).find(([x, y]) => this.world.passable(x, y));
    if (!spot) return;
    p.save.credits -= PAD_FARE; p.dirty = true;
    this.stop(p); p.path = []; [p.x, p.y] = spot as [number, number];
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    this.msg(p, `You arrive at ${PAD_NAMES[to]}.`, 'g');
  }

  // ---------- agility: obstacles and glyph shrines ----------
  private obstacle(p: Player, o: WorldObj) {
    const c = COURSES[o.course!];
    if (!p.save.agility) return this.msg(p, 'You have no idea how to get across that. Perhaps the Veyl could teach you.', 'w');
    if (p.lvl('agility') < c.lvl) return this.msg(p, `You need Agility level ${c.lvl} for the ${c.name}.`, 'w');
    if (p.x !== o.from![0] || p.y !== o.from![1]) return;
    p.hop = { obj: o, at: this.tk + 2 }; p.path = []; p.anim = 'agility'; p.animAt = o.id; p.face = 1;
  }
  private land(p: Player) {
    const o = p.hop!.obj, c = COURSES[o.course!], L = p.lvl('agility'); p.hop = null; p.anim = null; p.action = null;
    const fail = Math.max(0, .12 - (L - c.lvl) * .012);
    if (Math.random() < fail) {
      const dmg = Math.max(1, Math.round(c.lvl / 12 + 1)); p.save.hp = Math.max(1, p.save.hp - dmg); p.dirty = true;
      this.splats.push({ on: 'p', id: p.id, d: dmg });
      p.course = null; this.msg(p, `You slip and fall, and climb back up bruised. (-${dmg} health)`, 'w');
      return;
    }
    [p.x, p.y] = o.to!;
    this.gainXp(p, 'agility', c.xp);
    const list = this.world.courses[o.course!];
    if (o.idx === 0) p.course = { id: o.course!, next: 1 };
    else { const pc = p.course; if (pc && pc.id === o.course && pc.next === o.idx) pc.next++; else p.course = null; }
    if (p.course && p.course.next === list.length) {
      p.course = null; this.gainXp(p, 'agility', c.lap);
      this.msg(p, `Lap complete! The ${c.name} bonus: ${c.lap} Agility xp.`, 'y');
      this.rollPet(p, 'pet_glider', 250);
      this.questEvent(p, { k: 'lap', course: o.course! });
      this.jobEvent(p, 'lap', o.course!);
    }
    // keep running the course: click the next obstacle for them
    const next = list[o.idx! + 1];
    if (next && p.auto) this.useObj(p, next);
  }
  private shrine(p: Player, o: WorldObj) {
    const g = o.glyph!, need = SHRINE_LVL[g];
    if (!p.save.agility) return this.msg(p, 'The shrine is covered in strange marks. The Veyl might be able to explain it.', 'w');
    if (p.lvl('agility') < need) return this.msg(p, `The plates race faster than you can follow. You need Agility level ${need} for this shrine.`, 'w');
    if (p.puzzle) return;
    // the sequence: plates in a random order, never the same plate twice in a row
    const len = 4 + Math.floor(need / 25), seq: number[] = [];
    while (seq.length < len) { const k = Math.floor(Math.random() * o.plates!.length); if (k !== seq[seq.length - 1]) seq.push(k); }
    // time to run it: the distance at the shrine's level speed, plus a little slack
    let dist = 0, [lx, ly] = [p.x, p.y];
    for (const k of seq) { const [x, y] = o.plates![k]; dist += cheb(lx, ly, x, y); [lx, ly] = [x, y]; }
    const ticks = Math.ceil(dist * 1.3 / moveSpeed(need, true)) + 3 + Math.ceil(len / 2);
    const goAt = this.tk + len + 2;
    p.puzzle = { shrine: o, seq, idx: 0, goAt, until: goAt + ticks };
    this.sendPuzzle(p);
    this.msg(p, `The shrine wakes. Watch the plates light up, then step on them in the same order. You will have ${(ticks * .6).toFixed(1)} seconds.`, 'y');
  }
  private sendPuzzle(p: Player, end?: 'ok' | 'fail') {
    const z = p.puzzle!; this.send(p, { t: 'puzzle', shrine: z.shrine.id, seq: z.seq, idx: z.idx, goAt: z.goAt, until: z.until, tk: this.tk, end });
  }
  /** Called for every tile a pilot steps on. */
  private onStep(p: Player, x: number, y: number) {
    const z = p.puzzle; if (!z || this.tk < z.goAt) return;
    if (this.world.plateAt[y * W + x] !== z.shrine.id) return;
    const k = z.shrine.plates!.findIndex(([px, py]) => px === x && py === y);
    if (k === z.seq[z.idx]) { z.idx++; if (z.idx >= z.seq.length) return this.puzzleDone(p, true); this.sendPuzzle(p); }
    else if (k !== z.seq[z.idx - 1]) this.puzzleDone(p, false);
  }
  private puzzleDone(p: Player, ok: boolean) {
    const z = p.puzzle!; this.sendPuzzle(p, ok ? 'ok' : 'fail'); p.puzzle = null;
    if (!ok) return this.msg(p, 'Wrong plate, or too slow. The shrine goes dark. Study it again to retry.', 'w');
    const g = z.shrine.glyph!, need = SHRINE_LVL[g];
    if (p.save.glyphs.includes(g)) { this.gainXp(p, 'agility', need * 6); return this.msg(p, `The glyph ${GLYPH_NAMES[g]} glows again. You already know it.`, 'g'); }
    p.save.glyphs.push(g); p.dirty = true;
    this.gainXp(p, 'agility', 150 + need * 40);
    this.msg(p, `You learned the glyph ${GLYPH_NAMES[g]}!`, 'y');
    for (const [id] of [...this.active(p)]) this.autoSteps(p, id);
    const left = GLYPH_WORLD[this.home].filter(x => !p.save.glyphs.includes(x)).length;
    if (left) this.msg(p, `${left} glyph${left === 1 ? '' : 's'} of ${WORLDS[this.home].name} still to find.`);
    else this.msg(p, `You know every glyph on ${WORLDS[this.home].name}.`, 'y');
  }

  // ---------- space debris ----------
  private debris(p: Player, o: WorldObj) {
    if (p.save.debris.includes(o.debris!)) return this.msg(p, 'You already emptied this pod.');
    if (this.freeCount(p) < 3) return this.msg(p, 'You need three free cargo slots to search the pod.', 'w');
    p.save.debris.push(o.debris!); p.dirty = true;
    const tot = Object.keys(p.save.xp).reduce((a, s) => a + p.lvl(s as SkillId), 0), avg = tot / Object.keys(p.save.xp).length;
    const pool: ItemId[] = avg < 15 ? ['ferrite_ingot', 'cobalt_ingot', 'medgel', 'circuit', 'glowcap_stew', 'aurium_ingot']
      : avg < 35 ? ['cobalt_ingot', 'iridium_ingot', 'xenite_core', 'circuit', 'medgel', 'spore_pie', 'mesh_liner']
        : avg < 60 ? ['titan_ingot', 'emberite_ingot', 'reactor_cell', 'frostberry_tart', 'mesh_liner', 'cryonite_core']
          : ['cryonite_core', 'reactor_cell', 'viridium_ingot', 'glowfruit_salad', 'lumen_thread', 'solarite_core'];
    const got: string[] = [];
    for (let k = 0; k < 3; k++) { const it = pool[Math.floor(Math.random() * pool.length)], n = 1 + Math.floor(Math.random() * 3); this.giveOrBank(p, it, n); got.push(`${n} × ${ITEMS[it].name.toLowerCase()}`); }
    const cr = Math.round(80 + tot * 4); p.save.credits += cr;
    this.msg(p, `You pry the pod open: ${got.join(', ')} and ${cr} credits. (${p.save.debris.length}/5 pods found)`, 'y');
    if (Math.random() < .12) this.rareFind(p, avg < 30 ? 'void_opal' : 'sunstone', 'salvage');
    if (Math.random() < .4) { const g = this.gemFor(avg); this.giveOrBank(p, g); this.msg(p, `Tucked in the pod's lining: a ${ITEMS[g].name.toLowerCase()}!`, 'r'); }
  }

  // ---------- the market board: sell to other pilots, even while they are offline ----------
  marketView(p: Player) {
    const now = Date.now();
    this.send(p, { t: 'market', listings: meta.market.slice(-400).reverse(), tax: MARKET_TAX, now });
  }
  private marketOp(p: Player, m: Extract<C2S, { t: 'market' }>) {
    if (m.op === 'view') return this.marketView(p);
    if (m.op === 'list') {
      if (!int(m.slot, 0, INV_SIZE - 1) || !int(m.qty, 1, 1e9) || !int(m.price, 1, 2e9)) return;
      const id = p.save.inv[m.slot]; if (!id) return;
      const base = unnote(id), have = this.count(p, id), qty = Math.min(m.qty, have);
      if (ITEMS[base].pet) return this.msg(p, 'Pets are not for sale.');
      if (meta.market.filter(l => l.seller === p.name).length >= MARKET_MAX) return this.msg(p, `You can have ${MARKET_MAX} listings at once. Cancel one first.`, 'w');
      this.removeItem(p, id, qty);
      meta.market.push({ id: meta.nextId++, seller: p.name, item: base, qty, price: m.price, at: Date.now() }); touchMeta();
      this.msg(p, `You list ${qty.toLocaleString()} × ${ITEMS[base].name.toLowerCase()} at ${m.price.toLocaleString()} credits each.`, 'g');
      return this.hub.sendMarket();
    }
    const l = meta.market.find(x => x.id === m.id); if (!l) { this.msg(p, 'That listing is gone.'); return this.marketView(p); }
    if (m.op === 'cancel') {
      if (l.seller !== p.name) return;
      meta.market.splice(meta.market.indexOf(l), 1); touchMeta();
      this.giveStack(p, l.item, l.qty, false);
      this.msg(p, `You take back ${l.qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()}.`);
      return this.hub.sendMarket();
    }
    if (m.op === 'buy') {
      if (!int(m.qty, 1, 1e9)) return;
      if (l.seller === p.name) return this.msg(p, 'That is your own listing.');
      const qty = Math.min(m.qty, l.qty), cost = qty * l.price;
      if (p.save.credits < cost) return this.msg(p, `That costs ${cost.toLocaleString()} credits.`, 'w');
      p.save.credits -= cost; l.qty -= qty; if (l.qty <= 0) meta.market.splice(meta.market.indexOf(l), 1); touchMeta();
      this.giveStack(p, l.item, qty, false);
      const paid = Math.floor(cost * (1 - MARKET_TAX));
      this.msg(p, `You buy ${qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()} for ${cost.toLocaleString()} credits.`, 'g');
      const text = `Market: ${p.name} bought ${qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()} from you for ${paid.toLocaleString()} credits (after the ${MARKET_TAX * 100}% fee).`;
      const seller = this.hub.byName(l.seller);
      if (seller) { seller.save.credits += paid; seller.save.stats.sold = (seller.save.stats.sold || 0) + 1; seller.dirty = true; seller.game.msg(seller, text, 'g'); }
      else { updateOffline(l.seller, sv => { sv.credits += paid; sv.stats.sold = (sv.stats.sold || 0) + 1; }); mail(l.seller, text); }
      console.log(`Market: ${p.name} bought ${qty}x ${l.item} from ${l.seller} for ${cost}`);
      return this.hub.sendMarket();
    }
  }
  /** Items that may be a big stack: one goes in as an item, more go in as a note (or to the locker if there is no room). */
  giveStack(p: Player, item: ItemId, qty: number, log = true) {
    if (qty === 1 || !isItem(`n:${item}`)) { for (let k = 0; k < qty; k++) if (!this.addItem(p, item, 1, log)) { p.save.bank[item] = (p.save.bank[item] || 0) + (qty - k); p.dirty = true; this.msg(p, 'Your cargo is full, so the rest went to your locker.'); break; } return; }
    if (!this.addItem(p, `n:${item}`, qty, log)) { p.save.bank[item] = (p.save.bank[item] || 0) + qty; p.dirty = true; this.msg(p, 'Your cargo is full, so they went to your locker.'); }
  }

  // ---------- bounties ----------
  private bountyOp(p: Player, op: string, id?: string) {
    const sv = p.save, L = p.lvl('bounty');
    if (op === 'new') {
      if (sv.bounty) return this.msg(p, `Finish your bounty first: ${sv.bounty.left} ${ENEMY[sv.bounty.kind].name.toLowerCase()} left. (Or skip it for 30 points.)`);
      const cb = combatLevel(sv.xp);
      let kinds = this.hub.bountyKinds(p).filter(k => { const E = ENEMY[k]; return !E.boss && !E.world && k !== 'goldbot' && E.lvl <= cb + 5 && E.lvl <= L * 1.2 + 15 && E.lvl >= Math.min(cb * .35, 60); });
      if (!kinds.length) kinds = this.hub.bountyKinds(p).filter(k => !ENEMY[k].boss && k !== 'goldbot' && ENEMY[k].lvl <= cb + 5);
      // at Bounty 60, Kol sometimes asks for a boss you have beaten before
      const bosses = Object.keys(sv.kc).filter(k => ENEMY[k as EnemyKind]?.boss && !ENEMY[k as EnemyKind].world && !ENEMY[k as EnemyKind].story) as EnemyKind[];
      let kind: EnemyKind, total: number;
      if (L >= 60 && bosses.length && Math.random() < .15) { kind = bosses[Math.floor(Math.random() * bosses.length)]; total = 3 + Math.floor(Math.random() * 3); }
      else { if (!kinds.length) return this.msg(p, 'Kol has nothing for you yet.'); kind = kinds[Math.floor(Math.random() * kinds.length)]; total = 15 + Math.floor(Math.random() * 26) + Math.floor(L / 5); }
      sv.bounty = { kind, left: total, total }; p.dirty = true;
      this.msg(p, `Kol: "Bring down ${total} × ${ENEMY[kind].name.replace(/^The /, '')}. Come back when it's done."`, 'y');
      return this.send(p, { t: 'ui', kind: 'bounty' });
    }
    if (op === 'buy') {
      const it = BOUNTY_SHOP.find(x => x.id === id); if (!it) return;
      if (sv.bpts < it.cost) return this.msg(p, `That costs ${it.cost} bounty points. You have ${sv.bpts}.`, 'w');
      if (it.id === 'skip') { if (!sv.bounty) return this.msg(p, 'You have no bounty to skip.'); sv.bounty = null; }
      else if (it.id === 'gem') { const types = GEM_DROP; this.giveOrBank(p, `gem_${types[Math.floor(Math.random() * types.length)]}_3`); }
      else if (it.id === 'seeds') { const ok = CROPS.filter(c => c.lvl <= p.lvl('hydro') && c.crop !== 'moonpetal'); for (let k = 0; k < 5; k++) this.giveOrBank(p, ok[Math.floor(Math.random() * ok.length)].seed); }
      else if (it.item) this.giveOrBank(p, it.item, it.n ?? 1);
      sv.bpts -= it.cost; p.dirty = true;
      this.msg(p, `You spend ${it.cost} bounty points: ${it.name}.`, 'g');
      return this.send(p, { t: 'ui', kind: 'bounty' });
    }
  }
  private bountyKill(p: Player, kind: EnemyKind) {
    const b = p.save.bounty; if (!b || b.kind !== kind) return;
    b.left--; this.gainXp(p, 'bounty', Math.round(ENEMY[kind].hp * (ENEMY[kind].boss ? .6 : 1.2))); p.dirty = true;
    if (b.left > 0) { if (b.left % 10 === 0) this.msg(p, `Bounty: ${b.left} left.`); return; }
    p.save.bstreak++; const L = p.lvl('bounty'), bonus = p.save.bstreak % 10 === 0 ? 5 : 1;
    const pts = (10 + Math.floor(L / 10) * 2) * bonus + (hasTank(p.save, 'bounty') ? 3 : 0), cr = b.total * ENEMY[kind].lvl * 3;
    p.save.bpts += pts; p.save.credits += cr; p.save.bounty = null; p.save.stats.bounties = (p.save.stats.bounties || 0) + 1;
    this.msg(p, `Bounty complete! +${pts} bounty points${bonus > 1 ? ` (×5 for a ${p.save.bstreak}-bounty streak)` : ''} and ${cr.toLocaleString()} credits. Visit Kol for another.`, 'y');
  }

  // ---------- hydroponics ----------
  private hydroOp(p: Player, op: string, plot: number, slot?: number) {
    const L = p.lvl('hydro'), plots = p.save.plots;
    if (plot >= plotCount(L)) return this.msg(p, `That planter unlocks at Hydroponics ${plot === 4 ? 30 : 60}.`);
    if (op === 'plant') {
      if (plots[plot]) return this.msg(p, 'Something is already growing there.');
      if (!int(slot, 0, INV_SIZE - 1)) return;
      const id = p.save.inv[slot!]; const c = id ? CROPS.find(x => x.seed === unnote(id)) : null; if (!id || !c) return;
      if (L < c.lvl) return this.msg(p, `You need Hydroponics level ${c.lvl} to plant that.`, 'w');
      this.removeItem(p, id, 1); plots[plot] = { seed: c.seed, at: Date.now() }; p.dirty = true;
      this.gainXp(p, 'hydro', c.xpPlant);
      this.msg(p, `You plant the ${c.name.toLowerCase()} seed. It will be ready in ${c.mins >= 60 ? `${c.mins / 60} hour${c.mins > 60 ? 's' : ''}` : `${c.mins} minutes`}.`);
    } else if (op === 'harvest') {
      const pl = plots[plot]; if (!pl) return;
      const c = CROPS.find(x => x.seed === pl.seed)!;
      if (Date.now() < pl.at + c.mins * 60000) return this.msg(p, 'It is not ready yet.');
      const n = c.yield[0] + Math.floor(Math.random() * (c.yield[1] - c.yield[0] + 1)) + Math.floor(Math.max(0, L - c.lvl) / 15) + (hasTank(p.save, 'hydro') ? 1 : 0);
      plots[plot] = null; this.giveStack(p, c.crop, n); this.gainXp(p, 'hydro', c.xpEach * n);
      p.save.stats.harvests = (p.save.stats.harvests || 0) + n;
      this.msg(p, `You harvest ${n} × ${ITEMS[c.crop].name.toLowerCase()}.`, 'g');
      if (c.crop === 'starbloom' && Math.random() < 1 / 15 * (1 + p.stats().luck / 100)) { this.giveOrBank(p, 'seed_moonpetal'); this.msg(p, 'A moonpetal seed was hiding in the starbloom!', 'r'); }
    }
    this.send(p, { t: 'ui', kind: 'hydro' });
  }

  // ---------- world bosses ----------
  private bossSpots: [number, number][] | null = null;
  spawnWorldBoss(kind: EnemyKind, mins: number) {
    if (!this.bossSpots) {
      // open ground, away from camps, objects and enemy spawns
      this.bossSpots = [];
      for (let y = 8; y < H - 8; y += 3) for (let x = 8; x < W - 8; x += 3) {
        let ok = true;
        for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) if (!this.world.walkable(x + dx, y + dy)) ok = false;
        if (!ok || this.world.objs.some(o => cheb(o.x, o.y, x, y) <= 5) || this.world.objs.some(o => (o.type === 'locker' || o.type === 'pad') && cheb(o.x, o.y, x, y) < 22)) continue;
        this.bossSpots.push([x, y]);
      }
    }
    if (!this.bossSpots.length) return null;
    const [x, y] = this.bossSpots[Math.floor(Math.random() * this.bossSpots.length)];
    const e: Enemy = { until: this.tk + Math.round(mins * 60000 / TICK_MS), id: nextDynEnemy++, kind, x, y, hx: x, hy: y, hp: ENEMY[kind].hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), teleAt: 0, pat: 0 };
    this.enemies.push(e); return e;
  }
  /** Everyone who helped gets their own loot, by how much they did. */
  private worldBossLoot(e: Enemy, crew: Set<Player>) {
    const wb = WORLD_BOSS[this.home] ?? WORLD_BOSS.zenith!, E = ENEMY[e.kind];
    for (const p of crew) {
      const d = e.dmg.get(p.id) ?? 0; if (d < E.hp * .005) { if (crew.size) this.msg(p, 'You did not do enough damage to earn a share of the loot.'); continue; }
      const share = Math.min(1, Math.max(.3, d / E.hp * 4)), luck = 1 + p.stats().luck / 100;
      const cr = Math.round(wb.credits * share); p.save.credits += cr;
      const types = GEM_DROP, gem = `gem_${types[Math.floor(Math.random() * types.length)]}_${Math.min(5, wb.gem + (Math.random() < .3 ? 1 : 0))}`; this.giveOrBank(p, gem);
      const n = wb.mats[0] + Math.floor(Math.random() * (wb.mats[1] - wb.mats[0] + 1)); this.giveStack(p, wb.mat, n);
      p.dirty = true;
      this.msg(p, `Your share of the loot: ${cr.toLocaleString()} credits, a ${ITEMS[gem].name.toLowerCase()} and ${n} × ${ITEMS[wb.mat].name.toLowerCase()}.`, 'y');
      const cuff = ({ behemoth: 'titan_cuff', leviathan: 'tide_band', starwyrm: 'wyrm_bangle' } as Record<string, ItemId>)[e.kind];
      if (cuff && Math.random() < share / 30 * luck) { this.giveOrBank(p, cuff); this.send(p, { t: 'rare', item: cuff }); this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} received a ${ITEMS[cuff].name} from ${E.name}!`, c: 'r' }); }
      if (Math.random() < share / 20 * luck) {
        this.giveOrBank(p, wb.unique); this.send(p, { t: 'rare', item: wb.unique });
        this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} received ${ITEMS[wb.unique].name} from ${E.name}!`, c: 'r' });
      }
    }
  }

  // ---------- the forge: upgrades, sockets and gems (at the fabricator) ----------
  private forge(p: Player, op: string, slot: number, gemSlot?: number, idx?: number) {
    const id = p.save.inv[slot]; if (!id) return;
    const pay = (credits: number, need: Record<ItemId, number>) => {
      if (p.save.credits < credits) { this.msg(p, `That costs ${credits.toLocaleString()} credits.`, 'w'); return false; }
      if (!this.hasAll(p, need)) { this.msg(p, `You need ${Object.entries(need).map(([i, n]) => `${n} ${ITEMS[i].name.toLowerCase()}`).join(' and ')}.`, 'w'); return false; }
      p.save.credits -= credits; for (const [i, n] of Object.entries(need)) this.removeItem(p, i, n); return true;
    };
    const done = (text: string) => { p.dirty = true; this.send(p, { t: 'forged', text }); this.msg(p, text, 'g'); };
    if (op === 'merge') {
      const g = gemOf(id); if (!g) return; if (g.tier >= 5) return this.msg(p, 'Radiant gems are as good as gems get.');
      if (this.count(p, id) < 3) return this.msg(p, 'You need three of the same gem to merge.', 'w');
      if (p.save.credits < mergeCost(g.tier)) return this.msg(p, `Merging costs ${mergeCost(g.tier)} credits.`, 'w');
      p.save.credits -= mergeCost(g.tier); this.removeItem(p, id, 3); const out = `gem_${g.type}_${g.tier + 1}`; this.addItem(p, out); if (g.tier + 1 === 5) p.save.stats.radiant = (p.save.stats.radiant || 0) + 1;
      return done(`Three gems fuse into a ${ITEMS[out].name.toLowerCase()}!`);
    }
    const v = parseItem(id); if (!v) return this.msg(p, 'Only weapons can go in the forge.', 'w');
    if (op === 'upgrade') {
      if (v.upg >= MAX_UPGRADE) return this.msg(p, `That weapon is already +${MAX_UPGRADE}.`);
      const c = upgradeCost(id); if (!pay(c.credits, c.need)) return;
      const out = variantId(v.base, v.upg + 1, v.gems); p.save.inv[slot] = out; p.save.stats.bestUpg = Math.max(p.save.stats.bestUpg || 0, v.upg + 1); this.gainXp(p, 'fab', 60 * (v.upg + 1));
      return done(`The forge hums. Your weapon is now ${ITEMS[out].name}.`);
    }
    if (op === 'socket') {
      if (v.gems.length >= MAX_SOCKETS) return this.msg(p, `A weapon can hold at most ${MAX_SOCKETS} sockets.`);
      const c = socketCost(id); if (!pay(c.credits, c.need)) return;
      p.save.inv[slot] = variantId(v.base, v.upg, [...v.gems, null]); this.gainXp(p, 'fab', 200);
      return done(`You drill a socket into the ${ITEMS[v.base].name.toLowerCase()}. (${v.gems.length + 1}/${MAX_SOCKETS})`);
    }
    if (op === 'insert') {
      const gid = gemSlot !== undefined ? p.save.inv[gemSlot] : null, g = gid ? gemOf(gid) : null; if (!gid || !g || gemSlot === undefined) return;
      const k = v.gems.indexOf(null); if (k < 0) return this.msg(p, 'No empty socket. Drill another, or take a gem out.', 'w');
      const gems = v.gems.slice(); gems[k] = gid; p.save.inv[gemSlot] = null; p.save.inv[slot] = variantId(v.base, v.upg, gems);
      return done(`You set the ${ITEMS[gid].name.toLowerCase()} into your weapon: +${g.val}% ${GEMS[g.type].stat}.`);
    }
    if (op === 'remove') {
      if (!Number.isInteger(idx) || !v.gems[idx!]) return;
      if (this.free(p) < 0) return this.msg(p, 'You need a free cargo slot for the gem.', 'w');
      if (!pay(300, {})) return;
      const gems = v.gems.slice(), gid = gems[idx!]!; gems[idx!] = null; p.save.inv[slot] = variantId(v.base, v.upg, gems); this.addItem(p, gid, 1, false);
      return done(`You pry the ${ITEMS[gid].name.toLowerCase()} out of its socket.`);
    }
  }
  /** A gem, scaled to how tough the thing was. */
  private gemFor(lvl: number, bonus = 0): ItemId {
    const types = GEM_DROP, t = types[Math.floor(Math.random() * types.length)];
    const tier = Math.max(1, Math.min(5, (lvl < 30 ? 1 : lvl < 60 ? 1 + Math.round(Math.random()) : lvl < 90 ? 2 : 2 + Math.round(Math.random())) + bonus));
    return `gem_${t}_${tier}`;
  }

  // ---------- random events: rare, and only for you ----------
  private eventTick(p: Player) {
    if (this.arena || p.trade || p.mini !== null) return;
    if (!p.ev) {
      if (this.tk % 50 !== p.id % 50 || this.tk - p.active > 200) return;
      if (Math.random() < EVENT_CHANCE * (1 + p.stats().luck / 100)) this.startEvent(p);
      return;
    }
    const ev = p.ev;
    if (this.tk > ev.until) { this.msg(p, ev.kind === 'bunny' ? 'The space bunny hops off into the dark. Maybe next time.' : ev.kind === 'rift' ? 'The rift folds shut.' : 'The meteor cools and crumbles to dust.'); p.ev = null; p.evAct = false; return; }
    // the bunny keeps its distance: it hops away when you get close, but never far from where it appeared
    if (ev.kind === 'bunny' && this.tk % 2 === 0 && cheb(p.x, p.y, ev.x, ev.y) <= 3) {
      const opts = DIRS.map(([dx, dy]) => [ev.x + dx * 2, ev.y + dy * 2] as [number, number]).filter(([x, y]) => this.world.passable(x, y) && cheb(x, y, ev.home[0], ev.home[1]) <= 7 && cheb(x, y, p.x, p.y) >= cheb(ev.x, ev.y, p.x, p.y));
      if (opts.length && Math.random() < .55) [ev.x, ev.y] = opts[Math.floor(Math.random() * opts.length)];
    }
    if (!p.evAct) return;
    const d = cheb(p.x, p.y, ev.x, ev.y);
    if (d > 1) { if (!p.path.length || this.tk % 2 === 0) this.pathAdj(p, ev.x, ev.y); return; }
    p.path = [];
    if (ev.kind === 'bunny') {
      p.ev = null; p.evAct = false;
      const gem = this.gemFor(combatLevel(p.save.xp), 1); this.giveOrBank(p, gem); this.giveOrBank(p, 'space_carrot', 2);
      const cr = 500 + combatLevel(p.save.xp) * 30; p.save.credits += cr; p.dirty = true;
      p.save.stats.bunnies = (p.save.stats.bunnies || 0) + 1; this.rollPet(p, 'pet_bunny', 8);
      this.msg(p, `You catch the space bunny! It wriggles free, but leaves you a ${ITEMS[gem].name.toLowerCase()}, two space carrots and ${cr} credits.`, 'r');
      this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} caught a space bunny!`, c: 'r' });
    } else if (ev.kind === 'rift') {
      p.ev = null; p.evAct = false; p.mini = this.tk;
      this.send(p, { t: 'minigame', dur: 15 });
      this.msg(p, 'You step into the rift. Stars are falling: catch as many as you can!', 'y');
    } else if (ev.kind === 'meteor') {
      if (this.tk % 2) return; // one chunk every two ticks
      if (this.free(p) < 0) { p.evAct = false; return this.cargoFull(p); }
      p.anim = 'mining'; p.animAt = -1; p.face = Math.sign(ev.x - p.x) || p.face;
      if (Math.random() < .7) {
        this.addItem(p, 'meteorite'); ev.n--; this.gainXp(p, 'mining', 40 + p.lvl('mining') * 6);
        this.msg(p, `You chip off a meteorite chunk. (${ev.n} left)`);
        if (Math.random() < .2 * (1 + p.stats().luck / 100)) { const g = this.gemFor(p.lvl('mining')); this.giveOrBank(p, g); this.msg(p, `A ${ITEMS[g].name.toLowerCase()} was buried in the rock!`, 'r'); }
        this.rollPet(p, 'pet_pebble', 150);
        if (ev.n <= 0) { p.save.stats.meteors = (p.save.stats.meteors || 0) + 1; p.ev = null; p.evAct = false; p.anim = null; this.msg(p, 'You have mined the meteor down to nothing.', 'y'); }
      }
    }
  }
  private startEvent(p: Player, force?: 'bunny' | 'meteor' | 'rift' | 'drone') {
    const spot = () => { for (let k = 0; k < 40; k++) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3, x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r); if (this.world.passable(x, y) && !this.occupied(x, y)) return [x, y] as [number, number]; } return null; };
    const at = spot(); if (!at) return;
    const r = Math.random(), cb = combatLevel(p.save.xp);
    const kind = force ?? (r < .45 ? 'meteor' : r < .65 ? 'bunny' : r < .82 ? 'drone' : 'rift')  /* meteors are the most common event, since they are the only source of meteorite */;
    if (kind === 'drone') {
      // a golden drone only you can see: it flees, and it is stuffed with loot
      const hp = ENEMY.goldbot.hp;
      this.enemies.push({ owner: p.id, until: this.tk + 100, id: nextDynEnemy++, kind: 'goldbot', x: at[0], y: at[1], hx: at[0], hy: at[1], hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), teleAt: 0, pat: 0 });
      this.msg(p, 'A golden treasure drone zips past! Bring it down before it escapes. (Only you can see it.)', 'r');
      return;
    }
    p.ev = { kind, x: at[0], y: at[1], n: kind === 'meteor' ? 5 : 0, until: this.tk + (kind === 'meteor' ? 300 : 100), home: at };
    if (kind === 'meteor') { this.send(p, { t: 'meteor', x: at[0], y: at[1] }); this.msg(p, 'A meteor screams overhead and slams into the ground nearby! Mine it for meteorite before it cools. (Only you can see it.)', 'r'); }
    if (kind === 'bunny') this.msg(p, 'A space bunny hops out from behind a rock! Catch it before it gets away. (Only you can see it.)', 'r');
    if (kind === 'rift') this.msg(p, 'The air tears open: a shimmering rift appears beside you. Step in? (Only you can see it.)', 'r');
  }
  private miniDone(p: Player, raw: number) {
    const el = this.tk - p.mini!; p.mini = null;
    if (el < 20 || el > 150) return this.msg(p, 'The rift collapses.');
    const score = Math.max(0, Math.min(40, Math.floor(raw))), cb = combatLevel(p.save.xp);
    p.save.stats.riftBest = Math.max(p.save.stats.riftBest || 0, score);
    const tier = score >= 25 ? 3 : score >= 15 ? 2 : score >= 8 ? 1 : 0, cr = 200 + score * 40 + cb * 10;
    p.save.credits += cr; p.dirty = true;
    let text = `You caught ${score} stars and tumble back out of the rift with ${cr} credits`;
    if (tier) { const g = this.gemFor([0, 20, 50, 95][tier]); this.giveOrBank(p, g); text += ` and a ${ITEMS[g].name.toLowerCase()}`; }
    if (score >= 30) { this.giveOrBank(p, 'meteorite', 2); text += ', plus two meteorite chunks'; }
    this.msg(p, text + '!', 'y');
    if (score >= 25) this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} caught ${score} stars in a cosmic rift!`, c: 'r' });
  }

  // ---------- social ----------
  private clean(text: unknown) { return typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) : ''; }
  private spam(p: Player) { const now = Date.now(); if (now - p.lastChat < 700) return true; p.lastChat = now; return false; }
  private chat(p: Player, text: unknown) {
    const t = this.clean(text); if (!t || this.spam(p)) return;
    this.hub.broadcastAll({ t: 'chat', id: p.id, name: p.name, text: t });
  }
  private pm(p: Player, to: unknown, text: unknown) {
    const t = this.clean(text); if (!t || typeof to !== 'string' || this.spam(p)) return;
    const q = this.byName(to.trim());
    if (!q) return this.msg(p, `${accountName(to.trim()) ?? to.trim().slice(0, 12)} is not online.`, 'w');
    if (q === p) return this.msg(p, 'Talking to yourself again?');
    this.send(q, { t: 'pm', from: p.name, to: q.name, text: t, out: false });
    this.send(p, { t: 'pm', from: p.name, to: q.name, text: t, out: true });
  }
  /** Friends are two-way: adding someone sends them a request, and both lists update when they accept. */
  private friend(p: Player, op: string, name: unknown) {
    if (typeof name !== 'string') return;
    const n = name.trim().slice(0, 12), real = accountName(n), lc = n.toLowerCase();
    const mine = p.save.friends, hasF = (s: PlayerSave, who: string) => s.friends.some(f => f.toLowerCase() === who.toLowerCase());
    const edit = (who: string, f: (s: PlayerSave) => void) => { const q = this.byName(who); if (q) { f(q.save); q.dirty = true; return q; } updateOffline(who, f); return null; };
    if (op === 'remove') {
      const i = mine.findIndex(f => f.toLowerCase() === lc); if (i < 0) return;
      const who = mine[i]; mine.splice(i, 1); p.dirty = true;
      edit(who, s => { s.friends = s.friends.filter(f => f.toLowerCase() !== p.name.toLowerCase()); });
      return this.msg(p, `${who} removed from your friends list.`);
    }
    if (op === 'decline') { p.save.friendReqs = p.save.friendReqs.filter(f => f.toLowerCase() !== lc); p.dirty = true; return; }
    if (!real) return this.msg(p, `There is no pilot called ${n}.`, 'w');
    if (real.toLowerCase() === p.name.toLowerCase()) return this.msg(p, 'You are already your own best friend.');
    if (hasF(p.save, real)) return this.msg(p, `${real} is already on your friends list.`);
    if (mine.length >= MAX_FRIENDS) return this.msg(p, 'Your friends list is full.', 'w');
    const requested = p.save.friendReqs.some(f => f.toLowerCase() === real.toLowerCase());
    if (op === 'accept' || (op === 'add' && requested)) {
      if (!requested) return;
      p.save.friendReqs = p.save.friendReqs.filter(f => f.toLowerCase() !== real.toLowerCase());
      mine.push(real); p.dirty = true;
      const q = edit(real, s => { if (!hasF(s, p.name)) s.friends.push(p.name); s.friendReqs = s.friendReqs.filter(f => f.toLowerCase() !== p.name.toLowerCase()); });
      this.msg(p, `You and ${real} are now friends.`, 'g');
      if (q) this.msg(q, `${p.name} accepted your friend request.`, 'g');
      return;
    }
    if (op !== 'add') return;
    const q = edit(real, s => { if (!s.friendReqs.some(f => f.toLowerCase() === p.name.toLowerCase())) s.friendReqs.push(p.name); });
    if (q) this.send(q, { t: 'friendReq', from: p.name });
    this.msg(p, `Friend request sent to ${real}. They'll show up on your list when they accept.`, 'g');
  }
  private inspect(p: Player, name: string) {
    const q = this.byName(name.trim()); if (!q) return this.msg(p, `${name.trim().slice(0, 12)} is not online.`);
    const levels = Object.fromEntries(Object.keys(q.save.xp).map(s => [s, q.lvl(s as SkillId)])) as Record<SkillId, number>;
    this.send(p, { t: 'inspect', name: q.name, cb: combatLevel(q.save.xp), levels, eq: q.save.eq, agility: q.save.agility });
  }

  // ---------- trading ----------
  private tradeMsg(p: Player, m: Extract<C2S, { t: 'trade' }>) {
    if (m.op === 'request') {
      const q = [...this.players.values()].find(x => x.id === m.id);
      if (!q || q === p) return;
      if (p.trade) return;
      if (cheb(p.x, p.y, q.x, q.y) > TRADE_RANGE) return this.msg(p, `Get closer to ${q.name} to trade.`);
      if (q.trade) return this.msg(p, `${q.name} is busy trading.`);
      if (q.tradeReq && q.tradeReq.to === p.id) return this.openTrade(q, p);
      p.tradeReq = { to: q.id, at: this.tk };
      this.msg(p, `You ask ${q.name} to trade.`);
      this.send(q, { t: 'tradeReq', from: p.name, id: p.id });
      return;
    }
    const tr = p.trade; if (!tr) return;
    const mine = tr.offer.get(p.id)!;
    if (m.op === 'decline') { this.setUi(p, null); return; }
    if (m.op === 'accept') {
      tr.ok.add(p.id);
      if (tr.ok.size === 2) {
        if (tr.stage === 1) { tr.stage = 2; tr.ok.clear(); }
        else return this.completeTrade(tr);
      }
      return this.sendTrade(tr);
    }
    if (tr.stage === 2) return; // offers are locked on the confirm screen
    if (m.op === 'unoffer' && Number.isInteger(m.idx) && m.idx >= 0 && m.idx < mine.slots.length) mine.slots.splice(m.idx, 1);
    else if (m.op === 'credits' && Number.isInteger(m.amount) && m.amount >= 0) mine.credits = Math.min(m.amount, p.save.credits);
    else return;
    tr.ok.clear(); this.sendTrade(tr);
  }
  private openTrade(a: Player, b: Player) {
    a.tradeReq = b.tradeReq = null;
    for (const p of [a, b]) { this.stop(p); p.path = []; }
    const tr: Trade = { a, b, offer: new Map([[a.id, { slots: [], credits: 0 }], [b.id, { slots: [], credits: 0 }]]), ok: new Set(), stage: 1 };
    a.trade = b.trade = tr;
    this.setUi(a, 'trade'); this.setUi(b, 'trade');
    this.sendTrade(tr);
  }
  private tradeOffer(p: Player, slot: number) {
    const tr = p.trade; if (!tr || tr.stage === 2) return;
    const mine = tr.offer.get(p.id)!;
    if (mine.slots.includes(slot)) return;
    mine.slots.push(slot); tr.ok.clear(); this.sendTrade(tr);
  }
  private sendTrade(tr: Trade) {
    for (const [me, them] of [[tr.a, tr.b], [tr.b, tr.a]] as [Player, Player][]) {
      const mo = tr.offer.get(me.id)!, to = tr.offer.get(them.id)!;
      const view: TradeView = {
        with: them.name, stage: tr.stage,
        mine: { items: mo.slots.map(s => me.save.inv[s]).filter((x): x is ItemId => !!x), qs: mo.slots.filter(s => me.save.inv[s]).map(s => this.qty(me, s)), credits: mo.credits },
        theirs: { items: to.slots.map(s => them.save.inv[s]).filter((x): x is ItemId => !!x), qs: to.slots.filter(s => them.save.inv[s]).map(s => this.qty(them, s)), credits: to.credits },
        mySlots: mo.slots, meOk: tr.ok.has(me.id), themOk: tr.ok.has(them.id), theirFree: this.freeCount(them) + to.slots.length,
      };
      this.send(me, { t: 'trade', view });
    }
  }
  private completeTrade(tr: Trade) {
    const { a, b } = tr, oa = tr.offer.get(a.id)!, ob = tr.offer.get(b.id)!;
    const items = (p: Player, o: { slots: number[] }) => o.slots.filter(s => p.save.inv[s]).map(s => [p.save.inv[s]!, this.qty(p, s)] as [ItemId, number]);
    const ia = items(a, oa), ib = items(b, ob);
    const fail = (why: string) => { this.msg(a, why, 'w'); this.msg(b, why, 'w'); this.endTrade(tr); };
    if (ia.length !== oa.slots.length || ib.length !== ob.slots.length) return fail('Trade cancelled: something changed.');
    if (a.save.credits < oa.credits || b.save.credits < ob.credits) return fail('Trade cancelled: not enough credits.');
    if (this.freeCount(a) + oa.slots.length < ib.length) return fail(`Trade cancelled: ${a.name} doesn't have enough cargo space.`);
    if (this.freeCount(b) + ob.slots.length < ia.length) return fail(`Trade cancelled: ${b.name} doesn't have enough cargo space.`);
    for (const s of oa.slots) { a.save.inv[s] = null; a.save.invQ[s] = 0; }
    for (const s of ob.slots) { b.save.inv[s] = null; b.save.invQ[s] = 0; }
    a.save.credits += ob.credits - oa.credits; b.save.credits += oa.credits - ob.credits;
    for (const [id, q] of ib) this.addItem(a, id, q, false);
    for (const [id, q] of ia) this.addItem(b, id, q, false);
    a.dirty = b.dirty = true;
    this.msg(a, `Trade with ${b.name} complete.`, 'g'); this.msg(b, `Trade with ${a.name} complete.`, 'g');
    console.log(`Trade: ${a.name} gave [${ia.map(x => x.join('×'))}] +${oa.credits}cr, ${b.name} gave [${ib.map(x => x.join('×'))}] +${ob.credits}cr`);
    this.endTrade(tr);
  }
  private endTrade(tr: Trade) {
    for (const p of [tr.a, tr.b]) { p.trade = null; if (p.ui === 'trade') { p.ui = null; this.send(p, { t: 'ui', kind: null }); } }
  }
  private cancelTrade(p: Player, why: string) {
    const tr = p.trade; if (!tr) return;
    const other = tr.a === p ? tr.b : tr.a;
    this.msg(other, why, 'w');
    this.endTrade(tr);
  }

  // ---------- xp ----------
  gainXp(p: Player, s: SkillId, amt: number) {
    if (s === 'agility' && !p.save.agility) return;
    if (p.save.job && (s === 'attack' || s === 'strength' || s === 'defence' || s === 'ranged')) this.jobXp(p, amt * .15);
    const st = p.stats(); amt *= 1 + (st.xpBonus + (st.skillXp[s] ?? 0)) / 100;
    const before = p.lvl(s); p.save.xp[s] += Math.round(amt); p.dirty = true;
    this.send(p, { t: 'xp', skill: s, amt: Math.round(amt) });
    const L = p.lvl(s);
    if (L > before) {
      if (s === 'hull') p.save.hp += L - before;
      this.send(p, { t: 'lvl', skill: s, level: L, note: unlockText(s, L) });
      this.msg(p, `Level up! Your ${SKILL_NAME[s]} level is now ${L}.`, 'g');
      if (L % 10 === 0 || L === maxLevel(s)) this.hub.broadcastAll({ t: 'msg', text: `${p.name} just reached ${SKILL_NAME[s]} level ${L}!`, c: 'y' });
      if (L === 99) this.msg(p, `You have mastered ${SKILL_NAME[s]}! Claim your ${SKILL_NAME[s]} tank at the Hall of Tanks in Haven Outpost.`, 'r');
    }
  }

  // ---------- the tick ----------
  tick() {
    this.tk++;
    this.splats = [];
    for (const [id, at] of this.depleted) if (this.tk >= at) this.depleted.delete(id);
    this.ground = this.ground.filter(g => this.tk < g.exp);
    for (const p of [...this.players.values()]) {
      if (!this.players.has(p.id)) continue;
      p.swing = false; p.shotAt = -1; p.cleave = null; p.offSwing = false;
      if (p.cd > 0) p.cd--;
      if (this.tk % 12 === 0 && p.save.hp < p.maxHp) { p.save.hp++; p.dirty = true; }
      if (p.tradeReq && this.tk - p.tradeReq.at > 100) p.tradeReq = null;
      if (p.puzzle && this.tk > p.puzzle.until) this.puzzleDone(p, false);
      if (p.dial && this.tk >= p.dial.at) { const d = p.dial; p.dial = null; this.gateTravel(p, d.to, d.gate); continue; }
      this.move(p);
      if (!this.players.has(p.id)) continue;
      this.doAction(p);
      if (p.auto) this.autoTick(p);
      if ((this.tk + p.id) % 10 === 0) this.achTick(p);
      this.eventTick(p);
      if (this.tk % 3 === 0) this.checkVisits(p);
    }
    this.enemyTick();
    this.teleTick();
    this.dungeonTick();
    this.jobTick();
    // treasure drones vanish when their time runs out, or when their pilot leaves
    this.enemies = this.enemies.filter(e => {
      if (e.owner) return !e.dead && this.tk < e.until! && this.players.has(e.owner);
      if (ENEMY[e.kind].world) { if (e.dead) return false; if (this.tk >= e.until!) { this.hub.broadcastAll({ t: 'msg', text: `${ENEMY[e.kind].name} roars and leaps back into the sky. It got away this time.`, c: 'w' }); this.teles = []; return false; } }
      return true;
    });
    if (this.arena && this.arena.won && this.tk - this.arena.won > 300) for (const p of [...this.players.values()]) this.hub.leaveArena(p, false);
    this.broadcastState();
  }
  /** Through the wormhole, with any group mates standing at the gate who can make the trip. */
  private gateTravel(p: Player, to: WorldId, gate: WorldObj) {
    if (cheb(p.x, p.y, gate.x, gate.y) > 3) return this.msg(p, 'You walked away from the gate and the wormhole closed.');
    const crew = [p, ...this.hub.groupMates(p).filter(q => q.game === this && cheb(q.x, q.y, gate.x, gate.y) <= 3 && (to === 'kessra' || q.save.gates.includes(to)) && !q.dial)];
    for (const q of crew) this.hub.transfer(q, to);
  }

  private move(p: Player) {
    if (p.hop) { if (this.tk >= p.hop.at) this.land(p); return; }
    if (!p.path.length) { p.moveAcc = 0; return; }
    p.moveAcc += p.speed * (p.hasteUntil >= this.tk ? 2 : 1);
    let n = Math.floor(p.moveAcc); p.moveAcc -= n;
    for (; n > 0 && p.path.length; n--) {
      const [nx, ny] = p.path[0];
      if (!this.world.passable(nx, ny)) { p.path = []; break; }
      if (nx !== p.x) p.face = Math.sign(nx - p.x);
      p.x = nx; p.y = ny; p.path.shift();
      this.onStep(p, nx, ny);
      const a = p.action; if (a && a.type === 'fight' && this.inReach(p, p.x, p.y, a.e)) { p.path = []; break; }
    }
  }

  private doAction(p: Player) {
    const a = p.action; if (!a) { if (!p.hop) p.anim = null; return; }
    if (a.type === 'take') {
      const g = a.g;
      if (!this.ground.includes(g)) { p.action = null; return; }
      if (p.x !== g.x || p.y !== g.y || p.path.length) return;
      p.action = null;
      if (g.owner !== null && g.owner !== p.id && this.tk < g.publicAt) return this.msg(p, "That isn't yours yet.");
      if (g.item !== 'credits' && this.free(p) < 0 && !(isNote(g.item) && p.save.inv.includes(g.item))) return this.cargoFull(p);
      this.addItem(p, g.item, g.q); this.ground.splice(this.ground.indexOf(g), 1);
      this.msg(p, g.item === 'credits' ? `You pick up ${g.q} credits.` : `You pick up the ${ITEMS[g.item].name.toLowerCase()}.`);
      return;
    }
    if (a.type === 'craft') {
      const r = CRAFT[a.station][a.idx];
      if (cheb(p.x, p.y, a.obj.x, a.obj.y) !== 1 || a.left <= 0) { p.action = null; p.anim = null; return; }
      if (!this.hasAll(p, r.need)) { this.msg(p, 'You have run out of materials.'); p.action = null; p.anim = null; return; }
      p.anim = STATION_SKILL[a.station]; p.animAt = a.obj.id;
      if (this.tk < a.next) return;
      a.next = this.tk + 2; // one item every two ticks
      this.craftOne(p, a);
      return;
    }
    if (a.type === 'obj') {
      const o = a.obj, d = OBJ[o.type];
      if (p.path.length) return;
      if (o.from) { p.action = null; if (p.x === o.from[0] && p.y === o.from[1]) this.obstacle(p, o); return; }
      if (cheb(p.x, p.y, o.x, o.y) !== 1) { this.pathAdj(p, o.x, o.y); return; }
      p.face = Math.sign(o.x - p.x) || p.face;
      switch (o.type) {
        case 'shrine': p.action = null; return this.shrine(p, o);
        case 'debris': p.action = null; return this.debris(p, o);
        case 'lair': p.action = null; return this.lair(p, o);
        case 'derelict': p.action = null; return this.derelict(p, o);
        case 'void_tear': case 'light_altar': case 'vael_forge': p.action = null; return this.secret(p, o);
        case 'exit': p.action = null; return this.hub.leaveArena(p, false);
        case 'stargate': case 'supergate': p.action = null; return this.useGate(p, o);
      }
      const ui = a.alt && d.alt ? d.alt.ui : d.ui;
      if (ui) {
        p.action = null;
        if (ui === 'pads') this.openPads(p, o);
        else if (ui === 'shop') this.setUi(p, 'shop', o.type);
        else if (ui === 'jobs') { this.ensureJobs(p); this.setUi(p, 'jobs'); }
        else if (ui === 'med') {
          if (p.save.hp >= p.maxHp) this.msg(p, 'The med pod scans you. No damage found.');
          else { p.save.hp = p.maxHp; p.dirty = true; this.msg(p, 'The med pod hums. You are fully healed.', 'g'); }
        } else if (ui === 'quest') this.talk(p, o.type);
        else this.setUi(p, ui);
        return;
      }
      if (!d.skill || !d.loot) { p.action = null; return; }
      if (this.depleted.has(o.id)) { p.action = null; p.anim = null; if (!p.auto || !this.autoNext(p)) this.msg(p, `The ${d.name.toLowerCase()} has been picked clean.`); return; }
      if (p.lvl(d.skill) < d.lvl!) { this.msg(p, `You need ${SKILL_NAME[d.skill]} level ${d.lvl} to ${d.act.toLowerCase()} this.`, 'w'); p.action = null; return; }
      if (this.free(p) < 0) { p.action = null; p.anim = null; return this.cargoFull(p); }
      const verb = d.skill === 'mining' ? 'mine' : d.skill === 'salvage' ? 'salvage' : 'pick';
      if (!a.started) { a.started = true; this.msg(p, d.skill === 'mining' ? 'You start the drill...' : d.skill === 'salvage' ? 'You start cutting into the wreck...' : 'You start searching the patch...'); }
      p.anim = d.skill; p.animAt = o.id;
      const chance = Math.min(.9, Math.max(.25, .32 + (p.lvl(d.skill) - d.lvl!) * .025)) + p.stats().gatherPct / 100;
      if (Math.random() < chance) {
        const it = pick(d.loot);
        this.addItem(p, it); this.gainXp(p, d.skill, d.xp!);
        if (hasTank(p.save, d.skill) && Math.random() < .1 && this.free(p) >= 0) { this.addItem(p, it); this.msg(p, 'Your tank hums: you get a second one!'); }
        this.msg(p, `You ${verb} some ${ITEMS[it].name.toLowerCase()}.`);
        this.questEvent(p, { k: 'gather', item: it });
        this.jobEvent(p, 'gather', o.type);
        const lk = 1 + p.stats().luck / 100, rare = rollRare(d.skill, d.lvl!, p.lvl(d.skill), Math.random() / lk, Math.random() / lk);
        if (rare) this.rareFind(p, rare, d.skill);
        if (d.skill === 'mining' && Math.random() < (1 + p.stats().luck / 100) * (1 + p.lvl('mining') / 99) / 2500) {
          // sheer luck: an Insight gem (xp in every skill) in the rock
          const L = d.lvl!, tier = L < 30 ? 1 : L < 60 ? 2 : L < 90 ? 3 : Math.random() < .15 ? 4 : 3, gem = `gem_insight_${tier}`;
          this.giveOrBank(p, gem); this.send(p, { t: 'rare', item: gem });
          this.msg(p, `Sheer luck! A ${ITEMS[gem].name.toLowerCase()} was hiding in the rock.`, 'r');
          if (tier >= 3) this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found a ${ITEMS[gem].name} while mining!`, c: 'r' });
        }
        const seedC = d.skill === 'forage' ? CROPS.find(c => c.from === o.type) : null; if (seedC && Math.random() < 1 / 12) { this.giveOrBank(p, seedC.seed); this.msg(p, `You find a ${ITEMS[seedC.seed].name.toLowerCase()}.`); }
        const sp = d.skill === 'mining' ? 'pet_golem' : d.skill === 'forage' ? 'pet_sprout' : d.skill === 'salvage' ? 'pet_scrapper' : null; if (sp) this.rollPet(p, sp, 4000);
        if (Math.random() < d.dep!) {
          this.depleted.set(o.id, this.tk + d.resp!);
          for (const q of this.players.values()) { const qa = q.action; if (qa && qa.type === 'obj' && qa.obj === o) { q.action = null; q.anim = null; if (q.auto) this.autoNext(q); } }
        }
      }
      return;
    }
    // fight
    const e = a.e;
    if (e.dead) { p.action = null; return; }
    if (!this.inReach(p, p.x, p.y, e)) {
      const end = p.path.length ? p.path[p.path.length - 1] : [p.x, p.y];
      if (!this.inReach(p, end[0], end[1], e)) this.pathReach(p, e);
      return;
    }
    p.path = []; p.face = Math.sign(e.x - p.x) || p.face;
    if (e.target === null) e.target = p.id;
    if (p.cd > 0) return;
    const st = p.stats(), E = ENEMY[e.kind];
    const hit = Math.random() < hitChance(st.accuracy, (E.def + 8) * 64);
    const shatter = p.shatterUntil >= this.tk; if (shatter) p.shatterUntil = 0;
    const mult = (e.markUntil && e.markUntil >= this.tk ? 1 + (e.markPct ?? 0) / 100 : 1) * (shatter ? 1.6 : 1);
    let dmg = hit || shatter ? Math.min(e.hp, Math.round((1 + Math.floor(Math.random() * st.maxHit)) * mult)) : 0;
    // boss amulets: sometimes strike twice; some heal you by part of the damage
    if (dmg && st.twice && Math.random() < st.twice / 100 && e.hp > dmg) { const d2 = Math.min(e.hp - dmg, 1 + Math.floor(Math.random() * st.maxHit)); dmg += d2; this.splats.push({ on: 'e', id: e.id, d: d2 }); }
    if (dmg && st.leech) { const h = Math.max(0, Math.round(dmg * st.leech / 100)); if (h) p.save.hp = Math.min(p.maxHp, p.save.hp + h); }
    p.cd = st.spd; p.swing = true; p.shotAt = e.id;
    e.hp -= dmg; this.splats.push({ on: 'e', id: e.id, d: dmg });
    if (dmg) {
      e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + dmg);
      // Melee styles train Attack, Strength or Defence. Guns always train Ranged, and some Defence too;
      // Longrange splits evenly. Health trains with every hit. Tougher enemies give more.
      const k = dmg * enemyXpMul(E.lvl);
      if (st.ranged) { if (p.save.style === 'defence') { this.gainXp(p, 'ranged', k * 2); this.gainXp(p, 'defence', k * 2); } else { this.gainXp(p, 'ranged', k * 3); this.gainXp(p, 'defence', k); } }
      else this.gainXp(p, p.save.style, k * 4);
      this.gainXp(p, 'hull', k * 1.4);
    }
    // flamethrowers: the flames also catch everything next to the target
    if (st.splash) for (const o of this.enemies) {
      if (o === e || o.dead || cheb(o.x, o.y, e.x, e.y) > 1 || (o.owner && o.owner !== p.id)) continue;
      const O = ENEMY[o.kind], d3 = Math.random() < hitChance(st.accuracy, (O.def + 8) * 64) ? Math.min(o.hp, 1 + Math.floor(Math.random() * st.maxHit * .6)) : 0;
      o.hp -= d3; this.splats.push({ on: 'e', id: o.id, d: d3 }); if (o.target === null) o.target = p.id;
      if (d3) { o.dmg.set(p.id, (o.dmg.get(p.id) || 0) + d3); const k3 = d3 * enemyXpMul(O.lvl); this.gainXp(p, 'ranged', k3 * 3); this.gainXp(p, 'defence', k3); this.gainXp(p, 'hull', k3 * 1.4); }
      if (o.hp <= 0) this.kill(o, p);
    }
    // dual wielding: the offhand strikes right after the main hand
    const oh = st.offhand;
    if (oh?.active && !e.dead && e.hp > 0 && cheb(p.x, p.y, e.x, e.y) <= oh.range) {
      const h2 = Math.random() < hitChance(oh.accuracy, (E.def + 8) * 64);
      const d2 = h2 ? Math.min(e.hp, 1 + Math.floor(Math.random() * oh.maxHit)) : 0;
      e.hp -= d2; this.splats.push({ on: 'e', id: e.id, d: d2 }); p.offSwing = true;
      if (d2) {
        e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + d2); const k2 = d2 * enemyXpMul(E.lvl);
        if (st.ranged) { this.gainXp(p, 'ranged', k2 * 3); this.gainXp(p, 'defence', k2); } else this.gainXp(p, p.save.style, k2 * 4);
        this.gainXp(p, 'hull', k2 * 1.4);
      }
    }
    if (e.hp <= 0) this.kill(e, p);
    // two-handed melee weapons swing in an arc: the tiles in front of you and to either side get hit too
    const w = p.save.eq.weapon ? ITEMS[p.save.eq.weapon] : null;
    if (w?.twoHand && !st.ranged) {
      const dx = Math.sign(e.x - p.x), dy = Math.sign(e.y - p.y); p.cleave = [dx, dy];
      for (const o of this.enemies) {
        if (o === e || o.dead || (o.owner && o.owner !== p.id)) continue;
        const ox = o.x - p.x, oy = o.y - p.y;
        if (Math.max(Math.abs(ox), Math.abs(oy)) !== 1 || ox * dx + oy * dy < 0) continue; // front half, sides included
        const O = ENEMY[o.kind];
        const d2 = Math.random() < hitChance(st.accuracy, (O.def + 8) * 64) ? Math.min(o.hp, 1 + Math.floor(Math.random() * st.maxHit * .75)) : 0;
        o.hp -= d2; this.splats.push({ on: 'e', id: o.id, d: d2 });
        if (o.target === null) o.target = p.id;
        if (d2) { o.dmg.set(p.id, (o.dmg.get(p.id) || 0) + d2); const k2 = d2 * enemyXpMul(O.lvl); this.gainXp(p, p.save.style, k2 * 4); this.gainXp(p, 'hull', k2 * 1.4); }
        if (o.hp <= 0) this.kill(o, p);
      }
    }
  }
  private cargoFull(p: Player) {
    if (p.auto) { p.auto = false; p.autoLoot = []; this.send(p, { t: 'auto', on: false }); this.msg(p, 'Your cargo hold is full, so auto mode has stopped.', 'w'); }
    else this.msg(p, 'Your cargo hold is full. Visit your storage locker.', 'w');
  }
  /** Auto mode: after a node runs dry, walk to the nearest one of the same kind. */
  private autoNext(p: Player) {
    const t = p.autoKind?.node; if (!t) return false;
    const next = this.world.objs.filter(o => o.type === t && !this.depleted.has(o.id) && cheb(o.x, o.y, p.x, p.y) <= 16).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0];
    if (!next) return false;
    this.useObj(p, next); return true;
  }
  /** Auto mode between actions: eat when hurt, pick up your loot, then find the next enemy of the same kind. */
  private autoTick(p: Player) {
    if (p.save.hp < p.maxHp * .4) {
      const slot = p.save.inv.findIndex(id => id && ITEMS[id].heal);
      if (slot >= 0 && p.cd <= 1) { this.itemOp(p, slot, 'eat'); return; }
    }
    if (p.action || p.path.length || p.hop || p.trade || p.ui) return;
    while (p.autoLoot.length) {
      const g = this.ground.find(x => x.id === p.autoLoot[0]); p.autoLoot.shift();
      if (!g) continue;
      if (g.item !== 'credits' && this.free(p) < 0) { this.cargoFull(p); return; }
      this.take(p, g); return;
    }
    const kind = p.autoKind?.enemy; if (!kind) return;
    const e = this.enemies.filter(x => !x.dead && !x.owner && x.kind === kind && (x.target === null || x.target === p.id) && cheb(x.x, x.y, p.x, p.y) <= 12).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0];
    if (e) this.attack(p, e);
  }

  /** A rare find: into the cargo (or the locker if full), with a fanfare for the finder and news for everyone. */
  rareFind(p: Player, id: ItemId, skill: SkillId) {
    this.giveOrBank(p, id);
    const name = ITEMS[id].name, a = /^[AEIOU]/.test(name) ? 'an' : 'a';
    this.send(p, { t: 'rare', item: id });
    this.msg(p, `Rare find! You found ${a} ${name.toLowerCase()}!`, 'r');
    this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found ${a} ${name} while ${skill === 'mining' ? 'mining' : skill === 'salvage' ? 'salvaging' : 'foraging'} on ${WORLDS[this.home].name}!`, c: 'r' });
  }

  private kill(e: Enemy, killer: Player) {
    const E = ENEMY[e.kind];
    e.dead = true; e.resp = this.tk + E.resp; e.target = null;
    let top = killer.id, best = -1;
    for (const [id, d] of e.dmg) if (d > best && this.players.has(id)) { best = d; top = id; }
    const drops: number[] = [];
    const tp = this.players.get(top), luck = 1 + (tp?.stats().luck ?? 0) / 100, cred = 1 + (tp?.stats().credPct ?? 0) / 100;
    for (const [item, a, b, chance] of E.drops) if (Math.random() < Math.min(1, chance * (chance < 1 ? luck : 1))) { const q = a + Math.floor(Math.random() * (b - a + 1)); drops.push(this.dropGround(e.x, e.y, item, item === 'credits' ? Math.round(q * cred) : q, top, E.boss ? 400 : 200).id); }
    // charms: very rare, from ordinary enemies, better in tougher places
    if (!E.boss && !e.owner && Math.random() < luck / 500) { const c = CHARMS.find(([, , , lo, hi]) => E.lvl >= lo && E.lvl < hi); if (c) { drops.push(this.dropGround(e.x, e.y, c[0], 1, top, 400).id); if (tp) { this.send(tp, { t: 'rare', item: c[0] }); this.hub.broadcastAll({ t: 'msg', text: `★ ${tp.name} found a ${ITEMS[c[0]].name}!`, c: 'r' }); } } }
    // gems: rare from ordinary enemies, likely from bosses
    if (Math.random() < (E.boss ? .35 : 1 / 300) * luck) drops.push(this.dropGround(e.x, e.y, this.gemFor(E.lvl, E.boss ? 1 : 0), 1, top, 400).id);
    if (e.kind === 'goldbot') {
      const cb = combatLevel(killer.save.xp);
      drops.push(this.dropGround(e.x, e.y, 'credits', 300 + cb * 60, top, 400).id, this.dropGround(e.x, e.y, this.gemFor(cb, 1), 1, top, 400).id);
      if (Math.random() < .4) drops.push(this.dropGround(e.x, e.y, 'meteorite', 1 + Math.floor(Math.random() * 2), top, 400).id);
      this.msg(killer, 'The treasure drone bursts open, spilling loot everywhere!', 'r');
    }
    // who gets credit: everyone who did damage, their group mates close by who share the quest, and everyone in a boss arena
    const crew = new Set<Player>();
    for (const id of e.dmg.keys()) { const p = this.players.get(id); if (!p) continue; crew.add(p); for (const q of this.hub.groupMates(p)) if (q.game === this && cheb(q.x, q.y, e.x, e.y) <= 20) crew.add(q); }
    if (this.arena) for (const p of this.players.values()) crew.add(p);
    for (const p of crew) {
      const pa = p.action; if (pa && pa.type === 'fight' && pa.e === e) p.action = null;
      if (e.dmg.has(p.id)) this.msg(p, `${the(E.name)} is destroyed.`, 'y');
      this.questEvent(p, { k: E.boss ? 'boss' : 'kill', enemy: e.kind });
      if (E.boss && (e.dmg.has(p.id) || this.arena)) { p.save.kc[e.kind] = (p.save.kc[e.kind] || 0) + 1; p.dirty = true; const pet = `pet_${e.kind}`; if (PETS[pet]) this.rollPet(p, pet, 40); }
      if (e.dmg.has(p.id) || this.arena) this.bountyKill(p, e.kind);
      if (E.boss && (e.dmg.has(p.id) || this.arena)) this.rollScroll(p, e.kind);
      if (e.kind === 'goldbot' && p.id === e.owner) { p.save.stats.drones = (p.save.stats.drones || 0) + 1; this.rollPet(p, 'pet_goldbot', 12); }
      this.jobEvent(p, E.boss ? 'boss' : 'kill', e.kind);
      if (p.auto && p.id === top) p.autoLoot = drops.slice();
    }
    if (E.boss && this.dtier) {
      this.dungeonLoot(crew);
      this.hub.broadcastAll({ t: 'msg', text: `★ ${[...crew].map(p => p.name).join(', ')} cleared ${DUNGEONS[this.dtier].name}!`, c: 'y' });
      this.teles = [];
      if (this.arena) { this.arena.won = this.tk; this.broadcast({ t: 'msg', text: 'The Derelict falls silent. Take the hatch in the first room to leave.', c: 'g' }); }
    } else if (E.world) {
      this.worldBossLoot(e, crew);
      this.hub.broadcastAll({ t: 'msg', text: `★ ${E.name} has fallen on ${WORLDS[this.home].name}! ${crew.size} pilot${crew.size === 1 ? '' : 's'} shared the loot.`, c: 'y' });
      this.teles = [];
    } else if (E.boss) {
      this.hub.broadcastAll({ t: 'msg', text: `${[...crew].map(p => p.name).join(', ')} destroyed ${E.name}! The loot goes to ${this.players.get(top)?.name ?? killer.name}.`, c: 'y' });
      this.teles = [];
      if (this.arena) { this.arena.won = this.tk; this.broadcast({ t: 'msg', text: 'The arena falls quiet. Pick up the loot, then take the way out at the south edge.', c: 'g' }); }
    }
    e.dmg.clear();
  }

  private occupied(x: number, y: number) {
    if (this.enemies.some(e => !e.dead && e.x === x && e.y === y)) return true;
    for (const p of this.players.values()) if (p.x === x && p.y === y) return true;
    return false;
  }

  private enemyTick() {
    for (const e of this.enemies) {
      const E = ENEMY[e.kind]; e.swing = false;
      if (e.dead) {
        if (!this.arena && this.tk >= e.resp && !this.occupied(e.hx, e.hy)) { e.dead = false; e.hp = E.hp; e.x = e.hx; e.y = e.hy; e.target = null; }
        continue;
      }
      if (e.kind === 'goldbot') {
        // flee from its pilot, two tiles at a time
        const o = this.players.get(e.owner!); if (!o) continue;
        for (let k = 0; k < 2; k++) {
          const opts = DIRS.map(([dx, dy]) => [e.x + dx, e.y + dy] as [number, number]).filter(([x, y]) => this.world.passable(x, y) && !this.occupied(x, y) && cheb(x, y, e.hx, e.hy) <= 8);
          const away = opts.sort((a, b) => cheb(b[0], b[1], o.x, o.y) - cheb(a[0], a[1], o.x, o.y))[0];
          if (away && cheb(o.x, o.y, e.x, e.y) <= 4 && Math.random() < .6) { e.face = Math.sign(away[0] - e.x) || e.face; [e.x, e.y] = away; }
        }
        continue;
      }
      let t = e.target !== null ? this.players.get(e.target) : undefined;
      if (e.target !== null && !t) e.target = null;
      if (!t && E.aggro) {
        let bd = E.aggro + 1;
        for (const p of this.players.values()) { const d = cheb(e.x, e.y, p.x, p.y); if (d < bd) { bd = d; t = p; } }
        if (t) e.target = t.id;
      }
      if (t) {
        const dist = cheb(e.x, e.y, t.x, t.y), leash = E.leash ?? 12;
        if (cheb(e.x, e.y, e.hx, e.hy) > leash || dist > 14) {
          // lost the target: switch to another attacker who is still close, before giving up
          const other = [...e.dmg.keys()].map(id => this.players.get(id)).find(q => q && q !== t && cheb(q.x, q.y, e.hx, e.hy) <= leash);
          if (other) { e.target = other.id; continue; }
          e.target = null; e.hp = e.mhp ?? E.hp; e.dmg.clear(); continue;
        }
        if (E.tele) {
          if (!e.teleAt) e.teleAt = this.tk + 4;
          else if (this.tk >= e.teleAt) { this.castTele(e); e.teleAt = this.tk + E.tele.every; }
        }
        if (dist === 1) { if (--e.cd <= 0) { e.cd = E.spd; this.enemyHit(e, t); } }
        else this.step(e, t);
      } else if (Math.random() < .12) {
        const [dx, dy] = DIRS[Math.floor(Math.random() * 8)], nx = e.x + dx, ny = e.y + dy;
        if (this.world.passable(nx, ny) && !this.occupied(nx, ny) && cheb(nx, ny, e.hx, e.hy) <= (E.boss ? 2 : 4)) { if (dx) e.face = dx; e.x = nx; e.y = ny; }
      }
    }
  }
  /** A boss winds up: mark the tiles it will hit, in red, a moment before it lands. */
  private castTele(e: Enemy) {
    const T = ENEMY[e.kind].tele!, pat = T.pats[e.pat++ % T.pats.length], tiles = new Set<number>();
    const add = (x: number, y: number) => { if (this.world.walkable(x, y)) tiles.add(y * W + x); };
    const R = 14;
    for (let y = e.y - R; y <= e.y + R; y++) for (let x = e.x - R; x <= e.x + R; x++) {
      const db = Math.hypot(x - e.x, y - e.y);
      if (pat === 'nova' && db <= T.r + 1) add(x, y);
      if (pat === 'ring' && db >= 3 && db <= R) add(x, y);
      if (pat === 'cross' && (Math.abs(x - e.x) <= 1 || Math.abs(y - e.y) <= 1)) add(x, y);
    }
    if (pat === 'circle') {
      // small circles land on everyone; big ones mark one pilot at a time, so there is always somewhere to run
      const near = [...this.players.values()].filter(p => cheb(p.x, p.y, e.x, e.y) <= R);
      const marked = T.r <= 4 ? near : near.length ? [near[Math.floor(Math.random() * near.length)]] : [];
      for (const p of marked) {
        if (T.r > 4) this.msg(p, 'You are marked! Run!', 'w');
        for (let y = p.y - T.r; y <= p.y + T.r; y++) for (let x = p.x - T.r; x <= p.x + T.r; x++) if (Math.hypot(x - p.x, y - p.y) <= T.r + .3) add(x, y);
      }
    }
    if (!tiles.size) return;
    // Scouts see it coming: a tick sooner (two for a Pathfinder) when one is close by
    const early = Math.max(0, ...[...this.players.values()].filter(q => cheb(q.x, q.y, e.x, e.y) <= 20).map(q => q.save.job === 'pathfinder' ? 2 : q.save.job === 'scout' ? 1 : 0));
    this.teles.push({ id: this.nextTele++, tiles, from: this.tk, at: this.tk + T.warn + early, dmg: T.dmg });
    this.broadcast({ t: 'msg', text: T.msg, c: 'w' });
  }
  private teleTick() {
    for (const t of this.teles) if (this.tk >= t.at) {
      for (const p of [...this.players.values()]) if (t.tiles.has(p.y * W + p.x)) {
        const boss = this.enemies.find(e => !e.dead && ENEMY[e.kind].tele); if (!boss) continue;
        this.damage(p, boss, t.dmg[0] + Math.floor(Math.random() * (t.dmg[1] - t.dmg[0] + 1)), true);
      }
    }
    this.teles = this.teles.filter(t => this.tk < t.at);
  }
  private step(e: Enemy, t: Player) {
    const dist = cheb(e.x, e.y, t.x, t.y);
    let best: [number, number] | null = null, bd = dist, be = 1e9;
    for (const [dx, dy] of DIRS) {
      const nx = e.x + dx, ny = e.y + dy;
      if (!this.world.passable(nx, ny) || this.occupied(nx, ny)) continue;
      if (dx && dy && (!this.world.passable(e.x + dx, e.y) || !this.world.passable(e.x, e.y + dy))) continue;
      const d = cheb(nx, ny, t.x, t.y), eu = (nx - t.x) ** 2 + (ny - t.y) ** 2;
      if (d < bd || (d === bd && d < dist && eu < be)) { best = [nx, ny]; bd = d; be = eu; }
    }
    if (best) { if (best[0] !== e.x) e.face = Math.sign(best[0] - e.x); e.x = best[0]; e.y = best[1]; }
  }
  private enemyHit(e: Enemy, p: Player) {
    const E = ENEMY[e.kind], st = p.stats();
    e.swing = true;
    // evasion first (armour type, offhand, Agility), then the usual attack-against-defence roll
    if (Math.random() * 100 < st.evasion) { this.splats.push({ on: 'p', id: p.id, d: 0, dodge: true }); this.fightBack(p, e); return; }
    const hit = Math.random() < hitChance((E.att + 8) * 64, (p.lvl('defence') + 8) * (64 + st.armour));
    const raw = hit ? 1 + Math.floor(Math.random() * E.max) : 0;
    this.damage(p, e, raw ? Math.max(1, Math.round(raw * (1 - st.dr / 100))) : 0);
  }
  private fightBack(p: Player, e: Enemy) { if (!p.action && !p.path.length && !p.trade && !p.hop && !p.puzzle) p.action = { type: 'fight', e }; }
  private damage(p: Player, e: Enemy, dmg: number, tele = false) {
    dmg = this.jobShield(p, dmg, tele);
    p.save.hp = Math.max(0, p.save.hp - dmg); p.dirty = true;
    this.splats.push({ on: 'p', id: p.id, d: dmg });
    this.fightBack(p, e);
    if (p.save.hp <= 0 && !this.stabilise(p)) this.die(p);
  }
  private die(p: Player) {
    this.broadcast({ t: 'msg', text: `${p.name} was knocked out and beamed home.` });
    p.save.hp = p.maxHp; p.path = []; this.stop(p); p.puzzle = null; p.course = null; p.dial = null;
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    if (this.arena) return this.hub.leaveArena(p, true);
    this.msg(p, this.mapId === 'kessra' ? 'Your suit beacon fires and pulls you back to Haven Outpost.' : 'Your suit beacon fires and pulls you back to base.', 'w');
    [p.x, p.y] = this.respawnPoint();
  }
  // ---------- the Hall of Tanks ----------
  private buyTank(p: Player, id: string) {
    const t = TANKS.find(x => x.id === id); if (!t) return;
    if (!t.check(p.save)) return this.msg(p, `You haven't earned the ${t.name} yet: ${t.what}`, 'w');
    if (p.save.credits < t.price) return this.msg(p, `The ${t.name} costs ${t.price.toLocaleString()} credits.`, 'w');
    if (this.free(p) < 0) return this.cargoFull(p);
    p.save.credits -= t.price; this.addItem(p, t.id); p.dirty = true;
    this.msg(p, `The archivist hands you your ${t.name}. Wear it with pride.`, 'r');
    if (t.price >= 250000) this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} has claimed the ${t.name}!`, c: 'r' });
  }

  // ---------- occupations ----------
  jobXp(p: Player, amt: number) {
    if (!p.save.job) return; const before = jobLevel(p.save); p.save.jxp += Math.round(amt); p.dirty = true;
    const L = jobLevel(p.save); if (L > before) { this.msg(p, `Your ${JOBS[p.save.job as JobId].name} level is now ${L}.`, 'g'); if (L % 25 === 0 || L === 99) this.hub.broadcastAll({ t: 'msg', text: `${p.name} reached ${JOBS[p.save.job as JobId].name} level ${L}!`, c: 'y' }); }
  }
  private job(p: Player): JobId | null { return p.save.job as JobId | null; }
  private near(p: Player, r: number) { return [p, ...this.hub.groupMates(p).filter(q => q.game === this && cheb(q.x, q.y, p.x, p.y) <= r)]; }
  private sendCds(p: Player) { this.send(p, { t: 'cds', cds: p.cds, tk: this.tk }); }
  jobOp(p: Player, op: string, id?: string) {
    const cur = this.job(p), cb = combatLevel(p.save.xp);
    if (op === 'holders') return this.send(p, { t: 'jobs', holders: meta.jobs });
    if (op === 'pick') {
      if (!id || !COMMON_JOBS.includes(id as JobId)) return;
      if (cb < JOB_PICK_LEVEL) return this.msg(p, `You can take up an occupation at combat level ${JOB_PICK_LEVEL}.`, 'w');
      if (cur && JOBS[cur].rarity !== 'common') return this.msg(p, `You are a ${JOBS[cur].name}. Give that up first if you really want a common job.`, 'w');
      if (cur === id) return;
      if (cur) { if (p.save.credits < JOB_SWITCH_COST) return this.msg(p, `Changing occupation costs ${JOB_SWITCH_COST.toLocaleString()} credits.`, 'w'); p.save.credits -= JOB_SWITCH_COST; }
      p.save.job = id; p.dirty = true; p.cds = {};
      this.msg(p, `You are now a ${JOBS[id as JobId].name}. Your abilities are on the bar at the bottom of the screen (keys 1 and 2).`, 'y');
      return this.sendCds(p);
    }
    if (op === 'abandon') {
      if (!cur || JOBS[cur].rarity === 'common') return;
      this.releaseJob(p.name, cur); p.save.job = JOBS[cur].base ?? null; p.dirty = true; p.cds = {};
      this.msg(p, `You give up being the ${JOBS[cur].name}. Its place is free for someone else.`, 'w');
      this.hub.broadcastAll({ t: 'msg', text: `★ A place for ${JOBS[cur].name} is free again: ${p.name} gave it up.`, c: 'y' });
    }
  }
  /** Claim a limited job, if a place is free. */
  claimJob(p: Player, id: JobId) {
    const J = JOBS[id], list = meta.jobs[id] ??= [];
    if (list.includes(p.name)) return true;
    if (list.length >= J.cap) { this.msg(p, `All the places for ${J.name} are taken (${list.join(', ')}).`, 'w'); return false; }
    const cur = this.job(p); if (cur && JOBS[cur].rarity !== 'common') this.releaseJob(p.name, cur);
    list.push(p.name); touchMeta(); p.save.job = id; p.dirty = true; p.cds = {};
    this.send(p, { t: 'rare', item: 'job' });
    this.msg(p, `You are now the ${J.name}! (${J.rarity === 'unique' ? 'The only one there is.' : `${list.length}/${J.cap} places taken.`})`, 'r');
    this.hub.broadcastAll({ t: 'msg', text: `★★ ${p.name} has become ${J.rarity === 'unique' ? 'the one and only' : 'a'} ${J.name}, a ${J.rarity} job!`, c: 'r' });
    this.sendCds(p); return true;
  }
  releaseJob(name: string, id: JobId) { const list = meta.jobs[id]; if (!list) return; meta.jobs[id] = list.filter(n => n !== name); touchMeta(); }
  private readScroll(p: Player, id: ItemId) {
    const j = SCROLLS[id]; if (!j) return; const J = JOBS[j], cur = this.job(p);
    if (combatLevel(p.save.xp) < JOB_PICK_LEVEL) return this.msg(p, `You need combat level ${JOB_PICK_LEVEL} to understand this scroll.`, 'w');
    if (J.base && cur !== J.base) return this.msg(p, `This scroll answers only to a ${JOBS[J.base].name}. (You could sell or trade it.)`, 'w');
    if (cur === j) return this.msg(p, `You already are a ${J.name}.`);
    if (this.claimJob(p, j)) this.removeItem(p, id, 1);
  }
  private secret(p: Player, o: WorldObj) {
    const S = SECRETS[o.type as keyof typeof SECRETS]; if (!S) return;
    const J = JOBS[S.job];
    if (!S.trigger(p.save, k => p.lvl(k))) return this.msg(p, S.locked);
    if (this.job(p) === S.job) return this.msg(p, 'It recognises you.');
    const list = meta.jobs[S.job] ?? [];
    if (list.length >= J.cap) return this.msg(p, `It stirs, then falls still. ${J.cap === 1 ? `${list[0]} already carries this power.` : 'Every place for this power is taken.'}`, 'w');
    if (!this.hasAll(p, S.need)) return this.msg(p, `It wakes and waits. It wants: ${Object.entries(S.need).map(([i, n]) => `${n} × ${ITEMS[i].name.toLowerCase()}`).join(', ')}.`, 'y');
    this.ask(p, `Become the ${J.name}?`, `${J.desc} This is a ${J.rarity} job${J.cap === 1 ? ' that only one pilot can hold' : ` with ${J.cap} places`}. It replaces your current occupation, and it goes back to the pool if you stay away for 30 days. The offering will be used up.`, 'Accept', 'Not yet', () => {
      if (!this.hasAll(p, S.need)) return;
      if (this.claimJob(p, S.job)) for (const [i, n] of Object.entries(S.need)) this.removeItem(p, i, n);
    });
  }
  /** Use a job ability. */
  ability(p: Player, id: AbilityId) {
    const ab = abilitiesOf(p.save).find(a => a.id === id); if (!ab) return;
    if ((p.cds[id] ?? 0) > this.tk) return;
    const j = this.job(p)!, L = jobLevel(p.save), epic = JOBS[j].rarity === 'epic';
    const fx = (c: string) => this.broadcast({ t: 'fx', id, x: p.x, y: p.y, c });
    if (id === 'taunt') {
      const R = epic ? 9 : 6; let n = 0;
      for (const e of this.enemies) if (!e.dead && !e.owner && cheb(e.x, e.y, p.x, p.y) <= R) { e.target = p.id; n++; }
      p.tauntUntil = this.tk + 8; fx('#ff6b4a'); this.jobXp(p, 30 + n * 20);
      this.msg(p, n ? `You roar a challenge. ${n} ${n === 1 ? 'enemy turns' : 'enemies turn'} on you.` : 'You roar a challenge. Nothing answers.');
    } else if (id === 'triage') {
      let healed = 0;
      for (const q of this.near(p, epic ? 8 : 6)) { const h = Math.min(q.maxHp - q.save.hp, Math.round((q.maxHp * .08 + L / 3) * (epic ? 2 : 1))); if (h > 0) { q.save.hp += h; healed += h; q.dirty = true; if (q !== p) this.msg(q, `${p.name} patches you up (+${h}).`, 'g'); } }
      fx('#7dffb0'); this.jobXp(p, 20 + healed * 2);
    } else if (id === 'turret') {
      const n = epic ? 2 : 1, spots = DIRS.map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number]).filter(([x, y]) => this.world.passable(x, y) && !this.turrets.some(t => t.x === x && t.y === y));
      for (let k = 0; k < n && k < spots.length; k++) this.turrets.push({ x: spots[k][0], y: spots[k][1], owner: p.id, until: this.tk + 25, next: this.tk + 1, max: Math.round((5 + L / 4) * (epic ? 1.6 : 1)) });
      fx('#ffd25a');
    } else if (id === 'dash') { p.hasteUntil = this.tk + (epic ? 9 : 6); fx('#8ad8ff'); }
    else if (id === 'mark') {
      const t = p.action?.type === 'fight' ? p.action.e : this.enemies.filter(e => !e.dead && (!e.owner || e.owner === p.id) && cheb(e.x, e.y, p.x, p.y) <= 8).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0];
      if (!t) return this.msg(p, 'Nothing nearby to mark.');
      t.markUntil = this.tk + 15; t.markPct = epic ? 25 : 15; this.broadcast({ t: 'fx', id, x: t.x, y: t.y, c: '#ff4a4a' }); this.jobXp(p, 40);
    } else if (id === 'phase') { p.phaseUntil = this.tk + 5; fx('#b48aff'); }
    else if (id === 'aegis') { for (const q of this.near(p, 8)) { q.aegisUntil = this.tk + 6; if (q !== p) this.msg(q, `${p.name} raises the Aegis of Light over you.`, 'g'); } fx('#ffe08a'); this.jobXp(p, 60); }
    else if (id === 'shatter') { p.shatterUntil = this.tk + 10; fx('#ffb35a'); }
    else if (id === 'armory') { p.armoryUntil = this.tk + 10; fx('#ffb35a'); this.msg(p, 'Every weapon you ever forged answers your call!', 'r'); }
    p.cds[id] = this.tk + ab.cd; this.sendCds(p);
  }
  turrets: { x: number; y: number; owner: number; until: number; next: number; max: number }[] = [];
  private jobTick() {
    this.turrets = this.turrets.filter(t => this.tk < t.until && this.players.has(t.owner));
    for (const t of this.turrets) {
      if (this.tk < t.next) continue;
      const own = this.players.get(t.owner)!, e = this.enemies.filter(e => !e.dead && (!e.owner || e.owner === own.id) && cheb(e.x, e.y, t.x, t.y) <= 7 && los(this.world, t.x, t.y, e.x, e.y)).sort((a, b) => cheb(a.x, a.y, t.x, t.y) - cheb(b.x, b.y, t.x, t.y))[0];
      if (!e) continue;
      t.next = this.tk + 3;
      const d = Math.min(e.hp, Math.round((1 + Math.floor(Math.random() * t.max)) * (e.markUntil && e.markUntil >= this.tk ? 1 + (e.markPct ?? 0) / 100 : 1)));
      e.hp -= d; e.dmg.set(own.id, (e.dmg.get(own.id) || 0) + d); this.splats.push({ on: 'e', id: e.id, d }); this.broadcast({ t: 'fx', id: 'shot', x: t.x, y: t.y, c: '#ffd25a', tx: e.x, ty: e.y });
      if (e.target === null) e.target = own.id;
      this.jobXp(own, d * 1.5);
      if (e.hp <= 0) this.kill(e, own);
    }
    for (const p of this.players.values()) {
      if (this.tk % 5 === 0 && p.save.hp > 0 && p.save.hp < p.maxHp) { const rg = p.stats().regen; if (rg) { p.save.hp = Math.min(p.maxHp, p.save.hp + rg); p.dirty = true; } }
      if (p.armoryUntil >= this.tk && p.action?.type === 'fight') { const e = p.action.e; if (!e.dead && cheb(e.x, e.y, p.x, p.y) <= 6) { const d = Math.min(e.hp, 1 + Math.floor(Math.random() * p.stats().maxHit * .4)); e.hp -= d; e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + d); this.splats.push({ on: 'e', id: e.id, d }); if (e.hp <= 0) this.kill(e, p); } }
      if (p.save.job === 'lightwarden' && this.tk % 5 === 0) for (const q of this.near(p, 6)) if (q.save.hp < q.maxHp) { q.save.hp = Math.min(q.maxHp, q.save.hp + Math.max(1, Math.round(q.maxHp * .015))); q.dirty = true; }
    }
  }
  /** Damage after job protections: Taunt, Aegis, the Warden's aura, the Engineer's shield (red tiles) and Phase (red tiles). */
  private jobShield(p: Player, dmg: number, tele: boolean) {
    if (!dmg) return 0;
    const j = this.job(p); let k = 1;
    if (p.tauntUntil >= this.tk) k *= j === 'bulwark' ? .55 : .7;
    if (p.aegisUntil >= this.tk) k *= .4;
    const mates = this.near(p, 6);
    if (mates.some(q => q.save.job === 'lightwarden')) k *= .95;
    if (tele) {
      if (p.phaseUntil >= this.tk) return 0;
      const td = p.stats().teleDr; if (td) k *= 1 - Math.min(40, td) / 100;
      const eng = mates.map(q => q.save.job === 'artificer' ? .2 + .15 * Math.min(1, jobLevel(q.save) / 99) : q.save.job === 'engineer' ? .1 + .1 * Math.min(1, jobLevel(q.save) / 99) : 0);
      k *= 1 - Math.max(0, ...eng);
    }
    return Math.max(1, Math.round(dmg * k));
  }
  /** Medics: save a pilot from being knocked out. */
  private stabilise(p: Player) {
    for (const q of this.near(p, 6)) {
      const j = q.save.job; if (j !== 'medic' && j !== 'lifeweaver') continue;
      if (q.stabiliseAt > this.tk) continue;
      q.stabiliseAt = this.tk + (j === 'lifeweaver' ? 50 : 100); p.save.hp = 1;
      this.msg(p, q === p ? 'You stabilise yourself just in time!' : `${q.name} stabilises you just in time!`, 'g');
      if (q !== p) this.msg(q, `You saved ${p.name} from being knocked out.`, 'g');
      this.jobXp(q, 300); return true;
    }
    return false;
  }

  /** Boss lairs: confirm, then the leader takes the group into the arena. */
  private lair(p: Player, o: WorldObj) {
    const boss = o.boss!, E = ENEMY[boss];
    if (boss === 'sovereign' && !GLYPH_WORLD.zenith.every(g => p.save.glyphs.includes(g))) return this.msg(p, 'A seal of eight glyphs bars the throne room. Seer Oma says you must learn every glyph of Zenith first.', 'w');
    if (!this.hub.isLeader(p)) return this.msg(p, 'Only your group leader can start a boss fight.', 'w');
    const mates = this.hub.groupMates(p).filter(q => q.game === this);
    this.ask(p, `Enter the lair of ${E.name}?`, `${E.name} (level ${E.lvl}) waits inside. The fight happens in its own arena, away from everyone else.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ' Bring a group if you can.'} Watch for red tiles on the ground: that is where its big attacks will land.`,
      'Enter', 'Not yet', () => this.hub.startArena(p, boss, this, this.world.spotNear(o)));
  }

  // ---------- network state ----------
  private broadcastState() {
    const players: PlayerView[] = [...this.players.values()].map(p => {
      const l = p.save.look;
      return {
        id: p.id, name: p.name, x: p.x, y: p.y, face: p.face, hp: p.save.hp, max: p.maxHp, cb: combatLevel(p.save.xp),
        pet: p.save.pet, anim: p.anim, animAt: p.animAt, w: p.save.eq.weapon, a: p.save.eq.body, h: p.save.eq.head, l: p.save.eq.legs, o: p.save.eq.off, bk: p.save.eq.back,
        swing: p.swing, shot: p.shotAt, fight: p.action?.type === 'fight', cleave: p.cleave, off2: p.offSwing,
        look: [l.skin, l.suit, l.accent, l.head, l.body], ag: p.save.agility ? p.lvl('agility') : 0, hop: p.hop ? p.hop.obj.id : -1,
      };
    });
    const all = this.enemies.filter(e => !e.dead).map(e => ({ mhp: e.mhp, id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, face: e.face, fight: e.target !== null, swing: e.swing }));
    const dep = [...this.depleted.keys()];
    const owned = new Map(this.enemies.filter(e => e.owner).map(e => [e.id, e.owner!]));
    const tur = this.turrets.map(t => ({ x: t.x, y: t.y }));
    const tele: TeleView[] = this.teles.map(t => ({ id: t.id, tiles: [...t.tiles], from: t.from, at: t.at }));
    for (const p of this.players.values()) {
      const ground: GroundView[] = this.ground.map(g => ({ id: g.id, x: g.x, y: g.y, item: g.item, q: g.q, mine: g.owner === null || g.owner === p.id || this.tk >= g.publicAt }));
      const enemies = all.filter(v => !owned.has(v.id) || owned.get(v.id) === p.id);
      const ev = p.ev ? { kind: p.ev.kind, x: p.ev.x, y: p.ev.y, n: p.ev.n, until: p.ev.until } : null;
      this.send(p, { t: 'tick', tk: this.tk, players, enemies, dep, ground, splats: this.splats, tele, ev, tur });
      if (p.dirty) { p.dirty = false; this.send(p, { t: 'self', save: p.save }); if (p.trade) this.sendTrade(p.trade); }
    }
  }
}

/** "Scrap drone" -> "The scrap drone", "The Hollow Queen" stays as it is. */
function the(n: string) { return n.startsWith('The ') ? n : 'The ' + n.toLowerCase(); }
const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
function hitChance(att: number, def: number) { return att > def ? 1 - (def + 2) / (2 * (att + 1)) : att / (2 * (def + 1)); }
function pick(loot: [ItemId, number][]): ItemId { let r = Math.random(); for (const [id, w] of loot) { if ((r -= w) <= 0) return id; } return loot[loot.length - 1][0]; }
function unlockText(s: SkillId, L: number) {
  if (s === 'agility') {
    const c = Object.values(COURSES).find(c => c.lvl === L); if (c) return `You can now run the ${c.name}.`;
    const g = SHRINE_LVL.indexOf(L); if (g >= 0) return `A new glyph shrine is within your reach.`;
    return `You move a little faster now.`;
  }
  for (const o of Object.values(OBJ)) if (o.skill === s && o.lvl === L) return `You can now ${o.act.toLowerCase()} ${o.name.toLowerCase()}s.`;
  for (const [st, list] of Object.entries(CRAFT) as [Station, (typeof CRAFT)[Station]][]) {
    if (STATION_SKILL[st] !== s) continue;
    const now = list.filter(r => r.lvl === L).map(r => ITEMS[r.out].name.toLowerCase());
    if (now.length) return `You can now make ${now.slice(0, 3).join(', ')}${now.length > 3 ? ` and ${now.length - 3} more` : ''}.`;
  }
  for (const it of Object.values(ITEMS)) if (it.req && it.req[0] === s && it.req[1] === L && L > 1) return `You can now equip ${it.name.toLowerCase()}.`;
  return 'Keep going.';
}

// =============================================================================================== the universe
interface Group { leader: string; members: string[] }
/** All three worlds and every boss arena on one server. Chat, friends and groups span them all. */
export class Universe implements Hub {
  games: Record<WorldId, Game>;
  arenas = new Set<Game>();
  private groups: Group[] = [];
  constructor() {
    this.games = { kessra: new Game('kessra', this), vesper: new Game('vesper', this), zenith: new Game('zenith', this), umbra: new Game('umbra', this) };
  }
  *allGames() { yield* Object.values(this.games); yield* this.arenas; }
  *all() { for (const g of this.allGames()) yield* g.players.values(); }
  byName(name: string) { const n = name.toLowerCase(); for (const p of this.all()) if (p.name.toLowerCase() === n) return p; return undefined; }
  broadcastAll(m: S2C) { const s = JSON.stringify(m); for (const p of this.all()) if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  sendOnline() { this.broadcastAll({ t: 'online', names: [...this.all()].map(p => p.name) }); }
  join(ws: WebSocket, name: string, save: PlayerSave, token = '') {
    const old = this.byName(name);
    if (old) { old.game.send(old, { t: 'kicked', reason: 'You logged in from another window or device.' }); this.leave(old); old.ws.close(); }
    const world = WORLD_ORDER.includes(save.world) ? save.world : 'kessra';
    return this.games[world].join(ws, name, save, token);
  }
  leave(p: Player) {
    this.removeFromGroup(p, true);
    const g = p.game; g.leave(p);
    if (g.arena && !g.players.size) this.arenas.delete(g);
    this.sendOnline();
  }
  handle(p: Player, m: C2S) { p.game.handle(p, m); }
  transfer(p: Player, to: WorldId) {
    p.game.release(p);
    const g = this.games[to];
    g.receive(p, g.world.gate ? g.world.spotNear(g.world.gate) : g.respawnPoint(), `The wormhole spits you out on ${WORLDS[to].name}.`);
  }
  startArena(leader: Player, boss: EnemyKind, from: Game, exit: [number, number]) {
    const crew = [leader, ...this.groupMates(leader).filter(q => q.game === from && !q.trade)];
    const arena = new Game(`arena_${boss}`, this, { boss, origin: from, exit, won: 0 });
    this.arenas.add(arena);
    const [cx, cy] = ARENA_CENTER;
    const st = arena.world.start;
    crew.forEach((q, i) => {
      from.release(q);
      arena.receive(q, st ? [st[0] - 2 + (i % 5), st[1]] : [cx - 2 + (i % 5), cy + 8], st ? (q === leader ? 'You climb through the hatch into the Derelict.' : `${leader.name} leads your group into the Derelict.`) : q === leader ? `You enter the arena. ${ENEMY[boss].name} wakes!` : `${leader.name} leads your group into the arena. ${ENEMY[boss].name} wakes!`);
    });
  }
  leaveArena(p: Player, knockedOut: boolean) {
    const arena = p.game; if (!arena.arena) return;
    const back = arena.arena.origin;
    arena.release(p);
    if (!arena.players.size) this.arenas.delete(arena);
    back.receive(p, knockedOut ? back.respawnPoint() : arena.arena.exit, knockedOut ? 'You were knocked out in the arena. Your suit beacon pulls you back to base.' : 'You leave the arena.');
  }
  // ---------- groups ----------
  private groupOf(p: Player) { const n = p.name.toLowerCase(); return this.groups.find(g => g.members.some(m => m.toLowerCase() === n)); }
  groupMates(p: Player) { const g = this.groupOf(p); if (!g) return []; return g.members.filter(m => m.toLowerCase() !== p.name.toLowerCase()).map(m => this.byName(m)).filter((q): q is Player => !!q); }
  isLeader(p: Player) { const g = this.groupOf(p); return !g || g.leader.toLowerCase() === p.name.toLowerCase(); }
  private removeFromGroup(p: Player, quiet = false) {
    const g = this.groupOf(p); if (!g) return;
    g.members = g.members.filter(m => m.toLowerCase() !== p.name.toLowerCase());
    if (g.leader.toLowerCase() === p.name.toLowerCase()) g.leader = g.members[0] ?? '';
    for (const q of this.members(g)) q.game.msg(q, `${p.name} left the group.${g.members.length > 1 && g.leader ? ` ${g.leader} leads now.` : ''}`);
    if (g.members.length < 2) { for (const q of this.members(g)) q.game.send(q, { t: 'group', members: null }); this.groups = this.groups.filter(x => x !== g); }
    if (!quiet) p.game.send(p, { t: 'group', members: null });
  }
  private members(g: Group) { return g.members.map(m => this.byName(m)).filter((q): q is Player => !!q); }
  groupOp(p: Player, op: string, name: string) {
    const say = (q: Player, t: string, c?: 'g' | 'w') => q.game.msg(q, t, c);
    if (op === 'leave') { if (this.groupOf(p)) { this.removeFromGroup(p); say(p, 'You left the group.'); } return; }
    if (op === 'decline') { if (p.groupInvite) { const from = this.byName(p.groupInvite.from); if (from) say(from, `${p.name} declined your group invite.`); } p.groupInvite = null; return; }
    if (op === 'accept') {
      const inv = p.groupInvite; p.groupInvite = null;
      if (!inv || p.game.tk - inv.at > 200) return say(p, 'That invite has expired.');
      const from = this.byName(inv.from); if (!from) return say(p, `${inv.from} is no longer online.`);
      if (this.groupOf(p)) this.removeFromGroup(p, true);
      let g = this.groupOf(from);
      if (!g) { g = { leader: from.name, members: [from.name] }; this.groups.push(g); }
      if (g.members.length >= 5) return say(p, 'That group is full.', 'w');
      g.members.push(p.name);
      for (const q of this.members(g)) say(q, `${p.name} joined the group.`, 'g');
      return;
    }
    const q = this.byName(name.trim());
    if (op === 'kick') {
      const g = this.groupOf(p); if (!g || !q || this.groupOf(q) !== g) return;
      if (g.leader.toLowerCase() !== p.name.toLowerCase()) return say(p, 'Only the group leader can remove people.', 'w');
      this.removeFromGroup(q); say(q, `${p.name} removed you from the group.`); return;
    }
    if (op !== 'invite') return;
    if (!q) return say(p, `${name.trim().slice(0, 12)} is not online.`, 'w');
    if (q === p) return;
    const g = this.groupOf(p);
    if (g && g.leader.toLowerCase() !== p.name.toLowerCase()) return say(p, 'Only the group leader can invite people.', 'w');
    if (g && g.members.length >= 5) return say(p, 'Your group is full (five pilots).', 'w');
    if (this.groupOf(q)) return say(p, `${q.name} is already in a group.`);
    q.groupInvite = { from: p.name, at: q.game.tk };
    q.game.send(q, { t: 'groupInvite', from: p.name });
    say(p, `You invited ${q.name} to your group.`, 'g');
  }
  private sendGroups() {
    for (const g of this.groups) {
      const ps = this.members(g);
      const members = ps.map(q => ({ name: q.name, hp: q.save.hp, max: q.maxHp, world: q.game.mapId, leader: q.name === g.leader }));
      for (const q of ps) q.game.send(q, { t: 'group', members });
    }
  }
  tick() {
    for (const g of [...this.allGames()]) g.tick();
    for (const a of [...this.arenas]) if (!a.players.size) this.arenas.delete(a);
    if (this.games.kessra.tk % 2 === 0) this.sendGroups();
    this.worldBossTick();
    if (this.tk % 3000 === 1) this.jobAudit();
  }
  /** Limited jobs go back to the pool when their holder has not played for 30 days. */
  jobAudit() {
    const saves = new Map(allSaves().map(a => [a.name.toLowerCase(), a.save])), cutoff = Date.now() - 30 * 864e5;
    for (const [id, list] of Object.entries(meta.jobs)) for (const name of [...list]) {
      if (this.byName(name)) continue;
      const sv = saves.get(name.toLowerCase());
      if (sv && sv.job === id && (sv.seen || 0) > cutoff) continue;
      meta.jobs[id] = meta.jobs[id].filter(n => n !== name); touchMeta();
      updateOffline(name, s => { if (s.job === id) s.job = JOBS[id as JobId].base ?? null; });
      if (sv) mail(name, `You were away for 30 days, so your place as ${JOBS[id as JobId].name} went back to the pool.`);
      this.broadcastAll({ t: 'msg', text: `★ A place for ${JOBS[id as JobId].name} is free again.`, c: 'y' });
    }
  }
  // ---------- world bosses: one lands every two to three hours, taking turns between the worlds ----------
  wboss: { world: WorldId; id: number } | null = null;
  private wbossEnemy() { if (!this.wboss) return null; return this.games[this.wboss.world].enemies.find(e => e.id === this.wboss!.id && !e.dead) ?? null; }
  wbossView() {
    const e = this.wbossEnemy(); if (!e || !this.wboss) return null;
    const g = this.games[this.wboss.world];
    return { world: this.wboss.world, kind: e.kind, x: e.x, y: e.y, hp: e.hp, max: ENEMY[e.kind].hp, until: Date.now() + (e.until! - g.tk) * TICK_MS };
  }
  private worldBossTick() {
    const now = Date.now();
    if (this.wboss) {
      if (this.wbossEnemy()) { if (this.tk % 5 === 0) this.broadcastAll({ t: 'wboss', b: this.wbossView() }); return; }
      this.wboss = null; meta.nextBoss = now + (120 + Math.random() * 60) * 60000; touchMeta();
      this.broadcastAll({ t: 'wboss', b: null }); return;
    }
    if (!meta.nextBoss) { meta.nextBoss = now + 20 * 60000; touchMeta(); }
    if (now < meta.nextBoss || process.env.NO_WORLD_BOSS) return;
    this.spawnWorldBoss();
  }
  /** Land a world boss now (the scheduler calls this; tests can too). */
  spawnWorldBoss(world?: WorldId) {
    const turn: WorldId[] = ['kessra', 'vesper', 'zenith'], w = world ?? turn[meta.bossTurn++ % turn.length]; touchMeta();
    const kind = (WORLD_BOSS[w] ?? WORLD_BOSS.zenith!).kind, e = this.games[w].spawnWorldBoss(kind, 40);
    if (!e) { meta.nextBoss = Date.now() + 10 * 60000; return null; }
    this.wboss = { world: w, id: e.id };
    this.broadcastAll({ t: 'msg', text: `★ WORLD BOSS: ${ENEMY[kind].name} has crash-landed on ${WORLDS[w].name}! Everyone who helps bring it down gets their own loot. It leaves in 40 minutes. (Open the map with M to find it.)`, c: 'r' });
    this.broadcastAll({ t: 'wboss', b: this.wbossView() });
    return e;
  }
  /** Enemy kinds a pilot can be sent after: those living on worlds they can reach. */
  bountyKinds(p: Player) {
    const out = new Set<EnemyKind>();
    for (const w of WORLD_ORDER) if (w === 'kessra' || p.save.gates.includes(w)) for (const s of this.games[w].world.spawns) out.add(s.kind);
    return [...out];
  }
  sendMarket() { for (const p of this.all()) if (p.ui === 'market') p.game.marketView(p); }
  persistAll() { for (const g of this.allGames()) g.persistAll(); }
  get tk() { return this.games.kessra.tk; }
}

/** Hiscores, from every saved pilot (online pilots' saves are flushed every 15 seconds). */
let hsCache: { at: number; rows: { name: string; total: number; cb: number; lv: Record<string, number>; xp: number }[] } = { at: 0, rows: [] };
function hiscores() {
  if (Date.now() - hsCache.at < 30000) return hsCache.rows;
  const rows = allSaves().map(({ name, save }) => ({ name, total: totalLevel(save), cb: combatLevel(save.xp), xp: Math.round(Object.values(save.xp).reduce((a, b) => a + b, 0)),
    lv: Object.fromEntries(SKILLS.map(([k]) => [k, levelOf(save.xp[k], k)])) }));
  rows.sort((a, b) => b.total - a.total || b.xp - a.xp);
  hsCache = { at: Date.now(), rows: rows.slice(0, 200) }; return hsCache.rows;
}
