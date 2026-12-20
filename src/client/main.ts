// Starhold browser client: logs in, sends what the player clicks, and draws what the server says is happening.
import './style.css';
import {
  TANKS, ACCENT, BODIES, CRAFT, GEMS, PETS, isNote, unnote, BOUNTY_SHOP, CROPS, plotCount, GEM_TIERS, MAX_SOCKETS, MAX_UPGRADE, gemOf, mergeCost, parseItem, socketCost, upgradeCost, isOffWeapon, ENEMY, EQUIP_SLOTS, HEADS, INV_SIZE, ITEMS, SKIN, SUIT, isRanged, reqText, type Style, OBJ, SHOPS, SKILLS, SKILL_NAME, SLOT_NAME, STATION_SKILL, burnChance, combatLevel, combatStats, levelOf, maxLevel, moveSpeed, xpFor,
  type EquipSlot, type ItemId, type Job, type Look, type ObjType, type PlayerSave, type SkillId, type Station, type UiKind,
} from '../shared/data.ts';
import { COURSES, DUNGEONS, SHRINE_LVL, TICK_MS, W, WORLDS, WORLD_ORDER, World, dungeonOf, isArena, los, type MapId, type WorldId } from '../shared/world.ts';
import { QUESTS, jobText, questFor, stepHint, stepNeed, stepText, type Step } from '../shared/quests.ts';
import { ADDRESS, GLYPH_NAMES, GLYPH_WORLD } from '../shared/glyphs.ts';
import { glyphImg } from './glyph.ts';
import type { C2S, GroundView, GroupMember, ItemOp, S2C, TradeView } from '../shared/protocol.ts';
import { ICON } from './icons.ts';
import { ACHIEVEMENTS, BANK_TABS, COLLECTION, bankTab, collected, totalLevel, type BankTab } from '../shared/extras.ts';
import type { HiscoreRow, MarketListing } from '../shared/protocol.ts';
import { COMMON_JOBS, JOBS, JOB_PICK_LEVEL, JOB_SWITCH_COST, RARITY_COLOR, RARITY_NAME, SCROLLS, abilitiesOf, jobBonus, jobLevel, type JobId } from '../shared/jobs.ts';
import { fx, updateParticles, nightness, timeLabel } from './fx.ts';
import { audioSettings, initAudio, setMood, setMusic, setSfx, sfx } from './audio.ts';
import { CRATER, DECOR, FUNGAL, H, PAD_NAMES, PAD_WORLD, type PadId } from '../shared/world.ts';
import { miniBase, previewPilot, camFor, drawMini, resetMini, getRot, hitBoxes, northAngle, render, screenToTile, setRot, type RBolt, type REnemy, type RPlayer, type RSplat, type Scene } from './render.ts';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const cv = $<HTMLCanvasElement>('c'), ctx = cv.getContext('2d')!, view = $('view'), logEl = $('log');
const mini = $<HTMLCanvasElement>('mini'), mctx = mini.getContext('2d')!;
let world = new World('kessra');
const worldCache: Partial<Record<MapId, World>> = { kessra: world };
/** The world you are really on: for a boss arena, the world outside it. */
const homeWorld = (): WorldId => isArena(world.id) ? (save?.world ?? 'kessra') : world.id as WorldId;
/** Switch the map we draw and predict on. Worlds are built once and kept. */
/** The server's world and this page's world must match exactly, or clicks land on the wrong things: reload to get the new version. */
function staleCheck(sig?: string) {
  if (!sig || sig === world.sig()) { sessionStorage.removeItem('reloads'); return false; }
  const n = Number(sessionStorage.getItem('reloads') || 0);
  if (n < 3) { sessionStorage.setItem('reloads', String(n + 1)); location.reload(); return true; }
  msg('This page is out of date and could not update itself. Please refresh (Ctrl+Shift+R).', 'w'); return false;
}
function enterWorld(id: MapId) {
  if (world.id === id) return;
  // dungeons open their doors as you go, so each run gets a fresh copy
  world = isArena(id) && dungeonOf(id.slice(6)) ? new World(id) : worldCache[id] ??= new World(id);
  players.clear(); enemies.clear(); ground = []; dep = new Set(); pred = null; teles = []; dials.clear(); puzzle = null; resetMini();
  const e = $('lvl'); e.classList.remove('rare');
  if (isArena(id) && dungeonOf(id.slice(6))) { const t = dungeonOf(id.slice(6))!; e.textContent = DUNGEONS[t].name; const sm = document.createElement('small'); sm.textContent = 'Clear each room to open the next door.'; e.append(sm); }
  else if (isArena(id)) { const b = ENEMY[id.slice(6) as keyof typeof ENEMY]; e.textContent = b.name; const sm = document.createElement('small'); sm.textContent = 'Boss arena. Watch for red tiles and get off them!'; e.append(sm); }
  else { e.textContent = WORLDS[id].name; const sm = document.createElement('small'); sm.textContent = WORLDS[id].blurb; e.append(sm); }
  e.classList.add('on'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on'), 3500);
  renderQuest();
}

// ---------- client-side view of the game ----------
interface Lerp { fx: number; fy: number; tx: number; ty: number; t0: number }
type PEnt = RPlayer & Lerp;
type EEnt = REnemy & Lerp;
const players = new Map<number, PEnt>();
const enemies = new Map<number, EEnt>();
let ground: GroundView[] = [];
let dep = new Set<number>();
let splats: RSplat[] = [];
let dark = .1, lastClock = 0;
let bolts: RBolt[] = [];
let myId = -1, myName = '', save: PlayerSave | null = null;
let ui: UiKind | null = null, uiQuest: string | null = null, uiNpc: ObjType | null = null, trade: TradeView | null = null;
let online: string[] = [], lastPm: string | null = null;
let marker: Scene['marker'] = null, hover: Scene['hover'] = null, flash = 0;
let camX = 0, camY = 0;
let teles: Scene['teles'] = [];
/** Your own random event, interpolated, and a meteor that is falling right now. */
let evv: Scene['ev'] = null, meteorFall: Scene['meteorFall'] = null;
let fabTab: 'make' | 'forge' | 'gems' = 'make', forgeSel: number | null = null;
const dials: Scene['dials'] = new Map();
let puzzle: Scene['puzzle'] = null;
let party: GroupMember[] | null = null, groupInvite: string | null = null;
let autoOn = false, lastTk = 0, tickAt = 0;
let local: { kind: 'job' } | { kind: 'unlocks'; skill: SkillId } | { kind: 'inspect'; data: Extract<S2C, { t: 'inspect' }> } | { kind: 'log'; tab: 'col' | 'ach' } | { kind: 'hiscores'; rows: HiscoreRow[] | null; skill: string } | null = null;
let bankQ = '', bankT: BankTab = 'all', bankNoted = false;
let market: MarketListing[] = [], marketTax = .02, marketQ = '', marketTab: 'buy' | 'mine' = 'buy';
let wboss: Extract<S2C, { t: 'wboss' }>['b'] = null;
let turrets: { x: number; y: number }[] = [], cds: Record<string, number> = {}, jobHolders: Record<string, string[]> = {};
let dialSel: number[] = [];
// Client-side prediction: your own pilot starts walking the moment you click, along the same path the
// server will compute, and is pulled back into line with the server's positions as each tick arrives.
const stepsPerSec = () => moveSpeed(lvl('agility'), !!save?.agility) / (TICK_MS / 1000);
let pred: { nodes: [number, number][]; prog: number; cap: number; ox: number; oy: number } | null = null;
function predict(goal: (x: number, y: number) => boolean, hx: number, hy: number) {
  const m = me(); if (!m) return;
  const path = world.findPath(m.tx, m.ty, goal, hx, hy);
  pred = path && path.length ? { nodes: [[m.tx, m.ty], ...path], prog: 0, cap: Math.ceil(moveSpeed(lvl('agility'), !!save?.agility)) + 1, ox: m.px, oy: m.py } : null;
}
function reachGoal(tx: number, ty: number) {
  const w = save?.eq.weapon, r = (w && ITEMS[w]?.range) || 1;
  return (x: number, y: number) => { const d = Math.max(Math.abs(x - tx), Math.abs(y - ty)); return r === 1 ? d === 1 : d >= 1 && d <= r && los(world, x, y, tx, ty); };
}
const adj = (tx: number, ty: number) => (x: number, y: number) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) === 1;

const lvl = (s: SkillId) => save ? levelOf(save.xp[s] || 0, s) : 1;
const maxHp = () => lvl('hull');
const me = () => players.get(myId);
const name = (id: ItemId) => ITEMS[id].name;
const lc = (s: string) => s.toLowerCase();
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isFriend = (n: string) => !!save?.friends.some(f => lc(f) === lc(n));

// ---------- networking ----------
let ws: WebSocket | null = null;
function send(m: C2S) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); }
function connect(): Promise<void> {
  if (ws && ws.readyState === WebSocket.OPEN) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws = sock;
    sock.onopen = () => resolve();
    sock.onerror = () => reject(new Error('Could not reach the game server.'));
    sock.onmessage = ev => { try { onMessage(JSON.parse(ev.data)); } catch (err) { console.error(err); } };
    sock.onclose = () => {
      if (ws !== sock) return;
      ws = null;
      if (myId >= 0) { myId = -1; if (kickedFor) { showLogin(kickedFor); kickedFor = ''; } else reconnect(); }
    };
  });
}

