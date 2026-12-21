// The authoritative game simulation. Everything that matters happens here, one tick every 600 ms.
// Browsers only send intentions ("walk there", "mine that"); the server decides what actually happens.
import { WebSocket } from 'ws';
import { CHARMS, TANKS, hasTank, tankOk, CROPS, WORLD_BOSS, CRAFT, ENEMY, EQUIP_SLOTS, PETS, isNote, stacks, unnote, SKILLS, INV_SIZE, ITEMS, isOffWeapon, OBJ, SHOPS, SKILL_NAME, STATION_SKILL, START, burnChance, cleanLook, combatLevel, combatStats, enemyXpMul, isItem, levelOf, maxLevel, moveSpeed, rollRare, type EnemyKind, type EquipSlot, type ItemId, type ObjType, type PlayerSave, type QuestState, type SkillId, type Station, type UiKind } from '../shared/data.ts';
import { DUNGEONS, dungeonOf, type DungeonTier, TICK_MS, ARENA_CENTER, COURSES, DIRS, SHRINE_LVL, WORLDS, WORLD_ORDER, World, caveOf, cheb, isArena, los, type MapId, type PadId, type WorldId, type WorldObj } from '../shared/world.ts';
import { QUESTS, type Step } from '../shared/quests.ts';
import type { C2S, EventView, GroundView, PlayerView, S2C, Splat, TeleView } from '../shared/protocol.ts';
import { allSaves, mail, meta, store, takeMail, touchMeta, updateOffline } from './store.ts';
import { totalLevel } from '../shared/extras.ts';
import { JOBS, SCROLLS, jobBonus, type AbilityId, type JobId } from '../shared/jobs.ts';
import { lair, castTele, teleTick, landWorldBoss, worldBossLoot, dungeonTick, dungeonLoot, derelict } from './systems/bosses.ts';
import { marketView, marketOp, bountyOp, bountyKill, hydroOp, buyTank } from './systems/economy.ts';
import { eventTick, startEvent, miniDone } from './systems/events.ts';
import { forge, gemFor } from './systems/forge.ts';
import { jobXp, jobOp, readScroll, secret, ability, jobTick, jobShield, stabilise, heirGrade } from './systems/jobs.ts';
import { logGet, rollScroll, rollPet, loadout, achTick } from './systems/progress.ts';
import { chooseKit, questEvent, talk, questOp, checkVisits, ensureJobs, jobEvent } from './systems/questing.ts';
import { CaveRun, canDig, caveLand, entrance, openBonus, openVault, readTablet, siteFound } from './systems/caves.ts';
import { CAVES, type CaveId } from '../shared/caves.ts';
import { chat, pm, friend, inspect, tradeMsg, tradeOffer, sendTrade, cancelTrade } from './systems/social.ts';
import { useGate, dial, openPads, travel, gateTravel, obstacle, land, shrine, onStep, puzzleDone, debris } from './systems/travel.ts';

export interface Enemy { markUntil?: number; markPct?: number; mhp?: number; owner?: number; until?: number; id: number; kind: EnemyKind; x: number; y: number; hx: number; hy: number; hp: number; cd: number; dead: boolean; resp: number; target: number | null; face: number; swing: boolean; dmg: Map<number, number>; teleAt: number; pat: number }
export interface Ground { id: number; x: number; y: number; item: ItemId; q: number; exp: number; owner: number | null; publicAt: number }
export interface Tele { id: number; tiles: Set<number>; from: number; at: number; dmg: [number, number] }
export type Action =
  | { type: 'obj'; obj: WorldObj; started: boolean; alt: boolean }
  | { type: 'fight'; e: Enemy }
  | { type: 'take'; g: Ground }
  | { type: 'craft'; station: Station; idx: number; left: number; obj: WorldObj; next: number };
export interface Trade { a: Player; b: Player; offer: Map<number, { slots: number[]; credits: number }>; ok: Set<number>; stage: 1 | 2 }
export interface Puzzle { shrine: WorldObj; seq: number[]; idx: number; goAt: number; until: number }
export interface Arena { boss: EnemyKind | null; origin: Game; exit: [number, number]; won: number }

