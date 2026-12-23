// Starhold browser client: logs in, sends what the player clicks, and draws what the server says is happening.
import './style.css';
import {
  TANKS, ACCENT, BODIES, PACKS, CRAFT, GEMS, PETS, isNote, stacks, unnote, BOUNTY_SHOP, CROPS, plotCount, GEM_TIERS, MAX_SOCKETS, MAX_UPGRADE, gemOf, mergeCost, parseItem, socketCost, upgradeCost, isOffWeapon, ENEMY, EQUIP_SLOTS, HEADS, INV_SIZE, ITEMS, SKIN, SUIT, isRanged, reqText, type Style, OBJ, SHOPS, SKILLS, SKILL_NAME, SLOT_NAME, STATION_SKILL, burnChance, combatLevel, combatStats, levelOf, maxLevel, moveSpeed, xpFor,
  type EquipSlot, type ItemId, type Job, type Look, type ObjType, type PlayerSave, type SkillId, type Station, type UiKind,
  minHit } from '../shared/data.ts';
import { COURSES, DUNGEONS, SHRINE_LVL, TICK_MS, W, WORLDS, WORLD_ORDER, World, caveOf, dungeonOf, isArena, isInstance, los, type MapId, type WorldId } from '../shared/world.ts';
import { QUESTS, jobText, questFor, stepHint, stepNeed, stepText, type Step } from '../shared/quests.ts';
import { ADDRESS, GLYPH_NAMES, GLYPH_WORLD } from '../shared/glyphs.ts';
import { glyphImg } from './glyph.ts';
import type { C2S, GroundView, GroupMember, ItemOp, S2C, TradeView } from '../shared/protocol.ts';
import { ICON, preloadIcons } from './icons.ts';
import { ACHIEVEMENTS, BANK_TABS, COLLECTION, bankTab, collected, totalLevel, type BankTab } from '../shared/extras.ts';
import type { HiscoreRow, MarketListing } from '../shared/protocol.ts';
import { COMMON_JOBS, JOBS, JOB_PICK_LEVEL, JOB_SWITCH_COST, RARITY_COLOR, RARITY_NAME, SCROLLS, abilitiesOf, jobBonus, jobLevel, type JobId } from '../shared/jobs.ts';
import { CAVES } from '../shared/caves.ts';
import { fx, updateParticles, nightness, timeLabel } from './fx.ts';
import { audioSettings, initAudio, setMood, setMusic, setSfx, sfx } from './audio.ts';
import { CRATER, DECOR, FUNGAL, H, PAD_NAMES, PAD_WORLD, type PadId } from '../shared/world.ts';
import { miniBase, previewPilot, camFor, drawMini, resetMini, getRot, hitBoxes, northAngle, render, screenToTile, setRot, type RBolt, type REnemy, type RPlayer, type RSplat, type Scene } from './render.ts';
import { questBox, objName, objExamine, drawWin } from './windows.ts';
import { initTooltips, showInfo } from './tooltip.ts';
import { actionFor, isMuted, openSettings, prefs, setMuted, type Action } from './settings.ts';
import { currentStep, lowHealth, renderTarget, renderTimers, renderTracker, setTracked, stepGoal, toast, toggleHelp, trackedQuest, whatNext } from './hud.ts';

preloadIcons();
export const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const cv = $<HTMLCanvasElement>('c'), ctx = cv.getContext('2d')!, view = $('view'), logEl = $('log');
const mini = $<HTMLCanvasElement>('mini'), mctx = mini.getContext('2d')!;
export let world = new World('kessra');
const worldCache: Partial<Record<MapId, World>> = { kessra: world };
/** The world you are really on: for a boss arena, the world outside it. */
const homeWorld = (): WorldId => isInstance(world.id) ? (save?.world ?? 'kessra') : world.id as WorldId;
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
  else if (caveOf(id)) { const C = CAVES[caveOf(id)!]; e.textContent = C.name; const sm = document.createElement('small'); sm.textContent = 'Click an obstacle to cross it. Read the tablet, then open the cache.'; e.append(sm); }
  else if (isArena(id)) { const b = ENEMY[id.slice(6) as keyof typeof ENEMY]; e.textContent = b.name; const sm = document.createElement('small'); sm.textContent = 'Boss arena. Watch for red tiles and get off them!'; e.append(sm); }
  else { const w = WORLDS[id as WorldId]; e.textContent = w.name; const sm = document.createElement('small'); sm.textContent = w.blurb; e.append(sm); }
  e.classList.add('on'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on'), 3500);
  renderQuest();
}

