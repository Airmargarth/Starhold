// Starhold browser client: logs in, sends what the player clicks, and draws what the server says is happening.
import './style.css';
import {
  ENEMY, INV_SIZE, ITEMS, MAX_LEVEL, OBJ, RECIPES, SHOP, SKILLS, SKILL_NAME, combatLevel, levelOf, xpFor,
  type ItemId, type PlayerSave, type UiKind,
} from '../shared/data.ts';
import { TICK_MS, World } from '../shared/world.ts';
import type { C2S, GroundView, ItemOp, S2C } from '../shared/protocol.ts';
import { ICON } from './icons.ts';
import { T, drawMini, render, type REnemy, type RPlayer, type RSplat, type Scene } from './render.ts';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const cv = $<HTMLCanvasElement>('c'), ctx = cv.getContext('2d')!, view = $('view'), logEl = $('log');
const mini = $<HTMLCanvasElement>('mini'), mctx = mini.getContext('2d')!;
const world = new World();

// ---------- client-side view of the game ----------
interface Lerp { fx: number; fy: number; tx: number; ty: number; t0: number }
type PEnt = RPlayer & Lerp;
type EEnt = REnemy & Lerp;
const players = new Map<number, PEnt>();
const enemies = new Map<number, EEnt>();
let ground: GroundView[] = [];
let dep = new Set<number>();
let splats: RSplat[] = [];
let myId = -1, save: PlayerSave | null = null, ui: UiKind | null = null;
let marker: Scene['marker'] = null, hover: Scene['hover'] = null, flash = 0;
let camX = 0, camY = 0;

const lvl = (s: keyof PlayerSave['xp']) => save ? levelOf(save.xp[s]) : 1;
const maxHp = () => lvl('hull');
const me = () => players.get(myId);
const name = (id: ItemId) => ITEMS[id].name;
const lc = (s: string) => s.toLowerCase();
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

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
      if (myId >= 0) { myId = -1; showLogin('Disconnected from the server. Log in again to reconnect.'); }
    };
  });
}

function onMessage(m: S2C) {
  switch (m.t) {
    case 'authFail': $('lerr').textContent = m.reason; break;
    case 'welcome':
      myId = m.id; save = m.save; players.clear(); enemies.clear();
      $('login').style.display = 'none';
      try { localStorage.setItem('starhold-name', m.name); } catch { /* private mode */ }
      logEl.innerHTML = '';
      msg(`Welcome to Haven Outpost, ${m.name}.`, 'y');
      msg('Click to walk or act. Right-click (or long-press) a tile for every option. Press Enter to chat.');
      if (m.save.quest.stage === 0) msg('Commander Vale, in the south-east corner of the outpost, is looking for recruits.', 'g');
      renderAll(); break;
    case 'self': save = m.save; renderAll(); break;
    case 'tick': onTick(m); break;
    case 'msg': msg(m.text, m.c); break;
    case 'chat': {
      const d = document.createElement('div'); d.className = 'c'; const b = document.createElement('b'); b.textContent = m.name + ': '; d.append(b, m.text); addLog(d);
      const p = players.get(m.id); if (p) p.say = { text: m.text, until: performance.now() + 5000 };
      break;
    }
    case 'ui': ui = m.kind; drawWin(); renderInv(); break;
    case 'xp': { const n = document.createElement('div'); n.className = 'xp'; n.textContent = `+${m.amt} ${SKILL_NAME[m.skill]}`; $('drops').append(n); setTimeout(() => n.remove(), 1700); break; }
    case 'lvl': { const e = $('lvl'); e.textContent = `${SKILL_NAME[m.skill]} level ${m.level}`; const s = document.createElement('small'); s.textContent = m.note; e.append(s); e.classList.add('on'); clearTimeout(lvlTimer); lvlTimer = window.setTimeout(() => e.classList.remove('on'), 2600); break; }
    case 'online': $('online').textContent = `${m.names.length} online: ${m.names.join(', ')}`; break;
  }
}
let lvlTimer = 0;