export const TRADE_RANGE = 6;    // tiles
export const MAX_FRIENDS = 50;
export const PAD_FARE = 15;
export const DIAL_TICKS = 11;    // seven chevrons, then the wormhole opens for a couple of seconds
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
  hop: { obj: WorldObj; at: number; rev?: boolean } | null = null;
  course: { id: string; next: number } | null = null;
  puzzle: Puzzle | null = null;
  dial: { at: number; to: WorldId; gate: WorldObj } | null = null;
  auto = false; autoKind: { node?: ObjType; enemy?: EnemyKind } | null = null; autoLoot: number[] = []; autoWait = false;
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
  startCave(crew: Player[], id: CaveId, from: Game, exit: [number, number]): void;
  groupMates(p: Player): Player[];
  isLeader(p: Player): boolean;
  groupOp(p: Player, op: string, name: string): void;
  byName(name: string): Player | undefined;
  bountyKinds(p: Player): EnemyKind[];
  sendMarket(): void;
  wbossView(): Extract<S2C, { t: 'wboss' }>['b'];
  nextBoss(): number;
}
export const MARKET_TAX = .02, MARKET_MAX = 10;
/** The Hollow Queen while the opening campaign is running: health share (plus more per extra pilot), damage share, extra warning ticks. */
export const CAMPAIGN_QUEEN = { hp: .3, perPilot: .35, dmg: .45, warn: 2 };
/** Gem types that drop: Insight gems (xp) are only ever found by luck while mining. */
export const GEM_DROP = ['luck', 'fury', 'focus', 'guard'];
export const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
let nextPlayer = 1; // ids are unique across all worlds
let nextConfirm = 1;
/** Ids for enemies made during play (treasure drones, world bosses). */
export const ids = { enemy: 100000 };
/** Chance of a random event every 30 s of active play: about one an hour, more with Fortune gems. */
export const EVENT_CHANCE = 1 / 120;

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
  nextGround = 1; nextTele = 1;

  constructor(public mapId: MapId = 'kessra', hub?: Hub, public arena: Arena | null = null) {
    this.world = new World(mapId);
    if (caveOf(mapId)) this.cave = new CaveRun();
    this.dtier = isArena(mapId) ? dungeonOf(mapId.slice(6)) : null;
    // on its own (as in some tests) a Game is its own little universe
    this.hub = hub ?? {
      all: () => this.players.values(), broadcastAll: m => this.broadcast(m), sendOnline: () => this.broadcast({ t: 'online', names: [...this.players.values()].map(p => p.name) }),
      transfer: () => {}, startArena: () => {}, startCave: () => {}, leaveArena: () => {}, groupMates: () => [], isLeader: () => true, groupOp: () => {},
      byName: n => [...this.players.values()].find(p => p.name.toLowerCase() === n.toLowerCase()), bountyKinds: () => [...new Set(this.world.spawns.map(s => s.kind))],
      sendMarket: () => { for (const p of this.players.values()) if (p.ui === 'market') marketView(this, p); }, wbossView: () => null, nextBoss: () => 0,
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
    ensureJobs(this, p);
    this.send(p, { t: 'welcome', id: p.id, name, save: p.save, token, version: VERSION, map: this.mapId, sig: this.world.sig() });
    this.hub.broadcastAll({ t: 'msg', text: `${name} has landed on ${WORLDS[this.home].name}.`, c: 'g' });
    this.hub.sendOnline();
    for (const t of takeMail(name)) this.msg(p, t, 'y');
    // a limited job that went back to the pool while you were away
    const jj = save.job as JobId | null;
    if (jj && JOBS[jj].rarity !== 'common' && !(meta.jobs[jj] ?? []).includes(name)) { save.job = JOBS[jj].base ?? null; this.msg(p, `You were away too long: your place as ${JOBS[jj].name} went back to the pool.`, 'w'); }
    save.seen = Date.now();
    this.send(p, { t: 'wboss', b: this.hub.wbossView(), next: this.hub.nextBoss() });
    return p;
  }
  /** Where pilots appear after being knocked out, or if their saved spot is no longer walkable. */
  respawnPoint(): [number, number] {
    if (this.mapId === 'kessra') return [...START];
    const pad = this.world.pads[0]; return pad ? this.world.spotNear(pad.obj) : [...START];
  }
  /** Take a pilot out of this game quietly, to send them somewhere else. */
  release(p: Player) {
    cancelTrade(this, p, `${p.name} has gone.`);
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
  /** This run of a cave, when this game is one. */
  cave: CaveRun | null = null;
  // ---------- the Derelict: a group dungeon ----------
  dtier: DungeonTier | null = null; droom = 1; dscaled = false; openDoors: number[] = [];
  leave(p: Player) {
    if (!this.players.has(p.id)) return;
    cancelTrade(this, p, `${p.name} left the game.`);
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
  byName(name: string) { const n = name.toLowerCase(); for (const p of this.hub.all()) if (p.name.toLowerCase() === n) return p; return undefined; }
  ask(p: Player, title: string, text: string, yes: string, no: string, run: () => void) {
    const id = nextConfirm++; p.confirm = { id, run };
    this.send(p, { t: 'confirm', id, title, text, yes, no });
  }

  // ---------- input ----------
  handle(p: Player, m: C2S) {
    switch (m.t) {
      case 'walk': if (int(m.x, 0, 999) && int(m.y, 0, 999)) { p.autoKind = null; p.evAct = false; this.walk(p, m.x, m.y); } break;
      case 'obj': if (int(m.id, 0, this.world.objs.length - 1)) this.useObj(p, this.world.objs[m.id], !!m.alt); break;
      case 'travel': if (p.ui === 'pads' && typeof m.to === 'string') travel(this, p, m.to as PadId); break;
      case 'dial': if (p.ui === 'gate' && Array.isArray(m.glyphs) && m.glyphs.length === 7 && m.glyphs.every(g => int(g, 0, 25))) dial(this, p, m.glyphs); break;
      case 'attack': { const e = this.enemies.find(e => e.id === m.id && !e.dead && (!e.owner || e.owner === p.id)); if (e) { p.autoKind = { enemy: e.kind }; this.attack(p, e); } break; }
      case 'take': { const g = this.ground.find(g => g.id === m.id); if (g) this.take(p, g); break; }
      case 'item': if (int(m.slot, 0, INV_SIZE - 1)) this.itemOp(p, m.slot, m.op); break;
      case 'unequip': if (EQUIP_SLOTS.includes(m.slot) && p.ui !== 'trade') this.unequip(p, m.slot); break;
      case 'withdraw': if (p.ui === 'bank' && isItem(m.item) && int(m.n, 1, 1e9)) this.withdraw(p, m.item, m.n, !!m.noted); break;
      case 'loadout': if (int(m.k, 0, 3) && p.ui !== 'trade') loadout(this, p, m.op, m.k); break;
      case 'hiscores': this.send(p, { t: 'hiscores', rows: hiscores() }); break;
      case 'market': if (p.ui === 'market') marketOp(this, p, m); break;
      case 'job': jobOp(this, p, m.op, m.id); break;
      case 'tank': if (p.ui === 'tanks') buyTank(this, p, m.id); break;
      case 'ability': if (typeof m.id === 'string') ability(this, p, m.id as AbilityId); break;
      case 'bounty': if (p.ui === 'bounty') bountyOp(this, p, m.op, m.id); break;
      case 'hydro': if (p.ui === 'hydro' && int(m.plot, 0, 5)) hydroOp(this, p, m.op, m.plot, m.slot); break;
      case 'pet': if (p.save.pet) { if (this.free(p) < 0) return this.cargoFull(p); this.addItem(p, p.save.pet, 1, false); p.save.pet = null; p.dirty = true; } break;
      case 'depositAll': if (p.ui === 'bank') { let any = false; p.save.inv.forEach((id, i) => { if (id) { const b = unnote(id); p.save.bank[b] = (p.save.bank[b] || 0) + this.qty(p, i); any = true; } }); p.save.inv.fill(null); p.save.invQ.fill(0); p.dirty = true; if (any) questEvent(this, p, { k: 'bank' }); } break;
      case 'sellCargo': if (p.ui === 'shop') this.sellCargo(p); break;
      case 'buy': if (p.ui === 'shop' && isItem(m.item)) this.buy(p, m.item); break;
      case 'craft': if (m.station in CRAFT && p.ui === m.station && int(m.idx, 0, CRAFT[m.station].length - 1) && int(m.n, 1, 28)) this.startCraft(p, m.station, m.idx, m.n); break;
      case 'quest': if (p.ui === 'quest' && typeof m.q === 'string' && QUESTS[m.q]) { if (m.op === 'kit') chooseKit(this, p, m.q, m.kit); else questOp(this, p, m.q, m.op); } break;
      case 'confirm': { const c = p.confirm; p.confirm = null; if (c && c.id === m.id && m.yes) c.run(); break; }
      case 'style': if (m.v === 'attack' || m.v === 'strength' || m.v === 'defence') { p.save.style = m.v; p.dirty = true; } break;
      case 'auto': p.auto = !!m.on; p.autoWait = false; if (!p.auto) p.autoLoot = []; else questEvent(this, p, { k: 'auto' }); this.send(p, { t: 'auto', on: p.auto }); this.msg(p, p.auto ? 'Auto mode on: you will keep gathering or fighting the same thing, and pick up your loot, until your cargo is full.' : 'Auto mode off.'); break;
      case 'look': if (m.look && typeof m.look === 'object') { p.save.look = cleanLook({ ...m.look, made: true }); p.dirty = true; } break;
      case 'chat': {
        // local testing only: "/event bunny" etc. when the server runs with DEV_EVENTS=1
        const dv = process.env.DEV_EVENTS === '1' && typeof m.text === 'string' ? /^\/event (bunny|meteor|rift|drone)$/.exec(m.text) : null;
        if (dv) { p.ev = null; startEvent(this, p, dv[1] as 'bunny'); break; }
        if (process.env.DEV_EVENTS === '1' && m.text === '/wboss') { const e = (this.hub as unknown as { spawnWorldBoss?: (w: WorldId) => Enemy | null }).spawnWorldBoss?.(this.home); if (e) { e.x = p.x + 4; e.y = p.y; e.hx = e.x; e.hy = e.y; } break; }
        chat(this, p, m.text); break;
      }
      case 'pm': pm(this, p, m.to, m.text); break;
      case 'friend': friend(this, p, m.op, m.name); break;
      case 'group': if (typeof m.name === 'string') this.hub.groupOp(p, m.op, m.name); break;
      case 'inspect': if (typeof m.name === 'string') inspect(this, p, m.name); break;
      case 'trade': tradeMsg(this, p, m); break;
      case 'forge': if (p.ui === 'fab' && int(m.slot, 0, INV_SIZE - 1)) forge(this, p, m.op, m.slot, m.gem, m.idx); break;
      case 'event': if (p.ev) { this.stop(p); p.evAct = true; } break;
      case 'minigame': if (p.mini !== null && Number.isFinite(m.score)) miniDone(this, p, m.score); break;
      case 'close': this.setUi(p, null); break;
      case 'prefs': if (int(m.eatAt, 0, 90)) { p.save.eatAt = m.eatAt; p.dirty = true; } break;
      case 'lock': if (int(m.slot, 0, INV_SIZE - 1)) this.toggleLock(p, m.slot); break;
      case 'sort': this.sortCargo(p); break;
    }
    if (m.t !== 'chat' && m.t !== 'pm') p.active = this.tk;
  }

  setUi(p: Player, kind: UiKind | null, q: string | null = null, npc: ObjType | null = null) {
    if (p.ui === kind && p.uiQuest === q && p.uiNpc === npc && kind !== 'quest') return;
    if (p.ui === 'trade' && kind !== 'trade') cancelTrade(this, p, `${p.name} declined the trade.`);
    p.ui = kind; p.uiQuest = q; p.uiNpc = npc;
    this.send(p, { t: 'ui', kind, q: q ?? undefined, npc: npc ?? undefined });
  }
  stop(p: Player) { this.setUi(p, null); p.action = null; p.anim = null; }

  walk(p: Player, x: number, y: number) {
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
  pathAdj(p: Player, x: number, y: number) {
    if (cheb(p.x, p.y, x, y) === 1) { p.path = []; return true; }
    const path = this.world.findPath(p.x, p.y, (a, b) => cheb(a, b, x, y) === 1, x, y);
    if (!path) { this.msg(p, "You can't reach that."); p.action = null; return false; }
    p.path = path; return true;
  }
  useObj(p: Player, o: WorldObj, alt = false) {
    if (p.hop) return;
    this.stop(p); p.action = { type: 'obj', obj: o, started: false, alt };
    const d = OBJ[o.type]; if (d.skill && d.loot) p.autoKind = { node: o.type };
    // agility obstacles are only used from the start side
    if (o.from && o.cave) {
      // cave obstacles work from either side, so nobody is ever stuck beyond one
      const ends = [o.from, o.to!]; if (ends.some(([x, y]) => p.x === x && p.y === y)) { p.path = []; return; }
      for (const [x, y] of ends) { const path = this.world.findPath(p.x, p.y, (a, b) => a === x && b === y, x, y); if (path) { p.path = path; return; } }
      this.msg(p, "You can't reach that from here."); p.action = null; return;
    }
    if (o.from) { if (p.x === o.from[0] && p.y === o.from[1]) { p.path = []; return; } const path = this.world.findPath(p.x, p.y, (a, b) => a === o.from![0] && b === o.from![1], o.from[0], o.from[1]); if (!path) { this.msg(p, 'You need to start from the other side.'); p.action = null; return; } p.path = path; return; }
    this.pathAdj(p, o.x, o.y);
  }
  attack(p: Player, e: Enemy) { if (p.hop) return; this.stop(p); p.action = { type: 'fight', e }; this.pathReach(p, e); }
  inReach(p: Player, x: number, y: number, e: Enemy) {
    const r = p.stats().range, d = cheb(x, y, e.x, e.y);
    return r === 1 ? d === 1 : d >= 1 && d <= r && los(this.world, x, y, e.x, e.y);
  }
  pathReach(p: Player, e: Enemy) {
    if (this.inReach(p, p.x, p.y, e)) { p.path = []; return true; }
    const path = this.world.findPath(p.x, p.y, (a, b) => this.inReach(p, a, b, e), e.x, e.y);
    if (!path) { this.msg(p, "You can't reach that."); p.action = null; return false; }
    p.path = path; return true;
  }
  take(p: Player, g: Ground) {
    this.stop(p); p.action = { type: 'take', g };
    const path = this.world.findPath(p.x, p.y, (a, b) => a === g.x && b === g.y, g.x, g.y);
    if (path) p.path = path; else { this.msg(p, "You can't reach that."); p.action = null; }
  }

  // ---------- inventory ----------
  free(p: Player) { return p.save.inv.indexOf(null); }
  freeCount(p: Player) { return p.save.inv.filter(x => x === null).length; }
  /** How many items a cargo slot holds: notes stack, everything else is one per slot. */
  qty(p: Player, i: number) { const id = p.save.inv[i]; return !id ? 0 : stacks(id) ? Math.max(1, p.save.invQ[i] || 1) : 1; }
  count(p: Player, id: ItemId) { let n = 0; p.save.inv.forEach((x, i) => { if (x === id) n += this.qty(p, i); }); return n; }
  /** Put items in the cargo hold. `log` is false for items that only changed hands (trades, the locker). */
  addItem(p: Player, id: ItemId, q = 1, log = true) {
    if (id === 'credits') { p.save.credits += q; p.dirty = true; return true; }
    if (id.startsWith('n:seed_')) id = unnote(id); // seeds stack by themselves, so they never need notes
    if (log) logGet(this, p, id, q);
    if (stacks(id)) {
      let i = p.save.inv.indexOf(id);
      if (i < 0) { i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; p.save.invQ[i] = 0; }
      p.save.invQ[i] = (p.save.invQ[i] || 0) + q; p.dirty = true; return true;
    }
    for (let k = 0; k < q; k++) { const i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; p.save.invQ[i] = 0; }
    p.dirty = true; return true;
  }
  /** Give an item, or put it in the locker if the cargo hold is full. */
  giveOrBank(p: Player, id: ItemId, q = 1) {
    logGet(this, p, id, q);
    if (stacks(id)) { if (!this.addItem(p, id, q, false)) { p.save.bank[unnote(id)] = (p.save.bank[unnote(id)] || 0) + q; p.dirty = true; } return; }
    for (let k = 0; k < q; k++) {
      if (this.addItem(p, id, 1, false)) continue;
      p.save.bank[id] = (p.save.bank[id] || 0) + 1; p.dirty = true;
      if (k === 0) this.msg(p, `Your cargo is full, so the ${ITEMS[id].name.toLowerCase()} went to your locker.`);
    }
  }
  removeItem(p: Player, id: ItemId, q = 1) {
    for (let i = 0; i < INV_SIZE && q > 0; i++) {
      if (p.save.inv[i] !== id) continue;
      const take = Math.min(q, this.qty(p, i)); q -= take;
      if (stacks(id) && p.save.invQ[i] > take) p.save.invQ[i] -= take; else { p.save.inv[i] = null; p.save.invQ[i] = 0; }
    }
    p.dirty = true;
  }
  dropGround(x: number, y: number, item: ItemId, q: number, owner: number | null, life = 200) {
    const g = { id: this.nextGround++, x, y, item, q, exp: this.tk + life, owner, publicAt: owner === null ? 0 : this.tk + 60 };
    this.ground.push(g); return g;
  }

  /** Locked items are never sold or dropped by accident (one at a time or in bulk). */
  isLocked(p: Player, id: ItemId) { return p.save.locked.includes(unnote(id)); }
  toggleLock(p: Player, slot: number) {
    const id = p.save.inv[slot]; if (!id) return; const base = unnote(id), L = p.save.locked;
    if (L.includes(base)) { L.splice(L.indexOf(base), 1); this.msg(p, `${ITEMS[base].name} is unlocked.`); }
    else { if (L.length >= 200) return this.msg(p, 'You can lock up to 200 kinds of item.', 'w'); L.push(base); this.msg(p, `${ITEMS[base].name} is locked: selling and dropping will leave it alone.`, 'g'); }
    p.dirty = true;
  }
  /** Tidy the cargo: gear, then food, then materials and the rest, alike items together. Stacks keep their sizes. */
  sortCargo(p: Player) {
    if (p.trade) return;
    const rank = (id: ItemId) => { const it = ITEMS[id]; return it.slot ? 0 : it.heal ? 1 : isNote(id) ? 3 : it.rare ? 4 : 2; };
    const items = p.save.inv.map((id, i) => id ? { id, q: p.save.invQ[i] || 0 } : null).filter((x): x is { id: ItemId; q: number } => !!x)
      .sort((a, b) => rank(a.id) - rank(b.id) || ITEMS[a.id].name.localeCompare(ITEMS[b.id].name));
    p.save.inv = Array.from({ length: INV_SIZE }, (_, i) => items[i]?.id ?? null);
    p.save.invQ = Array.from({ length: INV_SIZE }, (_, i) => items[i]?.q ?? 0);
    p.dirty = true;
  }
  itemOp(p: Player, slot: number, op: string) {
    const id = p.save.inv[slot]; if (!id) return;
    if (p.ui === 'trade') { if (op === 'offer') tradeOffer(this, p, slot); return; }
    const it = ITEMS[id];
    if ((op === 'drop' || op === 'dropAll' || op === 'sell' || op === 'sellAll') && this.isLocked(p, id)) return this.msg(p, `Your ${it.name.toLowerCase()} is locked. Right-click it and choose Unlock first.`, 'w');
    if (op === 'eat' && it.heal) {
      // at full health you can't eat, unless a quest is waiting for you to (the tutorial must never stall on a full health bar)
      if (p.save.hp >= p.maxHp && ![...this.active(p)].some(([, , st]) => st.k === 'eat')) return this.msg(p, 'Your health is already full.');
      const fh = Math.round(it.heal * (p.save.job === 'lifeweaver' ? 1.35 : p.save.job === 'medic' ? 1.2 : 1));
      p.save.inv[slot] = null; p.save.hp = Math.min(p.maxHp, p.save.hp + fh); p.cd = Math.max(p.cd, 2); p.dirty = true;
      this.msg(p, `You eat the ${it.name.toLowerCase()}. It restores ${fh} health.`, 'g');
      questEvent(this, p, { k: 'eat' });
    } else if (op === 'equip' && it.slot && it.tank && !tankOk(p.save, id)) {
      return this.msg(p, `Only pilots who have earned it may wear the ${it.name}. (${TANKS.find(t => t.id === it.tank)!.what})`, 'w');
    } else if (op === 'equip' && it.slot) {
      if (it.req && p.lvl(it.req[0]) < it.req[1] - (it.grade && p.save.job === 'heir' ? 10 : 0)) return this.msg(p, `You need ${SKILL_NAME[it.req[0]]} level ${it.req[1]} to equip that.`, 'w');
      const eq = p.save.eq, wep = eq.weapon ? ITEMS[eq.weapon] : null;
      // two-handed weapons and offhands can't be used together: the other one goes back into the cargo
      if (it.slot === 'weapon' && it.twoHand && eq.off) {
        const before = eq.weapon; p.save.inv[slot] = before; eq.weapon = id;
        if (!this.addItem(p, eq.off, 1, false)) { eq.weapon = before; p.save.inv[slot] = id; return this.msg(p, 'You need a free cargo slot to take your offhand off first.', 'w'); }
        eq.off = null; p.dirty = true; this.msg(p, `You equip the ${it.name.toLowerCase()} in both hands.`); questEvent(this, p, { k: 'equip' }); return;
      }
      if (it.slot === 'off' && wep?.twoHand) {
        const before = eq.off; p.save.inv[slot] = before; eq.off = id;
        if (!this.addItem(p, eq.weapon!, 1, false)) { eq.off = before; p.save.inv[slot] = id; return this.msg(p, 'You need a free cargo slot to put your two-handed weapon away first.', 'w'); }
        eq.weapon = null; p.dirty = true; this.msg(p, `You equip the ${it.name.toLowerCase()}.`); questEvent(this, p, { k: 'equip' }); return;
      }
      p.save.inv[slot] = eq[it.slot]; eq[it.slot] = id; p.dirty = true;
      this.msg(p, `You equip the ${it.name.toLowerCase()}.`);
      questEvent(this, p, { k: 'equip' });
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
      questEvent(this, p, { k: 'equip' });
    } else if (op === 'read' && SCROLLS[id]) {
      readScroll(this, p, id);
    } else if (op === 'summon' && it.pet) {
      p.save.inv[slot] = p.save.pet; p.save.invQ[slot] = 0; p.save.pet = id; p.dirty = true;
      this.msg(p, `${it.name} follows you now.`, 'g');
    } else if (op === 'drop') {
      const q = this.qty(p, slot); p.save.inv[slot] = null; p.save.invQ[slot] = 0; p.dirty = true; this.dropGround(p.x, p.y, id, q, null);
    } else if (op === 'dropAll') {
      const n = this.count(p, id); this.removeItem(p, id, n);
      if (stacks(id)) this.dropGround(p.x, p.y, id, n, null);
      else for (let k = 0; k < n; k++) this.dropGround(p.x, p.y, id, 1, null);
    } else if (op === 'sellAll' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "They won't pay for that.");
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.credits += it.value * n;
      this.msg(p, `You sell ${n} × ${it.name.toLowerCase()} for ${(it.value * n).toLocaleString()} credits.`);
    } else if (op === 'deposit' && p.ui === 'bank') {
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.bank[unnote(id)] = (p.save.bank[unnote(id)] || 0) + n;
      questEvent(this, p, { k: 'bank' });
    } else if (op === 'sell' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "They won't pay for that.");
      this.removeItem(p, id, 1); p.save.credits += it.value; p.dirty = true;
      this.msg(p, `You sell ${stacks(id) ? `one ${ITEMS[unnote(id)].name.toLowerCase()}` : `the ${it.name.toLowerCase()}`} for ${it.value} credits.`);
    }
  }
  unequip(p: Player, slot: EquipSlot) {
    const id = p.save.eq[slot]; if (!id) return;
    if (this.free(p) < 0) return this.msg(p, 'No room in your cargo.', 'w');
    p.save.eq[slot] = null; this.addItem(p, id, 1, false);
  }
  sellCargo(p: Player) {
    let total = 0, n = 0, kept = 0;
    // rare finds are kept: selling them should be a choice, not an accident
    p.save.inv.forEach((id, i) => { if (id && (ITEMS[id].rare || this.isLocked(p, id))) { kept++; return; } if (id && ITEMS[id].value) { const q = this.qty(p, i); total += ITEMS[id].value * q; n += q; p.save.inv[i] = null; p.save.invQ[i] = 0; } });
    if (!n) return this.msg(p, 'Nothing in your cargo that they will buy.');
    p.save.credits += total; p.dirty = true;
    this.msg(p, `You sell ${n} item${n === 1 ? '' : 's'} for ${total.toLocaleString()} credits.`, 'g');
    if (kept) this.msg(p, `You keep ${kept} locked or rare item${kept === 1 ? '' : 's'}. Sell ${kept === 1 ? 'it' : 'them'} one at a time if you really mean to.`);
  }
  withdraw(p: Player, id: ItemId, want: number, noted = false) {
    const have = p.save.bank[id] || 0; if (!have) return;
    let k = 0; const n = Math.min(want, have);
    if (stacks(id)) { if (this.addItem(p, id, n, false)) k = n; }
    else if (noted && isItem(`n:${id}`)) { if (this.addItem(p, `n:${id}`, n, false)) k = n; }
    else while (k < n && this.free(p) >= 0) { this.addItem(p, id, 1, false); k++; }
    if (!k) this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.bank[id] = have - k; if (!p.save.bank[id]) delete p.save.bank[id]; p.dirty = true;
  }
  buy(p: Player, id: ItemId) {
    const entry = SHOPS[p.uiQuest as ObjType]?.stock.find(s => s[0] === id); if (!entry) return;
    const price = entry[1];
    if (p.save.credits < price) return this.msg(p, "You can't afford that.", 'w');
    if (this.free(p) < 0 && !(stacks(id) && p.save.inv.includes(id))) return this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.credits -= price; this.addItem(p, id);
    this.msg(p, `You buy a ${ITEMS[id].name.toLowerCase()} for ${price} credits.`);
  }
  hasAll(p: Player, need: Record<ItemId, number>) { return Object.entries(need).every(([n, q]) => this.count(p, n) >= q); }
  startCraft(p: Player, station: Station, idx: number, n: number) {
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
  craftOne(p: Player, a: Extract<Action, { type: 'craft' }>) {
    const r = CRAFT[a.station][a.idx], skill = STATION_SKILL[a.station];
    if (hasTank(p.save, skill) && Math.random() < .1) this.msg(p, 'Your tank hums: you keep your materials this time.');
    else for (const [n, q] of Object.entries(r.need)) this.removeItem(p, n, q);
    const name = ITEMS[r.out].name.toLowerCase();
    if (a.station === 'galley' && Math.random() < burnChance(p.lvl(skill), r.lvl)) { this.addItem(p, 'burnt_food'); this.msg(p, `You burn the ${name}.`); }
    else {
      const out = heirGrade(this, p, r.out);
      this.addItem(p, out); this.gainXp(p, skill, r.xp);
      const an = /s$/.test(name) ? '' : /^[aeiou]/.test(name) ? 'an ' : 'a ';
      this.msg(p, `You ${a.station === 'galley' ? 'cook' : a.station === 'refinery' ? 'refine' : 'make'} ${an}${name}.`);
      questEvent(this, p, { k: 'make', item: r.out });
      jobEvent(this, p, 'make', r.out);
    }
    a.left--;
    p.anim = skill; p.animAt = a.obj.id; p.face = Math.sign(a.obj.x - p.x) || p.face;
  }

  // ---------- quests ----------
  *active(p: Player): Generator<[string, QuestState, Step]> {
    for (const [id, st] of Object.entries(p.save.quests)) { const d = QUESTS[id]; if (!st.done && d && d.steps[st.step]) yield [id, st, d.steps[st.step]]; }
  }








  // ---------- world bosses ----------
  bossSpots: [number, number][] | null = null;



  // ---------- social ----------
  clean(text: unknown) { return typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) : ''; }
  spam(p: Player) { const now = Date.now(); if (now - p.lastChat < 700) return true; p.lastChat = now; return false; }


  // ---------- xp ----------
  gainXp(p: Player, s: SkillId, amt: number) {
    if (s === 'agility' && !p.save.agility) return;
    if (p.save.job && (s === 'attack' || s === 'strength' || s === 'defence' || s === 'ranged')) jobXp(this, p, amt * .15);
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
      if (p.puzzle && this.tk > p.puzzle.until) puzzleDone(this, p, false);
      if (p.dial && this.tk >= p.dial.at) { const d = p.dial; p.dial = null; gateTravel(this, p, d.to, d.gate); continue; }
      this.move(p);
      if (!this.players.has(p.id)) continue;
      this.doAction(p);
      if (p.auto) this.autoTick(p);
      if ((this.tk + p.id) % 10 === 0) achTick(this, p);
      eventTick(this, p);
      if (this.tk % 3 === 0) checkVisits(this, p);
    }
    this.enemyTick();
    teleTick(this);
    dungeonTick(this);
    jobTick(this);
    // treasure drones vanish when their time runs out, or when their pilot leaves
    this.enemies = this.enemies.filter(e => {
      if (e.owner) return !e.dead && this.tk < e.until! && this.players.has(e.owner);
      if (ENEMY[e.kind].world) { if (e.dead) return false; if (this.tk >= e.until!) { this.hub.broadcastAll({ t: 'msg', text: `${ENEMY[e.kind].name} roars and leaps back into the sky. It got away this time.`, c: 'w' }); this.teles = []; return false; } }
      return true;
    });
    if (this.arena && this.arena.won && this.tk - this.arena.won > 300) for (const p of [...this.players.values()]) this.hub.leaveArena(p, false);
    this.broadcastState();
  }

  move(p: Player) {
    if (p.hop) { if (this.tk >= p.hop.at) land(this, p); return; }
    if (!p.path.length) { p.moveAcc = 0; return; }
    p.moveAcc += p.speed * (p.hasteUntil >= this.tk ? 2 : 1);
    let n = Math.floor(p.moveAcc); p.moveAcc -= n;
    for (; n > 0 && p.path.length; n--) {
      const [nx, ny] = p.path[0];
      if (!this.world.passable(nx, ny)) { p.path = []; break; }
      if (nx !== p.x) p.face = Math.sign(nx - p.x);
      p.x = nx; p.y = ny; p.path.shift();
      onStep(this, p, nx, ny);
      const a = p.action; if (a && a.type === 'fight' && this.inReach(p, p.x, p.y, a.e)) { p.path = []; break; }
    }
  }

  doAction(p: Player) {
    const a = p.action; if (!a) { if (!p.hop) p.anim = null; return; }
    if (a.type === 'take') {
      const g = a.g;
      if (!this.ground.includes(g)) { p.action = null; return; }
      if (p.x !== g.x || p.y !== g.y || p.path.length) return;
      p.action = null;
      if (g.owner !== null && g.owner !== p.id && this.tk < g.publicAt) return this.msg(p, "That isn't yours yet.");
      if (g.item !== 'credits' && this.free(p) < 0 && !(stacks(g.item) && p.save.inv.includes(g.item))) return this.cargoFull(p);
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
      if (o.from && o.cave) {
        p.action = null; const rev = p.x === o.to![0] && p.y === o.to![1]; if (!rev && (p.x !== o.from[0] || p.y !== o.from[1])) return;
        p.hop = { obj: o, at: this.tk + 2, rev }; p.path = []; p.anim = 'agility'; p.animAt = o.id; p.face = Math.sign((o.to![0] - o.from[0]) * (rev ? -1 : 1)) || p.face; return;
      }
      if (o.from) { p.action = null; if (p.x === o.from[0] && p.y === o.from[1]) obstacle(this, p, o); return; }
      if (cheb(p.x, p.y, o.x, o.y) !== 1) { this.pathAdj(p, o.x, o.y); return; }
      p.face = Math.sign(o.x - p.x) || p.face;
      switch (o.type) {
        case 'shrine': p.action = null; return shrine(this, p, o);
        case 'cave': if (entrance(this, p, o, a.started)) a.started = true; else { p.action = null; p.anim = null; } return;
        case 'tablet': p.action = null; return readTablet(this, p, o);
        case 'cave_vault': p.action = null; return openVault(this, p, o);
        case 'cave_bonus': p.action = null; return openBonus(this, p, o);
        case 'debris': p.action = null; return debris(this, p, o);
        case 'lair': p.action = null; return lair(this, p, o);
        case 'derelict': p.action = null; return derelict(this, p, o);
        case 'void_tear': case 'light_altar': case 'vael_forge': p.action = null; return secret(this, p, o);
        case 'exit': p.action = null; return this.hub.leaveArena(p, false);
        case 'stargate': case 'supergate': p.action = null; return useGate(this, p, o);
      }
      const ui = a.alt && d.alt ? d.alt.ui : d.ui;
      if (ui) {
        p.action = null; questEvent(this, p, { k: 'use', obj: o.type });
        if (ui === 'pads') openPads(this, p, o);
        else if (ui === 'shop') this.setUi(p, 'shop', o.type);
        else if (ui === 'jobs') { ensureJobs(this, p); this.setUi(p, 'jobs'); }
        else if (ui === 'med') {
          if (p.save.hp >= p.maxHp) this.msg(p, 'The med pod scans you. No damage found.');
          else { p.save.hp = p.maxHp; p.dirty = true; this.msg(p, 'The med pod hums. You are fully healed.', 'g'); }
        } else if (ui === 'quest') talk(this, p, o.type);
        else this.setUi(p, ui);
        return;
      }
      if (!d.skill || !d.loot) { p.action = null; return; }
      if (this.depleted.has(o.id)) { p.action = null; p.anim = null; if (!p.auto || !this.autoNext(p)) this.msg(p, `The ${d.name.toLowerCase()} has been picked clean.`); return; }
      if (p.lvl(d.skill) < d.lvl!) { this.msg(p, `You need ${SKILL_NAME[d.skill]} level ${d.lvl} to ${d.act.toLowerCase()} this.`, 'w'); p.action = null; return; }
      if (d.skill === 'arch' && !canDig(this, p)) { p.action = null; p.anim = null; if (p.auto) p.autoKind = null; return; }
      if (this.free(p) < 0) { p.action = null; p.anim = null; return this.cargoFull(p); }
      const verb = d.skill === 'arch' ? 'dig up' : d.skill === 'mining' ? 'mine' : d.skill === 'salvage' ? 'salvage' : 'pick';
      if (!a.started) { a.started = true; this.msg(p, d.skill === 'arch' ? 'You kneel and start brushing the dust away...' : d.skill === 'mining' ? 'You start the drill...' : d.skill === 'salvage' ? 'You start cutting into the wreck...' : 'You start searching the patch...'); }
      p.anim = d.skill; p.animAt = o.id;
      const chance = Math.min(.9, Math.max(.25, .32 + (p.lvl(d.skill) - d.lvl!) * .025)) + p.stats().gatherPct / 100;
      if (Math.random() < chance) {
        const it = pick(d.loot);
        this.addItem(p, it); this.gainXp(p, d.skill, d.xp!);
        if (hasTank(p.save, d.skill) && Math.random() < .1 && this.free(p) >= 0) { this.addItem(p, it); this.msg(p, 'Your tank hums: you get a second one!'); }
        this.msg(p, `You ${verb} some ${ITEMS[it].name.toLowerCase()}.`);
        if (d.skill === 'arch') siteFound(this, p, o, d.lvl!);
        questEvent(this, p, { k: 'gather', item: it });
        jobEvent(this, p, 'gather', o.type);
        const lk = 1 + p.stats().luck / 100, rare = rollRare(d.skill, d.lvl!, p.lvl(d.skill), Math.random() / lk, Math.random() / lk);
        if (rare) this.rareFind(p, rare, d.skill);
        // the opening campaign's promise: the second cobalt you ever mine for Vale holds a rare find, and everyone hears
        else if (it === 'cobalt' && !p.save.stats.firstRare && p.save.quests.cobalt && !p.save.quests.cobalt.done && p.save.quests.cobalt.step === 0 && p.save.quests.cobalt.n >= 2) { p.save.stats.firstRare = 1; this.rareFind(p, 'void_opal', 'mining'); }
        if (d.skill === 'mining' && Math.random() < (1 + p.stats().luck / 100) * (1 + p.lvl('mining') / 99) / 2500) {
          // sheer luck: an Insight gem (xp in every skill) in the rock
          const L = d.lvl!, tier = L < 30 ? 1 : L < 60 ? 2 : L < 90 ? 3 : Math.random() < .15 ? 4 : 3, gem = `gem_insight_${tier}`;
          this.giveOrBank(p, gem); this.send(p, { t: 'rare', item: gem });
          this.msg(p, `Sheer luck! A ${ITEMS[gem].name.toLowerCase()} was hiding in the rock.`, 'r');
          if (tier >= 3) this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found a ${ITEMS[gem].name} while mining!`, c: 'r' });
        }
        const seedC = d.skill === 'forage' ? CROPS.find(c => c.from === o.type) : null; if (seedC && Math.random() < 1 / 12) { this.giveOrBank(p, seedC.seed); this.msg(p, `You find a ${ITEMS[seedC.seed].name.toLowerCase()}.`); }
        const sp = d.skill === 'mining' ? 'pet_golem' : d.skill === 'forage' ? 'pet_sprout' : d.skill === 'salvage' ? 'pet_scrapper' : null; if (sp) rollPet(this, p, sp, 4000);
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
  cargoFull(p: Player) {
    if (p.auto) { p.auto = false; p.autoLoot = []; this.send(p, { t: 'auto', on: false }); this.msg(p, 'Your cargo hold is full, so auto mode has stopped.', 'w'); }
    else this.msg(p, 'Your cargo hold is full. Visit your storage locker.', 'w');
  }
  /** Auto mode: after a node runs dry, walk to the nearest one of the same kind. */
  autoNext(p: Player) {
    const t = p.autoKind?.node; if (!t) return false;
    const next = this.world.objs.filter(o => o.type === t && !this.depleted.has(o.id) && cheb(o.x, o.y, p.x, p.y) <= 16).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0];
    if (!next) return false;
    this.useObj(p, next); return true;
  }
  /** Auto mode between actions: eat when hurt, pick up your loot, then find the next enemy of the same kind. */
  autoTick(p: Player) {
    if (p.save.eatAt > 0 && p.save.hp < p.maxHp * p.save.eatAt / 100) {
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
    // gathering: when every node nearby was picked clean at once, keep checking until one grows back
    const node = p.autoKind?.node;
    if (node) {
      const d = OBJ[node];
      if (this.free(p) < 0 || (d.skill && p.lvl(d.skill) < (d.lvl ?? 1))) return;
      if (this.autoNext(p)) { p.autoWait = false; return; }
      if (!p.autoWait) { p.autoWait = true; this.msg(p, `Auto mode: waiting for the ${d.name.toLowerCase()} nearby to grow back.`); }
      return;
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
    this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found ${a} ${name} while ${skill === 'mining' ? 'mining' : skill === 'salvage' ? 'salvaging' : skill === 'arch' ? 'digging' : 'foraging'} on ${WORLDS[this.home].name}!`, c: 'r' });
  }

  kill(e: Enemy, killer: Player) {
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
    if (Math.random() < (E.boss ? .35 : 1 / 300) * luck) drops.push(this.dropGround(e.x, e.y, gemFor(this, E.lvl, E.boss ? 1 : 0), 1, top, 400).id);
    if (e.kind === 'goldbot') {
      const cb = combatLevel(killer.save.xp);
      drops.push(this.dropGround(e.x, e.y, 'credits', 300 + cb * 60, top, 400).id, this.dropGround(e.x, e.y, gemFor(this, cb, 1), 1, top, 400).id);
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
      questEvent(this, p, { k: E.boss ? 'boss' : 'kill', enemy: e.kind });
      if (E.boss && (e.dmg.has(p.id) || this.arena)) { p.save.kc[e.kind] = (p.save.kc[e.kind] || 0) + 1; p.dirty = true; const pet = `pet_${e.kind}`; if (PETS[pet]) rollPet(this, p, pet, 40); }
      if (e.dmg.has(p.id) || this.arena) bountyKill(this, p, e.kind);
      if (E.boss && (e.dmg.has(p.id) || this.arena)) rollScroll(this, p, e.kind);
      if (e.kind === 'goldbot' && p.id === e.owner) { p.save.stats.drones = (p.save.stats.drones || 0) + 1; rollPet(this, p, 'pet_goldbot', 12); }
      jobEvent(this, p, E.boss ? 'boss' : 'kill', e.kind);
      if (p.auto && p.id === top) p.autoLoot = drops.slice();
    }
    if (E.boss && this.dtier) {
      dungeonLoot(this, crew);
      this.hub.broadcastAll({ t: 'msg', text: `★ ${[...crew].map(p => p.name).join(', ')} cleared ${DUNGEONS[this.dtier].name}!`, c: 'y' });
      this.teles = [];
      if (this.arena) { this.arena.won = this.tk; this.broadcast({ t: 'msg', text: 'The Derelict falls silent. Take the hatch in the first room to leave.', c: 'g' }); }
    } else if (E.world) {
      worldBossLoot(this, e, crew);
      this.hub.broadcastAll({ t: 'msg', text: `★ ${E.name} has fallen on ${WORLDS[this.home].name}! ${crew.size} pilot${crew.size === 1 ? '' : 's'} shared the loot.`, c: 'y' });
      this.teles = [];
    } else if (E.boss) {
      this.hub.broadcastAll({ t: 'msg', text: `${[...crew].map(p => p.name).join(', ')} destroyed ${E.name}! The loot goes to ${this.players.get(top)?.name ?? killer.name}.`, c: 'y' });
      this.teles = [];
      if (this.arena) { this.arena.won = this.tk; this.broadcast({ t: 'msg', text: 'The arena falls quiet. Pick up the loot, then take the way out at the south edge.', c: 'g' }); }
    }
    e.dmg.clear();
  }

  occupied(x: number, y: number) {
    if (this.enemies.some(e => !e.dead && e.x === x && e.y === y)) return true;
    for (const p of this.players.values()) if (p.x === x && p.y === y) return true;
    return false;
  }

  enemyTick() {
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
          else if (this.tk >= e.teleAt) { castTele(this, e); e.teleAt = this.tk + E.tele.every; }
        }
        if (dist === 1) { if (--e.cd <= 0) { e.cd = E.spd; this.enemyHit(e, t); } }
        else this.step(e, t);
      } else if (Math.random() < .12) {
        const [dx, dy] = DIRS[Math.floor(Math.random() * 8)], nx = e.x + dx, ny = e.y + dy;
        if (this.world.passable(nx, ny) && !this.occupied(nx, ny) && cheb(nx, ny, e.hx, e.hy) <= (E.boss ? 2 : 4)) { if (dx) e.face = dx; e.x = nx; e.y = ny; }
      }
    }
  }
  step(e: Enemy, t: Player) {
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
  enemyHit(e: Enemy, p: Player) {
    const E = ENEMY[e.kind], st = p.stats();
    e.swing = true;
    // evasion first (armour type, offhand, Agility), then the usual attack-against-defence roll
    if (Math.random() * 100 < st.evasion) { this.splats.push({ on: 'p', id: p.id, d: 0, dodge: true }); this.fightBack(p, e); return; }
    const hit = Math.random() < hitChance((E.att + 8) * 64, (p.lvl('defence') + 8) * (64 + st.armour));
    const raw = hit ? 1 + Math.floor(Math.random() * E.max) : 0;
    this.damage(p, e, raw ? Math.max(1, Math.round(raw * (1 - st.dr / 100))) : 0);
  }
  fightBack(p: Player, e: Enemy) { if (!p.action && !p.path.length && !p.trade && !p.hop && !p.puzzle) p.action = { type: 'fight', e }; }
  /** Boss fights in the opening campaign hit softer and warn longer (see startArena). */
  soft = { dmg: 1, warn: 0 };
  damage(p: Player, e: Enemy, dmg: number, tele = false) {
    if (this.soft.dmg !== 1 && dmg > 0) dmg = Math.max(1, Math.round(dmg * this.soft.dmg));
    dmg = jobShield(this, p, dmg, tele);
    p.save.hp = Math.max(0, p.save.hp - dmg); p.dirty = true;
    this.splats.push({ on: 'p', id: p.id, d: dmg });
    this.fightBack(p, e);
    if (p.save.hp <= 0 && !stabilise(this, p)) this.die(p);
  }
  die(p: Player) {
    this.broadcast({ t: 'msg', text: `${p.name} was knocked out and beamed home.` });
    p.save.hp = p.maxHp; p.path = []; this.stop(p); p.puzzle = null; p.course = null; p.dial = null;
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    // during the opening campaign a knockout is a lesson: nothing is lost, and the lair is right there to try again
    if (!p.save.quests.hollow?.done) this.msg(p, 'Knocked out, but you keep everything. Heal up (the med pod in the outpost is instant) and try again.', 'g');
    if (this.arena) return this.hub.leaveArena(p, true);
    this.msg(p, this.mapId === 'kessra' ? 'Your suit beacon fires and pulls you back to Haven Outpost.' : 'Your suit beacon fires and pulls you back to base.', 'w');
    [p.x, p.y] = this.respawnPoint();
  }

  job(p: Player): JobId | null { return p.save.job as JobId | null; }
  near(p: Player, r: number) { return [p, ...this.hub.groupMates(p).filter(q => q.game === this && cheb(q.x, q.y, p.x, p.y) <= r)]; }
  sendCds(p: Player) { this.send(p, { t: 'cds', cds: p.cds, tk: this.tk }); }
  releaseJob(name: string, id: JobId) { const list = meta.jobs[id]; if (!list) return; meta.jobs[id] = list.filter(n => n !== name); touchMeta(); }
  turrets: { x: number; y: number; owner: number; until: number; next: number; max: number }[] = [];


  // ---------- network state ----------
  broadcastState() {
    const players: PlayerView[] = [...this.players.values()].map(p => {
      const l = p.save.look;
      return {
        id: p.id, name: p.name, x: p.x, y: p.y, face: p.face, hp: p.save.hp, max: p.maxHp, cb: combatLevel(p.save.xp),
        pet: p.save.pet, anim: p.anim, animAt: p.animAt, w: p.save.eq.weapon, a: p.save.eq.body, h: p.save.eq.head, l: p.save.eq.legs, o: p.save.eq.off, bk: p.save.eq.back,
        swing: p.swing, shot: p.shotAt, fight: p.action?.type === 'fight', tg: p.action?.type === 'fight' ? p.action.e.id : -1, cleave: p.cleave, off2: p.offSwing,
        look: [l.skin, l.suit, l.accent, l.head, l.body, l.scarf, l.pack], ag: p.save.agility ? p.lvl('agility') : 0, hop: p.hop ? p.hop.obj.id : -1,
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
      if (p.dirty) { p.dirty = false; this.send(p, { t: 'self', save: p.save }); if (p.trade) sendTrade(this, p.trade); }
    }
  }
}

/** "Scrap drone" -> "The scrap drone", "The Hollow Queen" stays as it is. */
export function the(n: string) { return n.startsWith('The ') ? n : 'The ' + n.toLowerCase(); }
export const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export function hitChance(att: number, def: number) { return att > def ? 1 - (def + 2) / (2 * (att + 1)) : att / (2 * (def + 1)); }
export function pick(loot: [ItemId, number][]): ItemId { let r = Math.random(); for (const [id, w] of loot) { if ((r -= w) <= 0) return id; } return loot[loot.length - 1][0]; }
export function unlockText(s: SkillId, L: number) {
  if (s === 'agility') {
    const c = Object.values(COURSES).find(c => c.lvl === L); if (c) return `You can now run the ${c.name}.`;
    const g = SHRINE_LVL.indexOf(L); if (g >= 0) return `A new glyph shrine is within your reach.`;
    const cv = Object.values(CAVES).find(c => c.agil === L); if (cv) return `You are agile enough for ${cv.name}.`;
    return `You move a little faster now.`;
  }
  if (s === 'arch') { const cv = Object.values(CAVES).find(c => c.arch === L); if (cv) return `You can now unseal ${cv.name} (it needs Agility ${cv.agil} to get through), near ${cv.near}.`; }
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
export interface Group { leader: string; members: string[] }
/** All three worlds and every boss arena on one server. Chat, friends and groups span them all. */
export class Universe implements Hub {
  games: Record<WorldId, Game>;
  arenas = new Set<Game>();
  groups: Group[] = [];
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
    // the opening campaign's bosses scale to the group: the echo for groups, and the real Queen while anyone is still in the campaign
    const n = crew.length, scale = (mult: number) => { for (const e of arena.enemies) if (e.kind === boss) { e.mhp = Math.round(ENEMY[boss].hp * mult); e.hp = e.mhp; } };
    if (boss === 'queen_echo') scale(1 + .6 * (n - 1));
    if (boss === 'queen' && crew.some(q => !q.save.quests.hollow?.done)) { scale(CAMPAIGN_QUEEN.hp + CAMPAIGN_QUEEN.perPilot * (n - 1)); arena.soft = { dmg: CAMPAIGN_QUEEN.dmg, warn: CAMPAIGN_QUEEN.warn }; }
    const [cx, cy] = ARENA_CENTER;
    const st = arena.world.start;
    crew.forEach((q, i) => {
      from.release(q);
      arena.receive(q, st ? [st[0] - 2 + (i % 5), st[1]] : [cx - 2 + (i % 5), cy + 8], st ? (q === leader ? 'You climb through the hatch into the Derelict.' : `${leader.name} leads your group into the Derelict.`) : q === leader ? `You enter the arena. ${ENEMY[boss].name} wakes!` : `${leader.name} leads your group into the arena. ${ENEMY[boss].name} wakes!`);
    });
  }
  startCave(crew: Player[], id: CaveId, from: Game, exit: [number, number]) {
    const g = new Game(`cave_${id}`, this, { boss: null, origin: from, exit, won: 0 }); this.arenas.add(g);
    crew.forEach((q, i) => { from.release(q); g.receive(q, [g.world.start![0], g.world.start![1] - 1 + (i % 3)], i ? `You squeeze into ${CAVES[id].name} behind ${crew[0].name}.` : `You breathe out and squeeze into ${CAVES[id].name}.`); });
  }
  leaveArena(p: Player, knockedOut: boolean) {
    const arena = p.game; if (!arena.arena) return;
    const back = arena.arena.origin;
    arena.release(p);
    if (!arena.players.size) this.arenas.delete(arena);
    back.receive(p, knockedOut ? back.respawnPoint() : arena.arena.exit, knockedOut ? 'You were knocked out. Your suit beacon pulls you back to base.' : arena.cave ? 'You squeeze back out into the open.' : 'You leave the arena.');
  }
  // ---------- groups ----------
  groupOf(p: Player) { const n = p.name.toLowerCase(); return this.groups.find(g => g.members.some(m => m.toLowerCase() === n)); }
  groupMates(p: Player) { const g = this.groupOf(p); if (!g) return []; return g.members.filter(m => m.toLowerCase() !== p.name.toLowerCase()).map(m => this.byName(m)).filter((q): q is Player => !!q); }
  isLeader(p: Player) { const g = this.groupOf(p); return !g || g.leader.toLowerCase() === p.name.toLowerCase(); }
  removeFromGroup(p: Player, quiet = false) {
    const g = this.groupOf(p); if (!g) return;
    g.members = g.members.filter(m => m.toLowerCase() !== p.name.toLowerCase());
    if (g.leader.toLowerCase() === p.name.toLowerCase()) g.leader = g.members[0] ?? '';
    for (const q of this.members(g)) q.game.msg(q, `${p.name} left the group.${g.members.length > 1 && g.leader ? ` ${g.leader} leads now.` : ''}`);
    if (g.members.length < 2) { for (const q of this.members(g)) q.game.send(q, { t: 'group', members: null }); this.groups = this.groups.filter(x => x !== g); }
    if (!quiet) p.game.send(p, { t: 'group', members: null });
  }
  members(g: Group) { return g.members.map(m => this.byName(m)).filter((q): q is Player => !!q); }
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
  sendGroups() {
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
  wbossEnemy() { if (!this.wboss) return null; return this.games[this.wboss.world].enemies.find(e => e.id === this.wboss!.id && !e.dead) ?? null; }
  /** When the next world boss is due (ms), or 0 if they are switched off. */
  nextBoss() { return process.env.NO_WORLD_BOSS ? 0 : meta.nextBoss; }
  wbossView() {
    const e = this.wbossEnemy(); if (!e || !this.wboss) return null;
    const g = this.games[this.wboss.world];
    return { world: this.wboss.world, kind: e.kind, x: e.x, y: e.y, hp: e.hp, max: ENEMY[e.kind].hp, until: Date.now() + (e.until! - g.tk) * TICK_MS };
  }
  worldBossTick() {
    const now = Date.now();
    if (this.wboss) {
      if (this.wbossEnemy()) { if (this.tk % 5 === 0) this.broadcastAll({ t: 'wboss', b: this.wbossView() }); return; }
      this.wboss = null; meta.nextBoss = now + (120 + Math.random() * 60) * 60000; touchMeta();
      this.broadcastAll({ t: 'wboss', b: null, next: this.nextBoss() }); return;
    }
    if (!meta.nextBoss) { meta.nextBoss = now + 20 * 60000; touchMeta(); }
    if (now < meta.nextBoss || process.env.NO_WORLD_BOSS) return;
    this.spawnWorldBoss();
  }
  /** Land a world boss now (the scheduler calls this; tests can too). */
  spawnWorldBoss(world?: WorldId) {
    const turn: WorldId[] = ['kessra', 'vesper', 'zenith'], w = world ?? turn[meta.bossTurn++ % turn.length]; touchMeta();
    const kind = (WORLD_BOSS[w] ?? WORLD_BOSS.zenith!).kind, e = landWorldBoss(this.games[w], kind, 40);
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
  sendMarket() { for (const p of this.all()) if (p.ui === 'market') marketView(p.game, p); }
  persistAll() { for (const g of this.allGames()) g.persistAll(); }
  get tk() { return this.games.kessra.tk; }
}

/** Hiscores, from every saved pilot (online pilots' saves are flushed every 15 seconds). */
let hsCache: { at: number; rows: { name: string; total: number; cb: number; lv: Record<string, number>; xp: number }[] } = { at: 0, rows: [] };
export function hiscores() {
  if (Date.now() - hsCache.at < 30000) return hsCache.rows;
  const rows = allSaves().map(({ name, save }) => ({ name, total: totalLevel(save), cb: combatLevel(save.xp), xp: Math.round(Object.values(save.xp).reduce((a, b) => a + b, 0)),
    lv: Object.fromEntries(SKILLS.map(([k]) => [k, levelOf(save.xp[k], k)])) }));
  rows.sort((a, b) => b.total - a.total || b.xp - a.xp);
  hsCache = { at: Date.now(), rows: rows.slice(0, 200) }; return hsCache.rows;
}