// ---------- client-side view of the game ----------
interface Lerp { fx: number; fy: number; tx: number; ty: number; t0: number }
type PEnt = RPlayer & Lerp & { tg?: number };
type EEnt = REnemy & Lerp;
const players = new Map<number, PEnt>();
const enemies = new Map<number, EEnt>();
let ground: GroundView[] = [];
let dep = new Set<number>();
let splats: RSplat[] = [];
let dark = .1, lastClock = 0;
let bolts: RBolt[] = [];
export let myId = -1, myName = '', save: PlayerSave | null = null;
export let ui: UiKind | null = null, uiQuest: string | null = null, uiNpc: ObjType | null = null, trade: TradeView | null = null;
let online: string[] = [], lastPm: string | null = null, onlineSeen = false;
let marker: Scene['marker'] = null, hover: Scene['hover'] = null, flash = 0;
let camX = 0, camY = 0;
let teles: Scene['teles'] = [];
/** Your own random event, interpolated, and a meteor that is falling right now. */
let evv: Scene['ev'] = null, meteorFall: Scene['meteorFall'] = null;
/** What the side window is showing: tabs, searches and selections. Shared with windows.ts. */
export const pane = {
  fabTab: 'make' as 'make' | 'forge' | 'gems',
  forgeSel: null as number | null,
  local: null as { kind: 'job' } | { kind: 'unlocks'; skill: SkillId } | { kind: 'inspect'; data: Extract<S2C, { t: 'inspect' }> } | { kind: 'log'; tab: 'col' | 'ach' | 'jour' } | { kind: 'hiscores'; rows: HiscoreRow[] | null; skill: string } | null,
  bankQ: '',
  bankT: 'all' as BankTab,
  bankNoted: false,
  marketQ: '',
  marketTab: 'buy' as 'buy' | 'mine',
  dialSel: [] as number[],
  sellConfirm: 0,
  onlyCan: false,
};

const dials: Scene['dials'] = new Map();
let puzzle: Scene['puzzle'] = null;
let party: GroupMember[] | null = null, groupInvite: string | null = null;
let autoOn = false, lastTk = 0, tickAt = 0;

export let market: MarketListing[] = [], marketTax = .02, marketSold: Record<string, { price: number; at: number }> = {};
let nextBoss = 0;
/** The quest the tracker follows (see hud.ts). */
export let trackedId: string | null = null;
let wboss: Extract<S2C, { t: 'wboss' }>['b'] = null;
export let turrets: { x: number; y: number }[] = [], cds: Record<string, number> = {}, jobHolders: Record<string, string[]> = {};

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

export const lvl = (s: SkillId) => save ? levelOf(save.xp[s] || 0, s) : 1;
const maxHp = () => lvl('hull');
const me = () => players.get(myId);
export const name = (id: ItemId) => ITEMS[id].name;
export const lc = (s: string) => s.toLowerCase();
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isFriend = (n: string) => !!save?.friends.some(f => lc(f) === lc(n));