function onTick(m: Extract<S2C, { t: 'tick' }>) {
  const now = performance.now();
  const seenP = new Set<number>();
  for (const v of m.players) {
    seenP.add(v.id);
    let p = players.get(v.id);
    if (!p) { p = { id: v.id, name: v.name, px: v.x, py: v.y, fx: v.x, fy: v.y, tx: v.x, ty: v.y, t0: now, face: v.face, moving: false, walk: 0, hp: v.hp, max: v.max, anim: null, animAt: -1, w: null, a: null, swingAt: 0, fight: false, me: v.id === myId }; players.set(v.id, p); }
    const far = Math.abs(v.x - p.px) > 4 || Math.abs(v.y - p.py) > 4; // teleport (death/respawn)
    if (far && v.id === myId && p.hp > v.hp) flash = now;
    p.fx = far ? v.x : p.px; p.fy = far ? v.y : p.py; p.tx = v.x; p.ty = v.y; p.t0 = now;
    Object.assign(p, { face: v.face, hp: v.hp, max: v.max, anim: v.anim, animAt: v.animAt, w: v.w, a: v.a, fight: v.fight });
    if (v.swing) p.swingAt = now;
  }
  for (const id of [...players.keys()]) if (!seenP.has(id)) players.delete(id);
  const seenE = new Set<number>();
  for (const v of m.enemies) {
    seenE.add(v.id);
    let e = enemies.get(v.id);
    if (!e) { e = { id: v.id, kind: v.kind, px: v.x, py: v.y, fx: v.x, fy: v.y, tx: v.x, ty: v.y, t0: now, face: v.face, hp: v.hp, fight: v.fight, swingAt: 0, hx: v.id }; enemies.set(v.id, e); }
    e.fx = e.px; e.fy = e.py; e.tx = v.x; e.ty = v.y; e.t0 = now; e.face = v.face; e.hp = v.hp; e.fight = v.fight;
    if (v.swing) e.swingAt = now;
  }
  for (const id of [...enemies.keys()]) if (!seenE.has(id)) enemies.delete(id);
  ground = m.ground; dep = new Set(m.dep);
  for (const s of m.splats) { const ent = s.on === 'p' ? players.get(s.id) : enemies.get(s.id); if (ent) splats.push({ x: ent.tx, y: ent.ty, d: s.d, t: now }); }
  renderBars();
  drawMini(mctx, world, [...players.values()], [...enemies.values()]);
}

// ---------- messages ----------
function addLog(d: HTMLElement) { logEl.append(d); while (logEl.children.length > 120) logEl.firstChild!.remove(); logEl.scrollTop = logEl.scrollHeight; }
function msg(t: string, c?: string) { const d = document.createElement('div'); d.textContent = t; if (c) d.className = c; addLog(d); }

// ---------- frame loop ----------
function resize() { const r = view.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); }
new ResizeObserver(resize).observe(view);
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  const lerp = (e: PEnt | EEnt) => { const k = Math.min(1, (now - e.t0) / TICK_MS); e.px = e.fx + (e.tx - e.fx) * k; e.py = e.fy + (e.ty - e.fy) * k; return k < 1 && (e.fx !== e.tx || e.fy !== e.ty); };
  for (const p of players.values()) { p.moving = lerp(p); if (p.moving) p.walk += dt * 11; }
  for (const e of enemies.values()) lerp(e);
  splats = splats.filter(s => now - s.t < 1000);
  const m = me(), cw = view.clientWidth, ch = view.clientHeight;
  if (m) { camX = m.px * T + T / 2 - cw / 2; camY = m.py * T + T / 2 - ch / 2; }
  else { camX = 14 * T - cw / 2; camY = 30 * T - ch / 2; }
  render(ctx, { world, camX, camY, players: [...players.values()], enemies: [...enemies.values()], ground, dep, hover, marker, splats, flash }, cw, ch, now / 1000);
  if (marker && now - marker.t > 700) marker = null;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- world input ----------