function onMessage(m: S2C) {
  switch (m.t) {
    case 'authFail':
      if (m.mode === 'token') { saveToken(null); showLogin(m.reason); } else $('lerr').textContent = m.reason;
      break;
    case 'welcome':
      if (serverVersion && serverVersion !== m.version) { location.reload(); return; } // a new version was deployed
      serverVersion = m.version; saveToken({ name: m.name, token: m.token }); $('conn').style.display = 'none'; retries = 0;
      save = m.save; enterWorld(m.map); if (staleCheck(m.sig)) return; myId = m.id; myName = m.name; pred = null; players.clear(); enemies.clear(); ui = null; trade = null;
      if (!m.save.look.made) openCreator(true);
      $('login').style.display = 'none';
      try { localStorage.setItem('starhold-name', m.name); } catch { /* private mode */ }
      if (everIn) { msg('Reconnected.', 'g'); renderAll(); break; }
      everIn = true; logEl.innerHTML = '';
      msg(`Welcome to Haven Outpost, ${m.name}.`, 'y');
      msg('Click to walk or act. Right-click (or long-press) a tile for every option. Press Enter to chat, or type /w name: message to whisper.');
      if (!m.save.quests.first_steps) msg('Ensign Pip, just inside the outpost, will show you the basics. Look for the yellow marker on your minimap.', 'g');
      else if (!m.save.quests.first_steps.done) msg('Your tutorial with Ensign Pip is still going. Check the Quests tab.', 'g');
      renderAll(); break;
    case 'self': if (save && m.save.credits > save.credits) sfx.coin(); save = m.save; renderAll(); break;
    case 'tick': onTick(m); break;
    case 'msg': msg(m.text, m.c); if (/^You eat/.test(m.text)) sfx.eat(); else if (/^You pick up|^You buy/.test(m.text)) sfx.click(); else if (/destroyed/.test(m.text) && m.c === 'y') sfx.kill(); break;
    case 'chat': {
      const d = document.createElement('div'); d.className = 'c'; const b = document.createElement('b'); b.textContent = m.name + ': '; d.append(b, m.text); addLog(d);
      const p = players.get(m.id); if (p) p.say = { text: m.text, until: performance.now() + 5000 };
      break;
    }
    case 'pm': {
      const d = document.createElement('div'); d.className = 'pm'; d.textContent = m.out ? `To ${m.to}: ${m.text}` : `From ${m.from}: ${m.text}`; addLog(d);
      if (!m.out) lastPm = m.from;
      break;
    }
    case 'tradeReq': {
      const d = document.createElement('div'); d.className = 'y'; d.append(`${m.from} wants to trade with you. `);
      const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Accept trade'; b.onclick = () => send({ t: 'trade', op: 'request', id: m.id });
      d.append(b); addLog(d); break;
    }
    case 'trade': trade = m.view; ui = 'trade'; drawWin(); renderInv(); break;
    case 'ui': if (m.kind && m.kind !== ui) sfx.open(); ui = m.kind; uiQuest = m.q ?? null; uiNpc = (m.npc as ObjType) ?? null; if (ui !== 'trade') trade = null; if (ui === 'gate') dialSel = []; if (ui === 'market' && m.kind === 'market') send({ t: 'market', op: 'view' }); if (ui) local = null; drawWin(); renderInv(); break;
    case 'xp': { const n = document.createElement('div'); n.className = 'xp'; n.textContent = `+${m.amt} ${SKILL_NAME[m.skill]}`; $('drops').append(n); setTimeout(() => n.remove(), 1700); break; }
    case 'lvl': { sfx.level(); const mm = me(); if (mm) fx.ring(mm.px, mm.py, '#ffd25a'); const e = $('lvl'); e.classList.remove('rare'); e.textContent = `${SKILL_NAME[m.skill]} level ${m.level}`; const s = document.createElement('small'); s.textContent = m.note; e.append(s); e.classList.add('on'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on'), 2600); break; }
    case 'rare': {
      sfx.rare(); const mm = me(); if (mm) { fx.ring(mm.px, mm.py, '#ffd25a'); fx.burst(mm.px, mm.py, '#ffe08a', 30); }
      const e = $('lvl'); e.textContent = m.item === 'ach' ? 'Achievement!' : m.item === 'job' ? 'New occupation!' : m.item === 'whisper' ? 'A whisper…' : 'Rare find!'; const s = document.createElement('small'); s.textContent = m.item === 'ach' ? 'See your log (L)' : m.item === 'job' ? 'See your job (J)' : m.item === 'whisper' ? 'Check your messages' : name(m.item); e.append(s);
      if (local?.kind === 'log' && !ui) drawWin();
      e.classList.add('on', 'rare'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on', 'rare'), 3400); break;
    }
    case 'kicked': kickedFor = m.reason; break;
    case 'world': save = m.save; ui = null; trade = null; win.style.display = 'none'; enterWorld(m.id); if (staleCheck(m.sig)) return; flash = performance.now(); sfx.level(); renderAll(); break;
    case 'confirm': showConfirm(m); break;
    case 'dial': { dials.set(m.obj, { glyphs: m.glyphs, ok: m.ok, t0: performance.now() }); sfx.open(); [0, 1, 2, 3, 4, 5, 6].forEach(k => setTimeout(() => sfx.click(), 380 + k * 600)); if (m.ok) setTimeout(() => sfx.rare(), 7 * 600 + 300); break; }
    case 'puzzle': {
      const now = performance.now(), msPer = TICK_MS;
      puzzle = { shrine: m.shrine, seq: m.seq, idx: m.idx, go: now + (m.goAt - m.tk) * msPer, until: now + (m.until - m.tk) * msPer, t0: puzzle?.shrine === m.shrine && puzzle.t0 ? puzzle.t0 : now + msPer, end: m.end };
      if (m.end) { if (m.end === 'ok') { sfx.rare(); const mm = me(); if (mm) fx.ring(mm.px, mm.py, '#8ad8ff'); } else sfx.miss(); const z = puzzle; setTimeout(() => { if (puzzle === z) { puzzle = null; renderPuzzle(); } }, 1600); }
      else if (m.idx) sfx.click();
      renderPuzzle(); break;
    }
    case 'group': party = m.members; renderParty(); if (!m.members) renderFriends(); break;
    case 'groupInvite': {
      groupInvite = m.from; const d = document.createElement('div'); d.className = 'y'; d.append(`${m.from} invited you to their group. `);
      const a = document.createElement('button'); a.className = 'btn'; a.textContent = 'Join'; a.onclick = () => { send({ t: 'group', op: 'accept', name: m.from }); groupInvite = null; d.remove(); };
      const n = document.createElement('button'); n.className = 'btn alt'; n.textContent = 'No thanks'; n.onclick = () => { send({ t: 'group', op: 'decline', name: m.from }); groupInvite = null; d.remove(); };
      d.append(a, ' ', n); addLog(d); sfx.open(); renderFriends(); break;
    }
    case 'friendReq': msg(`${m.from} wants to be friends. Open the Friends tab to accept.`, 'y'); sfx.open(); break;
    case 'inspect': local = { kind: 'inspect', data: m }; if (!ui) drawWin(); break;
    case 'cds': cds = m.cds; cdTk = m.tk; renderAbil(); break;
    case 'jobs': jobHolders = m.holders; if (local?.kind === 'job' && !ui) drawWin(); break;
    case 'fx': if (m.id === 'shot' && m.tx !== undefined) { bolts.push({ x0: m.x, y0: m.y, x1: m.tx, y1: m.ty!, t: performance.now(), c: m.c }); sfx.shoot(); } else { fx.ring(m.x, m.y, m.c); fx.burst(m.x, m.y, m.c, 18); sfx.rare(); } break;
    case 'doors': for (const i of m.open) { world.block[i] = 0; world.decor[i] = 0; } sfx.open(); break;
    case 'market': market = m.listings; marketTax = m.tax; if (ui === 'market') drawWin(); break;
    case 'wboss': { const was = wboss; wboss = m.b; renderBoss(); if (m.b && !was) sfx.rare(); break; }
    case 'hiscores': if (local?.kind === 'hiscores') { local.rows = m.rows; if (!ui) drawWin(); } break;
    case 'meteor': meteorFall = { x: m.x, y: m.y, t0: performance.now() }; sfx.rare(); setTimeout(() => { fx.burst(m.x, m.y, '#ff9a5a', 40); fx.ring(m.x, m.y, '#ffd25a'); fx.dust(m.x, m.y); sfx.death(); flash = performance.now() - 250; meteorFall = null; }, 900); break;
    case 'minigame': startMinigame(m.dur); break;
    case 'forged': sfx.level(); if (ui === 'fab') drawWin(); break;
    case 'auto': autoOn = m.on; $('bauto').classList.toggle('on', autoOn); $('bauto').setAttribute('aria-pressed', String(autoOn)); break;
    case 'online': online = m.names; $('online').textContent = `${m.names.length} online: ${m.names.join(', ')}`; renderFriends(); break;
  }
}
let lvlTimer = 0;

function onTick(m: Extract<S2C, { t: 'tick' }>) {
  const now = performance.now();
  const seenP = new Set<number>();
  const shots: [PEnt, number, string][] = [];
  for (const v of m.players) {
    seenP.add(v.id);
    let p = players.get(v.id);
    if (!p) { p = { id: v.id, name: v.name, px: v.x, py: v.y, fx: v.x, fy: v.y, tx: v.x, ty: v.y, t0: now, face: v.face, moving: false, walk: 0, hp: v.hp, max: v.max, anim: null, animAt: -1, w: null, a: null, h: null, l: null, swingAt: 0, fight: false, me: v.id === myId, hop: -1 }; players.set(v.id, p); }
    if (v.hop >= 0 && p.hop !== v.hop) p.hopAt = now;
    if (v.hop < 0 && (p.hop ?? -1) >= 0) { p.fx = p.px; p.fy = p.py; }
    const far = Math.abs(v.x - p.px) > 4 || Math.abs(v.y - p.py) > 4; // teleport (death/respawn)
    if (far && v.id === myId && p.hp > v.hp) { flash = now; sfx.death(); }
    if (v.id === myId && pred) {
      const k = pred.nodes.findIndex(([x, y]) => x === v.x && y === v.y);
      if (k < 0 || far) pred = null; // the server went somewhere else: fall back to its positions
      else {
        pred.cap = k + 3;
        if (pred.prog < k - 1) pred.prog = k - 1;
        if (k === pred.nodes.length - 1 && pred.prog >= k - .01) pred = null;
      }
    }
    p.fx = far ? v.x : p.px; p.fy = far ? v.y : p.py; p.tx = v.x; p.ty = v.y; p.t0 = now;
    Object.assign(p, { bk: v.bk, pet: v.pet, face: v.face, hp: v.hp, max: v.max, cb: v.cb, anim: v.anim, animAt: v.animAt, w: v.w, a: v.a, h: v.h, l: v.l, o: v.o, fight: v.fight, look: v.look, ag: v.ag, hop: v.hop, mate: !!party?.some(g => lc(g.name) === lc(v.name)) });
    if (v.swing) p.swingAt = now;
    if (v.cleave) { p.cleave = v.cleave; p.cleaveAt = now; }
    if (v.shot >= 0 && isRanged(v.w)) shots.push([p, v.shot, ITEMS[v.w!].icon[1]]);
    if (v.off2) { p.offAt = now + 180; if (v.o && isRanged(v.o) && v.shot >= 0) { const pp = p, sh = v.shot, c = ITEMS[v.o].icon[1]; setTimeout(() => { const e = enemies.get(sh); if (e) { bolts.push({ x0: pp.px, y0: pp.py, x1: e.tx, y1: e.ty, t: performance.now(), c }); sfx.shoot(); } }, 180); } }
  }
  for (const id of [...players.keys()]) if (!seenP.has(id)) players.delete(id);
  const seenE = new Set<number>();
  for (const v of m.enemies) {
    seenE.add(v.id);
    let e = enemies.get(v.id);
    if (!e) { e = { id: v.id, kind: v.kind, px: v.x, py: v.y, fx: v.x, fy: v.y, tx: v.x, ty: v.y, t0: now, face: v.face, hp: v.hp, fight: v.fight, swingAt: 0, hx: v.id }; enemies.set(v.id, e); }
    e.fx = e.px; e.fy = e.py; e.tx = v.x; e.ty = v.y; e.t0 = now; e.face = v.face; e.hp = v.hp; e.fight = v.fight; e.mhp = v.mhp;
    if (v.swing) e.swingAt = now;
  }
  for (const [id, e] of [...enemies]) if (!seenE.has(id)) { fx.burst(e.tx, e.ty, e.kind === 'stalker' || e.kind === 'queen' ? '#c89aff' : e.kind === 'crawler' ? '#8f5bb5' : '#9aa0ad', e.kind === 'queen' ? 60 : 16); enemies.delete(id); }
  // skilling: particles at whatever each pilot is working on, and a sound for your own pilot every tick
  for (const p of players.values()) {
    if (!p.anim || p.animAt < 0) continue;
    const o = world.objs[p.animAt]; if (!o) continue;
    const mine = p.id === myId;
    switch (p.anim) {
      case 'mining': fx.sparks(o.x, o.y, ({ viridium: '#7dffb0', solarite: '#ffd25a', voidsteel: '#b8a8ff', starcore: '#ff9ad8', cobalt: '#9cc0ff', xenite: '#6ff0c8', titanium: '#eef2ff', aurium: '#ffe08a', iridium: '#d8ccff', emberite: '#ff7a3a', cryonite: '#dff6ff' } as Record<string, string>)[o.type] ?? '#ffb35a', 5); if (mine) sfx.mine(); break;
      case 'salvage': fx.sparks(o.x, o.y, Math.random() < .5 ? '#ff6b4a' : '#9cc0ff', 6); if (mine) sfx.salvage(); break;
      case 'forage': fx.motes(o.x, o.y, ({ lumen: '#a8fff0', glowfruit: '#7dffb0', starbloom: '#ff9ad8', sporepod: '#c89aff', silkweed: '#f4ead0', emberroot: '#ff8f3a', frostberry: '#dff6ff' } as Record<string, string>)[o.type] ?? '#5fd4c4', 3); if (mine) sfx.forage(); break;
      case 'cook': fx.steam(o.x, o.y, 2); if (mine) sfx.cook(); break;
      case 'refine': fx.sparks(o.x, o.y, '#ff8f3a', 4, 24); fx.steam(o.x, o.y, 1); if (mine) sfx.refine(); break;
      default: fx.sparks(o.x, o.y, '#ffd25a', 3, 18); if (mine) sfx.craft();
    }
  }
  for (const [p, eid, c] of shots) { const e = enemies.get(eid); if (!e) continue; if (p.w && ITEMS[p.w].splash) { for (let k = 0; k < 5; k++) setTimeout(() => fx.sparks(p.tx + (e.tx - p.tx) * k / 4, p.ty + (e.ty - p.ty) * k / 4, k % 2 ? '#ffb35a' : '#ff5a2a', 4, 14), k * 40); fx.burst(e.tx, e.ty, '#ff7a3a', 10); } else bolts.push({ x0: p.px, y0: p.py, x1: e.tx, y1: e.ty, t: now, c }); }
  ground = m.ground; dep = new Set(m.dep); turrets = m.tur ?? [];
  if (m.ev) { const o = evv && evv.kind === m.ev.kind ? evv : null; evv = { kind: m.ev.kind, x: m.ev.x, y: m.ev.y, n: m.ev.n, px: o ? o.px : m.ev.x, py: o ? o.py : m.ev.y }; }
  else if (evv) { fx.burst(evv.x, evv.y, evv.kind === 'meteor' ? '#ff9a5a' : evv.kind === 'rift' ? '#c89aff' : '#ffffff', 20); evv = null; }
  lastTk = m.tk; tickAt = now;
  teles = m.tele.map(tl => { const old = teles.find(x => (x as { id?: number }).id === tl.id); return { id: tl.id, tiles: tl.tiles, t0: old?.t0 ?? now - (m.tk - tl.from) * TICK_MS, t1: now + (tl.at - m.tk) * TICK_MS }; }) as Scene['teles'];
  const mm = players.get(myId);
  for (const s of m.splats) {
    const ent = s.on === 'p' ? players.get(s.id) : enemies.get(s.id); if (!ent) continue;
    splats.push({ x: ent.tx + (Math.random() - .5) * .3, y: ent.ty, d: s.d, t: now, dodge: s.dodge });
    if (s.d) fx.burst(ent.tx, ent.ty, s.on === 'p' ? '#ff6b4a' : '#5a5e6b', 6);
    const near = mm && Math.max(Math.abs(ent.tx - mm.tx), Math.abs(ent.ty - mm.ty)) < 10;
    if (s.on === 'p' && s.id === myId) { if (s.d) sfx.hurt(); } else if (near) { if (s.d) sfx.hit(); else sfx.miss(); }
  }
  for (const [p] of shots) if (mm && Math.max(Math.abs(p.tx - mm.tx), Math.abs(p.ty - mm.ty)) < 12) sfx.shoot();
  renderBars();
  drawMini(mctx, world, [...players.values()], [...enemies.values()]);
}

// ---------- messages ----------
function addLog(d: HTMLElement) { logEl.append(d); while (logEl.children.length > 150) logEl.firstChild!.remove(); logEl.scrollTop = logEl.scrollHeight; }
function msg(t: string, c?: string) { const d = document.createElement('div'); d.textContent = t; if (c) d.className = c; addLog(d); }

// ---------- frame loop ----------
function resize() { const r = view.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); }
new ResizeObserver(resize).observe(view);
let last = performance.now();
let lastPuzzleDraw = 0;
/** The tile the current quest step wants you to walk to, if it is on this map. */
function questGoal(): { x: number; y: number } | null {
  if (!save) return null;
  for (const [id, st] of Object.entries(save.quests)) {
    const s = QUESTS[id]?.steps[st.step]; if (st.done || !s) continue;
    if (s.k === 'visit' && s.world === world.id) return { x: s.x, y: s.y };
  }
  return null;
}
function frame(now: number) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  const lerp = (e: PEnt | EEnt) => { const k = Math.min(1, (now - e.t0) / TICK_MS); e.px = e.fx + (e.tx - e.fx) * k; e.py = e.fy + (e.ty - e.fy) * k; return k < 1 && (e.fx !== e.tx || e.fy !== e.ty); };
  for (const p of players.values()) {
    if (p.id === myId && pred) {
      const n = pred.nodes, last = n.length - 1;
      pred.prog = Math.min(pred.prog + dt * stepsPerSec(), last, pred.cap);
      const i = Math.floor(pred.prog), f = pred.prog - i;
      const [ax, ay] = i === 0 ? [pred.ox, pred.oy] : n[i], [bx, by] = n[Math.min(i + 1, last)];
      const nx = i >= last ? n[last][0] : ax + (bx - ax) * f, ny = i >= last ? n[last][1] : ay + (by - ay) * f;
      if (Math.abs(nx - p.px) > .01) p.face = Math.sign(nx - p.px);
      p.moving = pred.prog < last; p.px = nx; p.py = ny; if (p.moving) p.walk += dt * 11;
      continue;
    }
    p.moving = lerp(p); if (p.moving) p.walk += dt * 11;
  }
  for (const e of enemies.values()) lerp(e);
  splats = splats.filter(s => now - s.t < 1000);
  for (const b of bolts) if (now - b.t > 220 && !(b as { hit?: boolean }).hit) { (b as { hit?: boolean }).hit = true; fx.sparks(b.x1, b.y1, b.c, 6, 14); }
  bolts = bolts.filter(b => now - b.t < 300);
  // walking dust, one puff per footstep
  for (const p of players.values()) { const step = Math.floor(p.walk / Math.PI); if (p.moving && step !== (p as { step?: number }).step) fx.dust(p.px, p.py); (p as { step?: number }).step = step; }
  updateParticles(dt);
  // how dark it is: the time of day, plus extra gloom in the caverns and the Queen's hollow
  const mp = me(), tile = mp ? world.tile(Math.round(mp.px), Math.round(mp.py)) : 0;
  const cavern = world.id === 'kessra' && (tile === FUNGAL || (tile === CRATER && mp && Math.hypot(mp.px - 11, mp.py - 51) < 7)) ? .32 : world.id === 'vesper' && tile === FUNGAL ? .2 : 0;
  const target = Math.min(.88, (world.id === 'umbra' ? .52 : world.id === 'zenith' ? .3 : world.id === 'vesper' ? .14 : .06) + .58 * nightness() + cavern);
  dark += (target - dark) * Math.min(1, dt * 1.5);
  setMood(target > .4 ? 1 : 0);
  // scenery comes alive a little: steam from vents, fireflies in the jungle at night, glints off crystal, drifting snow
  if (mp) for (let k = 0; k < 2; k++) if (Math.random() < dt * 14) {
    const x = Math.round(mp.px + (Math.random() - .5) * 22), y = Math.round(mp.py + (Math.random() - .5) * 22);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const d = DECOR[world.decor[y * W + x]];
    if (d === 'vent') fx.steam(x, y, 1);
    else if ((d === 'tree' || d === 'bloom' || d === 'fern') && nightness() > .3) fx.motes(x, y, '#d8ff7a', 1);
    else if (d === 'shard' || d === 'prism') fx.motes(x, y, '#ff9ad8', 1);
    else if (d === 'bigshroom' || d === 'shrooms') fx.spore(x + .5, y + .5);
    else if (d === 'spire' || d === 'drift') fx.motes(x, y, '#ffffff', 1);
    else if (d === 'beacon') fx.sparks(x, y, '#ff6b4a', 1, 30);
  }
  if (evv) { const k = Math.min(1, dt * 8); evv.px += (evv.x - evv.px) * k; evv.py += (evv.y - evv.py) * k; }
  if (mp && cavern && Math.random() < dt * 8) fx.spore(mp.px + (Math.random() - .5) * 14, mp.py + (Math.random() - .5) * 14);
  if (now - lastClock > 1000) { lastClock = now; $('clock').textContent = timeLabel(); $('needle').style.transform = `rotate(${northAngle() + Math.PI / 2}rad)`; }
  const m = me(), cw = view.clientWidth / zoom, ch = view.clientHeight / zoom;
  const cam = m ? camFor(m.px, m.py, cw, ch) : camFor(14, 30, cw, ch); camX = cam.x; camY = cam.y;
  ctx.save(); ctx.scale(zoom, zoom);
  render(ctx, {
    world, camX, camY, players: [...players.values()], enemies: [...enemies.values()], ground, dep, hover, marker, splats, bolts, flash, dark,
    ringUp: !!save?.raised.includes('kessra'), superUp: !!save?.raised.includes('vesper'), glyphs: new Set(save?.glyphs ?? []), debris: new Set(save?.debris ?? []),
    teles, dials, puzzle, goal: questGoal(), ev: evv, meteorFall, turrets,
  }, cw, ch, now / 1000);
  if (puzzle && now - lastPuzzleDraw > 100) renderPuzzle();
  ctx.restore();
  if (marker && now - marker.t > 700) marker = null;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- world input ----------
interface Opt { v: string; n: string; f: () => void }
function whisperTo(n: string) { chatIn.value = `/w ${n}: `; chatIn.focus(); }
function optionsAt(x: number, y: number): Opt[] {
  const o: Opt[] = [];
  if (evv && evv.x === x && evv.y === y) { const lab = { bunny: ['Catch', 'Space bunny'], meteor: ['Mine', `Fallen meteor (${evv.n} chunks left)`], rift: ['Step into', 'Shimmering rift'] }[evv.kind]; const ex = evv.x, ey = evv.y; o.push({ v: lab[0], n: lab[1], f: () => { send({ t: 'event' }); predict(adj(ex, ey), ex, ey); } }); }
  for (const e of enemies.values()) if (e.tx === x && e.ty === y) { const E = ENEMY[e.kind]; o.push({ v: 'Attack', n: `${E.name} (level ${E.lvl})`, f: () => { send({ t: 'attack', id: e.id }); predict(reachGoal(e.tx, e.ty), e.tx, e.ty); } }); }
  const k = x >= 0 && x < W ? world.objAt[y * W + x] ?? -1 : -1;
  if (k >= 0) {
    const ob = world.objs[k], d = OBJ[ob.type], go = (alt: boolean) => () => { send({ t: 'obj', id: ob.id, alt }); predict(adj(ob.x, ob.y), ob.x, ob.y); };
    o.push({ v: d.act, n: objName(ob), f: go(false) });
    if (d.alt) o.push({ v: d.alt.act, n: d.name, f: go(true) });
    if (ob.from) o[o.length - 1 - (d.alt ? 1 : 0)].f = () => { send({ t: 'obj', id: ob.id }); predict((a, b) => a === ob.from![0] && b === ob.from![1], ob.from![0], ob.from![1]); };
  }
  for (const g of ground) if (g.x === x && g.y === y) o.push({ v: 'Take', n: g.item === 'credits' ? `${g.q} credits` : name(g.item), f: () => { send({ t: 'take', id: g.id }); predict((a, b) => a === g.x && b === g.y, g.x, g.y); } });
  o.push({ v: 'Walk here', n: '', f: () => { send({ t: 'walk', x, y }); marker = { x, y, t: performance.now() }; if (world.passable(x, y)) predict((a, b) => a === x && b === y, x, y); else pred = null; } });
  for (const p of players.values()) if (p.tx === x && p.ty === y && p.id !== myId) {
    o.push({ v: 'Trade with', n: p.name, f: () => send({ t: 'trade', op: 'request', id: p.id }) });
    o.push({ v: 'Inspect', n: p.name, f: () => send({ t: 'inspect', name: p.name }) });
    if (!party?.some(g => lc(g.name) === lc(p.name))) o.push({ v: 'Invite to group', n: p.name, f: () => send({ t: 'group', op: 'invite', name: p.name }) });
    o.push({ v: 'Message', n: p.name, f: () => whisperTo(p.name) });
    if (!isFriend(p.name)) o.push({ v: 'Add friend', n: p.name, f: () => send({ t: 'friend', op: 'add', name: p.name }) });
  }
  for (const e of enemies.values()) if (e.tx === x && e.ty === y) o.push({ v: 'Examine', n: ENEMY[e.kind].name, f: () => msg(ENEMY[e.kind].examine) });
  if (k >= 0) { const ob = world.objs[k]; o.push({ v: 'Examine', n: objName(ob), f: () => msg(objExamine(ob)) }); }
  for (const g of ground) if (g.x === x && g.y === y) o.push({ v: 'Examine', n: name(g.item), f: () => msg(ITEMS[g.item].examine) });
  return o;
}
/** The tile under the pointer: a tall sprite (enemy, rock, person) wins over the ground behind it. */
function tileOf(e: { clientX: number; clientY: number }) {
  const r = cv.getBoundingClientRect(), sx = (e.clientX - r.left) / zoom, sy = (e.clientY - r.top) / zoom;
  for (let i = hitBoxes.length - 1; i >= 0; i--) { const b = hitBoxes[i]; if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) return { x: b.tx, y: b.ty }; }
  return screenToTile(sx, sy, camX, camY);
}
function setHover(o: Opt[]) {
  const h = $('hover'); h.textContent = ''; if (!o.length) return;
  h.append(o[0].v + ' '); if (o[0].n) { const s = document.createElement('span'); s.textContent = o[0].n; h.append(s); }
  if (o.length > 2) { const m = document.createElement('small'); m.textContent = ` / ${o.length - 1} more options`; h.append(m); }
}
const menu = $('menu');
function showMenu(opts: Opt[], clientX: number, clientY: number, title = 'Choose option') {
  menu.innerHTML = ''; const h = document.createElement('h3'); h.textContent = title; menu.append(h);
  for (const o of opts) { const b = document.createElement('button'); b.append(o.v + ' '); if (o.n) { const s = document.createElement('span'); s.textContent = o.n; b.append(s); } b.onclick = () => { hideMenu(); o.f(); }; menu.append(b); }
  const c = document.createElement('button'); c.textContent = 'Cancel'; c.onclick = hideMenu; menu.append(c);
  menu.style.display = 'block';
  const vr = view.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
  let x = clientX - vr.left - mw / 2, y = clientY - vr.top - 8;
  if (clientX < vr.left || clientX > vr.right) { x = vr.width - mw - 4; y = clientY - vr.top - 20; }
  menu.style.left = Math.max(4, Math.min(vr.width - mw - 4, x)) + 'px'; menu.style.top = Math.max(4, Math.min(vr.height - mh - 4, y)) + 'px';
}
function hideMenu() { menu.style.display = 'none'; }
document.addEventListener('pointerdown', e => { if (menu.style.display === 'block' && !menu.contains(e.target as Node)) hideMenu(); }, true);
let lpTimer = 0, lpFired = false, downAt: [number, number] | null = null;
cv.addEventListener('pointermove', e => { const t = tileOf(e); hover = t; setHover(optionsAt(t.x, t.y)); if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 12) clearTimeout(lpTimer); });
cv.addEventListener('pointerleave', () => { hover = null; $('hover').textContent = ''; });
cv.addEventListener('contextmenu', e => e.preventDefault());
// phones: pinch with two fingers to zoom
const pins = new Map<number, [number, number]>(); let pinch0 = 0, zoom0 = 1;
cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pins.set(e.pointerId, [e.clientX, e.clientY]); if (pins.size === 2) { const [a, b] = [...pins.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; clearTimeout(lpTimer); downAt = null; } });
cv.addEventListener('pointermove', e => { if (!pins.has(e.pointerId)) return; pins.set(e.pointerId, [e.clientX, e.clientY]); if (pins.size === 2 && pinch0) { const [a, b] = [...pins.values()]; setZoom(zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0); } });
for (const ev of ['pointerup', 'pointercancel'] as const) cv.addEventListener(ev, e => { pins.delete(e.pointerId); if (pins.size < 2) pinch0 = 0; });
cv.addEventListener('pointerdown', e => {
  if (myId < 0 || pins.size > 1) return;
  const t = tileOf(e);
  if (e.button === 2) { showMenu(optionsAt(t.x, t.y), e.clientX, e.clientY); return; }
  if (e.pointerType === 'touch') { lpFired = false; downAt = [e.clientX, e.clientY]; clearTimeout(lpTimer); lpTimer = window.setTimeout(() => { lpFired = true; showMenu(optionsAt(t.x, t.y), e.clientX, e.clientY); }, 450); return; }
  if (e.button === 0) optionsAt(t.x, t.y)[0].f();
});
cv.addEventListener('pointerup', e => {
  if (e.pointerType !== 'touch') return; clearTimeout(lpTimer); if (pinch0) { downAt = null; return; }
  if (!lpFired && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) <= 12) { const t = tileOf(e); optionsAt(t.x, t.y)[0].f(); }
  downAt = null;
});
mini.addEventListener('click', e => { const r = mini.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H); send({ t: 'walk', x, y }); marker = { x, y, t: performance.now() }; if (world.passable(x, y)) predict((a, b) => a === x && b === y, x, y); });