// ---------- networking ----------
let ws: WebSocket | null = null;
export function send(m: C2S) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); }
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
      if (!m.save.quests.first_night) msg(Object.values(m.save.xp).some(x => x > 5000) ? 'The story has been rewritten as a new campaign, First Night on Kessra. Your skills, items and credits are all still yours. Ensign Pip, just inside the outpost, starts it (the quest tracker, top right, shows the way).' : 'Ensign Pip, just inside the outpost, is waiting for you. The quest tracker, top right, always shows your next step.', 'g');
      else if (!m.save.quests.hollow?.done) msg('First Night on Kessra: the quest tracker, top right, shows your next step.', 'g');
      renderAll(); suggestSoon(); break;
    case 'self': {
      if (save && m.save.credits > save.credits) sfx.coin();
      const before = save ? Object.values(save.quests).filter(q => q.done).length : -1;
      save = m.save; renderAll();
      if (before >= 0 && Object.values(save.quests).filter(q => q.done).length > before) suggestSoon();
      break;
    }
    case 'tick': onTick(m); break;
    case 'msg': msg(m.text, m.c); if (/^You eat/.test(m.text)) sfx.eat(); else if (/^You pick up|^You buy/.test(m.text)) sfx.click(); else if (/destroyed/.test(m.text) && m.c === 'y') sfx.kill(); break;
    case 'chat': {
      if (isMuted(m.name)) break;
      const d = document.createElement('div'); d.className = 'c'; const b = document.createElement('b'); b.textContent = m.name + ': '; d.append(b, m.text); addLog(d);
      const p = players.get(m.id); if (p) p.say = { text: m.text, until: performance.now() + 5000 };
      break;
    }
    case 'pm': {
      if (!m.out && isMuted(m.from)) break;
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
    case 'ui': if (m.kind && m.kind !== ui) sfx.open(); ui = m.kind; uiQuest = m.q ?? null; uiNpc = (m.npc as ObjType) ?? null; if (ui !== 'trade') trade = null; if (ui === 'gate') pane.dialSel = []; if (ui === 'market' && m.kind === 'market') send({ t: 'market', op: 'view' }); if (ui) pane.local = null; drawWin(); renderInv(); break;
    case 'xp': { const n = document.createElement('div'); n.className = 'xp'; n.textContent = `+${m.amt} ${SKILL_NAME[m.skill]}`; $('drops').append(n); setTimeout(() => n.remove(), 1700); break; }
    case 'lvl': { suggestSoon(); sfx.level(); const mm = me(); if (mm) fx.ring(mm.px, mm.py, '#ffd25a'); const e = $('lvl'); e.classList.remove('rare'); e.textContent = `${SKILL_NAME[m.skill]} level ${m.level}`; const s = document.createElement('small'); s.textContent = m.note; e.append(s); e.classList.add('on'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on'), 2600); break; }
    case 'rare': {
      sfx.rare(); const mm = me(); if (mm) { fx.ring(mm.px, mm.py, '#ffd25a'); fx.burst(mm.px, mm.py, '#ffe08a', 30); }
      const e = $('lvl'); e.textContent = m.item === 'ach' ? 'Achievement!' : m.item === 'job' ? 'New occupation!' : m.item === 'whisper' ? 'A whisper…' : 'Rare find!'; const s = document.createElement('small'); s.textContent = m.item === 'ach' ? 'See your log (L)' : m.item === 'job' ? 'See your job (J)' : m.item === 'whisper' ? 'Check your messages' : name(m.item); e.append(s);
      if (pane.local?.kind === 'log' && !ui) drawWin();
      e.classList.add('on', 'rare'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on', 'rare'), 3400); break;
    }
    case 'kicked': kickedFor = m.reason; break;
    case 'world': save = m.save; ui = null; trade = null; win.style.display = 'none'; enterWorld(m.id); if (staleCheck(m.sig)) return; if (prefs.flashes) flash = performance.now(); sfx.level(); renderAll(); break;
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
    case 'tablet': pane.local = { kind: 'log', tab: 'jour' }; if (!ui) drawWin(); break;
    case 'inspect': pane.local = { kind: 'inspect', data: m }; if (!ui) drawWin(); break;
    case 'cds': cds = m.cds; cdTk = m.tk; renderAbil(); break;
    case 'jobs': jobHolders = m.holders; if (pane.local?.kind === 'job' && !ui) drawWin(); break;
    case 'fx': if (m.id === 'shot' && m.tx !== undefined) { bolts.push({ x0: m.x, y0: m.y, x1: m.tx, y1: m.ty!, t: performance.now(), c: m.c }); sfx.shoot(); } else { fx.ring(m.x, m.y, m.c); fx.burst(m.x, m.y, m.c, 18); sfx.rare(); } break;
    case 'doors': for (const i of m.open) { world.block[i] = 0; world.decor[i] = 0; } sfx.open(); break;
    case 'market': market = m.listings; marketTax = m.tax; marketSold = m.sold ?? marketSold; if (ui === 'market') drawWin(); break;
    case 'wboss': { const was = wboss; wboss = m.b; if (m.next !== undefined) nextBoss = m.next; renderBoss(); if (m.b && !was) sfx.rare(); break; }
    case 'hiscores': if (pane.local?.kind === 'hiscores') { pane.local.rows = m.rows; if (!ui) drawWin(); } break;
    case 'meteor': meteorFall = { x: m.x, y: m.y, t0: performance.now() }; sfx.rare(); setTimeout(() => { fx.burst(m.x, m.y, '#ff9a5a', 40); fx.ring(m.x, m.y, '#ffd25a'); fx.dust(m.x, m.y); sfx.death(); if (prefs.flashes) flash = performance.now() - 250; meteorFall = null; }, 900); break;
    case 'minigame': startMinigame(m.dur); break;
    case 'forged': sfx.level(); if (ui === 'fab') drawWin(); break;
    case 'auto': autoOn = m.on; $('bauto').classList.toggle('on', autoOn); $('bauto').setAttribute('aria-pressed', String(autoOn)); break;
    case 'online': {
      // a toast when a friend comes online (not for the list you get on logging in)
      if (onlineSeen) for (const n of m.names) if (!online.includes(n) && isFriend(n) && lc(n) !== lc(myName)) { toast(`${n} is online`); msg(`${n} has logged in.`, 'g'); }
      onlineSeen = true;
    }
      online = m.names; $('online').textContent = `${m.names.length} online: ${m.names.join(', ')}`; renderFriends(); break;
  }
}
let lvlTimer = 0;

let devLast: unknown = null;
function onTick(m: Extract<S2C, { t: 'tick' }>) {
  if (location.hostname === 'localhost') devLast = m;
  const now = performance.now();
  const seenP = new Set<number>();
  const shots: [PEnt, number, string][] = [];
  for (const v of m.players) {
    seenP.add(v.id);
    let p = players.get(v.id);
    if (!p) { p = { id: v.id, name: v.name, px: v.x, py: v.y, fx: v.x, fy: v.y, tx: v.x, ty: v.y, t0: now, face: v.face, moving: false, walk: 0, hp: v.hp, max: v.max, anim: null, animAt: -1, w: null, a: null, h: null, l: null, swingAt: 0, fight: false, me: v.id === myId, hop: -1 }; players.set(v.id, p); }
    if (v.hop >= 0 && p.hop !== v.hop) { p.hopAt = now; const ho = world.objs[v.hop]; p.hopRev = !!ho?.cave && !!ho.to && v.x === ho.to[0] && v.y === ho.to[1]; }
    if (v.hop < 0 && (p.hop ?? -1) >= 0) { p.fx = p.px; p.fy = p.py; }
    const far = Math.abs(v.x - p.px) > 4 || Math.abs(v.y - p.py) > 4; // teleport (death/respawn)
    if (far && v.id === myId && p.hp > v.hp) { if (prefs.flashes) flash = now; sfx.death(); }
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
    Object.assign(p, { friend: !!save?.friends.some(f => lc(f) === lc(v.name)), tg: v.tg, bk: v.bk, pet: v.pet, face: v.face, hp: v.hp, max: v.max, cb: v.cb, anim: v.anim, animAt: v.animAt, w: v.w, a: v.a, h: v.h, l: v.l, o: v.o, fight: v.fight, look: v.look, ag: v.ag, hop: v.hop, mate: !!party?.some(g => lc(g.name) === lc(v.name)) });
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
      case 'arch': fx.steam(o.x, o.y, 1); fx.sparks(o.x, o.y, '#c8b88a', 3, 12); if (mine) sfx.forage(); break;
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
  const tgt = mm && mm.tg !== undefined && mm.tg >= 0 ? enemies.get(mm.tg) : null;
  renderTarget(tgt ? { kind: tgt.kind, hp: tgt.hp, mhp: tgt.mhp } : null);
  if (save) lowHealth(Math.min(save.hp, maxHp()), maxHp());
  drawMini(mctx, world, [...players.values()], [...enemies.values()]);
}

// ---------- messages ----------
function addLog(d: HTMLElement) {
  if (prefs.stamps) { const t = document.createElement('span'); t.className = 'chat-ts'; const n = new Date(); t.textContent = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; d.prepend(t); }
  logEl.append(d); while (logEl.children.length > 150) logEl.firstChild!.remove(); logEl.scrollTop = logEl.scrollHeight; }
function msg(t: string, c?: string) { const d = document.createElement('div'); d.textContent = t; if (c) d.className = c; addLog(d); }

// ---------- frame loop ----------
function resize() { const r = view.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); }
new ResizeObserver(resize).observe(view);
let last = performance.now();
let lastPuzzleDraw = 0;
/** The tile the current quest step wants you to walk to, if it is on this map. */
function questGoal(exactOnly = true): { x: number; y: number; exact: boolean } | null {
  if (!save) return null;
  // the tracked quest first (people, lairs, places, courses; for kills and gathering, the nearest spot on the map only)
  const m = me(), g = stepGoal(currentStep(save, trackedId), world, m ? { x: m.tx, y: m.ty } : null);
  if (g && (g.exact || !exactOnly)) return g;
  for (const [id, st] of Object.entries(save.quests)) {
    const s = QUESTS[id]?.steps[st.step]; if (st.done || !s) continue;
    if (s.k === 'visit' && s.world === world.id) return { x: s.x, y: s.y, exact: true };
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
  let target = Math.min(.88, (world.id === 'umbra' ? .52 : world.id === 'zenith' ? .3 : world.id === 'vesper' ? .14 : .06) + .58 * nightness() + cavern);
  if (caveOf(world.id)) target = .62; // no daylight underground: lamps, tablets and the way out do the lighting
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
    ringUp: !!save?.raised.includes('kessra'), superUp: !!save?.raised.includes('vesper'), caves: new Set(Object.entries(save?.caves ?? {}).filter(([, c]) => c.open).map(([k]) => k)), glyphs: new Set(save?.glyphs ?? []), debris: new Set(save?.debris ?? []),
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
    if (ob.from && ob.cave) o[o.length - 1].f = () => { send({ t: 'obj', id: ob.id }); const at = (e: [number, number]) => (a: number, b: number) => a === e[0] && b === e[1]; predict((a, b) => at(ob.from!)(a, b) || at(ob.to!)(a, b), ob.x, ob.y); };
    else if (ob.from) o[o.length - 1 - (d.alt ? 1 : 0)].f = () => { send({ t: 'obj', id: ob.id }); predict((a, b) => a === ob.from![0] && b === ob.from![1], ob.from![0], ob.from![1]); };
  }
  for (const g of ground) if (g.x === x && g.y === y) o.push({ v: 'Take', n: g.item === 'credits' ? `${g.q} credits` : name(g.item), f: () => { send({ t: 'take', id: g.id }); predict((a, b) => a === g.x && b === g.y, g.x, g.y); } });
  o.push({ v: 'Walk here', n: '', f: () => { send({ t: 'walk', x, y }); marker = { x, y, t: performance.now() }; if (world.passable(x, y)) predict((a, b) => a === x && b === y, x, y); else pred = null; } });
  for (const p of players.values()) if (p.tx === x && p.ty === y && p.id !== myId) {
    o.push({ v: 'Trade with', n: p.name, f: () => send({ t: 'trade', op: 'request', id: p.id }) });
    o.push({ v: 'Inspect', n: p.name, f: () => send({ t: 'inspect', name: p.name }) });
    if (!party?.some(g => lc(g.name) === lc(p.name))) o.push({ v: 'Invite to group', n: p.name, f: () => send({ t: 'group', op: 'invite', name: p.name }) });
    o.push({ v: 'Message', n: p.name, f: () => whisperTo(p.name) });
    if (!isFriend(p.name)) o.push({ v: 'Add friend', n: p.name, f: () => send({ t: 'friend', op: 'add', name: p.name }) });
    o.push({ v: isMuted(p.name) ? 'Unmute' : 'Mute', n: p.name, f: () => { const on = !isMuted(p.name); setMuted(p.name, on); msg(on ? `${p.name} is muted.` : `${p.name} is unmuted.`); } });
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
export function showMenu(opts: Opt[], clientX: number, clientY: number, title = 'Choose option') {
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
  const mu = t.match(/^\/(mute|unmute)\s+(.+)$/i); if (mu) { const n = mu[2].trim(), on = mu[1].toLowerCase() === 'mute'; setMuted(n, on); msg(on ? `${n} is muted. Their chat and whispers are hidden (/unmute ${n} to undo).` : `${n} is unmuted.`); return; }
  if (t.startsWith('/')) { msg('Commands: /w name: message to whisper, /r message to reply, /invite name to group up, /leave to leave your group, /inspect name, /mute name, /unmute name.'); return; }
  send({ t: 'chat', text: t });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement !== chatIn && !(document.activeElement instanceof HTMLInputElement) && myId >= 0) { e.preventDefault(); chatIn.focus(); }
  if (e.key === 'Escape') { if (pane.local && !ui) { pane.local = null; win.style.display = 'none'; } if ($('confirm').style.display === 'grid') { ($('cfn') as HTMLButtonElement)?.click(); } hideMenu(); $('help').style.display = 'none'; if (ui) send({ t: ui === 'trade' ? 'trade' : 'close', op: 'decline' } as C2S); chatIn.blur(); }
  if (document.activeElement instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || myId < 0) return;
  const act = actionFor(e);
  if (act) { if (act.startsWith('rot')) e.preventDefault(); doAction(act); }
});
function doAction(a: Action) {
  const tab = ({ inv: 'inv', skills: 'skills', gear: 'gear', quest: 'quest', friends: 'friends' } as Partial<Record<Action, string>>)[a];
  if (tab) { document.querySelector<HTMLButtonElement>(`#tabs button[data-t=${tab}]`)?.click(); return; }
  switch (a) {
    case 'eat': quickEat(); break;
    case 'auto': send({ t: 'auto', on: !autoOn }); break;
    case 'map': toggleMap(); break;
    case 'job': openLocal({ kind: 'job' }); break;
    case 'log': openLocal({ kind: 'log', tab: 'col' }); break;
    case 'hiscores': openHiscores(); break;
    case 'ability1': case 'ability2': { const ab = save ? abilitiesOf(save)[a === 'ability1' ? 0 : 1] : null; if (ab) send({ t: 'ability', id: ab.id }); break; }
    case 'rotL': rotate(-1); break;
    case 'rotR': rotate(1); break;
    case 'zoomIn': setZoom(zoom + .1); break;
    case 'zoomOut': setZoom(zoom - .1); break;
    case 'timers': prefs.timers = !prefs.timers; try { localStorage.setItem('starhold-prefs', JSON.stringify(prefs)); } catch { /* */ } renderTimersNow(); break;
    case 'help': toggleHelp(); break;
    case 'settings': showSettings(); break;
  }
}
function showSettings() { openSettings($('settings'), save?.eatAt ?? 40, v => send({ t: 'prefs', eatAt: v })); }
function renderTimersNow() { renderTimers(save, wboss, nextBoss, lvl('hydro')); }
setInterval(renderTimersNow, 1000);
$('btim').addEventListener('click', () => doAction('timers'));
$('bhelp').addEventListener('click', () => toggleHelp());
$('bset').addEventListener('click', () => showSettings());
/** After a level or a finished quest, one gentle pointer toward what to do next. */
let suggestTimer = 0;
function suggestSoon() { clearTimeout(suggestTimer); suggestTimer = window.setTimeout(() => { if (!save) return; const t = whatNext(save, homeWorld()); if (t) msg('Next: ' + t, 'g'); }, 2500); }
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
function openLocal(l: NonNullable<typeof pane.local>) { pane.local = l; if (ui) send({ t: 'close' }); ui = null; if (l.kind === 'job') send({ t: 'job', op: 'holders' }); drawWin(); }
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
    else if (o.type === 'cave') { const C = CAVES[o.cave!]; if (levelOf(save.xp.arch, 'arch') < C.arch) continue; txt = `${C.name} (${C.arch}/${C.agil})`; col = '#c8b88a'; }
    else if (o.type.startsWith('dig_')) { if (o.hidden || levelOf(save.xp.arch, 'arch') < d.lvl!) continue; txt = 'Dig site'; col = '#c8b88a'; }
    // debris pods are left off the map on purpose: finding them is the fun
    else continue;
    label(o.x, o.y, txt, col, 3);
  }
  const goal = questGoal(false); if (goal) label(goal.x, goal.y, goal.exact ? 'Quest' : 'Quest (nearest)', '#ffd25a', 6);
  if (wboss && wboss.world === world.id) label(wboss.x, wboss.y, `WORLD BOSS: ${ENEMY[wboss.kind].name.replace(/^The /, '')}`, '#ff4a4a', 8);
  for (const p of players.values()) if (!p.me) label(Math.round(p.px), Math.round(p.py), p.name, p.mate ? '#7dffb0' : '#ffffff', 3);
  const mm = me(); if (mm) label(Math.round(mm.px), Math.round(mm.py), 'You', '#ffffff', 6);
  el.querySelector('h2')!.textContent = `${WORLDS[world.id as WorldId]?.name ?? (caveOf(world.id) ? CAVES[caveOf(world.id)!].name : 'Arena')} · world map`;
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
function renderAll() { renderAbil(); renderInv(); renderSkills(); renderGear(); renderQuest(); renderFriends(); renderBars(); renderParty(); if (ui || pane.local) drawWin(); }
function renderBars() {
  if (!save) return; const m = maxHp(), hp = Math.min(save.hp, m);
  $('hpBar').style.width = (hp / m * 100) + '%'; $('hpTxt').textContent = `Health ${hp} / ${m}`; $('hpBox').classList.toggle('low', hp / m < .3);
  $('cr').textContent = `${save.credits.toLocaleString()} credits`; $('cb').textContent = `Combat ${combatLevel(save.xp)}`;
}
export function invOptions(i: number): Opt[] {
  const id = save?.inv[i]; if (!id) return [];
  const it = ITEMS[id] as { name: string; value: number; heal?: number; slot?: string; examine: string }, o: Opt[] = [];
  const op = (v: string, n: string, op: ItemOp): Opt => ({ v, n, f: () => send({ t: 'item', slot: i, op }) });
  if (ui === 'trade') { if (!trade?.mySlots.includes(i)) o.push(op('Offer', it.name, 'offer')); o.push({ v: 'Examine', n: it.name, f: () => msg(it.examine) }); return o; }
  if (ui === 'bank') o.push(op('Deposit', it.name, 'deposit'));
  if (ui === 'market' && !ITEMS[id].pet) o.push({ v: 'List for sale', n: it.name, f: () => listForSale(i) });
  if (ui === 'hydro' && CROPS.some(c => c.seed === unnote(id))) o.push({ v: 'Plant', n: it.name, f: () => { const k = save!.plots.findIndex((pl, j) => !pl && j < plotCount(lvl('hydro'))); if (k < 0) msg('All your planters are in use.'); else send({ t: 'hydro', op: 'plant', plot: k, slot: i }); } });
  const n = count(id), locked = !!save?.locked?.includes(unnote(id));
  if (ui === 'shop' && !locked) { o.push(op(stacks(id) ? 'Sell 1' : 'Sell', `${it.name} (${it.value} cr)`, 'sell')); if (n > 1) o.push(op('Sell all', `${n} × ${it.name} (${(it.value * n).toLocaleString()} cr)`, 'sellAll')); }
  if (ITEMS[id].pet) o.push(op('Summon', it.name, 'summon'));
  if (SCROLLS[id]) o.push(op('Read', it.name, 'read'));
  if (it.heal) o.push(op('Eat', it.name, 'eat'));
  if (it.slot) o.push(op('Equip', it.name, 'equip'));
  if (it.slot === 'weapon' && isOffWeapon(id)) o.push(op('Equip offhand', it.name, 'offhand'));
  o.push({ v: locked ? 'Unlock' : 'Lock', n: it.name, f: () => send({ t: 'lock', slot: i }) });
  if (!locked) o.push(op('Drop', it.name, 'drop'));
  if (n > 1 && !locked) o.push(op('Drop all', `${n} × ${it.name}`, 'dropAll'));
  o.push({ v: 'Info', n: `${it.name}: stats, compare, where from`, f: () => { const r = $('inv').children[i]?.getBoundingClientRect(); showInfo(id, stacks(id) ? qtyAt(i) : count(id), r ? r.left + r.width / 2 : innerWidth / 2, r ? r.top : innerHeight / 2); } });
  o.push({ v: 'Examine', n: it.name, f: () => msg(it.examine + (ITEMS[id].req ? ` ${reqText(id)}.` : '')) });
  return o;
}
let invQ = '';
$<HTMLInputElement>('invq').addEventListener('input', e => { invQ = (e.target as HTMLInputElement).value.trim().toLowerCase(); renderInv(); });
$('invsort').addEventListener('click', () => send({ t: 'sort' }));
function renderInv() {
  if (!save) return; const el = $('inv'); el.innerHTML = '';
  for (let i = 0; i < INV_SIZE; i++) {
    const id = save.inv[i], b = document.createElement('button');
    if (id) { const im = new Image(); im.src = ICON[id].u; im.alt = name(id); b.append(im); b.dataset.item = id; b.dataset.qty = String(stacks(id) ? qtyAt(i) : count(id)); if (save.locked?.includes(unnote(id))) b.classList.add('locked'); if (invQ && !name(id).toLowerCase().includes(invQ)) b.classList.add('dim'); }
    else b.setAttribute('aria-label', 'Empty slot');
    if (id && stacks(id)) { const q = document.createElement('b'); q.className = 'q'; const n = qtyAt(i); q.textContent = n >= 1e7 ? `${Math.floor(n / 1e6)}M` : n >= 1e5 ? `${Math.floor(n / 1e3)}K` : String(n); b.append(q); }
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
  $('skills').querySelectorAll<HTMLElement>('[data-sk]').forEach(el => { el.onclick = () => { pane.local = { kind: 'unlocks', skill: el.dataset.sk as SkillId }; if (ui) send({ t: 'close' }); ui = null; drawWin(); }; });
}
function renderGear() {
  if (!save) return;
  const eq = save.eq, st = combatStats(save.xp, eq, lvl('agility'), save.agility), w = eq.weapon ? ITEMS[eq.weapon] : null, gun = st.ranged;
  const note = (s: EquipSlot, id: ItemId) => { const it = ITEMS[id]; if (s === 'weapon') return gun ? `Range ${w!.range}` : it.twoHand ? 'Two-handed' : 'Melee'; if (s === 'neck' || s === 'back' || s === 'wrist') return [it.xpPct ? `+${it.xpPct}% xp` : '', it.skillXp ? `+${it.skillXp[1]}% ${SKILL_NAME[it.skillXp[0]]} xp` : '', it.twice ? `${it.twice}% double hit` : '', it.leech ? `${it.leech}% leech` : '', it.teleDr ? `-${it.teleDr}% red tiles` : '', it.luck ? `+${it.luck}% luck` : '', it.dmgPct ? `+${it.dmgPct}% dmg` : '', it.evaPct ? `+${it.evaPct}% eva` : '', it.credPct ? `+${it.credPct}% credits` : '', it.gatherPct ? `+${it.gatherPct}% gathering` : '', it.regen ? 'regen' : '', it.acc ? `+${it.acc} acc` : '', it.pow ? `+${it.pow} pow` : '', it.def ? `+${it.def} arm` : ''].filter(Boolean).slice(0, 2).join(' · '); if (s === 'off' && isOffWeapon(id)) return st.offhand?.active ? `Offhand strike, max ${st.offhand.maxHit}` : 'Inactive: needs a matching main weapon'; if (s === 'off' && it.acc) return `+${it.acc} acc`; return `+${it.def ?? 0} armour${it.weight ? ` · ${it.weight}` : ''}`; };
  const slot = (s: EquipSlot) => { const id = eq[s], blocked = s === 'off' && w?.twoHand; return `<button data-s="${s}" class="${id ? 'full' : ''}" ${id ? `data-item="${id}"` : `title="${blocked ? 'Your weapon needs both hands' : ''}"`}>${id ? `<img src="${ICON[id].u}" alt=""><span>${esc(name(id))}</span><small>${esc(note(s, id))}</small>` : `<span>${SLOT_NAME[s]}</span><small>${blocked ? 'Two-handed' : 'Empty'}</small>`}</button>`; };
  const styles: [Style, string, string][] = gun
    ? [['attack', 'Accurate', 'Ranged + some Defence'], ['strength', 'Rapid', 'Ranged + some Defence'], ['defence', 'Longrange', 'Ranged + Defence']]
    : [['attack', 'Accurate', 'trains Attack'], ['strength', 'Aggressive', 'trains Strength'], ['defence', 'Defensive', 'trains Defence']];
  const set = st.set;
  $('gear').innerHTML = `<div class="gear">${EQUIP_SLOTS.map(slot).join('')}</div>
  <div style="margin-top:10px">
    <div class="stat">Fighting with <b>${gun ? 'Ranged' : 'Melee'}</b></div>
    <div class="stat">Hits for <b>${minHit(st.maxHit)}–${st.maxHit}</b></div>
    <div class="stat">Accuracy <b>${Math.round(st.accuracy / 64)}</b></div>
    ${st.offhand?.active ? `<div class="stat">Offhand hits for <b>${minHit(st.offhand.maxHit)}–${st.offhand.maxHit}</b></div>` : ''}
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
  $('gear').querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => {
    b.onclick = () => send({ t: 'unequip', slot: b.dataset.s as EquipSlot });
    const id = save!.eq[b.dataset.s as EquipSlot];
    if (id) b.oncontextmenu = e => { e.preventDefault(); showMenu([{ v: 'Unequip', n: name(id), f: () => send({ t: 'unequip', slot: b.dataset.s as EquipSlot }) }, { v: 'Info', n: `${name(id)}: stats and where from`, f: () => showInfo(id, 1, e.clientX, e.clientY) }], e.clientX, e.clientY, name(id)); };
  });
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
export function qtyAt(i: number) { const id = save?.inv[i]; return !id ? 0 : stacks(id) ? Math.max(1, save!.invQ[i] || 1) : 1; }
export function count(id: ItemId) { if (!save) return 0; let n = 0; save.inv.forEach((x, i) => { if (x === id) n += qtyAt(i); }); return n; }
function renderQuest() {
  if (!save) return;
  trackedId = trackedQuest(save, homeWorld());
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
    + `<h3 style="margin-top:14px">How to play</h3><ul><li>Everything is point and click: click the ground to walk, click rocks, wrecks, plants, people or enemies to use them. Right-click (or long-press) for every option.</li><li>Ensign Pip's tutorial teaches mining, refining, fabricating, cooking, fighting, eating and storage. Then follow the main story: Commander Vale, and the Veyl, a friendly alien people who know these moons.</li><li>Agility (taught by the Veyl) makes you walk faster and dodge more. Train it on agility courses. Glyph shrines test your speed: watch the plates light up, then step on them in the same order before the timer runs out.</li><li>Spacegates need an address of seven glyphs. Learn every glyph on a world to finish its story. Your known addresses fill in with one click.</li><li>Bosses live in lairs and fight in their own arena. Red tiles show where a big attack will land: get off them, fast.</li><li>Group up (right-click a pilot, or /invite name). Kills and boss fights count for everyone in the group on the same quest step. Only the leader can start a boss fight.</li><li>Auto mode (A, or the Auto button) keeps gathering or fighting the same thing and picks up your loot until your cargo is full.</li><li>Job boards hand out daily and weekly jobs for credits and bonus xp. Five space debris pods on Kessra each give you one free cache.</li><li>Shortcuts: I cargo, K skills, G gear, Q quests, F friends, E eat, A auto, + and − to zoom, ← and → to rotate, Esc to close.</li><li>Gathering sometimes turns up a rare find. Sell all keeps rare finds and locked items safe.</li><li>Press ? for every shortcut, and O (or ⚙) for settings.</li></ul>`;
  $('quest').querySelectorAll<HTMLButtonElement>('[data-track]').forEach(b => b.onclick = () => { setTracked(b.dataset.track!); renderQuest(); });
  renderTrackerNow();
}
function renderTrackerNow() {
  if (!save) return;
  trackedId = trackedQuest(save, homeWorld());
  renderTracker(save, homeWorld(), world, () => { const el = $('wmap'); if (el.style.display !== 'flex') toggleMap(); else drawMap(); });
}
function renderFriends() {
  if (!save) return; const el = $('friends');
  const list = [...save.friends].sort((a, b) => Number(online.includes(b)) - Number(online.includes(a)) || a.localeCompare(b));
  const reqs = save.friendReqs ?? [];
  const groupHtml = party ? `<h3>Your group</h3>${party.map(g => `<div class="fr"><i class="on"></i><span>${g.leader ? '★ ' : ''}${esc(g.name)}<small>${g.hp}/${g.max} health · ${esc(caveOf(g.world) ? 'in a cave' : isArena(g.world) ? 'in a boss arena' : WORLDS[g.world as WorldId].name)}</small></span>${party!.find(x => x.leader)?.name === myName && g.name !== myName ? `<button class="btn alt" data-kick="${esc(g.name)}">Remove</button>` : ''}</div>`).join('')}<button class="btn alt" id="gleave">Leave group</button>`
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
function renderParty() {
  const el = $('party');
  el.innerHTML = party ? party.map(g => `<div class="pm ${g.leader ? 'lead' : ''} ${g.hp / g.max < .3 ? 'low' : ''}"><div class="n"><b>${esc(g.name)}</b><small>${esc(caveOf(g.world) ? 'Cave' : isArena(g.world) ? 'Arena' : WORLDS[g.world as WorldId].name)}</small></div><div class="hb"><i style="width:${Math.max(0, Math.min(100, g.hp / g.max * 100))}%"></i></div></div>`).join('') : '';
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
export const win = $('win'); 
export const STATION_TITLE: Record<Station, string> = { fab: 'Fabricator', refinery: 'Refinery', loom: 'Fibre loom', mesh: 'Mesh press', galley: 'Galley stove' };
export const STATION_HELP: Record<Station, string> = {
  fab: 'Turns ingots into weapons and armour.', refinery: 'Melts ore into ingots for the fabricator.',
  loom: 'Spins silkweed into thread, liners and suits. Chitin from crawlers and stalkers makes tougher suits.',
  mesh: 'Draws ingots into metal fibre (Tailoring 15+) and weaves it into medium armour and targes. Medium armour balances armour and evasion.',
  galley: 'Higher Cooking means less burnt food.',
};
export const costText = (credits: number, need: Record<ItemId, number>) => [`<span class="${save!.credits >= credits ? 'have' : 'miss'}">${credits.toLocaleString()} cr</span>`, ...Object.entries(need).map(([n, q]) => `<span class="${count(n) >= q ? 'have' : 'miss'}">${q} ${esc(lc(name(n)))}</span>`)].join(', ');
export const canPay = (credits: number, need: Record<ItemId, number>) => save!.credits >= credits && Object.entries(need).every(([n, q]) => count(n) >= q);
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
  const last = marketSold[base], cheapest = market.filter(l => l.item === base).reduce((a, l) => Math.min(a, l.price), Infinity);
  const hint = [`Shops pay ${ITEMS[base].value.toLocaleString()}`, last ? `last sold for ${last.price.toLocaleString()} (${ago(last.at)})` : 'no sales yet', Number.isFinite(cheapest) ? `cheapest listed now ${cheapest.toLocaleString()}` : ''].filter(Boolean).join(', ');
  const pr = Math.floor(Number(prompt(`Price for each ${name(base).toLowerCase()}, in credits? (${hint}.)`, String(last?.price ?? Math.max(1, Math.round(ITEMS[base].value * 1.2))))));
  if (!(pr > 0)) return;
  send({ t: 'market', op: 'list', slot: i, qty: Math.min(q, have), price: pr });
}
export const ago = (ms: number) => { const m = Math.floor((Date.now() - ms) / 60000); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
export const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
// world boss banner
function renderBoss() {
  const el = $('wbanner'); if (!wboss) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.innerHTML = `<b>World boss:</b> ${esc(ENEMY[wboss.kind].name)} on ${esc(WORLDS[wboss.world as WorldId].name)} · ${Math.round(wboss.hp / wboss.max * 100)}% · leaves in ${left(wboss.until - Date.now())}`;
}
setInterval(() => { renderBoss(); if (ui === 'hydro') drawWin(); }, 1000);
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
  const ch = (key: 'head' | 'body' | 'pack', names: string[]) => `<div class="ch">${names.map((n, i) => `<button data-k="${key}" data-v="${i}" class="${look![key] === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const draw = () => {
    el.innerHTML = `<div><h2>${first ? 'Create your <b>pilot</b>' : 'Change your <b>look</b>'}</h2><canvas id="cpv" width="360" height="440"></canvas><div>
      <div class="opt"><b>Helmet</b>${ch('head', HEADS)}</div><div class="opt"><b>Suit</b>${ch('body', BODIES)}</div>
      <div class="opt"><b>Suit colour</b>${sw('suit', SUIT)}</div><div class="opt"><b>Accent and visor</b>${sw('accent', ACCENT)}</div>
      <div class="opt"><b>Back</b>${ch('pack', PACKS)}</div><div class="opt"><b>Skin</b>${sw('skin', SKIN)}</div>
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
initTooltips(() => save);
showLogin();
if (savedToken()) { $('login').style.display = 'none'; $('conn').style.display = 'grid'; resume().then(ok => { if (!ok) reconnect(); }); }
void myName;
// for local testing only: lets scripted browsers send commands. Never present on the live site.
if (location.hostname === 'localhost') (window as unknown as { __dev: unknown }).__dev = { send, recv: onMessage, get last() { return devLast; }, get save() { return save; }, get me() { return me(); } };

// phones: a long press on cargo, locker and gear buttons opens the same menu as a right-click
{
  let t = 0, fired = false;
  document.addEventListener('touchstart', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('#inv button, .bank button, .loads button, .gear button');
    if (!el || !el.oncontextmenu) return;
    const p = e.touches[0]; fired = false; clearTimeout(t);
    t = window.setTimeout(() => { fired = true; el.dispatchEvent(new MouseEvent('contextmenu', { clientX: p.clientX, clientY: p.clientY, bubbles: true, cancelable: true })); }, 450);
  }, { passive: true });
  document.addEventListener('touchmove', () => clearTimeout(t), { passive: true });
  document.addEventListener('touchend', e => { clearTimeout(t); if (fired) { e.preventDefault(); fired = false; } });
}