interface Opt { v: string; n: string; f: () => void }
function optionsAt(x: number, y: number): Opt[] {
  const o: Opt[] = [];
  for (const e of enemies.values()) if (e.tx === x && e.ty === y) { const E = ENEMY[e.kind]; o.push({ v: 'Attack', n: `${E.name} (level ${E.lvl})`, f: () => send({ t: 'attack', id: e.id }) }); }
  const k = world.objAt[y * 80 + x];
  if (k >= 0 && x >= 0 && x < 80) { const ob = world.objs[k], d = OBJ[ob.type]; o.push({ v: d.act, n: d.name, f: () => send({ t: 'obj', id: ob.id }) }); }
  for (const g of ground) if (g.x === x && g.y === y) o.push({ v: 'Take', n: g.item === 'credits' ? `${g.q} credits` : name(g.item), f: () => send({ t: 'take', id: g.id }) });
  o.push({ v: 'Walk here', n: '', f: () => { send({ t: 'walk', x, y }); marker = { x, y, t: performance.now() }; } });
  for (const p of players.values()) if (p.tx === x && p.ty === y && p.id !== myId) o.push({ v: 'Examine', n: p.name, f: () => msg(`${p.name}, a fellow pilot. Hull ${p.hp}/${p.max}.`) });
  for (const e of enemies.values()) if (e.tx === x && e.ty === y) o.push({ v: 'Examine', n: ENEMY[e.kind].name, f: () => msg(ENEMY[e.kind].examine) });
  if (k >= 0) o.push({ v: 'Examine', n: OBJ[world.objs[k].type].name, f: () => msg(OBJ[world.objs[k].type].examine) });
  for (const g of ground) if (g.x === x && g.y === y) o.push({ v: 'Examine', n: name(g.item), f: () => msg(ITEMS[g.item].examine) });
  return o;
}
function tileOf(e: { clientX: number; clientY: number }) { const r = cv.getBoundingClientRect(); return { x: Math.floor((e.clientX - r.left + camX) / T), y: Math.floor((e.clientY - r.top + camY) / T) }; }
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
cv.addEventListener('pointerdown', e => {
  if (myId < 0) return;
  const t = tileOf(e);
  if (e.button === 2) { showMenu(optionsAt(t.x, t.y), e.clientX, e.clientY); return; }
  if (e.pointerType === 'touch') { lpFired = false; downAt = [e.clientX, e.clientY]; clearTimeout(lpTimer); lpTimer = window.setTimeout(() => { lpFired = true; showMenu(optionsAt(t.x, t.y), e.clientX, e.clientY); }, 450); return; }
  if (e.button === 0) optionsAt(t.x, t.y)[0].f();
});
cv.addEventListener('pointerup', e => {
  if (e.pointerType !== 'touch') return; clearTimeout(lpTimer);
  if (!lpFired && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) <= 12) { const t = tileOf(e); optionsAt(t.x, t.y)[0].f(); }
  downAt = null;
});
mini.addEventListener('click', e => { const r = mini.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * 80), y = Math.floor((e.clientY - r.top) / r.height * 60); send({ t: 'walk', x, y }); marker = { x, y, t: performance.now() }; });

// ---------- chat ----------
const chatIn = $<HTMLInputElement>('chat');
$('chatf').addEventListener('submit', e => { e.preventDefault(); const t = chatIn.value.trim(); if (t) send({ t: 'chat', text: t }); chatIn.value = ''; });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement !== chatIn && !(document.activeElement instanceof HTMLInputElement) && myId >= 0) { e.preventDefault(); chatIn.focus(); }
  if (e.key === 'Escape') { hideMenu(); if (ui) send({ t: 'close' }); chatIn.blur(); }
});

