// The authoritative game simulation. Everything that matters happens here, one tick every 600 ms.
// Browsers only send intentions ("walk there", "mine that"); the server decides what actually happens.
import { WebSocket } from 'ws';
import {
  ENEMY, INV_SIZE, ITEMS, OBJ, RECIPES, SHOP, SKILL_NAME, START, combatLevel, isItem, levelOf,
  type EnemyKind, type ItemId, type PlayerSave, type SkillId, type UiKind,
} from '../shared/data.ts';
import { DIRS, World, cheb, type WorldObj } from '../shared/world.ts';
import type { C2S, EnemyView, GroundView, PlayerView, S2C, Splat } from '../shared/protocol.ts';
import { store } from './store.ts';

interface Enemy { id: number; kind: EnemyKind; x: number; y: number; hx: number; hy: number; hp: number; cd: number; dead: boolean; resp: number; target: number | null; face: number; swing: boolean; dmg: Map<number, number> }
interface Ground { id: number; x: number; y: number; item: ItemId; q: number; exp: number; owner: number | null; publicAt: number }
type Action = { type: 'obj'; obj: WorldObj; started: boolean } | { type: 'fight'; e: Enemy } | { type: 'take'; g: Ground };

const RUN_STEPS = 2; // tiles per tick

export class Player {
  path: [number, number][] = [];
  action: Action | null = null;
  cd = 0; face = 1; anim: SkillId | null = null; animAt = -1; swing = false;
  ui: UiKind | null = null; dirty = true; lastChat = 0;
  x: number; y: number;
  constructor(public id: number, public name: string, public save: PlayerSave, public ws: WebSocket) {
    [this.x, this.y] = save.pos;
  }
  lvl(s: SkillId) { return levelOf(this.save.xp[s]); }
  get maxHp() { return this.lvl('hull'); }
}

export class Game {
  world = new World();
  players = new Map<number, Player>();
  enemies: Enemy[];
  depleted = new Map<number, number>(); // object id -> respawn tick
  ground: Ground[] = [];
  splats: Splat[] = [];
  tk = 0;
  private nextPlayer = 1;
  private nextGround = 1;