// ---------- chat ----------
const chatIn = $<HTMLInputElement>('chat');
$('chatf').addEventListener('submit', e => {
  e.preventDefault();
  const t = chatIn.value.trim(); chatIn.value = '';
  if (!t) return;
  // /w Name: message   or   /w Name message   (names with spaces need the colon)
  const w = t.match(/^\/(?:w|whisper|pm|msg)\s+([^:]+?):\s*(.+)$/i) || t.match(/^\/(?:w|whisper|pm|msg)\s+(\S+)\s+(.+)$/i);
  if (w) { send({ t: 'pm', to: w[1].trim(), text: w[2] }); return; }
  const r = t.match(/^\/r\s+(.+)$/i);
  if (r) { if (lastPm) send({ t: 'pm', to: lastPm, text: r[1] }); else msg('Nobody has messaged you yet.'); return; }
  const inv = t.match(/^\/(?:invite|inv)\s+(.+)$/i); if (inv) { send({ t: 'group', op: 'invite', name: inv[1].trim() }); return; }
  if (/^\/leave$/i.test(t)) { send({ t: 'group', op: 'leave', name: '' }); return; }
  const ins = t.match(/^\/inspect\s+(.+)$/i); if (ins) { send({ t: 'inspect', name: ins[1].trim() }); return; }
  if (t.startsWith('/')) { msg('Commands: /w name: message to whisper, /r message to reply, /invite name to group up, /leave to leave your group, /inspect name.'); return; }
  send({ t: 'chat', text: t });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement !== chatIn && !(document.activeElement instanceof HTMLInputElement) && myId >= 0) { e.preventDefault(); chatIn.focus(); }
  if (e.key === 'Escape') { if (local && !ui) { local = null; win.style.display = 'none'; } if ($('confirm').style.display === 'grid') { ($('cfn') as HTMLButtonElement)?.click(); } hideMenu(); if (ui) send({ t: ui === 'trade' ? 'trade' : 'close', op: 'decline' } as C2S); chatIn.blur(); }
  if (document.activeElement instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || myId < 0) return;
  const tab = ({ i: 'inv', k: 'skills', g: 'gear', q: 'quest', f: 'friends' } as Record<string, string>)[e.key.toLowerCase()];
  if (tab) document.querySelector<HTMLButtonElement>(`#tabs button[data-t=${tab}]`)?.click();
  if (e.key.toLowerCase() === 'e') quickEat();
  if (e.key.toLowerCase() === 'a') send({ t: 'auto', on: !autoOn });
  if (e.key.toLowerCase() === 'm') toggleMap();
  if (e.key.toLowerCase() === 'j') openLocal({ kind: 'job' });
  if (e.key === '1' || e.key === '2') { const ab = save ? abilitiesOf(save)[Number(e.key) - 1] : null; if (ab) send({ t: 'ability', id: ab.id }); }
  if (e.key.toLowerCase() === 'l') openLocal({ kind: 'log', tab: 'col' });
  if (e.key.toLowerCase() === 'h') openHiscores();
  if (e.key === 'ArrowLeft' || e.key === '[') { e.preventDefault(); rotate(-1); }
  if (e.key === 'ArrowRight' || e.key === ']') { e.preventDefault(); rotate(1); }
  if (e.key === '+' || e.key === '=') setZoom(zoom + .1);
  if (e.key === '-') setZoom(zoom - .1);
});
/** Eat the food that best fills the gap without wasting much; the largest if none fits. */
function quickEat() {
  if (!save) return; const missing = maxHp() - save.hp;
  if (missing <= 0) { msg('Your health is already full.'); return; }
  const foods = save.inv.map((id, i) => ({ i, h: id ? ITEMS[id].heal ?? 0 : 0 })).filter(f => f.h > 0);
  if (!foods.length) { msg('You have no food in your cargo.', 'w'); return; }
  const fit = foods.filter(f => f.h <= missing).sort((a, b) => b.h - a.h)[0] ?? foods.sort((a, b) => a.h - b.h)[0];
  send({ t: 'item', slot: fit.i, op: 'eat' });
}
$('eat').addEventListener('click', quickEat);
$('bauto').addEventListener('click', () => send({ t: 'auto', on: !autoOn }));
$('bmap').addEventListener('click', () => toggleMap());
$('blog').addEventListener('click', () => openLocal({ kind: 'log', tab: 'col' }));
$('bhs').addEventListener('click', () => openHiscores());
$('bjob').addEventListener('click', () => openLocal({ kind: 'job' }));
// ---------- job abilities ----------
let cdTk = 0;
function renderAbil() {
  const el = $('abil'); if (!save) return; const abs = abilitiesOf(save);
  if (!abs.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
  el.style.display = 'flex';
  el.innerHTML = abs.map((a, i) => { const left = Math.max(0, (cds[a.id] ?? 0) - lastTk); return `<button data-ab="${a.id}" class="${left ? 'cd' : ''}" title="${esc(a.name)}: ${esc(a.desc)} (key ${i + 1}, every ${(a.cd * .6).toFixed(0)}s)"><b>${i + 1}</b>${esc(a.name)}${left ? `<i>${Math.ceil(left * .6)}s</i>` : ''}</button>`; }).join('');
  el.querySelectorAll<HTMLButtonElement>('[data-ab]').forEach(b => b.onclick = () => send({ t: 'ability', id: b.dataset.ab! }));
}
setInterval(renderAbil, 600);
function jobHtml() {
  const s = save!, j = s.job as JobId | null, cb = combatLevel(s.xp);
  const legends = (Object.keys(JOBS) as JobId[]).filter(k => JOBS[k].rarity !== 'common').map(k => { const J = JOBS[k], h = jobHolders[k] ?? []; return `<div class="row"><div class="t"><span style="color:${RARITY_COLOR[J.rarity]}">${esc(J.name)}</span> <small class="rar">${RARITY_NAME[J.rarity]}</small><small>${h.length ? esc(h.join(', ')) : 'Nobody yet'} · ${h.length}/${J.cap} place${J.cap === 1 ? '' : 's'} taken</small></div></div>`; }).join('');
  let h = '<h2>Occupation</h2>';
  if (!j) {
    h += cb < JOB_PICK_LEVEL ? `<p>At combat level ${JOB_PICK_LEVEL} you can take up an occupation: a role that helps your group in its own way and grows with you. You are combat ${cb}.</p>` : '<p>Choose an occupation. You can change later for a fee, and rarer jobs grow out of these.</p>';
    h += COMMON_JOBS.map(k => { const J = JOBS[k]; return `<div class="row job"><div class="t"><b>${esc(J.name)}</b><small>${esc(J.desc)}</small><small>${J.passive.map(esc).join(' · ')}</small><small>Ability: <b>${esc(J.abilities[0].name)}</b>, ${esc(J.abilities[0].desc)}</small></div>${cb >= JOB_PICK_LEVEL ? `<button class="btn" data-jp="${k}">Choose</button>` : ''}</div>`; }).join('');
  } else {
    const J = JOBS[j], L = jobLevel(s), b = jobBonus(s, world.id);
    h += `<div class="jobhead" style="border-color:${RARITY_COLOR[J.rarity]}"><b style="color:${RARITY_COLOR[J.rarity]}">${esc(J.name)}</b> <small class="rar">${RARITY_NAME[J.rarity]}${J.cap ? ` · ${J.cap === 1 ? 'only one pilot' : `${J.cap} places`}` : ''}</small><p>${esc(J.desc)}</p><p>Job level <b>${L}</b>/99 · ${s.jxp.toLocaleString()} xp. Job xp comes from fighting and from using your abilities.</p></div>
    <h3>Passive</h3><ul>${J.passive.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>Abilities</h3>${J.abilities.map((a, i) => { const ok = abilitiesOf(s).some(x => x.id === a.id); return `<div class="row ${ok ? '' : 'locked'}"><div class="t"><b>${i + 1}. ${esc(a.name)}</b> <small>every ${(a.cd * .6).toFixed(0)}s</small><small>${esc(a.desc)}</small></div></div>`; }).join('')}
    ${j === 'heir' ? `<h3>Your forge</h3><p>Graded pieces forged: Fine ${s.heir.g[1]}, Superior ${s.heir.g[2]}, Epic ${s.heir.g[3]}, Legendary ${s.heir.g[4]}. Permanent growth: accuracy +${s.heir.acc}, power +${s.heir.pow}, armour +${s.heir.def} (each up to 120).</p>` : ''}
    ${b.dr || b.eva || b.dmgPct || b.rangedPct ? `<p class="cap">Right now: ${[b.dr ? `damage reduction +${b.dr.toFixed(1)}%` : '', b.eva ? `evasion +${b.eva.toFixed(1)}%` : '', b.dmgPct ? `damage +${b.dmgPct}%` : '', b.rangedPct ? `ranged damage +${b.rangedPct.toFixed(1)}%` : ''].filter(Boolean).join(', ')}.</p>` : ''}
    ${J.rarity === 'common' ? `<h3>Change occupation</h3><p class="cap">Costs ${JOB_SWITCH_COST.toLocaleString()} credits. Your job level carries over.</p><div class="jsw">${COMMON_JOBS.filter(k => k !== j).map(k => `<button class="btn alt" data-jp="${k}">${esc(JOBS[k].name)}</button>`).join('')}</div>` : `<button class="btn alt" id="jab">Give up ${esc(J.name)}</button><p class="cap">Gives your place back to the pool${J.base ? ` and makes you a ${JOBS[J.base].name} again` : ''}.</p>`}`;
  }
  return h + `<h3>Legends of the server</h3><p class="cap">Rarer jobs are limited. Epic jobs come from very rare scrolls, Legendary and Unique ones from hidden places only the worthy are told about. A limited job goes back to the pool if its holder stays away for 30 days.</p>${legends}`;
}
function openLocal(l: NonNullable<typeof local>) { local = l; if (ui) send({ t: 'close' }); ui = null; if (l.kind === 'job') send({ t: 'job', op: 'holders' }); drawWin(); }
function openHiscores() { openLocal({ kind: 'hiscores', rows: null, skill: 'total' }); send({ t: 'hiscores' }); }
// ---------- the world map ----------
function toggleMap() {
  const el = $('wmap'); if (el.style.display === 'flex') { el.style.display = 'none'; return; }
  el.style.display = 'flex'; drawMap();
}
function drawMap() {
  const el = $('wmap'), c = el.querySelector('canvas')!, base = miniBase(); if (!base || !save) return;
  const S = 4, g = c.getContext('2d')!; c.width = base.width / 2 * S; c.height = base.height / 2 * S;
  g.imageSmoothingEnabled = false; g.drawImage(base, 0, 0, c.width, c.height);
  g.font = '600 10px "Chakra Petch",sans-serif'; g.textAlign = 'center';
  const label = (x: number, y: number, text: string, col: string, dot = 4) => { const px = x * S + S / 2, py = y * S + S / 2; g.fillStyle = col; g.beginPath(); g.arc(px, py, dot, 0, 7); g.fill(); g.strokeStyle = '#000c'; g.lineWidth = 3; g.strokeText(text, px, py - 7); g.fillStyle = col; g.fillText(text, px, py - 7); };
  const seen = new Set<string>();
  for (const o of world.objs) {
    const d = OBJ[o.type]; let txt = '', col = '#ffd25a';
    if (d.npc) { txt = d.name; col = '#7dffb0'; }
    else if (o.type === 'stargate' || o.type === 'supergate') { txt = d.name; col = '#8ad8ff'; }
    else if (o.type === 'lair') { txt = o.boss ? ENEMY[o.boss].name.replace(/^The /, '') : 'Lair'; col = '#ff6b8a'; }
    else if (o.type === 'pad') { txt = 'Transit pad'; col = '#5fd4c4'; }
    else if (o.type === 'locker' || o.type === 'fab' || o.type === 'refinery' || o.type === 'loom' || o.type === 'mesh' || o.type === 'galley' || o.type === 'med' || o.type === 'board' || o.type === 'market' || o.type === 'hydro') { const k = `${o.type}${Math.round(o.x / 12)},${Math.round(o.y / 12)}`; if (seen.has(k)) continue; seen.add(k); txt = d.name; col = '#e8dcb0'; }
    else if (o.type === 'shrine' && o.glyph !== undefined) { txt = save.glyphs.includes(o.glyph) ? '' : `Shrine (Agility ${SHRINE_LVL[o.glyph]})`; col = '#8ad8ff'; if (!txt) continue; }
    // debris pods are left off the map on purpose: finding them is the fun
    else continue;
    label(o.x, o.y, txt, col, 3);
  }
  const goal = questGoal(); if (goal) label(goal.x, goal.y, 'Quest', '#ffd25a', 6);
  if (wboss && wboss.world === world.id) label(wboss.x, wboss.y, `WORLD BOSS: ${ENEMY[wboss.kind].name.replace(/^The /, '')}`, '#ff4a4a', 8);
  for (const p of players.values()) if (!p.me) label(Math.round(p.px), Math.round(p.py), p.name, p.mate ? '#7dffb0' : '#ffffff', 3);
  const mm = me(); if (mm) label(Math.round(mm.px), Math.round(mm.py), 'You', '#ffffff', 6);
  el.querySelector('h2')!.textContent = `${WORLDS[world.id as WorldId]?.name ?? 'Arena'} · world map`;
}
// ---------- zoom ----------
let zoom = 1;
try { zoom = Number(localStorage.getItem('starhold-zoom')) || 1; } catch { /* private mode */ }
function setZoom(z: number) { zoom = Math.round(Math.min(1.6, Math.max(.6, z)) * 10) / 10; try { localStorage.setItem('starhold-zoom', String(zoom)); } catch { /* */ } }
cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom - Math.sign(e.deltaY) * .1); }, { passive: false });
$('zin').addEventListener('click', () => setZoom(zoom + .1)); $('zout').addEventListener('click', () => setZoom(zoom - .1));
// ---------- camera rotation ----------
try { setRot(Number(localStorage.getItem('starhold-rot')) || 0); } catch { /* */ }
function rotate(d: number) { setRot(getRot() + d); try { localStorage.setItem('starhold-rot', String(getRot())); } catch { /* */ } $('needle').style.transform = `rotate(${northAngle() + Math.PI / 2}rad)`; sfx.click(); }
$('rl').addEventListener('click', () => rotate(-1)); $('rr').addEventListener('click', () => rotate(1));
$('compass').addEventListener('click', () => { setRot(0); rotate(0); });
// ---------- audio ----------
for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, () => initAudio(), { once: false, passive: true });
const syncAudioBtns = () => { $('bsfx').classList.toggle('on', audioSettings.sfx); $('bmus').classList.toggle('on', audioSettings.music); $('bsfx').setAttribute('aria-pressed', String(audioSettings.sfx)); $('bmus').setAttribute('aria-pressed', String(audioSettings.music)); };
$('bsfx').addEventListener('click', () => { initAudio(); setSfx(!audioSettings.sfx); syncAudioBtns(); });
$('bmus').addEventListener('click', () => { initAudio(); setMusic(!audioSettings.music); syncAudioBtns(); });
syncAudioBtns();