// ---------- side panel ----------
document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === 'tab-' + b.dataset.t));
});
function renderAll() { renderInv(); renderSkills(); renderGear(); renderQuest(); renderBars(); if (ui) drawWin(); }
function renderBars() {
  if (!save) return; const m = maxHp(), hp = Math.min(save.hp, m);
  $('hpBar').style.width = (hp / m * 100) + '%'; $('hpTxt').textContent = `Hull ${hp} / ${m}`;
  $('cr').textContent = `${save.credits.toLocaleString()} credits`; $('cb').textContent = `Combat ${combatLevel(save.xp)}`;
}
function invOptions(i: number): Opt[] {
  const id = save?.inv[i]; if (!id) return [];
  const it = ITEMS[id] as { name: string; value: number; heal?: number; slot?: string; examine: string }, o: Opt[] = [];
  const op = (v: string, n: string, op: ItemOp): Opt => ({ v, n, f: () => send({ t: 'item', slot: i, op }) });
  if (ui === 'bank') o.push(op('Deposit', it.name, 'deposit'));
  if (ui === 'shop') o.push(op('Sell', `${it.name} (${it.value} cr)`, 'sell'));
  if (it.heal) o.push(op('Eat', it.name, 'eat'));
  if (it.slot) o.push(op('Equip', it.name, 'equip'));
  o.push(op('Drop', it.name, 'drop'));
  o.push({ v: 'Examine', n: it.name, f: () => msg(it.examine) });
  return o;
}
function renderInv() {
  if (!save) return; const el = $('inv'); el.innerHTML = '';
  for (let i = 0; i < INV_SIZE; i++) {
    const id = save.inv[i], b = document.createElement('button');
    if (id) { const im = new Image(); im.src = ICON[id].u; im.alt = name(id); b.append(im); b.title = name(id) + (ui === 'shop' ? ` (sells for ${ITEMS[id].value} cr)` : ''); }
    else b.setAttribute('aria-label', 'Empty slot');
    b.onclick = () => { const o = invOptions(i); if (o.length) o[0].f(); };
    b.oncontextmenu = e => { e.preventDefault(); const o = invOptions(i); if (o.length && id) showMenu(o, e.clientX, e.clientY, name(id)); };
    el.append(b);
  }
  $('invcap').textContent = ui === 'bank' ? 'Click an item to deposit all of that kind.' : ui === 'shop' ? 'Click an item to sell it.' : `${save.inv.filter(Boolean).length}/28 used. Click to use, right-click for more.`;
}
function renderSkills() {
  if (!save) return; let tot = 0;
  $('skills').innerHTML = SKILLS.map(([k, n]) => {
    const L = levelOf(save!.xp[k]), x = save!.xp[k], a = xpFor(L), b = xpFor(L + 1), f = L >= MAX_LEVEL ? 1 : (x - a) / (b - a); tot += L;
    return `<div class="sk"><b>${n}</b><em>${L}</em><div class="bar"><i style="width:${(f * 100).toFixed(1)}%"></i></div><small>${x.toLocaleString()} xp${L < MAX_LEVEL ? ` · ${(b - x).toLocaleString()} to level ${L + 1}` : ''}</small></div>`;
  }).join('') + `<p class="cap">Total level ${tot}. Combat level ${combatLevel(save.xp)}.</p>`;
}
function renderGear() {
  if (!save) return;
  const wid = save.eq.weapon, aid = save.eq.armor;
  const w = wid ? ITEMS[wid] as { name: string; acc?: number; pow?: number; spd?: number } : null;
  const a = aid ? ITEMS[aid] as { name: string; def?: number } : null;
  const slot = (id: ItemId | null, lab: string, s: string) => `<button data-s="${s}">${id ? `<img src="${ICON[id].u}" alt=""><br>${name(id)}<small>Click to remove</small>` : `<br>${lab}<small>Empty</small>`}</button>`;
  $('gear').innerHTML = `<div class="gear">${slot(wid, 'Weapon', 'weapon')}${slot(aid, 'Armour', 'armor')}</div>
  <div style="margin-top:10px"><div class="stat">Accuracy bonus <b>+${w?.acc ?? 0}</b></div><div class="stat">Power bonus <b>+${w?.pow ?? 0}</b></div><div class="stat">Attack speed <b>${((w?.spd ?? 4) * .6).toFixed(1)}s</b></div><div class="stat">Armour bonus <b>+${a?.def ?? 0}</b></div></div>
  <div class="style"><button data-st="attack" class="${save.style === 'attack' ? 'on' : ''}">Aggressive<br><small>trains Attack</small></button><button data-st="defence" class="${save.style === 'defence' ? 'on' : ''}">Guarded<br><small>trains Defence</small></button></div>`;
  $('gear').querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => b.onclick = () => send({ t: 'unequip', slot: b.dataset.s as 'weapon' | 'armor' }));
  $('gear').querySelectorAll<HTMLButtonElement>('[data-st]').forEach(b => b.onclick = () => send({ t: 'style', v: b.dataset.st as 'attack' | 'defence' }));
}
function count(id: ItemId) { return save ? save.inv.filter(x => x === id).length : 0; }
function renderQuest() {
  if (!save) return; const q = save.quest, f = count('ferrite');
  $('quest').innerHTML = `<h3>Clearing the Lanes</h3>${q.stage === 0 ? '<p class="cap">Commander Vale in Haven Outpost has work for new recruits.</p>' : q.stage === 1 ? `<ul><li class="${f >= 5 ? 'done' : ''}">Mine 5 ferrite ore and carry it to Vale (${Math.min(f, 5)}/5)</li><li class="${q.kills >= 3 ? 'done' : ''}">Destroy 3 scrap drones in the south wreck field (${q.kills}/3)</li></ul>` : '<p class="cap done">Complete. Vale paid you and handed over a plasma cutter.</p>'}
  <h3 style="margin-top:14px">How to play</h3><ul><li>Click the ground to walk. Click a rock, wreck, person or enemy to use it.</li><li>Right-click (or long-press) for every option on a tile.</li><li>Press Enter to chat with everyone online.</li><li>Mine ferrite east of the outpost. Salvage drone wrecks to the south.</li><li>Bring ore and scrap to the fabricator to make weapons and plating.</li><li>Fight together: loot goes to whoever did the most damage, and everyone who helped gets quest credit.</li><li>Cobalt is northeast. Xenite is guarded by sentinels in the far northeast.</li></ul>`;
}