  constructor() {
    this.enemies = this.world.spawns.map(s => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, hx: s.x, hy: s.y, hp: ENEMY[s.kind].hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map() }));
  }

  // ---------- connections ----------
  join(ws: WebSocket, name: string, save: PlayerSave) {
    for (const p of this.players.values()) if (p.name.toLowerCase() === name.toLowerCase()) {
      this.send(p, { t: 'msg', text: 'You logged in somewhere else.', c: 'w' });
      this.leave(p); p.ws.close();
    }
    if (!this.world.walkable(save.pos[0], save.pos[1])) save.pos = [...START];
    save.hp = Math.max(1, Math.min(levelOf(save.xp.hull), save.hp | 0));
    const p = new Player(this.nextPlayer++, name, save, ws);
    this.players.set(p.id, p);
    this.send(p, { t: 'welcome', id: p.id, name, save: p.save });
    this.broadcast({ t: 'msg', text: `${name} has landed at Haven Outpost.`, c: 'g' });
    this.sendOnline();
    return p;
  }
  leave(p: Player) {
    if (!this.players.has(p.id)) return;
    this.persist(p);
    this.players.delete(p.id);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
    this.broadcast({ t: 'msg', text: `${p.name} has left.` });
    this.sendOnline();
  }
  persist(p: Player) { p.save.pos = [p.x, p.y]; store(p.name, p.save); }
  persistAll() { for (const p of this.players.values()) this.persist(p); }

  send(p: Player, m: S2C) { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(m)); }
  broadcast(m: S2C) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  msg(p: Player, text: string, c?: 'g' | 'w' | 'y') { this.send(p, { t: 'msg', text, c }); }
  sendOnline() { this.broadcast({ t: 'online', names: [...this.players.values()].map(p => p.name) }); }

  // ---------- input ----------
  handle(p: Player, m: C2S) {
    const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    switch (m.t) {
      case 'walk': if (int(m.x, 0, 999) && int(m.y, 0, 999)) this.walk(p, m.x, m.y); break;
      case 'obj': if (int(m.id, 0, this.world.objs.length - 1)) this.useObj(p, this.world.objs[m.id]); break;
      case 'attack': { const e = this.enemies.find(e => e.id === m.id && !e.dead); if (e) this.attack(p, e); break; }
      case 'take': { const g = this.ground.find(g => g.id === m.id); if (g) this.take(p, g); break; }
      case 'item': if (int(m.slot, 0, INV_SIZE - 1)) this.itemOp(p, m.slot, m.op); break;
      case 'unequip': if (m.slot === 'weapon' || m.slot === 'armor') this.unequip(p, m.slot); break;
      case 'withdraw': if (p.ui === 'bank' && isItem(m.item)) this.withdraw(p, m.item, !!m.all); break;
      case 'depositAll': if (p.ui === 'bank') { for (const id of p.save.inv) if (id) p.save.bank[id] = (p.save.bank[id] || 0) + 1; p.save.inv.fill(null); p.dirty = true; } break;
      case 'buy': if (p.ui === 'shop' && isItem(m.item)) this.buy(p, m.item); break;
      case 'make': if (p.ui === 'fab' && int(m.idx, 0, RECIPES.length - 1)) this.make(p, m.idx); break;
      case 'quest': if (p.ui === 'quest') this.quest(p, m.op); break;
      case 'style': if (m.v === 'attack' || m.v === 'defence') { p.save.style = m.v; p.dirty = true; } break;
      case 'chat': this.chat(p, m.text); break;
      case 'close': this.setUi(p, null); break;
    }
  }

  private setUi(p: Player, kind: UiKind | null) { if (p.ui === kind) return; p.ui = kind; this.send(p, { t: 'ui', kind }); }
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
  private useObj(p: Player, o: WorldObj) { this.stop(p); p.action = { type: 'obj', obj: o, started: false }; this.pathAdj(p, o.x, o.y); }
  private attack(p: Player, e: Enemy) { this.stop(p); p.action = { type: 'fight', e }; this.pathAdj(p, e.x, e.y); }
  private take(p: Player, g: Ground) {
    this.stop(p); p.action = { type: 'take', g };
    const path = this.world.findPath(p.x, p.y, (a, b) => a === g.x && b === g.y, g.x, g.y);
    if (path) p.path = path; else { this.msg(p, "You can't reach that."); p.action = null; }
  }

  // ---------- inventory ----------
  private free(p: Player) { return p.save.inv.indexOf(null); }
  private count(p: Player, id: ItemId) { return p.save.inv.filter(x => x === id).length; }
  addItem(p: Player, id: ItemId, q = 1) {
    if (id === 'credits') { p.save.credits += q; p.dirty = true; return true; }
    for (let k = 0; k < q; k++) { const i = this.free(p); if (i < 0) return false; p.save.inv[i] = id; }
    p.dirty = true; return true;
  }
  private removeItem(p: Player, id: ItemId, q = 1) { for (let k = 0; k < q; k++) { const i = p.save.inv.indexOf(id); if (i >= 0) p.save.inv[i] = null; } p.dirty = true; }
  private dropGround(x: number, y: number, item: ItemId, q: number, owner: number | null, life = 200) {
    this.ground.push({ id: this.nextGround++, x, y, item, q, exp: this.tk + life, owner, publicAt: owner === null ? 0 : this.tk + 60 });
  }

  private itemOp(p: Player, slot: number, op: string) {
    const id = p.save.inv[slot]; if (!id) return;
    const it = ITEMS[id] as (typeof ITEMS)[ItemId] & { heal?: number; slot?: 'weapon' | 'armor'; req?: [SkillId, number] };
    if (op === 'eat' && it.heal) {
      if (p.save.hp >= p.maxHp) return this.msg(p, 'Your hull is already at full strength.');
      p.save.inv[slot] = null; p.save.hp = Math.min(p.maxHp, p.save.hp + it.heal); p.cd = Math.max(p.cd, 2); p.dirty = true;
      this.msg(p, `You use the ${it.name.toLowerCase()}. It restores ${it.heal} hull.`, 'g');
    } else if (op === 'equip' && it.slot && it.req) {
      if (p.lvl(it.req[0]) < it.req[1]) return this.msg(p, `You need ${SKILL_NAME[it.req[0]]} level ${it.req[1]} to equip that.`, 'w');
      p.save.inv[slot] = p.save.eq[it.slot]; p.save.eq[it.slot] = id; p.dirty = true;
      this.msg(p, `You equip the ${it.name.toLowerCase()}.`);
    } else if (op === 'drop') {
      p.save.inv[slot] = null; p.dirty = true; this.dropGround(p.x, p.y, id, 1, null);
    } else if (op === 'deposit' && p.ui === 'bank') {
      const n = this.count(p, id); this.removeItem(p, id, n); p.save.bank[id] = (p.save.bank[id] || 0) + n;
    } else if (op === 'sell' && p.ui === 'shop') {
      p.save.inv[slot] = null; p.save.credits += it.value; p.dirty = true;
      this.msg(p, `You sell the ${it.name.toLowerCase()} for ${it.value} credits.`);
    }
  }
  private unequip(p: Player, slot: 'weapon' | 'armor') {
    const id = p.save.eq[slot]; if (!id) return;
    if (this.free(p) < 0) return this.msg(p, 'No room in your cargo.', 'w');
    p.save.eq[slot] = null; this.addItem(p, id);
  }
  private withdraw(p: Player, id: ItemId, all: boolean) {
    const have = p.save.bank[id] || 0; if (!have) return;
    let k = 0; const n = all ? have : 1;
    while (k < n && this.free(p) >= 0) { this.addItem(p, id); k++; }
    if (!k) this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.bank[id] = have - k; if (!p.save.bank[id]) delete p.save.bank[id]; p.dirty = true;
  }
  private buy(p: Player, id: ItemId) {
    const entry = SHOP.find(s => s[0] === id); if (!entry) return;
    const price = entry[1];
    if (p.save.credits < price) return this.msg(p, "You can't afford that.", 'w');
    if (this.free(p) < 0) return this.msg(p, 'Your cargo hold is full.', 'w');
    p.save.credits -= price; this.addItem(p, id);
    this.msg(p, `You buy a ${ITEMS[id].name.toLowerCase()} for ${price} credits.`);
  }
  private make(p: Player, idx: number) {
    const [id, need, rl, xp] = RECIPES[idx];
    if (p.lvl('fab') < rl) return this.msg(p, `You need Fabrication level ${rl} to make that.`, 'w');
    for (const [n, q] of Object.entries(need) as [ItemId, number][]) if (this.count(p, n) < q) return this.msg(p, `You need ${q} ${ITEMS[n].name.toLowerCase()} for that.`, 'w');
    for (const [n, q] of Object.entries(need) as [ItemId, number][]) this.removeItem(p, n, q);
    this.addItem(p, id); this.gainXp(p, 'fab', xp);
    this.msg(p, `The fabricator whirs and hands you a ${ITEMS[id].name.toLowerCase()}.`);
  }
  private quest(p: Player, op: string) {
    const q = p.save.quest;
    if (op === 'accept' && q.stage === 0) { q.stage = 1; p.dirty = true; this.msg(p, 'Quest started: Clearing the Lanes.', 'g'); this.setUi(p, null); }
    if (op === 'turnin' && q.stage === 1 && q.kills >= 3 && this.count(p, 'ferrite') >= 5) {
      this.removeItem(p, 'ferrite', 5); q.stage = 2; p.save.credits += 250; this.gainXp(p, 'attack', 500);
      if (!this.addItem(p, 'plasma_cutter')) { p.save.bank.plasma_cutter = (p.save.bank.plasma_cutter || 0) + 1; this.msg(p, 'Your cargo is full, so Vale sends the plasma cutter to your locker.'); }
      this.msg(p, 'Quest complete! You receive 250 credits, a plasma cutter and 500 Attack xp.', 'y');
      this.broadcast({ t: 'msg', text: `${p.name} has completed Clearing the Lanes!`, c: 'y' });
      p.dirty = true;
    }
  }
  private chat(p: Player, text: unknown) {
    if (typeof text !== 'string') return;
    const t = text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
    if (!t) return;
    const now = Date.now(); if (now - p.lastChat < 700) return; p.lastChat = now;
    this.broadcast({ t: 'chat', id: p.id, name: p.name, text: t });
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
      if (L % 10 === 0) this.broadcast({ t: 'msg', text: `${p.name} just reached ${SKILL_NAME[s]} level ${L}!`, c: 'y' });
    }
  }

  // ---------- the tick ----------
  tick() {
    this.tk++;
    this.splats = [];
    for (const [id, at] of this.depleted) if (this.tk >= at) this.depleted.delete(id);
    this.ground = this.ground.filter(g => this.tk < g.exp);
    for (const p of this.players.values()) {
      p.swing = false;
      if (p.cd > 0) p.cd--;
      if (this.tk % 12 === 0 && p.save.hp < p.maxHp) { p.save.hp++; p.dirty = true; }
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
      // stop early when a fight target is already in reach
      const a = p.action; if (a && a.type === 'fight' && cheb(p.x, p.y, a.e.x, a.e.y) === 1) { p.path = []; break; }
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
    if (a.type === 'obj') {
      const o = a.obj, d = OBJ[o.type];
      if (p.path.length) return;
      if (cheb(p.x, p.y, o.x, o.y) !== 1) { this.pathAdj(p, o.x, o.y); return; }
      p.face = Math.sign(o.x - p.x) || p.face;
      if (d.ui) {
        p.action = null;
        if (d.ui === 'med') {
          if (p.save.hp >= p.maxHp) this.msg(p, 'The med pod scans you. No damage found.');
          else { p.save.hp = p.maxHp; p.dirty = true; this.msg(p, 'The med pod hums. Your hull is fully repaired.', 'g'); }
        } else this.setUi(p, d.ui);
        return;
      }
      if (this.depleted.has(o.id)) { this.msg(p, `The ${d.name.toLowerCase()} has been picked clean.`); p.action = null; p.anim = null; return; }
      if (p.lvl(d.skill!) < d.lvl!) { this.msg(p, `You need ${SKILL_NAME[d.skill!]} level ${d.lvl} to ${d.act.toLowerCase()} this.`, 'w'); p.action = null; return; }
      if (this.free(p) < 0) { this.msg(p, 'Your cargo hold is full. Visit your storage locker.', 'w'); p.action = null; p.anim = null; return; }
      if (!a.started) { a.started = true; this.msg(p, d.skill === 'mining' ? 'You start the drill...' : 'You start cutting into the wreck...'); }
      p.anim = d.skill!; p.animAt = o.id;
      const chance = Math.min(.9, Math.max(.25, .32 + (p.lvl(d.skill!) - d.lvl!) * .025));
      if (Math.random() < chance) {
        const it = pick(d.loot!);
        this.addItem(p, it); this.gainXp(p, d.skill!, d.xp!);
        this.msg(p, `You ${d.skill === 'mining' ? 'mine' : 'salvage'} some ${ITEMS[it].name.toLowerCase()}.`);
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
    const dist = cheb(p.x, p.y, e.x, e.y);
    if (dist !== 1) {
      const end = p.path.length ? p.path[p.path.length - 1] : [p.x, p.y];
      if (cheb(end[0], end[1], e.x, e.y) !== 1) this.pathAdj(p, e.x, e.y);
      return;
    }
    p.path = []; p.face = Math.sign(e.x - p.x) || p.face;
    if (e.target === null) e.target = p.id;
    if (p.cd > 0) return;
    const w = p.save.eq.weapon ? ITEMS[p.save.eq.weapon] as { acc?: number; pow?: number; spd?: number } : null;
    const E = ENEMY[e.kind], aL = p.lvl('attack');
    const hit = Math.random() < hitChance((aL + 8) * (64 + (w?.acc ?? 0)), (E.def + 8) * 64);
    const mx = 1 + Math.floor((aL + 8 + (w?.pow ?? 0) * 2) / 7);
    const dmg = hit ? Math.min(e.hp, 1 + Math.floor(Math.random() * mx)) : 0;
    p.cd = w?.spd ?? 4; p.swing = true;
    e.hp -= dmg; this.splats.push({ on: 'e', id: e.id, d: dmg });
    if (dmg) { e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + dmg); this.gainXp(p, p.save.style, dmg * 4); this.gainXp(p, 'hull', dmg * 1.4); }
    if (e.hp <= 0) this.kill(e, p);
  }

  private kill(e: Enemy, killer: Player) {
    const E = ENEMY[e.kind];
    e.dead = true; e.resp = this.tk + E.resp; e.target = null;
    // loot goes to whoever did the most damage
    let top = killer.id, best = -1;
    for (const [id, d] of e.dmg) if (d > best && this.players.has(id)) { best = d; top = id; }
    for (const [item, a, b, chance] of E.drops) if (Math.random() < chance) this.dropGround(e.x, e.y, item, a + Math.floor(Math.random() * (b - a + 1)), top);
    for (const id of e.dmg.keys()) {
      const p = this.players.get(id); if (!p) continue;
      const pa = p.action; if (pa && pa.type === 'fight' && pa.e === e) p.action = null;
      this.msg(p, `The ${E.name.toLowerCase()} is destroyed.`, 'y');
      if (e.kind === 'drone' && p.save.quest.stage === 1 && p.save.quest.kills < 3) {
        p.save.quest.kills++; p.dirty = true;
        this.msg(p, `Drones destroyed for Commander Vale: ${p.save.quest.kills}/3.`, 'g');
      }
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
        if (this.tk >= e.resp && !this.occupied(e.hx, e.hy)) { e.dead = false; e.hp = E.hp; e.x = e.hx; e.y = e.hy; e.target = null; }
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
        const dist = cheb(e.x, e.y, t.x, t.y);
        if (cheb(e.x, e.y, e.hx, e.hy) > 12 || dist > 14) { e.target = null; e.hp = E.hp; e.dmg.clear(); continue; }
        if (dist === 1) { if (--e.cd <= 0) { e.cd = E.spd; this.enemyHit(e, t); } }
        else this.step(e, t);
      } else if (Math.random() < .12) {
        const [dx, dy] = DIRS[Math.floor(Math.random() * 8)], nx = e.x + dx, ny = e.y + dy;
        if (this.world.passable(nx, ny) && !this.occupied(nx, ny) && cheb(nx, ny, e.hx, e.hy) <= 4) { if (dx) e.face = dx; e.x = nx; e.y = ny; }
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
    const a = p.save.eq.armor ? ITEMS[p.save.eq.armor] as { def?: number } : null;
    const hit = Math.random() < hitChance((E.att + 8) * 64, (p.lvl('defence') + 8) * (64 + (a?.def ?? 0)));
    const dmg = hit ? 1 + Math.floor(Math.random() * E.max) : 0;
    p.save.hp = Math.max(0, p.save.hp - dmg); p.dirty = true;
    this.splats.push({ on: 'p', id: p.id, d: dmg }); e.swing = true;
    if (!p.action && !p.path.length) p.action = { type: 'fight', e };
    if (p.save.hp <= 0) this.die(p);
  }
  private die(p: Player) {
    this.msg(p, 'Your suit beacon fires and pulls you back to Haven Outpost.', 'w');
    this.broadcast({ t: 'msg', text: `${p.name} was knocked out and beamed home.` });
    p.save.hp = p.maxHp; [p.x, p.y] = START; p.path = []; this.stop(p);
    for (const e of this.enemies) if (e.target === p.id) e.target = null;
  }

  // ---------- network state ----------
  private broadcastState() {
    const players: PlayerView[] = [...this.players.values()].map(p => ({
      id: p.id, name: p.name, x: p.x, y: p.y, face: p.face, hp: p.save.hp, max: p.maxHp, cb: combatLevel(p.save.xp),
      anim: p.anim, animAt: p.animAt, w: p.save.eq.weapon, a: p.save.eq.armor, swing: p.swing, fight: p.action?.type === 'fight',
    }));
    const enemies: EnemyView[] = this.enemies.filter(e => !e.dead).map(e => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, face: e.face, fight: e.target !== null, swing: e.swing }));
    const dep = [...this.depleted.keys()];
    for (const p of this.players.values()) {
      const ground: GroundView[] = this.ground.map(g => ({ id: g.id, x: g.x, y: g.y, item: g.item, q: g.q, mine: g.owner === null || g.owner === p.id || this.tk >= g.publicAt }));
      this.send(p, { t: 'tick', tk: this.tk, players, enemies, dep, ground, splats: this.splats });
      if (p.dirty) { p.dirty = false; this.send(p, { t: 'self', save: p.save }); }
    }
  }
}

function hitChance(att: number, def: number) { return att > def ? 1 - (def + 2) / (2 * (att + 1)) : att / (2 * (def + 1)); }
function pick(loot: [ItemId, number][]): ItemId { let r = Math.random(); for (const [id, w] of loot) { if ((r -= w) <= 0) return id; } return loot[loot.length - 1][0]; }
function unlockText(s: SkillId, L: number) {
  for (const o of Object.values(OBJ)) if (o.skill === s && o.lvl === L) return `You can now ${o.act.toLowerCase()} ${o.name.toLowerCase()}s.`;
  if (s === 'fab') for (const r of RECIPES) if (r[2] === L) return `You can now make ${ITEMS[r[0]].name.toLowerCase()}.`;
  for (const it of Object.values(ITEMS) as { name: string; req?: [SkillId, number] }[]) if (it.req && it.req[0] === s && it.req[1] === L && L > 1) return `You can now equip ${it.name.toLowerCase()}.`;
  return 'Keep going.';
}