// ---------- side panel ----------
document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === 'tab-' + b.dataset.t));
});
function renderAll() { renderAbil(); renderInv(); renderSkills(); renderGear(); renderQuest(); renderFriends(); renderBars(); renderParty(); if (ui || local) drawWin(); }
function renderBars() {
  if (!save) return; const m = maxHp(), hp = Math.min(save.hp, m);
  $('hpBar').style.width = (hp / m * 100) + '%'; $('hpTxt').textContent = `Health ${hp} / ${m}`; $('hpBox').classList.toggle('low', hp / m < .3);
  $('cr').textContent = `${save.credits.toLocaleString()} credits`; $('cb').textContent = `Combat ${combatLevel(save.xp)}`;
}
function invOptions(i: number): Opt[] {
  const id = save?.inv[i]; if (!id) return [];
  const it = ITEMS[id] as { name: string; value: number; heal?: number; slot?: string; examine: string }, o: Opt[] = [];
  const op = (v: string, n: string, op: ItemOp): Opt => ({ v, n, f: () => send({ t: 'item', slot: i, op }) });
  if (ui === 'trade') { if (!trade?.mySlots.includes(i)) o.push(op('Offer', it.name, 'offer')); o.push({ v: 'Examine', n: it.name, f: () => msg(it.examine) }); return o; }
  if (ui === 'bank') o.push(op('Deposit', it.name, 'deposit'));
  if (ui === 'market' && !ITEMS[id].pet) o.push({ v: 'List for sale', n: it.name, f: () => listForSale(i) });
  if (ui === 'hydro' && CROPS.some(c => c.seed === unnote(id))) o.push({ v: 'Plant', n: it.name, f: () => { const k = save!.plots.findIndex((pl, j) => !pl && j < plotCount(lvl('hydro'))); if (k < 0) msg('All your planters are in use.'); else send({ t: 'hydro', op: 'plant', plot: k, slot: i }); } });
  const n = count(id);
  if (ui === 'shop') { o.push(op(isNote(id) ? 'Sell 1' : 'Sell', `${it.name} (${it.value} cr)`, 'sell')); if (n > 1) o.push(op('Sell all', `${n} × ${it.name} (${(it.value * n).toLocaleString()} cr)`, 'sellAll')); }
  if (ITEMS[id].pet) o.push(op('Summon', it.name, 'summon'));
  if (SCROLLS[id]) o.push(op('Read', it.name, 'read'));
  if (it.heal) o.push(op('Eat', it.name, 'eat'));
  if (it.slot) o.push(op('Equip', it.name, 'equip'));
  if (it.slot === 'weapon' && isOffWeapon(id)) o.push(op('Equip offhand', it.name, 'offhand'));
  o.push(op('Drop', it.name, 'drop'));
  if (n > 1) o.push(op('Drop all', `${n} × ${it.name}`, 'dropAll'));
  o.push({ v: 'Examine', n: it.name, f: () => msg(it.examine + (ITEMS[id].req ? ` ${reqText(id)}.` : '')) });
  return o;
}
function renderInv() {
  if (!save) return; const el = $('inv'); el.innerHTML = '';
  for (let i = 0; i < INV_SIZE; i++) {
    const id = save.inv[i], b = document.createElement('button');
    if (id) { const im = new Image(); im.src = ICON[id].u; im.alt = name(id); b.append(im); b.title = `${name(id)}${count(id) > 1 ? ` (${count(id)} in cargo)` : ''}\nWorth ${ITEMS[id].value} cr each${ITEMS[id].heal ? `\nHeals ${ITEMS[id].heal}` : ''}${ITEMS[id].req ? `\n${reqText(id)}` : ''}`; }
    else b.setAttribute('aria-label', 'Empty slot');
    if (id && isNote(id)) { const q = document.createElement('b'); q.className = 'q'; const n = qtyAt(i); q.textContent = n >= 1e7 ? `${Math.floor(n / 1e6)}M` : n >= 1e5 ? `${Math.floor(n / 1e3)}K` : String(n); b.append(q); b.title = `${name(id)} × ${n.toLocaleString()}\nWorth ${ITEMS[id].value} cr each (${(ITEMS[id].value * n).toLocaleString()} cr in all)`; }
    if (id && ITEMS[id].rare) b.classList.add('rare');
    if (ui === 'trade' && trade?.mySlots.includes(i)) b.classList.add('offered');
    b.onclick = () => { const o = invOptions(i); if (o.length) o[0].f(); };
    b.oncontextmenu = e => { e.preventDefault(); const o = invOptions(i); if (o.length && id) showMenu(o, e.clientX, e.clientY, name(id)); };
    el.append(b);
  }
  $('invcap').textContent = ui === 'bank' ? 'Click an item to deposit all of that kind.' : ui === 'shop' ? 'Click an item to sell it.' : ui === 'trade' ? 'Click an item to offer it.' : `${save.inv.filter(Boolean).length}/28 used. Click to use, right-click for more.`;
}
function renderSkills() {
  if (!save) return; let tot = 0;
  $('skills').innerHTML = SKILLS.map(([k, n]) => {
    const cap = maxLevel(k), L = levelOf(save!.xp[k], k), x = save!.xp[k], a = xpFor(L), b = xpFor(L + 1), f = L >= cap ? 1 : (x - a) / (b - a); tot += L;
    const locked = k === 'agility' && !save!.agility;
    return `<div class="sk" data-sk="${k}" role="button" tabindex="0" title="Click to see what ${n} unlocks"><b>${n}</b><em>${locked ? '🔒' : L}</em><div class="bar"><i style="width:${(f * 100).toFixed(1)}%"></i></div><small>${locked ? 'The Veyl can teach you this.' : `${x.toLocaleString()} xp${L < cap ? ` · ${(b - x).toLocaleString()} to level ${L + 1}` : ' · maxed'}`}</small></div>`;
  }).join('') + `<p class="cap">Total level ${tot}. Combat level ${combatLevel(save.xp)}. Combat skills go to 150, the rest to 99. Click a skill to see its unlocks.</p>`;
  $('skills').querySelectorAll<HTMLElement>('[data-sk]').forEach(el => { el.onclick = () => { local = { kind: 'unlocks', skill: el.dataset.sk as SkillId }; if (ui) send({ t: 'close' }); ui = null; drawWin(); }; });
}
/** Everything a skill unlocks, by level, for the unlocks window. */
function unlocksFor(s: SkillId): { lvl: number; text: string; icon?: string }[] {
  const out: { lvl: number; text: string; icon?: string }[] = [];
  for (const [t, d] of Object.entries(OBJ)) if (d.skill === s && d.lvl) out.push({ lvl: d.lvl, text: `${d.act} ${d.name.toLowerCase()}`, icon: d.loot ? ICON[d.loot[0][0]]?.u : undefined }), void t;
  for (const [st, list] of Object.entries(CRAFT) as [Station, (typeof CRAFT)[Station]][]) if (STATION_SKILL[st] === s) for (const r of list) out.push({ lvl: r.lvl, text: `Make ${ITEMS[r.out].name.toLowerCase()}`, icon: ICON[r.out].u });
  for (const [id, it] of Object.entries(ITEMS)) if (it.req && it.req[0] === s && it.req[1] > 1) out.push({ lvl: it.req[1], text: `${s === 'defence' ? 'Wear' : 'Wield'} ${it.name.toLowerCase()}`, icon: ICON[id].u });
  if (s === 'agility') {
    for (const c of Object.values(COURSES)) out.push({ lvl: c.lvl, text: `Run the ${c.name} (${WORLDS[c.world].name}, near ${c.near})` });
    SHRINE_LVL.forEach((L, g) => out.push({ lvl: L, text: `Glyph shrine: ${GLYPH_NAMES[g]} (${WORLDS[g < 9 ? 'kessra' : g < 18 ? 'vesper' : 'zenith'].name})`, icon: glyphImg(g, '#8ad8ff', 28) }));
    out.push({ lvl: 1, text: 'Every level: walk a little faster (5× at 99) and dodge a little more often' });
  }
  if (s === 'hull') out.push({ lvl: 1, text: 'Every level: one more point of health' });
  if (s === 'hydro') { for (const c of CROPS) out.push({ lvl: c.lvl, text: `Grow ${c.name.toLowerCase()} (${c.mins >= 60 ? `${c.mins / 60} h` : `${c.mins} min`})`, icon: ICON[c.seed].u }); out.push({ lvl: 30, text: 'A fifth planter' }, { lvl: 60, text: 'A sixth planter' }); }
  if (s === 'bounty') { out.push({ lvl: 1, text: 'Bounties from Kol, matched to your combat level' }, { lvl: 60, text: 'Boss bounties (bosses you have beaten before)' }); out.push({ lvl: 1, text: 'Every 10 levels: more points per bounty' }); }
  if (s === 'attack' || s === 'ranged') out.push({ lvl: 1, text: 'Every level: hit more often' });
  if (s === 'strength') out.push({ lvl: 1, text: 'Every level: hit harder in melee' });
  return out.sort((a, b) => a.lvl - b.lvl);
}
function renderGear() {
  if (!save) return;
  const eq = save.eq, st = combatStats(save.xp, eq, lvl('agility'), save.agility), w = eq.weapon ? ITEMS[eq.weapon] : null, gun = st.ranged;
  const note = (s: EquipSlot, id: ItemId) => { const it = ITEMS[id]; if (s === 'weapon') return gun ? `Range ${w!.range}` : it.twoHand ? 'Two-handed' : 'Melee'; if (s === 'neck' || s === 'back' || s === 'wrist') return [it.xpPct ? `+${it.xpPct}% xp` : '', it.skillXp ? `+${it.skillXp[1]}% ${SKILL_NAME[it.skillXp[0]]} xp` : '', it.twice ? `${it.twice}% double hit` : '', it.leech ? `${it.leech}% leech` : '', it.teleDr ? `-${it.teleDr}% red tiles` : '', it.luck ? `+${it.luck}% luck` : '', it.dmgPct ? `+${it.dmgPct}% dmg` : '', it.evaPct ? `+${it.evaPct}% eva` : '', it.credPct ? `+${it.credPct}% credits` : '', it.gatherPct ? `+${it.gatherPct}% gathering` : '', it.regen ? 'regen' : '', it.acc ? `+${it.acc} acc` : '', it.pow ? `+${it.pow} pow` : '', it.def ? `+${it.def} arm` : ''].filter(Boolean).slice(0, 2).join(' · '); if (s === 'off' && isOffWeapon(id)) return st.offhand?.active ? `Offhand strike, max ${st.offhand.maxHit}` : 'Inactive: needs a matching main weapon'; if (s === 'off' && it.acc) return `+${it.acc} acc`; return `+${it.def ?? 0} armour${it.weight ? ` · ${it.weight}` : ''}`; };
  const slot = (s: EquipSlot) => { const id = eq[s], blocked = s === 'off' && w?.twoHand; return `<button data-s="${s}" class="${id ? 'full' : ''}" title="${id ? esc(reqText(id)) : blocked ? 'Your weapon needs both hands' : ''}">${id ? `<img src="${ICON[id].u}" alt=""><span>${esc(name(id))}</span><small>${esc(note(s, id))}</small>` : `<span>${SLOT_NAME[s]}</span><small>${blocked ? 'Two-handed' : 'Empty'}</small>`}</button>`; };
  const styles: [Style, string, string][] = gun
    ? [['attack', 'Accurate', 'Ranged + some Defence'], ['strength', 'Rapid', 'Ranged + some Defence'], ['defence', 'Longrange', 'Ranged + Defence']]
    : [['attack', 'Accurate', 'trains Attack'], ['strength', 'Aggressive', 'trains Strength'], ['defence', 'Defensive', 'trains Defence']];
  const set = st.set;
  $('gear').innerHTML = `<div class="gear">${EQUIP_SLOTS.map(slot).join('')}</div>
  <div style="margin-top:10px">
    <div class="stat">Fighting with <b>${gun ? 'Ranged' : 'Melee'}</b></div>
    <div class="stat">Max hit <b>${st.maxHit}</b></div>
    <div class="stat">Accuracy <b>${Math.round(st.accuracy / 64)}</b></div>
    ${st.offhand?.active ? `<div class="stat">Offhand max hit <b>${st.offhand.maxHit}</b></div>` : ''}
    <div class="stat">Attack speed <b>${(st.spd * .6).toFixed(1)}s</b></div>
    <div class="stat">Armour <b>+${st.armour}</b></div>
    <div class="stat">Damage reduction <b>${st.dr.toFixed(1)}%</b></div>
    <div class="stat">Evasion <b>${st.evasion.toFixed(1)}%</b></div>
    <div class="stat">Walking speed <b>${(moveSpeed(lvl('agility'), save.agility) / 2).toFixed(2)}×</b></div>
  </div>
  <p class="cap">Armour types: heavy ${set.heavy}/5, medium ${set.medium}/5, light ${set.light}/5.${set.set ? ` <b>${esc(set.set)}.</b>` : ''} Heavy armour reduces damage and adds melee power; light armour adds evasion and Ranged accuracy; medium does a little of both.</p>
  <div class="style three">${styles.map(([v, a, b]) => `<button data-st="${v}" class="${save!.style === v ? 'on' : ''}">${a}<br><small>${b}</small></button>`).join('')}</div>
  <p class="cap">Attack decides how often you hit, Strength how hard. Ranged does both for guns, and trains Defence too. Two-handed weapons hit hardest and swing across the enemies around you, but leave no room for a shield. Dual wield by putting a one-handed weapon or a dagger in your offhand (right-click a weapon: Equip offhand); it strikes alongside your main hand. Amulets are cut from rare finds at the fabricator.</p>
  <h3>Loadouts</h3><div class="loads">${save.loadouts.map((l, k) => `<button data-ld="${k}" class="${l ? '' : 'empty'}" title="${l ? `Click to put on. Right-click to save over it or clear it.\n${EQUIP_SLOTS.filter(s => l.eq[s]).map(s => name(l.eq[s]!)).join('\n')}` : 'Right-click (or long-press) to save your current gear here'}">${l?.eq.weapon ? `<img src="${ICON[l.eq.weapon].u}" alt="">` : ''}<span>${l ? `Set ${k + 1}` : `Empty ${k + 1}`}</span></button>`).join('')}</div>
  <p class="cap">Loadouts swap gear from your cargo, and also from storage while a locker is open.</p>
  ${save.pet ? `<div class="row"><img src="${ICON[save.pet].u}" alt=""><div class="t">${esc(name(save.pet))}<small>Your pet is following you.</small></div><button class="btn alt" id="petoff">Dismiss</button></div>` : ''}
  <button class="btn alt" id="editlook">Change my look</button>`;
  $('gear').querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => b.onclick = () => send({ t: 'unequip', slot: b.dataset.s as EquipSlot }));
  $('gear').querySelectorAll<HTMLButtonElement>('[data-st]').forEach(b => b.onclick = () => send({ t: 'style', v: b.dataset.st as Style }));
  $('editlook').onclick = () => openCreator(false);
  $('gear').querySelector('#petoff')?.addEventListener('click', () => send({ t: 'pet' }));
  $('gear').querySelectorAll<HTMLButtonElement>('[data-ld]').forEach(b => {
    const k = Number(b.dataset.ld), l = save!.loadouts[k];
    const menuFor = (e: { clientX: number; clientY: number }) => showMenu([...(l ? [{ v: 'Put on', n: `Set ${k + 1}`, f: () => send({ t: 'loadout', op: 'wear', k }) }] : []), { v: 'Save current gear', n: `to set ${k + 1}`, f: () => send({ t: 'loadout', op: 'save', k }) }, ...(l ? [{ v: 'Clear', n: `set ${k + 1}`, f: () => send({ t: 'loadout', op: 'clear', k }) }] : [])], e.clientX, e.clientY, `Loadout ${k + 1}`);
    b.onclick = e => l ? send({ t: 'loadout', op: 'wear', k }) : menuFor(e);
    b.oncontextmenu = e => { e.preventDefault(); menuFor(e); };
  });
}
function qtyAt(i: number) { const id = save?.inv[i]; return !id ? 0 : isNote(id) ? Math.max(1, save!.invQ[i] || 1) : 1; }
function count(id: ItemId) { if (!save) return 0; let n = 0; save.inv.forEach((x, i) => { if (x === id) n += qtyAt(i); }); return n; }
/** One line for a step: what to do, how far along you are, and a hint. */
function stepLine(s: Step, n: number) {
  const need = stepNeed(s), prog = s.k === 'give' ? Object.entries(s.items).map(([i, q]) => `${Math.min(count(i), q)}/${q}`).join(', ') : need > 1 ? `${Math.min(n, need)}/${need}` : '';
  const hint = stepHint(s);
  return `<li class="step">${esc(stepText(s, save!))}${prog ? ` (${prog})` : ''}${hint ? `<br><span class="hint">${esc(hint)}</span>` : ''}</li>`;
}
function questBox(id: string) {
  const d = QUESTS[id], st = save!.quests[id];
  const locked = d.requires.some(r => !save!.quests[r]?.done);
  const body = !st ? `<p class="cap">${locked ? `Finish ${d.requires.map(r => QUESTS[r].name).join(', ')} first.` : `Talk to ${OBJ[d.giver].name} ${OBJ[d.giver].where ?? ''}.`} <span class="hint">${esc(d.rec)}</span></p>`
    : st.done ? `<p class="cap done">Complete. ${esc(d.summary)}</p>`
      : `<ul>${stepLine(d.steps[st.step], st.n)}</ul><p class="cap">Step ${st.step + 1} of ${d.steps.length}. ${esc(d.rec)}</p>`;
  return `<div class="q"><h3>${esc(d.name)}${st?.done ? ' ✓' : ''}</h3>${body}</div>`;
}
function renderQuest() {
  if (!save) return;
  const here = homeWorld(), order = [here, ...WORLD_ORDER.filter(w => w !== here)];
  const main = (w: WorldId) => Object.keys(QUESTS).filter(id => QUESTS[id].chain === 'main' && QUESTS[id].world === w);
  const side = Object.keys(QUESTS).filter(id => QUESTS[id].chain === 'side' && (save!.quests[id] || QUESTS[id].requires.every(r => save!.quests[r]?.done)));
  const glyphRow = (w: WorldId) => `<div class="glyphs" title="Glyphs of ${WORLDS[w].name}">${GLYPH_WORLD[w].map(g => `<img src="${glyphImg(g, '#8ad8ff', 24)}" class="${save!.glyphs.includes(g) ? 'on' : ''}" alt="${GLYPH_NAMES[g]}${save!.glyphs.includes(g) ? '' : ' (not found)'}" title="${GLYPH_NAMES[g]}${save!.glyphs.includes(g) ? '' : ': not found yet'}">`).join('')}</div>`;
  const jobs = (list: Job[], label: string) => `<h3 class="qw">${label}</h3>${list.length ? list.map(j => `<div class="job ${j.done ? 'done' : ''}">${esc(jobText(j))}${j.done ? ' ✓' : ''}<div class="jb"><i style="width:${Math.min(100, j.have / j.n * 100)}%"></i></div><small>${j.have}/${j.n} · ${j.credits.toLocaleString()} credits + ${j.xp.toLocaleString()} bonus xp</small></div>`).join('') : '<p class="cap">Visit a job board.</p>'}`;
  $('quest').innerHTML = order.filter(w => w === 'kessra' || save!.gates.includes(w)).map(w => {
    const ids = main(w), open = ids.filter(id => save!.quests[id] || QUESTS[id].requires.every(r => save!.quests[r]?.done));
    const done = ids.filter(id => save!.quests[id]?.done).length;
    return `<h3 class="qw">${esc(WORLDS[w].name)}: main story (${done}/${ids.length})</h3>${glyphRow(w)}${open.filter(id => !save!.quests[id]?.done).map(questBox).join('') || (done === ids.length ? '<p class="cap done">Every chapter here is complete.</p>' : '')}${open.filter(id => save!.quests[id]?.done).length ? `<details><summary class="cap">Finished chapters</summary>${open.filter(id => save!.quests[id]?.done).map(questBox).join('')}</details>` : ''}`;
  }).join('') + (side.length ? `<h3 class="qw">Side quests</h3>${side.filter(id => !save!.quests[id]?.done).map(questBox).join('')}` : '')
    + jobs(save.jobs.daily, 'Daily jobs') + jobs(save.jobs.weekly, 'Weekly jobs')
    + `<h3 style="margin-top:14px">How to play</h3><ul><li>Everything is point and click: click the ground to walk, click rocks, wrecks, plants, people or enemies to use them. Right-click (or long-press) for every option.</li><li>Ensign Pip's tutorial teaches mining, refining, fabricating, cooking, fighting, eating and storage. Then follow the main story: Commander Vale, and the Veyl, a friendly alien people who know these moons.</li><li>Agility (taught by the Veyl) makes you walk faster and dodge more. Train it on agility courses. Glyph shrines test your speed: watch the plates light up, then step on them in the same order before the timer runs out.</li><li>Stargates need an address of seven glyphs. Learn every glyph on a world to finish its story. Your known addresses fill in with one click.</li><li>Bosses live in lairs and fight in their own arena. Red tiles show where a big attack will land: get off them, fast.</li><li>Group up (right-click a pilot, or /invite name). Kills and boss fights count for everyone in the group on the same quest step. Only the leader can start a boss fight.</li><li>Auto mode (A, or the Auto button) keeps gathering or fighting the same thing and picks up your loot until your cargo is full.</li><li>Job boards hand out daily and weekly jobs for credits and bonus xp. Five space debris pods on Kessra each give you one free cache.</li><li>Shortcuts: I cargo, K skills, G gear, Q quests, F friends, E eat, A auto, + and − to zoom, ← and → to rotate, Esc to close.</li><li>Gathering sometimes turns up a rare find. Sell all keeps rare finds safe.</li></ul>`;
}
function renderFriends() {
  if (!save) return; const el = $('friends');
  const list = [...save.friends].sort((a, b) => Number(online.includes(b)) - Number(online.includes(a)) || a.localeCompare(b));
  const reqs = save.friendReqs ?? [];
  const groupHtml = party ? `<h3>Your group</h3>${party.map(g => `<div class="fr"><i class="on"></i><span>${g.leader ? '★ ' : ''}${esc(g.name)}<small>${g.hp}/${g.max} health · ${esc(isArena(g.world) ? 'in a boss arena' : WORLDS[g.world as WorldId].name)}</small></span>${party!.find(x => x.leader)?.name === myName && g.name !== myName ? `<button class="btn alt" data-kick="${esc(g.name)}">Remove</button>` : ''}</div>`).join('')}<button class="btn alt" id="gleave">Leave group</button>`
    : `<h3>Group</h3><p class="cap">Group up to share quest kills and fight bosses together (up to five pilots). Only the leader can start a boss fight.</p>`;
  el.innerHTML = `${groupHtml}<form id="ginv" class="addf"><input id="gname" maxlength="12" placeholder="Pilot to invite" autocomplete="off" aria-label="Pilot to invite to your group"><button class="btn">Invite</button></form>
  ${reqs.length ? `<h3>Friend requests</h3>${reqs.map(r => `<div class="req"><span>${esc(r)}</span><button class="btn" data-acc="${esc(r)}">Accept</button><button class="btn alt" data-dec="${esc(r)}">Decline</button></div>`).join('')}` : ''}
  <h3>Friends</h3><form id="addf" class="addf"><input id="fname" maxlength="12" placeholder="Pilot name" autocomplete="off" aria-label="Friend's pilot name"><button class="btn">Send request</button></form>
  ${list.length ? list.map(f => { const on = online.some(o => lc(o) === lc(f)); return `<div class="fr"><i class="${on ? 'on' : ''}"></i><span>${esc(f)}<small>${on ? 'Online' : 'Offline'}</small></span>${on ? `<button class="btn alt" data-pm="${esc(f)}">Message</button><button class="btn alt" data-gi="${esc(f)}">Invite</button>` : ''}<button class="btn alt" data-rm="${esc(f)}" aria-label="Remove ${esc(f)}">✕</button></div>`; }).join('') : '<p class="cap">No friends yet. Send a request by name, or right-click a pilot in the world. They join your list when they accept.</p>'}`;
  $('addf').addEventListener('submit', e => { e.preventDefault(); const n = $<HTMLInputElement>('fname').value.trim(); if (n) send({ t: 'friend', op: 'add', name: n }); });
  $('ginv').addEventListener('submit', e => { e.preventDefault(); const n = $<HTMLInputElement>('gname').value.trim(); if (n) send({ t: 'group', op: 'invite', name: n }); });
  el.querySelector('#gleave')?.addEventListener('click', () => send({ t: 'group', op: 'leave', name: '' }));
  el.querySelectorAll<HTMLButtonElement>('[data-kick]').forEach(b => b.onclick = () => send({ t: 'group', op: 'kick', name: b.dataset.kick! }));
  el.querySelectorAll<HTMLButtonElement>('[data-acc]').forEach(b => b.onclick = () => send({ t: 'friend', op: 'accept', name: b.dataset.acc! }));
  el.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach(b => b.onclick = () => send({ t: 'friend', op: 'decline', name: b.dataset.dec! }));
  el.querySelectorAll<HTMLButtonElement>('[data-pm]').forEach(b => b.onclick = () => whisperTo(b.dataset.pm!));
  el.querySelectorAll<HTMLButtonElement>('[data-gi]').forEach(b => b.onclick = () => send({ t: 'group', op: 'invite', name: b.dataset.gi! }));
  el.querySelectorAll<HTMLButtonElement>('[data-rm]').forEach(b => b.onclick = () => send({ t: 'friend', op: 'remove', name: b.dataset.rm! }));
}
/** Names for objects that depend on what they hold: lairs, shrines, obstacles, debris. */
function objName(o: { type: ObjType; boss?: string; glyph?: number; course?: string; debris?: number }) {
  if (o.type === 'lair' && o.boss) return `Lair of ${ENEMY[o.boss as keyof typeof ENEMY].name}`;
  if (o.type === 'shrine') return `Glyph shrine (Agility ${SHRINE_LVL[o.glyph!]})`;
  if (o.course) return `${OBJ[o.type].name} (${COURSES[o.course].name}, Agility ${COURSES[o.course].lvl})`;
  if (o.type === 'stargate' && world.id === 'kessra' && !save?.raised.includes('kessra')) return 'Buried ring';
  if (o.type === 'supergate' && !save?.raised.includes('vesper')) return 'Buried Super Stargate';
  return OBJ[o.type].name;
}
function objExamine(o: { type: ObjType; glyph?: number; debris?: number }) {
  if (o.type === 'shrine') return save?.glyphs.includes(o.glyph!) ? `The glyph ${GLYPH_NAMES[o.glyph!]}. You know this one.` : OBJ.shrine.examine;
  if (o.type === 'debris') return save?.debris.includes(o.debris!) ? 'You already emptied this pod.' : OBJ.debris.examine;
  return OBJ[o.type].examine;
}
function renderParty() {
  const el = $('party');
  el.innerHTML = party ? party.map(g => `<div class="pm ${g.leader ? 'lead' : ''} ${g.hp / g.max < .3 ? 'low' : ''}"><div class="n"><b>${esc(g.name)}</b><small>${esc(isArena(g.world) ? 'Arena' : WORLDS[g.world as WorldId].name)}</small></div><div class="hb"><i style="width:${Math.max(0, Math.min(100, g.hp / g.max * 100))}%"></i></div></div>`).join('') : '';
}
function renderPuzzle() {
  const el = $('puzzle'), z = puzzle; lastPuzzleDraw = performance.now();
  if (!z) { el.style.display = 'none'; return; }
  const now = performance.now(), watching = now < z.go, left = Math.max(0, z.until - now), total = Math.max(1, z.until - z.go);
  el.style.display = 'block';
  el.innerHTML = z.end === 'ok' ? 'Glyph learned!' : z.end === 'fail' ? 'The shrine goes dark. Try again.'
    : watching ? `Watch the plates... (${z.seq.length})` : `Go! Step on them in order. ${(left / 1000).toFixed(1)}s<div class="tb"><i style="width:${left / total * 100}%"></i></div><div class="dots">${z.seq.map((_, i) => `<i class="${i < z.idx ? 'on' : ''}"></i>`).join('')}</div>`;
}
// ---------- windows ----------
const win = $('win'); let sellConfirm = 0;
const STATION_TITLE: Record<Station, string> = { fab: 'Fabricator', refinery: 'Refinery', loom: 'Fibre loom', mesh: 'Mesh press', galley: 'Galley stove' };
const STATION_HELP: Record<Station, string> = {
  fab: 'Turns ingots into weapons and armour.', refinery: 'Melts ore into ingots for the fabricator.',
  loom: 'Spins silkweed into thread, liners and suits. Chitin from crawlers and stalkers makes tougher suits.',
  mesh: 'Draws ingots into metal fibre (Tailoring 15+) and weaves it into medium armour and targes. Medium armour balances armour and evasion.',
  galley: 'Higher Cooking means less burnt food.',
};
let onlyCan = false;
function craftRows(st: Station) {
  const skill = STATION_SKILL[st], L = lvl(skill);
  const rows = CRAFT[st].map((r, i) => ({ r, i, lvlOk: L >= r.lvl, matOk: Object.entries(r.need).every(([n, q]) => count(n) >= q) }))
    .filter(x => !onlyCan || (x.lvlOk && x.matOk));
  if (!rows.length) return '<p>Nothing you can make right now. Gather or refine more materials.</p>';
  return rows.map(({ r, i, lvlOk, matOk }) => {
    const ok = lvlOk && matOk, it = ITEMS[r.out];
    const mats = Object.entries(r.need).map(([n, q]) => `<span class="${count(n) >= q ? 'have' : 'miss'}">${q} ${esc(lc(name(n)))}</span>`).join(', ');
    const stat = (it.def ? ` · +${it.def} armour` : it.range ? ` · +${it.pow} power, range ${it.range}` : it.pow ? ` · +${it.pow} power` : it.heal ? ` · heals ${it.heal}` : '') + (it.req ? ` · ${esc(reqText(r.out))}` : '');
    const burn = st === 'galley' && lvlOk ? ` · ${Math.round(burnChance(L, r.lvl) * 100)}% burn` : '';
    return `<div class="row ${lvlOk ? '' : 'locked'}"><img src="${ICON[r.out].u}" alt=""><div class="t">${esc(it.name)}<small><span class="${lvlOk ? 'have' : 'miss'}">Level ${r.lvl}</span> · ${mats} · ${r.xp} xp${stat}${burn}</small></div><button class="btn ${ok ? '' : 'off'}" data-m="${i}" data-n="1">1</button><button class="btn alt ${ok ? '' : 'off'}" data-m="${i}" data-n="28">All</button></div>`;
  }).join('');
}
const costText = (credits: number, need: Record<ItemId, number>) => [`<span class="${save!.credits >= credits ? 'have' : 'miss'}">${credits.toLocaleString()} cr</span>`, ...Object.entries(need).map(([n, q]) => `<span class="${count(n) >= q ? 'have' : 'miss'}">${q} ${esc(lc(name(n)))}</span>`)].join(', ');
const canPay = (credits: number, need: Record<ItemId, number>) => save!.credits >= credits && Object.entries(need).every(([n, q]) => count(n) >= q);
function forgeHtml() {
  const inv = save!.inv, weapons = inv.map((id, i) => [id, i] as const).filter(([id]) => id && parseItem(id));
  if (forgeSel !== null && !(inv[forgeSel] && parseItem(inv[forgeSel]!))) forgeSel = null;
  if (forgeSel === null && weapons.length) forgeSel = weapons[0][1];
  let h = `<p>Upgrade a weapon from your cargo (up to +${MAX_UPGRADE}: each level adds 4% damage and 3% accuracy), drill up to ${MAX_SOCKETS} sockets, and set gems in them. Unequip a weapon first to work on it.</p>`;
  if (!weapons.length) return h + '<p class="cap">No weapons in your cargo.</p>';
  h += `<div class="bank">${weapons.map(([id, i]) => `<button data-fs="${i}" class="${forgeSel === i ? 'sel' : ''}" title="${esc(name(id!))}"><img src="${ICON[id!].u}" alt="${esc(name(id!))}"></button>`).join('')}</div>`;
  const id = inv[forgeSel!]!, it = ITEMS[id], v = parseItem(id)!;
  h += `<h3>${esc(it.name)}</h3><p class="cap">+${it.pow} power, +${it.acc ?? 0} accuracy${it.range ? `, range ${it.range}` : ''}${it.twoHand ? ' · two-handed' : ''}</p>`;
  if (v.upg < MAX_UPGRADE) { const c = upgradeCost(id); h += `<div class="row"><div class="t">Upgrade to +${v.upg + 1}<small>${costText(c.credits, c.need)}</small></div><button class="btn ${canPay(c.credits, c.need) ? '' : 'off'}" data-fo="upgrade:${forgeSel}">Upgrade</button></div>`; }
  else h += '<p class="cap">Fully upgraded.</p>';
  if (v.gems.length < MAX_SOCKETS) { const c = socketCost(id); h += `<div class="row"><div class="t">Drill socket ${v.gems.length + 1}<small>${costText(c.credits, c.need)}</small></div><button class="btn ${canPay(c.credits, c.need) ? '' : 'off'}" data-fo="socket:${forgeSel}">Drill</button></div>`; }
  v.gems.forEach((g, k) => { const o = g ? gemOf(g) : null;
    h += `<div class="row">${g ? `<img src="${ICON[g].u}" alt="">` : ''}<div class="t">Socket ${k + 1}<small>${o ? `${esc(name(g!))}: +${o.val}% ${GEMS[o.type].stat}` : 'Empty'}</small></div>${g ? `<button class="btn alt ${save!.credits >= 300 ? '' : 'off'}" data-fo="remove:${forgeSel}:${k}">Remove (300 cr)</button>` : ''}</div>`; });
  const gems = inv.map((g, i) => [g, i] as const).filter(([g]) => g && gemOf(g));
  if (v.gems.includes(null)) h += gems.length ? `<p>Click a gem to set it in the empty socket:</p><div class="bank">${gems.map(([g, i]) => `<button data-fo="insert:${forgeSel}:${i}" title="${esc(name(g!))}"><img src="${ICON[g!].u}" alt="${esc(name(g!))}"></button>`).join('')}</div>` : '<p class="cap">No gems in your cargo. Gems drop rarely from enemies, bosses, meteors and random events.</p>';
  return h;
}
function gemsHtml() {
  const have = new Map<ItemId, number[]>(); save!.inv.forEach((g, i) => { if (g && gemOf(g)) have.set(g, [...(have.get(g) ?? []), i]); });
  let h = `<p>Merge three identical gems into one of the next tier. Gems go in weapon sockets (Upgrade & sockets tab).</p><table class="gt"><tr><th>Gem</th>${GEM_TIERS.map(t => `<th>${t}</th>`).join('')}</tr>${Object.entries(GEMS).map(([k, g]) => `<tr><td style="color:${g.color}">${g.name}<small>${g.stat}</small></td>${g.vals.map(v => `<td>+${v}%</td>`).join('')}</tr>`).join('')}</table>`;
  if (!have.size) return h + '<p class="cap">You have no gems in your cargo yet.</p>';
  for (const [g, slots] of have) { const o = gemOf(g)!, ok = slots.length >= 3 && o.tier < 5 && save!.credits >= mergeCost(o.tier);
    h += `<div class="row"><img src="${ICON[g].u}" alt=""><div class="t">${esc(name(g))} × ${slots.length}<small>+${o.val}% ${GEMS[o.type].stat}${o.tier < 5 ? ` · merge 3 for ${mergeCost(o.tier).toLocaleString()} cr → +${GEMS[o.type].vals[o.tier]}%` : ' · top tier'}</small></div>${o.tier < 5 ? `<button class="btn ${ok ? '' : 'off'}" data-fo="merge:${slots[0]}">Merge</button>` : ''}</div>`; }
  return h;
}
// ---- the rift mini-game: catch falling stars for 15 seconds ----
function startMinigame(dur: number) {
  const box = $('stars'), c = box.querySelector('canvas')!, g = c.getContext('2d')!; box.style.display = 'flex';
  const W2 = c.width, H2 = c.height, t0 = performance.now(); let score = 0, last = t0, spawn = 0;
  const stars: { x: number; y: number; v: number; r: number; gold: boolean }[] = [], pops: { x: number; y: number; t: number; s: string }[] = [];
  c.onpointerdown = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) * W2 / r.width, y = (e.clientY - r.top) * H2 / r.height;
    for (let i = stars.length - 1; i >= 0; i--) { const s = stars[i]; if (Math.hypot(s.x - x, s.y - y) < s.r + 14) { const pts = s.gold ? 3 : 1; score += pts; pops.push({ x: s.x, y: s.y, t: performance.now(), s: `+${pts}` }); stars.splice(i, 1); sfx.click(); return; } } };
  const frame = (now: number) => {
    const el = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
    if (el >= dur) { box.style.display = 'none'; send({ t: 'minigame', score }); return; }
    spawn -= dt; if (spawn <= 0) { spawn = .35 - el * .012; stars.push({ x: 30 + Math.random() * (W2 - 60), y: -10, v: 90 + el * 12 + Math.random() * 60, r: 10, gold: Math.random() < .12 }); }
    g.fillStyle = '#0a0614'; g.fillRect(0, 0, W2, H2);
    for (let k = 0; k < 40; k++) { g.fillStyle = '#ffffff33'; g.fillRect((k * 97) % W2, (k * 53 + el * 20 * (1 + k % 3)) % H2, 1.5, 1.5); }
    for (let i = stars.length - 1; i >= 0; i--) { const s = stars[i]; s.y += s.v * dt; if (s.y > H2 + 12) { stars.splice(i, 1); continue; }
      g.save(); g.translate(s.x, s.y); g.rotate(el * 2); g.shadowColor = s.gold ? '#ffd25a' : '#8ad8ff'; g.shadowBlur = 14; g.fillStyle = s.gold ? '#ffe08a' : '#dff6ff'; g.beginPath();
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, rr = k % 2 ? s.r * .45 : s.r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); }
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i], k = (now - p.t) / 600; if (k > 1) { pops.splice(i, 1); continue; } g.globalAlpha = 1 - k; g.fillStyle = '#7dffb0'; g.font = '700 16px "Chakra Petch",sans-serif'; g.fillText(p.s, p.x - 8, p.y - k * 24); g.globalAlpha = 1; }
    g.fillStyle = '#cfefff'; g.font = '700 18px "Chakra Petch",sans-serif'; g.fillText(`Stars: ${score}`, 12, 26); g.textAlign = 'right'; g.fillText(`${Math.ceil(dur - el)} s`, W2 - 12, 26); g.textAlign = 'left';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function listForSale(i: number) {
  const id = save!.inv[i]; if (!id) return; const have = count(id), base = unnote(id);
  const q = have > 1 ? Math.floor(Number(prompt(`How many ${name(base).toLowerCase()} to sell? (You have ${have.toLocaleString()}.)`, String(have)))) : 1;
  if (!(q > 0)) return;
  const pr = Math.floor(Number(prompt(`Price for each ${name(base).toLowerCase()}, in credits? (Shops pay ${ITEMS[base].value.toLocaleString()}.)`, String(Math.max(1, Math.round(ITEMS[base].value * 1.2))))));
  if (!(pr > 0)) return;
  send({ t: 'market', op: 'list', slot: i, qty: Math.min(q, have), price: pr });
}
const ago = (ms: number) => { const m = Math.floor((Date.now() - ms) / 60000); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
function marketHtml() {
  const mine = market.filter(l => l.seller === myName), q = marketQ.toLowerCase();
  const rows = (marketTab === 'mine' ? mine : market.filter(l => l.seller !== myName && (!q || name(l.item).toLowerCase().includes(q) || l.seller.toLowerCase().includes(q)))).slice(0, 150);
  return `<h2>Market board</h2><p>Buy from other pilots, or click an item in your cargo to list it. You get paid even while you're offline (a ${marketTax * 100}% fee goes to the station). Bigger amounts arrive as notes.</p>
  <div class="tabs2"><button data-mt="buy" class="${marketTab === 'buy' ? 'on' : ''}">Browse (${market.length - mine.length})</button><button data-mt="mine" class="${marketTab === 'mine' ? 'on' : ''}">My listings (${mine.length}/10)</button></div>
  ${marketTab === 'buy' ? `<div class="banktop"><input id="mq" type="search" placeholder="Search items or sellers" value="${esc(marketQ)}" aria-label="Search the market"></div>` : ''}
  ${rows.map(l => `<div class="row"><img src="${ICON[l.item].u}" alt=""><div class="t">${esc(name(l.item))} × ${l.qty.toLocaleString()}<small><b class="have">${l.price.toLocaleString()} cr</b> each · ${esc(l.seller)} · ${ago(l.at)}${ITEMS[l.item].value ? ` · shops pay ${ITEMS[l.item].value.toLocaleString()}` : ''}</small></div>${marketTab === 'mine' ? `<button class="btn alt" data-mc="${l.id}">Cancel</button>` : `<button class="btn ${save!.credits >= l.price ? '' : 'off'}" data-mb="${l.id}" data-n="1">Buy 1</button>${l.qty > 1 ? `<button class="btn alt" data-mb="${l.id}" data-n="x">Buy X</button>` : ''}`}</div>`).join('') || `<p class="cap">${marketTab === 'mine' ? 'You have nothing listed. Click an item in your cargo to sell it.' : 'Nothing for sale right now.'}</p>`}`;
}
function bountyHtml() {
  const b = save!.bounty, L = lvl('bounty');
  return `<h2>Bounty Master Kol</h2><p class="say">"${b ? `Still ${b.left} to go. Don't come back empty-handed.` : 'Looking for work? I have targets that need hunting.'}"</p>
  <div class="row"><div class="t">${b ? `Hunt ${b.total} × ${esc(ENEMY[b.kind].name.replace(/^The /, ''))}` : 'No bounty'}<small>${b ? `${b.total - b.left}/${b.total} done${ENEMY[b.kind].boss ? ' (a boss bounty)' : ''}` : 'Ask Kol for one. Bounties suit your combat and Bounty levels.'}</small></div>${b ? '' : '<button class="btn" id="bnew">New bounty</button>'}</div>
  ${b ? `<div class="jb"><i style="width:${(b.total - b.left) / b.total * 100}%"></i></div>` : ''}
  <p>Bounty level <b>${L}</b> · <b>${save!.bpts}</b> points · streak <b>${save!.bstreak}</b>. Every kill on your bounty trains Bounty; every bounty pays points and credits, and every 10th in a row pays 5× the points.</p>
  <h3>Spend points</h3>${BOUNTY_SHOP.map(it => `<div class="row">${it.item ? `<img src="${ICON[it.item].u}" alt="">` : ''}<div class="t">${esc(it.name)}<small>${esc(it.desc)}</small></div><button class="btn ${save!.bpts >= it.cost ? '' : 'off'}" data-bb="${it.id}">${it.cost} pts</button></div>`).join('')}`;
}
function hydroHtml() {
  const L = lvl('hydro'), n = plotCount(L), now = Date.now();
  const seeds = save!.inv.map((id, i) => [id, i] as const).filter(([id]) => id && CROPS.some(c => c.seed === unnote(id)));
  return `<h2>Hydroponics bay</h2><p>Hydroponics level <b>${L}</b>. Your planters are the same at every bay, and crops keep growing while you're offline. Click a seed in your cargo to plant it. Seeds come from foraging, Botanist Fen and Kol.</p>
  <div class="plots">${Array.from({ length: 6 }, (_, k) => {
    if (k >= n) return `<div class="plot locked"><b>Planter ${k + 1}</b><small>Unlocks at Hydroponics ${k === 4 ? 30 : 60}</small></div>`;
    const pl = save!.plots[k]; if (!pl) return `<div class="plot"><b>Planter ${k + 1}</b><small>Empty</small></div>`;
    const c = CROPS.find(x => x.seed === pl.seed)!, end = pl.at + c.mins * 60000, f = Math.min(1, (now - pl.at) / (c.mins * 60000)), ready = now >= end;
    return `<div class="plot ${ready ? 'ready' : ''}"><img src="${ICON[c.crop].u}" alt=""><b>${esc(c.name)}</b><div class="jb"><i style="width:${f * 100}%;background:${c.color}"></i></div><small>${ready ? 'Ready!' : left(end - now)}</small>${ready ? `<button class="btn" data-hv="${k}">Harvest</button>` : ''}</div>`;
  }).join('')}</div>
  ${seeds.length ? `<h3>Your seeds</h3><div class="bank">${seeds.map(([id, i]) => `<button data-pl="${i}" title="${esc(name(id!))}"><img src="${ICON[id!].u}" alt="${esc(name(id!))}">${isNote(id) ? `<b>${qtyAt(i)}</b>` : ''}</button>`).join('')}</div>` : ''}
  <h3>Crops</h3><table class="gt"><tr><th>Seed</th><th>Level</th><th>Grows</th><th>Yield</th></tr>${CROPS.map(c => `<tr class="${L >= c.lvl ? '' : 'dim'}"><td>${esc(c.name)}</td><td>${c.lvl}</td><td>${c.mins >= 60 ? `${c.mins / 60}h` : `${c.mins}m`}</td><td>${c.yield[0]}–${c.yield[1]}+</td></tr>`).join('')}</table>`;
}
// world boss banner
function renderBoss() {
  const el = $('wbanner'); if (!wboss) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.innerHTML = `<b>World boss:</b> ${esc(ENEMY[wboss.kind].name)} on ${esc(WORLDS[wboss.world as WorldId].name)} · ${Math.round(wboss.hp / wboss.max * 100)}% · leaves in ${left(wboss.until - Date.now())}`;
}
setInterval(() => { renderBoss(); if (ui === 'hydro') drawWin(); }, 1000);
function offerList(o: { items: ItemId[]; qs?: number[]; credits: number }, mine: boolean) {
  const items = o.items.map((id, i) => { const q = o.qs?.[i] ?? 1; return `<button ${mine && trade!.stage === 1 ? `data-un="${i}"` : 'disabled'} title="${esc(name(id))}${q > 1 ? ` × ${q.toLocaleString()}` : ''}"><img src="${ICON[id].u}" alt="${esc(name(id))}">${q > 1 ? `<b>${q.toLocaleString()}</b>` : ''}</button>`; }).join('');
  return `<div class="bank">${items || '<p>Nothing yet.</p>'}</div><p>${o.credits ? `+ ${o.credits.toLocaleString()} credits` : 'No credits'}</p>`;
}
function drawWin() {
  if (!ui && local && save) return drawLocal();
  if (!ui || !save || (ui === 'trade' && !trade)) { win.style.display = 'none'; return; }
  win.style.display = 'block'; let h = '';
  if (ui === 'bank') {
    const all = (Object.entries(save.bank) as [ItemId, number][]).filter(([id, q]) => q > 0 && ITEMS[id]);
    const e = all.filter(([id]) => (bankT === 'all' || bankTab(id) === bankT) && (!bankQ || name(id).toLowerCase().includes(bankQ.toLowerCase())));
    h = `<h2>Storage locker</h2><p>Click a stored item to take one out; right-click for 5, 10, X or all. Click cargo to put it in.</p>
    <div class="banktop"><input id="bq" type="search" placeholder="Search the locker" value="${esc(bankQ)}" aria-label="Search the locker"><button class="btn ${bankNoted ? '' : 'alt'}" id="bnote" aria-pressed="${bankNoted}" title="Take items out as stackable notes: one cargo slot holds any amount. Good for selling and trading in bulk.">${bankNoted ? 'Withdraw: notes' : 'Withdraw: items'}</button></div>
    <div class="tabs2">${BANK_TABS.map(([k, n]) => `<button data-bt="${k}" class="${bankT === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="bank">${e.length ? e.map(([id, q]) => `<button data-w="${id}" title="${esc(name(id))}"><img src="${ICON[id].u}" alt="${esc(name(id))}"><b>${q}</b></button>`).join('') : `<p>${all.length ? 'Nothing matches.' : 'Empty.'}</p>`}</div><button class="btn" id="depall">Deposit all cargo</button>`;
  }
  if (ui === 'shop') {
    const shop = SHOPS[(uiQuest || 'trader') as keyof typeof SHOPS] ?? SHOPS.trader!;
    h = `<h2>${esc(shop.title)}</h2><p class="say">"${esc(shop.greeting)}"</p>${shop.stock.map(([id, p]) => `<div class="row"><img src="${ICON[id].u}" alt=""><div class="t">${esc(name(id))}<small>${esc(ITEMS[id].examine)}${ITEMS[id].req ? ' ' + esc(reqText(id)) + '.' : ''}</small></div><button class="btn ${save!.credits < p ? 'off' : ''}" data-b="${id}">${p.toLocaleString()} cr</button></div>`).join('')}<p>Click cargo to sell one. Right-click to sell all of a kind.</p>${(() => { const v = save!.inv.reduce((a, id) => a + (id ? ITEMS[id].value : 0), 0); const armed = Date.now() - sellConfirm < 4000; return v ? `<button class="btn ${armed ? '' : 'alt'}" id="sellcargo">${armed ? `Click again to sell everything for ${v.toLocaleString()} cr` : `Sell all cargo (${v.toLocaleString()} cr)`}</button>` : ''; })()}`;
  }
  if (ui === 'gate') {
    const known = new Set(save.glyphs), book = (Object.keys(ADDRESS) as WorldId[]).filter(w => w !== world.id && save!.addresses.includes(w));
    const sup = uiQuest === 'supergate';
    h = `<h2>${sup ? 'Super Stargate' : 'Stargate'}</h2><p>Dial a seven-glyph address. You can only use glyphs you have learned at the shrines (${known.size}/26).</p>
    <div class="addr">${Array.from({ length: 7 }, (_, i) => dialSel[i] !== undefined ? `<img src="${glyphImg(dialSel[i], '#6ab8ff', 36)}" alt="${GLYPH_NAMES[dialSel[i]]}" title="${GLYPH_NAMES[dialSel[i]]}">` : '<span class="slot"></span>').join('')}</div>
    <div class="dial">${Array.from({ length: 26 }, (_, g) => `<button data-g="${g}" class="${known.has(g) ? '' : 'off'} ${dialSel.includes(g) ? 'sel' : ''}" ${known.has(g) ? '' : 'disabled'} title="${known.has(g) ? GLYPH_NAMES[g] : 'Not learned yet'}" aria-label="${known.has(g) ? GLYPH_NAMES[g] : 'Unknown glyph'}"><img src="${glyphImg(g, known.has(g) ? '#c8f0ff' : '#3a4a6a', 34)}" alt=""></button>`).join('')}</div>
    <div class="two"><button class="btn ${dialSel.length === 7 ? '' : 'off'}" id="dialgo">Dial</button><button class="btn alt" id="dialclr">Clear</button></div>
    ${book.length ? `<h3>Known addresses</h3><div class="book">${book.map(w => `<button class="btn alt" data-book="${w}">${esc(WORLDS[w].name)}: ${ADDRESS[w].map(g => GLYPH_NAMES[g]).join(' · ')}</button>`).join('')}</div>` : '<p class="cap">The Veyl will teach you addresses as the story goes on.</p>'}`;
  }
  if (ui === 'jobs') {
    const row = (j: Job) => `<div class="job ${j.done ? 'done' : ''}">${esc(jobText(j))}${j.done ? ' ✓' : ''}<div class="jb"><i style="width:${Math.min(100, j.have / j.n * 100)}%"></i></div><small>${j.have}/${j.n} · reward ${j.credits.toLocaleString()} credits and ${j.xp.toLocaleString()} bonus ${j.kind === 'kill' || j.kind === 'boss' ? 'combat' : SKILL_NAME[j.skill]} xp</small></div>`;
    h = `<h2>Job board</h2><p>Jobs are picked for your levels. Rewards pay out as soon as a job is done. Daily jobs change at midnight UTC, weekly jobs every Monday.</p><h3>Today</h3>${save.jobs.daily.map(row).join('') || '<p>No jobs today.</p>'}<h3>This week</h3>${save.jobs.weekly.map(row).join('') || '<p>No jobs this week.</p>'}`;
  }
  if (ui === 'pads') {
    const all = (Object.keys(PAD_NAMES) as PadId[]).filter(id => PAD_WORLD[id] === world.id), here = uiQuest as PadId;
    h = `<h2>Transit pad</h2><p>${esc(PAD_NAMES[here] ?? '')}. Each jump costs 15 credits. Use a pad once to link it.</p>${all.filter(id => id !== here).map(id => { const ok = save!.pads.includes(id); return `<div class="row ${ok ? '' : 'locked'}"><div class="t">${esc(PAD_NAMES[id])}<small>${ok ? 'Linked' : 'Not linked yet: visit this pad first'}</small></div><button class="btn ${ok && save!.credits >= 15 ? '' : 'off'}" data-go="${id}" ${ok ? '' : 'disabled'}>Travel</button></div>`; }).join('')}`;
  }
  if (ui === 'tanks') h = `<h2>Hall of Tanks</h2><p>One tank for every mastery, and a few for great deeds. You can only wear a tank you have earned. Tanks go on your back.</p>${TANKS.map(t => { const ok = t.check(save!); return `<div class="row ${ok ? '' : 'locked'}"><img src="${ICON[t.id].u}" alt=""><div class="t"><span style="color:${t.color}">${esc(t.name)}</span><small>${esc(t.what)} ${esc(t.perk)}.</small></div><button class="btn ${ok && save!.credits >= t.price ? '' : 'off'}" data-tk="${t.id}">${ok ? `${t.price.toLocaleString()} cr` : 'Locked'}</button></div>`; }).join('')}`;
  if (ui === 'market') h = marketHtml();
  if (ui === 'bounty') h = bountyHtml();
  if (ui === 'hydro') h = hydroHtml();
  if (ui && ui in CRAFT) {
    const st = ui as Station;
    const tabs = st === 'fab' ? `<div class="tabs2">${(['make', 'forge', 'gems'] as const).map(t => `<button class="${fabTab === t ? 'on' : ''}" data-ft="${t}">${{ make: 'Make', forge: 'Upgrade & sockets', gems: 'Gems' }[t]}</button>`).join('')}</div>` : '';
    if (st === 'fab' && fabTab === 'forge') h = `<h2>Fabricator</h2>${tabs}${forgeHtml()}`;
    else if (st === 'fab' && fabTab === 'gems') h = `<h2>Fabricator</h2>${tabs}${gemsHtml()}`;
    else h = `<h2>${STATION_TITLE[st]}</h2>${tabs}<p>${SKILL_NAME[STATION_SKILL[st]]} level ${lvl(STATION_SKILL[st])}. ${STATION_HELP[st]}</p>
    <label class="chk"><input type="checkbox" id="onlycan" ${onlyCan ? 'checked' : ''}> Only show what I can make now</label>${craftRows(st)}`;
  }
  if (ui === 'quest' && uiQuest && QUESTS[uiQuest]) {
    const d = QUESTS[uiQuest], st = save.quests[uiQuest], npc = uiNpc ?? d.giver, who = OBJ[npc].name;
    const reward = `<p>Reward: ${d.reward.credits.toLocaleString()} credits${d.reward.items.length ? ', ' + d.reward.items.map(i => lc(name(i))).join(', ') : ''}${d.reward.xp.length ? ', ' + d.reward.xp.map(([s, x]) => `${x.toLocaleString()} ${SKILL_NAME[s]} xp`).join(', ') : ''}${d.unlock?.agility ? ', and the Agility skill' : ''}${d.unlock?.gate ? `, and the way to ${WORLDS[d.unlock.gate].name}` : ''}.</p>`;
    const step = st && !st.done ? d.steps[st.step] : null;
    if (!st) h = `<h2>${esc(who)}</h2><h3>${esc(d.name)} <small class="hint">${d.chain === 'main' ? 'Main story' : 'Side quest'} · ${esc(d.rec)}</small></h3><p class="say">"${esc(d.intro)}"</p><ul>${d.steps.map(s => `<li>${esc(stepText(s, save!))}</li>`).join('')}</ul>${reward}<button class="btn" id="qa">I'll do it</button> <button class="btn alt" id="qn">Not now</button>`;
    else if (st.done) h = `<h2>${esc(who)}</h2><h3>${esc(d.name)} ✓</h3><p class="say">"${esc(d.outro)}"</p><button class="btn alt" id="qn">Thanks</button>`;
    else if (step && (step.k === 'talk' || step.k === 'give') && step.npc === npc) {
      const ready = step.k === 'talk' || Object.entries(step.items).every(([i, q]) => count(i) >= q);
      h = `<h2>${esc(who)}</h2><h3>${esc(d.name)}</h3><p class="say">"${esc(step.k === 'give' && !ready ? `I still need ${stepText(step, save!).replace(/^Bring /, '').replace(/ to .*$/, '')}.` : step.say)}"</p>${step.k === 'give' ? `<ul>${stepLine(step, st.n)}</ul>` : ''}${ready ? `<button class="btn" id="qc">${step.k === 'give' ? 'Hand it over' : 'Continue'}</button>` : '<button class="btn alt" id="qn">Back to work</button>'}`;
    } else h = `<h2>${esc(who)}</h2><h3>${esc(d.name)}</h3><p class="say">"Keep at it. You know what to do."</p><ul>${step ? stepLine(step, st.n) : ''}</ul><button class="btn alt" id="qn">Back to work</button>`;
  }
  if (ui === 'trade' && trade) {
    const t = trade, s2 = t.stage === 2;
    h = `<h2>Trading with ${esc(t.with)}</h2><p>${s2 ? '<b class="warn">Check carefully.</b> These are the final offers.' : 'Click your cargo to offer items. Click an offered item to take it back.'}</p>
    <div class="trade"><div><h3>You give</h3>${offerList(t.mine, true)}${s2 ? '' : `<form id="crf" class="addf"><input id="cramt" type="number" min="0" max="${save.credits}" value="${t.mine.credits}" aria-label="Credits to offer"><button class="btn alt">Set credits</button></form>`}</div>
    <div><h3>${esc(t.with)} gives</h3>${offerList(t.theirs, false)}</div></div>
    <p>${t.themOk ? `<b class="okc">${esc(t.with)} has accepted.</b>` : `${esc(t.with)} hasn't accepted yet.`}${t.meOk ? ' Waiting for them...' : ''}</p>
    <div class="two"><button class="btn ${t.meOk ? 'off' : ''}" id="tacc">${s2 ? 'Confirm trade' : 'Accept'}</button><button class="btn alt" id="tdec">Decline</button></div>`;
  }
  win.innerHTML = `<button class="x" aria-label="Close">✕</button>` + h;
  win.querySelector<HTMLButtonElement>('.x')!.onclick = () => send(ui === 'trade' ? { t: 'trade', op: 'decline' } : { t: 'close' });
  win.querySelectorAll<HTMLButtonElement>('[data-w]').forEach(b => {
    const id = b.dataset.w as ItemId, w = (n: number) => () => send({ t: 'withdraw', item: id, n, noted: bankNoted });
    const x = () => { const v = Math.floor(Number(prompt(`How many ${name(id).toLowerCase()}?`, '100'))); if (v > 0) w(v)(); };
    b.onclick = w(1);
    b.oncontextmenu = e => { e.preventDefault(); const k = bankNoted ? ' as notes' : ''; showMenu([{ v: 'Withdraw 1', n: name(id), f: w(1) }, { v: `Withdraw 5${k}`, n: name(id), f: w(5) }, { v: `Withdraw 10${k}`, n: name(id), f: w(10) }, { v: `Withdraw X${k}`, n: name(id), f: x }, { v: `Withdraw all${k}`, n: name(id), f: w(1e9) }], e.clientX, e.clientY, name(id)); };
  });
  win.querySelectorAll<HTMLButtonElement>('[data-bt]').forEach(b => b.onclick = () => { bankT = b.dataset.bt as BankTab; drawWin(); });
  win.querySelector<HTMLButtonElement>('#bnote')?.addEventListener('click', () => { bankNoted = !bankNoted; drawWin(); });
  win.querySelector<HTMLInputElement>('#bq')?.addEventListener('input', ev => { bankQ = (ev.target as HTMLInputElement).value; const pos = (ev.target as HTMLInputElement).selectionStart; drawWin(); const q = $<HTMLInputElement>('bq'); q.focus(); q.setSelectionRange(pos, pos); });
  win.querySelector<HTMLButtonElement>('#sellcargo')?.addEventListener('click', () => {
    if (Date.now() - sellConfirm > 4000) { sellConfirm = Date.now(); drawWin(); setTimeout(drawWin, 4100); return; }
    sellConfirm = 0; send({ t: 'sellCargo' });
  });
  win.querySelector<HTMLButtonElement>('#depall')?.addEventListener('click', () => send({ t: 'depositAll' }));
  win.querySelectorAll<HTMLButtonElement>('[data-b]').forEach(b => b.onclick = () => send({ t: 'buy', item: b.dataset.b as ItemId }));
  win.querySelectorAll<HTMLButtonElement>('[data-g]').forEach(b => b.onclick = () => { const g = Number(b.dataset.g); if (dialSel.length < 7 && !dialSel.includes(g)) { dialSel.push(g); sfx.click(); drawWin(); } });
  win.querySelector('#dialclr')?.addEventListener('click', () => { dialSel = []; drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-book]').forEach(b => b.onclick = () => { dialSel = ADDRESS[b.dataset.book as WorldId].slice(); drawWin(); });
  win.querySelector('#dialgo')?.addEventListener('click', () => { if (dialSel.length === 7) { send({ t: 'dial', glyphs: dialSel }); dialSel = []; } });
  win.querySelectorAll<HTMLButtonElement>('[data-go]').forEach(b => b.onclick = () => { send({ t: 'travel', to: b.dataset.go! }); sfx.level(); });
  win.querySelectorAll<HTMLButtonElement>('[data-m]').forEach(b => b.onclick = () => send({ t: 'craft', station: ui as Station, idx: Number(b.dataset.m), n: Number(b.dataset.n) }));
  win.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach(b => b.onclick = () => send({ t: 'tank', id: b.dataset.tk! }));
  win.querySelectorAll<HTMLButtonElement>('[data-mt]').forEach(b => b.onclick = () => { marketTab = b.dataset.mt as 'buy' | 'mine'; drawWin(); });
  win.querySelector<HTMLInputElement>('#mq')?.addEventListener('input', ev => { marketQ = (ev.target as HTMLInputElement).value; const pos = (ev.target as HTMLInputElement).selectionStart; drawWin(); const q = $<HTMLInputElement>('mq'); q.focus(); q.setSelectionRange(pos, pos); });
  win.querySelectorAll<HTMLButtonElement>('[data-mc]').forEach(b => b.onclick = () => send({ t: 'market', op: 'cancel', id: Number(b.dataset.mc) }));
  win.querySelectorAll<HTMLButtonElement>('[data-mb]').forEach(b => b.onclick = () => {
    const l = market.find(x => x.id === Number(b.dataset.mb)); if (!l) return;
    let n = 1; if (b.dataset.n === 'x') { n = Math.floor(Number(prompt(`How many ${name(l.item).toLowerCase()}? (${l.qty.toLocaleString()} for sale at ${l.price.toLocaleString()} cr each.)`, String(Math.min(l.qty, Math.floor(save!.credits / l.price)))))); if (!(n > 0)) return; }
    send({ t: 'market', op: 'buy', id: l.id, qty: n });
  });
  win.querySelector('#bnew')?.addEventListener('click', () => send({ t: 'bounty', op: 'new' }));
  win.querySelectorAll<HTMLButtonElement>('[data-bb]').forEach(b => b.onclick = () => send({ t: 'bounty', op: 'buy', id: b.dataset.bb! }));
  win.querySelectorAll<HTMLButtonElement>('[data-hv]').forEach(b => b.onclick = () => send({ t: 'hydro', op: 'harvest', plot: Number(b.dataset.hv) }));
  win.querySelectorAll<HTMLButtonElement>('[data-pl]').forEach(b => b.onclick = () => invOptions(Number(b.dataset.pl))[0]?.f());
  win.querySelectorAll<HTMLButtonElement>('[data-ft]').forEach(b => b.onclick = () => { fabTab = b.dataset.ft as typeof fabTab; drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-fs]').forEach(b => b.onclick = () => { forgeSel = Number(b.dataset.fs); drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-fo]').forEach(b => b.onclick = () => { const [op, a, c] = b.dataset.fo!.split(':'); send({ t: 'forge', op: op as 'upgrade', slot: Number(a), ...(op === 'insert' ? { gem: Number(c) } : op === 'remove' ? { idx: Number(c) } : {}) }); });
  win.querySelector<HTMLInputElement>('#onlycan')?.addEventListener('change', e => { onlyCan = (e.target as HTMLInputElement).checked; drawWin(); });
  win.querySelector<HTMLButtonElement>('#qa')?.addEventListener('click', () => send({ t: 'quest', op: 'accept', q: uiQuest! }));
  win.querySelector<HTMLButtonElement>('#qc')?.addEventListener('click', () => send({ t: 'quest', op: 'continue', q: uiQuest! }));
  win.querySelector<HTMLButtonElement>('#qn')?.addEventListener('click', () => send({ t: 'close' }));
  win.querySelectorAll<HTMLButtonElement>('[data-un]').forEach(b => b.onclick = () => send({ t: 'trade', op: 'unoffer', idx: Number(b.dataset.un) }));
  win.querySelector('#crf')?.addEventListener('submit', e => { e.preventDefault(); send({ t: 'trade', op: 'credits', amount: Math.max(0, Math.floor(Number($<HTMLInputElement>('cramt').value) || 0)) }); });
  win.querySelector<HTMLButtonElement>('#tacc')?.addEventListener('click', () => send({ t: 'trade', op: 'accept' }));
  win.querySelector<HTMLButtonElement>('#tdec')?.addEventListener('click', () => send({ t: 'trade', op: 'decline' }));
}

/** Windows the client opens by itself: a skill's unlocks, or another pilot's levels. */
function drawLocal() {
  if (!local || !save) return;
  let h = '';
  if (local.kind === 'unlocks') {
    const s = local.skill, L = lvl(s), list = unlocksFor(s);
    h = `<h2>${SKILL_NAME[s]} unlocks</h2><p>You are level ${L}${s === 'agility' && !save.agility ? ' (the Veyl have not taught you yet)' : ''}. Up to ${maxLevel(s)}.</p>${list.map(u => `<div class="ul ${u.lvl <= L ? 'done' : ''}"><b>${u.lvl}</b>${u.icon ? `<img src="${u.icon}" alt="">` : ''}<span>${esc(u.text)}</span></div>`).join('') || '<p>Nothing to unlock.</p>'}`;
  } else if (local.kind === 'job') {
    h = jobHtml();
  } else if (local.kind === 'log') {
    const tab = local.tab, n = collected(save), tot = COLLECTION.reduce((a, c) => a + c.items.length, 0);
    h = `<h2>Pilot log</h2><div class="tabs2"><button data-lt="col" class="${tab === 'col' ? 'on' : ''}">Collection log (${n}/${tot})</button><button data-lt="ach" class="${tab === 'ach' ? 'on' : ''}">Achievements (${save.ach.length}/${ACHIEVEMENTS.length})</button></div>`;
    if (tab === 'col') {
      const kc = Object.entries(save.kc).filter(([, v]) => v > 0);
      h += COLLECTION.map(c => `<h3>${c.title} <small>${c.items.filter(i => save!.clog[i]).length}/${c.items.length}</small></h3><div class="bank clog">${c.items.map(i => { const got = save!.clog[i] ?? 0; return `<button disabled class="${got ? '' : 'miss'}" title="${esc(name(i))}${got ? ` × ${got}` : ' (not found yet)'}${ITEMS[i].pet ? `\nFrom: ${esc(PETS[i].from)}` : ''}"><img src="${ICON[i].u}" alt="${esc(name(i))}">${got > 1 ? `<b>${got}</b>` : ''}</button>`; }).join('')}</div>`).join('')
        + `<h3>Boss kills</h3><p>${kc.length ? kc.map(([k, v]) => `${esc(ENEMY[k as keyof typeof ENEMY]?.name ?? k)}: <b>${v}</b>`).join(' · ') : 'None yet.'}</p>`;
    } else {
      h += ACHIEVEMENTS.map(a => { const done = save!.ach.includes(a.id), [have, need] = a.prog(save!); return `<div class="job ${done ? 'done' : ''}"><b>${esc(a.name)}</b>${done ? ' ✓' : ''} · ${esc(a.desc)}<div class="jb"><i style="width:${Math.min(100, have / need * 100)}%"></i></div><small>${done ? 'Done' : `${have.toLocaleString()}/${need.toLocaleString()}`}${a.credits ? ` · reward ${a.credits.toLocaleString()} credits` : ''}</small></div>`; }).join('');
    }
  } else if (local.kind === 'hiscores') {
    const L = local, sk = L.skill, rows = L.rows ? [...L.rows].sort((a, b) => sk === 'total' ? b.total - a.total || b.xp - a.xp : sk === 'cb' ? b.cb - a.cb : (b.lv[sk] ?? 0) - (a.lv[sk] ?? 0)) : null;
    h = `<h2>Hiscores</h2><label class="chk">Rank by <select id="hssk"><option value="total">Total level</option><option value="cb">Combat level</option>${SKILLS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
    ${rows ? `<table class="gt hs"><tr><th>#</th><th>Pilot</th><th>${sk === 'total' ? 'Total' : sk === 'cb' ? 'Combat' : SKILL_NAME[sk as SkillId]}</th><th>Combat</th></tr>${rows.map((r, i) => `<tr class="${r.name === myName ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${sk === 'total' ? r.total : sk === 'cb' ? r.cb : r.lv[sk]}</td><td>${r.cb}</td></tr>`).join('')}</table>` : '<p>Loading…</p>'}`;
  } else {
    const d = local.data;
    h = `<h2>${esc(d.name)}</h2><p>Combat level <b>${d.cb}</b>. Total level ${Object.values(d.levels).reduce((a, b) => a + b, 0)}.</p>
    <div class="insp">${SKILLS.map(([k, n]) => `<div>${n}<b>${k === 'agility' && !d.agility ? '–' : d.levels[k]}</b></div>`).join('')}</div>
    <h3>Gear</h3><div class="bank">${EQUIP_SLOTS.map(sl => d.eq[sl] ? `<button disabled title="${esc(SLOT_NAME[sl])}: ${esc(name(d.eq[sl]!))}"><img src="${ICON[d.eq[sl]!].u}" alt="${esc(name(d.eq[sl]!))}"></button>` : '').join('') || '<p>Nothing equipped.</p>'}</div>
    <div class="two"><button class="btn" id="insinv">Invite to group</button><button class="btn alt" id="insfr">Add friend</button></div>`;
  }
  win.style.display = 'block';
  win.innerHTML = `<button class="x" aria-label="Close">✕</button>` + h;
  win.querySelector<HTMLButtonElement>('.x')!.onclick = () => { local = null; win.style.display = 'none'; };
  win.querySelectorAll<HTMLButtonElement>('[data-jp]').forEach(b => b.onclick = () => { const k = b.dataset.jp!; if (save?.job && !confirm(`Change to ${JOBS[k as JobId].name} for ${JOB_SWITCH_COST.toLocaleString()} credits?`)) return; send({ t: 'job', op: 'pick', id: k }); });
  win.querySelector('#jab')?.addEventListener('click', () => { if (confirm('Really give up your job? Someone else may take the place.')) send({ t: 'job', op: 'abandon' }); });
  win.querySelectorAll<HTMLButtonElement>('[data-lt]').forEach(b => b.onclick = () => { local = { kind: 'log', tab: b.dataset.lt as 'col' | 'ach' }; drawWin(); });
  const hs = win.querySelector<HTMLSelectElement>('#hssk'); if (hs && local.kind === 'hiscores') { hs.value = local.skill; hs.onchange = () => { if (local?.kind === 'hiscores') { local.skill = hs.value; drawWin(); } }; }
  if (local.kind === 'inspect') { const n = local.data.name; win.querySelector('#insinv')?.addEventListener('click', () => send({ t: 'group', op: 'invite', name: n })); win.querySelector('#insfr')?.addEventListener('click', () => send({ t: 'friend', op: 'add', name: n })); }
}
// ---------- confirmation dialogs (boss fights) ----------
function showConfirm(m: Extract<S2C, { t: 'confirm' }>) {
  const el = $('confirm'); el.style.display = 'grid'; sfx.open();
  el.innerHTML = `<div><h2>${esc(m.title)}</h2><p>${esc(m.text)}</p><div class="two"><button class="btn" id="cfy">${esc(m.yes)}</button><button class="btn alt" id="cfn">${esc(m.no)}</button></div></div>`;
  const done = (yes: boolean) => { el.style.display = 'none'; send({ t: 'confirm', id: m.id, yes }); };
  $('cfy').onclick = () => done(true); $('cfn').onclick = () => done(false); $('cfy').focus();
}
// ---------- character creator ----------
let look: Look | null = null;
function openCreator(first: boolean) {
  if (!save) return; look = { ...save.look }; const el = $('creator'); el.style.display = 'grid';
  const sw = (key: 'skin' | 'suit' | 'accent', cols: string[]) => `<div class="sw">${cols.map((c, i) => `<button data-k="${key}" data-v="${i}" class="${look![key] === i ? 'on' : ''}" style="background:${c}" aria-label="${key} colour ${i + 1}"></button>`).join('')}</div>`;
  const ch = (key: 'head' | 'body', names: string[]) => `<div class="ch">${names.map((n, i) => `<button data-k="${key}" data-v="${i}" class="${look![key] === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const draw = () => {
    el.innerHTML = `<div><h2>${first ? 'Create your <b>pilot</b>' : 'Change your <b>look</b>'}</h2><canvas id="cpv" width="360" height="440"></canvas><div>
      <div class="opt"><b>Helmet</b>${ch('head', HEADS)}</div><div class="opt"><b>Suit</b>${ch('body', BODIES)}</div>
      <div class="opt"><b>Suit colour</b>${sw('suit', SUIT)}</div><div class="opt"><b>Accent and visor</b>${sw('accent', ACCENT)}</div><div class="opt"><b>Skin</b>${sw('skin', SKIN)}</div>
      <p class="cap">Armour you wear shows over your suit colour. You can change your look any time from the Gear tab.</p></div>
      <div class="go">${first ? '' : '<button class="btn alt" id="lkx">Cancel</button>'}<button class="btn" id="lkok">${first ? 'Start playing' : 'Save'}</button></div></div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b => b.onclick = () => { (look as unknown as Record<string, number>)[b.dataset.k!] = Number(b.dataset.v); sfx.click(); draw(); });
    $('lkok').onclick = () => { send({ t: 'look', look: { ...look!, made: true } }); el.style.display = 'none'; };
    el.querySelector('#lkx')?.addEventListener('click', () => { el.style.display = 'none'; });
    const c = $<HTMLCanvasElement>('cpv'), x = c.getContext('2d')!;
    let t0 = performance.now();
    const anim = () => { if (el.style.display === 'none' || !document.body.contains(c)) return; drawPreview(x, look!, (performance.now() - t0) / 1000); requestAnimationFrame(anim); };
    void t0; anim();
  };
  draw();
}
function drawPreview(x: CanvasRenderingContext2D, l: Look, t: number) {
  x.clearRect(0, 0, 360, 440);
  previewPilot(x, l, t);
}
// ---------- login ----------
const lname = $<HTMLInputElement>('lname'), lpass = $<HTMLInputElement>('lpass');
try { lname.value = localStorage.getItem('starhold-name') || ''; } catch { /* private mode */ }
function showLogin(err = '') { $('login').style.display = 'grid'; $('conn').style.display = 'none'; $('lerr').textContent = err; win.style.display = 'none'; ui = null; trade = null; lpass.value = ''; $('logout').style.display = 'none'; }

// ---------- staying logged in ----------
let serverVersion = '', retries = 0, everIn = false, kickedFor = '';
interface Saved { name: string; token: string }
function savedToken(): Saved | null { try { return JSON.parse(localStorage.getItem('starhold-session') || 'null'); } catch { return null; } }
function saveToken(t: Saved | null) { try { if (t) localStorage.setItem('starhold-session', JSON.stringify(t)); else localStorage.removeItem('starhold-session'); } catch { /* private mode */ } $('logout').style.display = t ? '' : 'none'; }
async function resume() {
  const t = savedToken(); if (!t) return false;
  try { await connect(); } catch { return false; }
  send({ t: 'auth', mode: 'token', name: t.name, pass: t.token });
  return true;
}
/** The server restarted (usually a new deploy) or the connection dropped: keep trying quietly. */
function reconnect() {
  if (!savedToken()) { showLogin('Disconnected from the server. Log in again to reconnect.'); return; }
  $('conn').style.display = 'grid'; win.style.display = 'none'; ui = null; trade = null;
  const delay = Math.min(10000, 1500 * 2 ** Math.min(retries++, 3));
  setTimeout(async () => { if (myId >= 0) return; if (!(await resume())) reconnect(); }, delay);
}
$('logout').addEventListener('click', () => { everIn = false; send({ t: 'logout' }); saveToken(null); myId = -1; ws?.close(); ws = null; showLogin('Logged out.'); });
async function auth(mode: 'login' | 'register') {
  $('lerr').textContent = '';
  if (!lname.value.trim() || !lpass.value) { $('lerr').textContent = 'Enter a pilot name and password.'; return; }
  try { await connect(); } catch (e) { $('lerr').textContent = (e as Error).message; return; }
  send({ t: 'auth', mode, name: lname.value.trim(), pass: lpass.value });
}
$('login').addEventListener('submit', e => { e.preventDefault(); auth('login'); });
$('breg').addEventListener('click', () => auth('register'));
showLogin();
if (savedToken()) { $('login').style.display = 'none'; $('conn').style.display = 'grid'; resume().then(ok => { if (!ok) reconnect(); }); }
void myName;
// for local testing only: lets scripted browsers send commands. Never present on the live site.
if (location.hostname === 'localhost') (window as unknown as { __dev: unknown }).__dev = { send, get save() { return save; }, get me() { return me(); } };

// phones: a long press on cargo, locker and gear buttons opens the same menu as a right-click
{
  let t = 0, fired = false;
  document.addEventListener('touchstart', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('#inv button, .bank button, .loads button');
    if (!el || !el.oncontextmenu) return;
    const p = e.touches[0]; fired = false; clearTimeout(t);
    t = window.setTimeout(() => { fired = true; el.dispatchEvent(new MouseEvent('contextmenu', { clientX: p.clientX, clientY: p.clientY, bubbles: true, cancelable: true })); }, 450);
  }, { passive: true });
  document.addEventListener('touchmove', () => clearTimeout(t), { passive: true });
  document.addEventListener('touchend', e => { clearTimeout(t); if (fired) { e.preventDefault(); fired = false; } });
}