// ---------- windows ----------
const win = $('win'); let bankAll = false;
function drawWin() {
  if (!ui || !save) { win.style.display = 'none'; return; }
  win.style.display = 'block'; let h = '';
  if (ui === 'bank') {
    const e = (Object.entries(save.bank) as [ItemId, number][]).filter(([, q]) => q > 0);
    h = `<h2>Storage locker</h2><p>Click a stored item to take it out. Click cargo to put it in.</p>
    <div class="style" style="margin:6px 0"><button data-ba="0" class="${bankAll ? '' : 'on'}">Withdraw 1</button><button data-ba="1" class="${bankAll ? 'on' : ''}">Withdraw all</button></div>
    <div class="bank">${e.length ? e.map(([id, q]) => `<button data-w="${id}" title="${esc(name(id))}"><img src="${ICON[id].u}" alt="${esc(name(id))}"><b>${q}</b></button>`).join('') : '<p>Empty.</p>'}</div><button class="btn" id="depall">Deposit all cargo</button>`;
  }
  if (ui === 'shop') h = `<h2>Quartermaster Ibo</h2><p class="say">"Credits up front. I buy anything you haul in, at fair-ish prices."</p>${SHOP.map(([id, p]) => `<div class="row"><img src="${ICON[id].u}" alt=""><div class="t">${name(id)}<small>${ITEMS[id].examine}</small></div><button class="btn ${save!.credits < p ? 'off' : ''}" data-b="${id}">${p} cr</button></div>`).join('')}<p>Click an item in your cargo to sell it.</p>`;
  if (ui === 'fab') {
    const L = lvl('fab');
    h = `<h2>Fabricator</h2><p>Fabrication level ${L}.</p>${RECIPES.map(([id, need, rl, xp], i) => {
      const parts = Object.entries(need) as [ItemId, number][];
      const ok = L >= rl && parts.every(([n, q]) => count(n) >= q);
      return `<div class="row"><img src="${ICON[id].u}" alt=""><div class="t">${name(id)} <small>Level ${rl} · ${parts.map(([n, q]) => `${q} ${lc(name(n))}`).join(', ')} · ${xp} xp</small></div><button class="btn ${ok ? '' : 'off'}" data-m="${i}">Make</button></div>`;
    }).join('')}`;
  }
  if (ui === 'quest') {
    const q = save.quest, f = count('ferrite');
    if (q.stage === 0) h = `<h2>Commander Vale</h2><p class="say">"New recruit? Good. The mining lanes are choked with rogue drones, and the fabricators are starved for ore. Bring me five ferrite ore from the field east of here, and scrap three of those drones in the southern wreck field. Bring friends if you like."</p><button class="btn" id="qa">I'll do it</button> <button class="btn alt" id="qn">Not now</button>`;
    else if (q.stage === 1) { const done = f >= 5 && q.kills >= 3; h = `<h2>Commander Vale</h2><p class="say">${done ? '"Ore and a clean wreck field. Nice work."' : `"Still need ${Math.max(0, 5 - f)} more ferrite ore and ${Math.max(0, 3 - q.kills)} more drones. Try the fabricator if you want a blade first."`}</p>${done ? '<button class="btn" id="qd">Hand over the ore</button>' : '<button class="btn alt" id="qn">Back to work</button>'}`; }
    else h = `<h2>Commander Vale</h2><p class="say">"Cobalt asteroids are northeast. Xenite is further out, but sentinels guard it. Gear up, and take a crew."</p><button class="btn alt" id="qn">Will do</button>`;
  }
  win.innerHTML = `<button class="x" aria-label="Close">✕</button>` + h;
  win.querySelector<HTMLButtonElement>('.x')!.onclick = () => send({ t: 'close' });
  win.querySelectorAll<HTMLButtonElement>('[data-ba]').forEach(b => b.onclick = () => { bankAll = b.dataset.ba === '1'; drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-w]').forEach(b => b.onclick = () => send({ t: 'withdraw', item: b.dataset.w as ItemId, all: bankAll }));
  win.querySelector<HTMLButtonElement>('#depall')?.addEventListener('click', () => send({ t: 'depositAll' }));
  win.querySelectorAll<HTMLButtonElement>('[data-b]').forEach(b => b.onclick = () => send({ t: 'buy', item: b.dataset.b as ItemId }));
  win.querySelectorAll<HTMLButtonElement>('[data-m]').forEach(b => b.onclick = () => send({ t: 'make', idx: Number(b.dataset.m) }));
  win.querySelector<HTMLButtonElement>('#qa')?.addEventListener('click', () => send({ t: 'quest', op: 'accept' }));
  win.querySelector<HTMLButtonElement>('#qd')?.addEventListener('click', () => send({ t: 'quest', op: 'turnin' }));
  win.querySelector<HTMLButtonElement>('#qn')?.addEventListener('click', () => send({ t: 'close' }));
}

// ---------- login ----------
const lname = $<HTMLInputElement>('lname'), lpass = $<HTMLInputElement>('lpass');
try { lname.value = localStorage.getItem('starhold-name') || ''; } catch { /* private mode */ }
function showLogin(err = '') { $('login').style.display = 'grid'; $('lerr').textContent = err; win.style.display = 'none'; ui = null; lpass.value = ''; }
async function auth(mode: 'login' | 'register') {
  $('lerr').textContent = '';
  if (!lname.value.trim() || !lpass.value) { $('lerr').textContent = 'Enter a pilot name and password.'; return; }
  try { await connect(); } catch (e) { $('lerr').textContent = (e as Error).message; return; }
  send({ t: 'auth', mode, name: lname.value.trim(), pass: lpass.value });
}
$('login').addEventListener('submit', e => { e.preventDefault(); auth('login'); });
$('breg').addEventListener('click', () => auth('register'));
showLogin();
