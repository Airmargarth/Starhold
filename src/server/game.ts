// The authoritative game simulation. Everything that matters happens here, one tick every 600 ms.
// Browsers only send intentions ("walk there", "mine that"); the server decides what actually happens.
import { WebSocket } from 'ws';
import {
  CRAFT, ENEMY, EQUIP_SLOTS, INV_SIZE, ITEMS, accuracy, maxHit, rollRare, OBJ, QUESTS, SHOPS, SKILL_NAME, STATION_SKILL, START, armourTotal, burnChance, combatLevel, isItem, levelOf, questFor,
  type EnemyKind, type EquipSlot, type ItemId, type ObjType, type PlayerSave, type QuestState, type SkillId, type Station, type UiKind,
} from '../shared/data.ts';
import { DIRS, PAD_NAMES, WORLDS, WORLD_ORDER, World, cheb, los, type PadId, type WorldId, type WorldObj } from '../shared/world.ts';
import type { C2S, EnemyView, GroundView, PlayerView, S2C, Splat, TradeView } from '../shared/protocol.ts';
import { accountName, store } from './store.ts';

interface Enemy { id: number; kind: EnemyKind; x: number; y: number; hx: number; hy: number; hp: number; cd: number; dead: boolean; resp: number; target: number | null; face: number; swing: boolean; dmg: Map<number, number>; hits: number }
interface Ground { id: number; x: number; y: number; item: ItemId; q: number; exp: number; owner: number | null; publicAt: number }
type Action =
  | { type: 'obj'; obj: WorldObj; started: boolean; alt: boolean }
  | { type: 'fight'; e: Enemy }
  | { type: 'take'; g: Ground }
  | { type: 'craft'; station: Station; idx: number; left: number; obj: WorldObj; next: number };
interface Trade { a: Player; b: Player; offer: Map<number, { slots: number[]; credits: number }>; ok: Set<number>; stage: 1 | 2 }

const RUN_STEPS = 2;      // tiles per tick
const TRADE_RANGE = 6;    // tiles
const MAX_FRIENDS = 50;
const PAD_FARE = 15;
/** Changes on every deploy, so browsers can tell when to reload. */
export const VERSION = process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) || Date.now().toString(36);

export class Player {
  path: [number, number][] = [];
  action: Action | null = null;
  cd = 0; face = 1; anim: SkillId | null = null; animAt = -1; swing = false; shotAt = -1;
  ui: UiKind | null = null; uiQuest: string | null = null; dirty = true; lastChat = 0;
  tradeReq: { to: number; at: number } | null = null; trade: Trade | null = null;
  x: number; y: number;
  constructor(public id: number, public name: string, public save: PlayerSave, public ws: WebSocket) {
    [this.x, this.y] = save.pos;
  }
  lvl(s: SkillId) { return levelOf(this.save.xp[s]); }
  get maxHp() { return this.lvl('hull'); }
  quest(id: string): QuestState { return this.save.quests[id] ||= { stage: 0, kills: {} }; }
}

/** What a single world's Game needs from the rest of the universe: everyone online, and moving between worlds. */
export interface Hub {
  all(): Iterable<Player>;
  broadcastAll(m: S2C): void;
  sendOnline(): void;
  transfer(p: Player, to: WorldId): void;
}
let nextPlayer = 1; // ids are unique across all worlds

export class Game {
  world: World;
  hub: Hub;
  players = new Map<number, Player>();
  enemies: Enemy[];
  depleted = new Map<number, number>(); // object id -> respawn tick
  ground: Ground[] = [];
  splats: Splat[] = [];
  tk = 0;
  private nextGround = 1;

  constructor(worldId: WorldId = 'kessra', hub?: Hub) {
    this.world = new World(worldId);
    // on its own (as in the tests) a Game is its own little universe
    this.hub = hub ?? { all: () => this.players.values(), broadcastAll: m => this.broadcast(m), sendOnline: () => this.broadcast({ t: 'online', names: [...this.players.values()].map(p => p.name) }), transfer: () => {} };
    this.enemies = this.world.spawns.map(s => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, hx: s.x, hy: s.y, hp: ENEMY[s.kind].hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), hits: 0 }));
  }

  // ---------- connections ----------
  join(ws: WebSocket, name: string, save: PlayerSave, token = '') {
    for (const p of this.players.values()) if (p.name.toLowerCase() === name.toLowerCase()) {
      this.send(p, { t: 'kicked', reason: 'You logged in from another window or device.' });
      this.leave(p); p.ws.close();
    }
    save.world = this.world.id;
    if (!this.world.walkable(save.pos[0], save.pos[1])) save.pos = this.world.nearestOpen(save.pos[0], save.pos[1]) ?? this.respawnPoint();
    save.hp = Math.max(1, Math.min(levelOf(save.xp.hull), save.hp | 0));
    const p = new Player(nextPlayer++, name, save, ws);
    this.players.set(p.id, p);
    this.send(p, { t: 'welcome', id: p.id, name, save: p.save, token, version: VERSION });
    this.hub.broadcastAll({ t: 'msg', text: `${name} has landed on ${WORLDS[this.world.id].name}.`, c: 'g' });
    this.hub.sendOnline();
    return p;
  }
  /** Where pilots appear after being knocked out, or if their saved spot is no longer walkable. */
  respawnPoint(): [number, number] {
    if (this.world.id === 'kessra') return [...START];
    const pad = this.world.pads[0]; return pad ? this.world.spotNear(pad.obj) : [...START];
  }
  /** Take a pilot out of this world quietly, to send them through a stargate. */
  release(p: Player) {
    this.cancelTrade(p, `${p.name} stepped through the stargate.`);
    this.players.delete(p.id);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
  }
  /** Receive a pilot from another world, next to this world's stargate. */
  receive(p: Player) {
    p.save.world = this.world.id; p.path = []; p.action = null; p.anim = null; p.ui = null; p.uiQuest = null; p.cd = 0;
    [p.x, p.y] = this.world.gate ? this.world.spotNear(this.world.gate) : this.respawnPoint();
    this.players.set(p.id, p);
    this.send(p, { t: 'world', id: this.world.id, save: p.save });
    this.msg(p, `You step through the stargate and arrive on ${WORLDS[this.world.id].name}.`, 'y');
  }
  leave(p: Player) {
    if (!this.players.has(p.id)) return;
    this.cancelTrade(p, `${p.name} left the game.`);
    this.persist(p);
    this.players.delete(p.id);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    this.hub.broadcastAll({ t: 'msg', text: `${p.name} has left.` });
    this.hub.sendOnline();
  }
  persist(p: Player) { p.save.pos = [p.x, p.y]; store(p.name, p.save); }
  persistAll() { for (const p of this.players.values()) this.persist(p); }

  send(p: Player, m: S2C) { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(m)); }
  broadcast(m: S2C) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  msg(p: Player, text: string, c?: 'g' | 'w' | 'y' | 'r') { this.send(p, { t: 'msg', text, c }); }
  sendOnline() { this.hub.sendOnline(); }
  private byName(name: string) { const n = name.toLowerCase(); for (const p of this.hub.all()) if (p.name.toLowerCase() === n) return p; return undefined; }

  // ---------- input ----------
  handle(p: Player, m: C2S) {
    const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    switch (m.t) {
      case 'walk': if (int(m.x, 0, 999) && int(m.y, 0, 999)) this.walk(p, m.x, m.y); break;
      case 'obj': if (int(m.id, 0, this.world.objs.length - 1)) this.useObj(p, this.world.objs[m.id], !!m.alt); break;
      case 'travel': if (p.ui === 'pads' && typeof m.to === 'string') this.travel(p, m.to as PadId); break;
      case 'gate': if (p.ui === 'gate' && WORLD_ORDER.includes(m.to as WorldId)) this.useGate(p, m.to as WorldId); break;
      case 'attack': { const e = this.enemies.find(e => e.id === m.id && !e.dead); if (e) this.attack(p, e); break; }
      case 'take': { const g = this.ground.find(g => g.id === m.id); if (g) this.take(p, g); break; }
      case 'item': if (int(m.slot, 0, INV_SIZE - 1)) this.itemOp(p, m.slot, m.op); break;
      case 'unequip': if (EQUIP_SLOTS.includes(m.slot) && p.ui !== 'trade') this.unequip(p, m.slot); break;
      case 'withdraw': if (p.ui === 'bank' && isItem(m.item) && int(m.n, 1, 1e9)) this.withdraw(p, m.item, m.n); break;
      case 'depositAll': if (p.ui === 'bank') { for (const id of p.save.inv) if (id) p.save.bank[id] = (p.save.bank[id] || 0) + 1; p.save.inv.fill(null); p.dirty = true; } break;
      case 'sellCargo': if (p.ui === 'shop') this.sellCargo(p); break;
      case 'buy': if (p.ui === 'shop' && isItem(m.item)) this.buy(p, m.item); break;
      case 'craft': if (m.station in CRAFT && p.ui === m.station && int(m.idx, 0, CRAFT[m.station].length - 1) && int(m.n, 1, 28)) this.startCraft(p, m.station, m.idx, m.n); break;
      case 'quest': if (p.ui === 'quest' && p.uiQuest === m.q && QUESTS[m.q]) this.quest(p, m.q, m.op); break;
      case 'style': if (m.v === 'attack' || m.v === 'strength' || m.v === 'defence') { p.save.style = m.v; p.dirty = true; } break;
      case 'chat': this.chat(p, m.text); break;
      case 'pm': this.pm(p, m.to, m.text); break;
      case 'friend': this.friend(p, m.op, m.name); break;
      case 'trade': this.tradeMsg(p, m); break;
      case 'close': this.setUi(p, null); break;
    }
  }

  private setUi(p: Player, kind: UiKind | null, q: string | null = null) {
    if (p.ui === kind && p.uiQuest === q) return;
    if (p.ui === 'trade' && kind !== 'trade') this.cancelTrade(p, `${p.name} declined the trade.`);
    p.ui = kind; p.uiQuest = q;
    this.send(p, { t: 'ui', kind, q: q ?? undefined });
  }
  private stop(p: Player) { this.setUi(p, null); p.action = null; p.anim = null; }

  private walk(p: Player, x: number, y: number) {
    this.stop(p);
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
  private useObj(p: Player, o: WorldObj, alt = false) { this.stop(p); p.action = { type: 'obj', obj: o, started: false, alt }; this.pathAdj(p, o.x, o.y); }
  private attack(p: Player, e: Enemy) { this.stop(p); p.action = { type: 'fight', e }; this.pathReach(p, e); }
  /** Weapon reach: 1 for melee, the gun's range for ranged weapons. */
  private reach(p: Player) { const w = p.save.eq.weapon; return (w && ITEMS[w]?.range) || 1; }
  private inReach(p: Player, x: number, y: number, e: Enemy) {
    const r = this.reach(p), d = cheb(x, y, e.x, e.y);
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
  private free(p: Player) { return p.save.inv.indexOf(null); }
  private freeCount(p: Player) { return p.save.inv.filter(x => x === null).length; }
  private count(p: Player, id: ItemId) { return p.save.inv.filter(x => x === id).length; }
  addItem(p: Player, id: ItemId, q = 1) {
    if (id === 'credits') { p.save.credits += q; p.dirty = true; return true; }
    for (let k = 0; k < q; k++) { const i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; }
    p.dirty = true; return true;
  }
  /** Give an item, or put it in the locker if the cargo hold is full. */
  private giveOrBank(p: Player, id: ItemId) {
    if (this.addItem(p, id)) return;
    p.save.bank[id] = (p.save.bank[id] || 0) + 1; p.dirty = true;
    this.msg(p, `Your cargo is full, so the ${ITEMS[id].name.toLowerCase()} was sent to your locker.`);
  }
  private removeItem(p: Player, id: ItemId, q = 1) { for (let k = 0; k < q; k++) { const i = p.save.inv.indexOf(id); if (i >= 0) p.save.inv[i] = null; } p.dirty = true; }
  private dropGround(x: number, y: number, item: ItemId, q: number, owner: number | null, life = 200) {
    this.ground.push({ id: this.nextGround++, x, y, item, q, exp: this.tk + life, owner, publicAt: owner === null ? 0 : this.tk + 60 });
  }

  private itemOp(p: Player, slot: number, op: string) {
    const id = p.save.inv[slot]; if (!id) return;
    if (p.ui === 'trade') { if (op === 'offer') this.tradeOffer(p, slot); return; }
    const it = ITEMS[id];
    if (op === 'eat' && it.heal) {
      if (p.save.hp >= p.maxHp) return this.msg(p, 'Your health is already full.');
      p.save.inv[slot] = null; p.save.hp = Math.min(p.maxHp, p.save.hp + it.heal); p.cd = Math.max(p.cd, 2); p.dirty = true;
      this.msg(p, `You eat the ${it.name.toLowerCase()}. It restores ${it.heal} health.`, 'g');
    } else if (op === 'equip' && it.slot && it.req) {
      if (p.lvl(it.req[0]) < it.req[1]) return this.msg(p, `You need ${SKILL_NAME[it.req[0]]} level ${it.req[1]} to equip that.`, 'w');
      p.save.inv[slot] = p.save.eq[it.slot]; p.save.eq[it.slot] = id; p.dirty = true;
      this.msg(p, `You equip the ${it.name.toLowerCase()}.`);
    } else if (op === 'drop') {
      p.save.inv[slot] = null; p.dirty = true; this.dropGround(p.x, p.y, id, 1, null);
    } else if (op === 'dropAll') {
      const n = this.count(p, id); this.removeItem(p, id, n); this.dropGround(p.x, p.y, id, 1, null);
      for (let k = 1; k < n; k++) this.dropGround(p.x, p.y, id, 1, null);
    } else if (op === 'sellAll' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "Ibo won't pay for that.");
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.credits += it.value * n;
      this.msg(p, `You sell ${n} × ${it.name.toLowerCase()} for ${(it.value * n).toLocaleString()} credits.`);
    } else if (op === 'deposit' && p.ui === 'bank') {
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.bank[id] = (p.save.bank[id] || 0) + n;
    } else if (op === 'sell' && p.ui === 'shop') {
      if (!it.value) return this.msg(p, "Ibo won't pay for that.");
      p.save.inv[slot] = null; p.save.credits += it.value; p.dirty = true;
      this.msg(p, `You sell the ${it.name.toLowerCase()} for ${it.value} credits.`);
    }
  }
  private unequip(p: Player, slot: EquipSlot) {
    const id = p.save.eq[slot]; if (!id) return;
    if (this.free(p) < 0) return this.msg(p, 'No room in your cargo.', 'w');
    p.save.eq[slot] = null; this.addItem(p, id);
  }
  private sellCargo(p: Player) {
    let total = 0, n = 0;
    // rare finds are kept: selling them should be a choice, not an accident
    let kept = 0;
    p.save.inv.forEach((id, i) => { if (id && ITEMS[id].rare) { kept++; return; } if (id && ITEMS[id].value) { total += ITEMS[id].value; n++; p.save.inv[i] = null; } });
    if (!n) return this.msg(p, 'Nothing in your cargo that Ibo will buy.');
    p.save.credits += total; p.dirty = true;
    this.msg(p, `You sell ${n} item${n === 1 ? '' : 's'} for ${total.toLocaleString()} credits.`, 'g');
    if (kept) this.msg(p, `You keep your rare find${kept === 1 ? '' : 's'}. Sell ${kept === 1 ? 'it' : 'them'} one at a time if you really mean to.`);
  }
  private withdraw(p: Player, id: ItemId, want: number) {
    const have = p.save.bank[id] || 0; if (!have) return;
    let k = 0; const n = Math.min(want, have);
    while (k < n && this.free(p) >= 0) { this.addItem(p, id); k++; }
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
  /** Make one item at a station. Returns false when crafting should stop. */
  private craftOne(p: Player, a: Extract<Action, { type: 'craft' }>) {
    const r = CRAFT[a.station][a.idx], skill = STATION_SKILL[a.station];
    for (const [n, q] of Object.entries(r.need)) this.removeItem(p, n, q);
    const name = ITEMS[r.out].name.toLowerCase();
    if (a.station === 'galley' && Math.random() < burnChance(p.lvl(skill), r.lvl)) { this.addItem(p, 'burnt_food'); this.msg(p, `You burn the ${name}.`); }
    else {
      this.addItem(p, r.out); this.gainXp(p, skill, r.xp);
      const an = /s$/.test(name) ? '' : /^[aeiou]/.test(name) ? 'an ' : 'a ';
      this.msg(p, `You ${a.station === 'galley' ? 'cook' : a.station === 'refinery' ? 'refine' : 'make'} ${an}${name}.`);
    }
    a.left--;
    p.anim = skill; p.animAt = a.obj.id; p.face = Math.sign(a.obj.x - p.x) || p.face;
  }

  // ---------- stargates ----------
  private useGate(p: Player, to: WorldId) {
    if (to === this.world.id) return;
    if (to !== 'kessra' && !p.save.gates.includes(to)) return this.msg(p, 'That route is not powered yet.', 'w');
    if (p.trade) return;
    this.setUi(p, null);
    this.hub.transfer(p, to);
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

  // ---------- quests ----------
  private openQuest(p: Player, giver: ObjType) {
    const id = questFor(giver, p.save.quests);
    if (!id || (p.save.quests[id]?.stage === 2 && SHOPS[giver])) { if (SHOPS[giver]) return this.setUi(p, 'shop', giver); return this.msg(p, 'They have nothing for you right now.'); }
    this.setUi(p, 'quest', id);
  }
  private questReady(p: Player, id: string) {
    const d = QUESTS[id], q = p.quest(id);
    return q.stage === 1 && this.hasAll(p, d.items || {}) && (Object.entries(d.kills || {}) as [EnemyKind, number][]).every(([k, n]) => (q.kills[k] || 0) >= n);
  }
  private quest(p: Player, id: string, op: string) {
    const d = QUESTS[id], q = p.quest(id);
    if (op === 'accept' && q.stage === 0) {
      q.stage = 1; q.kills = {}; p.dirty = true;
      this.msg(p, `Quest started: ${d.name}.`, 'g'); this.setUi(p, null);
    }
    if (op === 'turnin' && this.questReady(p, id)) {
      for (const [n, c] of Object.entries(d.items || {}) as [ItemId, number][]) this.removeItem(p, n, c);
      q.stage = 2; p.save.credits += d.reward.credits;
      for (const [s, x] of d.reward.xp) this.gainXp(p, s, x);
      for (const it of d.reward.items) this.giveOrBank(p, it);
      this.msg(p, `Quest complete: ${d.name}! You receive ${d.reward.credits} credits${d.reward.items.length ? ' and ' + d.reward.items.map(i => ITEMS[i].name.toLowerCase()).join(', ') : ''}.`, 'y');
      this.hub.broadcastAll({ t: 'msg', text: `${p.name} has completed ${d.name}!`, c: 'y' });
      if (d.unlocks && !p.save.gates.includes(d.unlocks)) { p.save.gates.push(d.unlocks); this.msg(p, `The way to ${WORLDS[d.unlocks].name} is open. Use a stargate to travel there.`, 'y'); this.hub.broadcastAll({ t: 'msg', text: `${p.name} has opened the stargate to ${WORLDS[d.unlocks].name}!`, c: 'y' }); }
      p.dirty = true;
      this.send(p, { t: 'ui', kind: 'quest', q: id }); // redraw with the "done" text
    }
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
  private friend(p: Player, op: string, name: unknown) {
    if (typeof name !== 'string') return;
    const n = name.trim(), real = accountName(n);
    const list = p.save.friends, i = list.findIndex(f => f.toLowerCase() === n.toLowerCase());
    if (op === 'remove') { if (i >= 0) { list.splice(i, 1); p.dirty = true; } return; }
    if (op !== 'add') return;
    if (!real) return this.msg(p, `There is no pilot called ${n.slice(0, 12)}.`, 'w');
    if (real.toLowerCase() === p.name.toLowerCase()) return this.msg(p, 'You are already your own best friend.');
    if (i >= 0) return this.msg(p, `${real} is already on your friends list.`);
    if (list.length >= MAX_FRIENDS) return this.msg(p, 'Your friends list is full.', 'w');
    list.push(real); p.dirty = true; this.msg(p, `${real} added to your friends list.`, 'g');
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
        mine: { items: mo.slots.map(s => me.save.inv[s]).filter((x): x is ItemId => !!x), credits: mo.credits },
        theirs: { items: to.slots.map(s => them.save.inv[s]).filter((x): x is ItemId => !!x), credits: to.credits },
        mySlots: mo.slots, meOk: tr.ok.has(me.id), themOk: tr.ok.has(them.id), theirFree: this.freeCount(them) + to.slots.length,
      };
      this.send(me, { t: 'trade', view });
    }
  }
  private completeTrade(tr: Trade) {
    const { a, b } = tr, oa = tr.offer.get(a.id)!, ob = tr.offer.get(b.id)!;
    const items = (p: Player, o: { slots: number[] }) => o.slots.map(s => p.save.inv[s]).filter((x): x is ItemId => !!x);
    const ia = items(a, oa), ib = items(b, ob);
    const fail = (why: string) => { this.msg(a, why, 'w'); this.msg(b, why, 'w'); this.endTrade(tr); };
    if (ia.length !== oa.slots.length || ib.length !== ob.slots.length) return fail('Trade cancelled: something changed.');
    if (a.save.credits < oa.credits || b.save.credits < ob.credits) return fail('Trade cancelled: not enough credits.');
    if (this.freeCount(a) + oa.slots.length < ib.length) return fail(`Trade cancelled: ${a.name} doesn't have enough cargo space.`);
    if (this.freeCount(b) + ob.slots.length < ia.length) return fail(`Trade cancelled: ${b.name} doesn't have enough cargo space.`);
    for (const s of oa.slots) a.save.inv[s] = null;
    for (const s of ob.slots) b.save.inv[s] = null;
    a.save.credits += ob.credits - oa.credits; b.save.credits += oa.credits - ob.credits;
    for (const id of ib) this.addItem(a, id);
    for (const id of ia) this.addItem(b, id);
    a.dirty = b.dirty = true;
    this.msg(a, `Trade with ${b.name} complete.`, 'g'); this.msg(b, `Trade with ${a.name} complete.`, 'g');
    console.log(`Trade: ${a.name} gave [${ia}] +${oa.credits}cr, ${b.name} gave [${ib}] +${ob.credits}cr`);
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
    const before = p.lvl(s); p.save.xp[s] += Math.round(amt); p.dirty = true;
    this.send(p, { t: 'xp', skill: s, amt: Math.round(amt) });
    const L = p.lvl(s);
    if (L > before) {
      if (s === 'hull') p.save.hp += L - before;
      this.send(p, { t: 'lvl', skill: s, level: L, note: unlockText(s, L) });
      this.msg(p, `Level up! Your ${SKILL_NAME[s]} level is now ${L}.`, 'g');
      if (L % 10 === 0 || L === 99) this.hub.broadcastAll({ t: 'msg', text: `${p.name} just reached ${SKILL_NAME[s]} level ${L}!`, c: 'y' });
    }
  }

  // ---------- the tick ----------
  tick() {
    this.tk++;
    this.splats = [];
    for (const [id, at] of this.depleted) if (this.tk >= at) this.depleted.delete(id);
    this.ground = this.ground.filter(g => this.tk < g.exp);
    for (const p of this.players.values()) {
      p.swing = false; p.shotAt = -1;
      if (p.cd > 0) p.cd--;
      if (this.tk % 12 === 0 && p.save.hp < p.maxHp) { p.save.hp++; p.dirty = true; }
      if (p.tradeReq && this.tk - p.tradeReq.at > 100) p.tradeReq = null;
      this.move(p);
      this.doAction(p);
    }
    this.enemyTick();
    this.broadcastState();
  }

  private move(p: Player) {
    for (let s = 0; s < RUN_STEPS && p.path.length; s++) {
      const [nx, ny] = p.path[0];
      if (!this.world.passable(nx, ny)) { p.path = []; break; }
      if (nx !== p.x) p.face = Math.sign(nx - p.x);
      p.x = nx; p.y = ny; p.path.shift();
      const a = p.action; if (a && a.type === 'fight' && this.inReach(p, p.x, p.y, a.e)) { p.path = []; break; }
    }
  }

  private doAction(p: Player) {
    const a = p.action; if (!a) { p.anim = null; return; }
    if (a.type === 'take') {
      const g = a.g;
      if (!this.ground.includes(g)) { p.action = null; return; }
      if (p.x !== g.x || p.y !== g.y || p.path.length) return;
      p.action = null;
      if (g.owner !== null && g.owner !== p.id && this.tk < g.publicAt) return this.msg(p, "That isn't yours yet.");
      if (g.item !== 'credits' && this.free(p) < 0) return this.msg(p, 'Your cargo hold is full.', 'w');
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
      if (cheb(p.x, p.y, o.x, o.y) !== 1) { this.pathAdj(p, o.x, o.y); return; }
      p.face = Math.sign(o.x - p.x) || p.face;
      const ui = a.alt && d.alt ? d.alt.ui : d.ui;
      if (ui) {
        p.action = null;
        if (ui === 'pads') this.openPads(p, o);
        else if (ui === 'gate') this.setUi(p, 'gate', this.world.id);
        else if (ui === 'shop') this.setUi(p, 'shop', o.type);
        else if (ui === 'med') {
          if (p.save.hp >= p.maxHp) this.msg(p, 'The med pod scans you. No damage found.');
          else { p.save.hp = p.maxHp; p.dirty = true; this.msg(p, 'The med pod hums. You are fully healed.', 'g'); }
        } else if (ui === 'quest') this.openQuest(p, o.type);
        else this.setUi(p, ui);
        return;
      }
      if (this.depleted.has(o.id)) { this.msg(p, `The ${d.name.toLowerCase()} has been picked clean.`); p.action = null; p.anim = null; return; }
      if (p.lvl(d.skill!) < d.lvl!) { this.msg(p, `You need ${SKILL_NAME[d.skill!]} level ${d.lvl} to ${d.act.toLowerCase()} this.`, 'w'); p.action = null; return; }
      if (this.free(p) < 0) { this.msg(p, 'Your cargo hold is full. Visit your storage locker.', 'w'); p.action = null; p.anim = null; return; }
      const verb = d.skill === 'mining' ? 'mine' : d.skill === 'salvage' ? 'salvage' : 'pick';
      if (!a.started) { a.started = true; this.msg(p, d.skill === 'mining' ? 'You start the drill...' : d.skill === 'salvage' ? 'You start cutting into the wreck...' : 'You start searching the patch...'); }
      p.anim = d.skill!; p.animAt = o.id;
      const chance = Math.min(.9, Math.max(.25, .32 + (p.lvl(d.skill!) - d.lvl!) * .025));
      if (Math.random() < chance) {
        const it = pick(d.loot!);
        this.addItem(p, it); this.gainXp(p, d.skill!, d.xp!);
        this.msg(p, `You ${verb} some ${ITEMS[it].name.toLowerCase()}.`);
        const rare = rollRare(d.skill!, d.lvl!, p.lvl(d.skill!), Math.random(), Math.random());
        if (rare) this.rareFind(p, rare, d.skill!);
        if (Math.random() < d.dep!) {
          this.depleted.set(o.id, this.tk + d.resp!);
          for (const q of this.players.values()) { const qa = q.action; if (qa && qa.type === 'obj' && qa.obj === o) { q.action = null; q.anim = null; } }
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
    const wid = p.save.eq.weapon, w = wid ? ITEMS[wid] : null, ranged = !!w?.range, E = ENEMY[e.kind];
    const hit = Math.random() < hitChance(accuracy(p.save.xp, wid, p.save.eq.neck), (E.def + 8) * 64);
    const dmg = hit ? Math.min(e.hp, 1 + Math.floor(Math.random() * maxHit(p.save.xp, wid, p.save.eq.neck))) : 0;
    p.cd = w?.spd ?? 4; p.swing = true; p.shotAt = e.id;
    e.hp -= dmg; this.splats.push({ on: 'e', id: e.id, d: dmg });
    if (dmg) {
      e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + dmg);
      // Accurate trains Attack, Aggressive trains Strength, Defensive trains Defence. With a gun, the first two
      // train Ranged and Defensive splits between Ranged and Defence.
      if (ranged) { if (p.save.style === 'defence') { this.gainXp(p, 'ranged', dmg * 2); this.gainXp(p, 'defence', dmg * 2); } else this.gainXp(p, 'ranged', dmg * 4); }
      else this.gainXp(p, p.save.style, dmg * 4);
      this.gainXp(p, 'hull', dmg * 1.4);
    }
    if (e.hp <= 0) this.kill(e, p);
  }

  /** A rare find: into the cargo (or the locker if full), with a fanfare for the finder and news for everyone. */
  rareFind(p: Player, id: ItemId, skill: SkillId) {
    this.giveOrBank(p, id);
    const name = ITEMS[id].name, a = /^[AEIOU]/.test(name) ? 'an' : 'a';
    this.send(p, { t: 'rare', item: id });
    this.msg(p, `Rare find! You found ${a} ${name.toLowerCase()}!`, 'r');
    this.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found ${a} ${name} while ${skill === 'mining' ? 'mining' : skill === 'salvage' ? 'salvaging' : 'foraging'} on ${WORLDS[this.world.id].name}!`, c: 'r' });
  }

  private kill(e: Enemy, killer: Player) {
    const E = ENEMY[e.kind];
    e.dead = true; e.resp = this.tk + E.resp; e.target = null;
    let top = killer.id, best = -1;
    for (const [id, d] of e.dmg) if (d > best && this.players.has(id)) { best = d; top = id; }
    for (const [item, a, b, chance] of E.drops) if (Math.random() < chance) this.dropGround(e.x, e.y, item, a + Math.floor(Math.random() * (b - a + 1)), top, E.boss ? 400 : 200);
    const crew: string[] = [];
    for (const id of e.dmg.keys()) {
      const p = this.players.get(id); if (!p) continue;
      crew.push(p.name);
      const pa = p.action; if (pa && pa.type === 'fight' && pa.e === e) p.action = null;
      this.msg(p, `${the(E.name)} is destroyed.`, 'y');
      for (const [qid, d] of Object.entries(QUESTS)) {
        const need = d.kills?.[e.kind]; const q = p.save.quests[qid];
        if (!need || !q || q.stage !== 1 || (q.kills[e.kind] || 0) >= need) continue;
        q.kills[e.kind] = (q.kills[e.kind] || 0) + 1; p.dirty = true;
        this.msg(p, `${d.name}: ${q.kills[e.kind]}/${need} ${E.name.replace(/^The /, '').toLowerCase()} destroyed.`, 'g');
      }
    }
    if (E.boss) this.hub.broadcastAll({ t: 'msg', text: `${crew.join(', ')} destroyed ${E.name}! The loot goes to ${this.players.get(top)?.name ?? killer.name}.`, c: 'y' });
    e.dmg.clear(); e.hits = 0;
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
        if (this.tk >= e.resp && !this.occupied(e.hx, e.hy)) {
          e.dead = false; e.hp = E.hp; e.x = e.hx; e.y = e.hy; e.target = null;
          if (E.boss && E.wake) this.broadcast({ t: 'msg', text: E.wake, c: 'w' });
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
          e.target = null; e.hp = E.hp; e.dmg.clear(); e.hits = 0; continue;
        }
        if (dist === 1) { if (--e.cd <= 0) { e.cd = E.spd; this.enemyHit(e, t); } }
        else this.step(e, t);
      } else if (Math.random() < .12) {
        const [dx, dy] = DIRS[Math.floor(Math.random() * 8)], nx = e.x + dx, ny = e.y + dy;
        if (this.world.passable(nx, ny) && !this.occupied(nx, ny) && cheb(nx, ny, e.hx, e.hy) <= (E.boss ? 2 : 4)) { if (dx) e.face = dx; e.x = nx; e.y = ny; }
      }
    }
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
    const E = ENEMY[e.kind];
    e.swing = true; e.hits++;
    // a boss's every third attack hits everyone close by
    if (E.aoe && e.hits % 3 === 0) {
      const [lo, hi, text] = E.aoe;
      for (const q of [...this.players.values()].filter(q => cheb(q.x, q.y, e.x, e.y) <= 2)) { this.msg(q, text, 'w'); this.damage(q, e, lo + Math.floor(Math.random() * (hi - lo + 1))); }
      return;
    }
    const hit = Math.random() < hitChance((E.att + 8) * 64, (p.lvl('defence') + 8) * (64 + armourTotal(p.save.eq)));
    this.damage(p, e, hit ? 1 + Math.floor(Math.random() * E.max) : 0);
  }
  private damage(p: Player, e: Enemy, dmg: number) {
    p.save.hp = Math.max(0, p.save.hp - dmg); p.dirty = true;
    this.splats.push({ on: 'p', id: p.id, d: dmg });
    if (!p.action && !p.path.length && !p.trade) p.action = { type: 'fight', e };
    if (p.save.hp <= 0) this.die(p);
  }
  private die(p: Player) {
    this.msg(p, this.world.id === 'kessra' ? 'Your suit beacon fires and pulls you back to Haven Outpost.' : 'Your suit beacon fires and pulls you back to base.', 'w');
    this.broadcast({ t: 'msg', text: `${p.name} was knocked out and beamed home.` });
    p.save.hp = p.maxHp; [p.x, p.y] = this.respawnPoint(); p.path = []; this.stop(p);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
  }

  // ---------- network state ----------
  private broadcastState() {
    const players: PlayerView[] = [...this.players.values()].map(p => ({
      id: p.id, name: p.name, x: p.x, y: p.y, face: p.face, hp: p.save.hp, max: p.maxHp, cb: combatLevel(p.save.xp),
      anim: p.anim, animAt: p.animAt, w: p.save.eq.weapon, a: p.save.eq.body, h: p.save.eq.head, l: p.save.eq.legs, swing: p.swing, shot: p.shotAt, fight: p.action?.type === 'fight',
    }));
    const enemies: EnemyView[] = this.enemies.filter(e => !e.dead).map(e => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, face: e.face, fight: e.target !== null, swing: e.swing }));
    const dep = [...this.depleted.keys()];
    for (const p of this.players.values()) {
      const ground: GroundView[] = this.ground.map(g => ({ id: g.id, x: g.x, y: g.y, item: g.item, q: g.q, mine: g.owner === null || g.owner === p.id || this.tk >= g.publicAt }));
      this.send(p, { t: 'tick', tk: this.tk, players, enemies, dep, ground, splats: this.splats });
      if (p.dirty) { p.dirty = false; this.send(p, { t: 'self', save: p.save }); if (p.trade) this.sendTrade(p.trade); }
    }
  }
}

/** "Scrap drone" -> "The scrap drone", "The Hollow Queen" stays as it is. */
function the(n: string) { return n.startsWith('The ') ? n : 'The ' + n.toLowerCase(); }
function hitChance(att: number, def: number) { return att > def ? 1 - (def + 2) / (2 * (att + 1)) : att / (2 * (def + 1)); }
function pick(loot: [ItemId, number][]): ItemId { let r = Math.random(); for (const [id, w] of loot) { if ((r -= w) <= 0) return id; } return loot[loot.length - 1][0]; }
function unlockText(s: SkillId, L: number) {
  for (const o of Object.values(OBJ)) if (o.skill === s && o.lvl === L) return `You can now ${o.act.toLowerCase()} ${o.name.toLowerCase()}s.`;
  for (const [st, list] of Object.entries(CRAFT) as [Station, (typeof CRAFT)[Station]][]) {
    if (STATION_SKILL[st] !== s) continue;
    const now = list.filter(r => r.lvl === L).map(r => ITEMS[r.out].name.toLowerCase());
    if (now.length) return `You can now make ${now.slice(0, 3).join(', ')}${now.length > 3 ? ` and ${now.length - 3} more` : ''}.`;
  }
  for (const it of Object.values(ITEMS)) if (it.req && it.req[0] === s && it.req[1] === L && L > 1) return `You can now equip ${it.name.toLowerCase()}.`;
  return 'Keep going.';
}

/** All three worlds on one server. Players live in exactly one world at a time; chat and friends span them all. */
export class Universe implements Hub {
  games: Record<WorldId, Game>;
  constructor() {
    this.games = { kessra: new Game('kessra', this), vesper: new Game('vesper', this), zenith: new Game('zenith', this) };
  }
  *all() { for (const g of Object.values(this.games)) yield* g.players.values(); }
  gameOf(p: Player) { return this.games[p.save.world] ?? this.games.kessra; }
  broadcastAll(m: S2C) { const s = JSON.stringify(m); for (const p of this.all()) if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  sendOnline() { this.broadcastAll({ t: 'online', names: [...this.all()].map(p => p.name) }); }
  join(ws: WebSocket, name: string, save: PlayerSave, token = '') {
    for (const g of Object.values(this.games)) for (const p of g.players.values()) if (p.name.toLowerCase() === name.toLowerCase()) {
      g.send(p, { t: 'kicked', reason: 'You logged in from another window or device.' });
      g.leave(p); p.ws.close();
    }
    const world = WORLD_ORDER.includes(save.world) ? save.world : 'kessra';
    return this.games[world].join(ws, name, save, token);
  }
  leave(p: Player) { this.gameOf(p).leave(p); }
  handle(p: Player, m: C2S) { this.gameOf(p).handle(p, m); }
  transfer(p: Player, to: WorldId) {
    const from = this.gameOf(p); from.release(p);
    this.games[to].receive(p);
  }
  tick() { for (const g of Object.values(this.games)) g.tick(); }
  persistAll() { for (const g of Object.values(this.games)) g.persistAll(); }
  get tk() { return this.games.kessra.tk; }
}
