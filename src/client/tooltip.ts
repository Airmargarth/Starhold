// Item tooltips: what an item does, how it compares with what you are wearing, and where it comes from.
// Any element with data-item="<item id>" gets one on hover (cargo, locker, shops, trades, the market).
import { CHARMS, CRAFT, ENEMY, GEMS, ITEMS, OBJ, PETS, SHOPS, SKILL_NAME, TANKS, WORLD_BOSS, BOUNTY_SHOP, combatStats, gemOf, isNote, levelOf, reqText, unnote, type EquipSlot, type ItemId, type ObjType, type PlayerSave, type Station } from '../shared/data.ts';

const STATION: Record<Station, string> = { fab: 'Fabricator', refinery: 'Refinery', loom: 'Fibre loom', mesh: 'Mesh press', galley: 'Galley stove' };
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

let sources: Map<ItemId, string[]> | null = null;
/** Every way to get each item, built once from the game data. */
function index() {
  if (sources) return sources;
  const m = new Map<ItemId, string[]>(), add = (id: ItemId, s: string) => { const a = m.get(id) ?? []; if (!a.includes(s) && a.length < 6) a.push(s); m.set(id, a); };
  for (const [st, list] of Object.entries(CRAFT) as [Station, typeof CRAFT[Station]][]) for (const r of list) add(r.out, `Made at the ${STATION[st].toLowerCase()} (level ${r.lvl})`);
  for (const o of Object.values(OBJ)) for (const [id] of o.loot ?? []) if (o.skill) add(id, `${o.act === 'Mine' ? 'Mined' : o.act === 'Salvage' ? 'Salvaged' : 'Foraged'} from ${o.name.toLowerCase()} (${SKILL_NAME[o.skill]} ${o.lvl ?? 1})`);
  const byDrop = new Map<ItemId, { n: string; lvl: number; boss: boolean }[]>();
  for (const e of Object.values(ENEMY)) for (const [id] of e.drops) if (id !== 'credits') { const a = byDrop.get(id) ?? []; a.push({ n: e.name, lvl: e.lvl, boss: !!e.boss }); byDrop.set(id, a); }
  for (const [id, list] of byDrop) {
    const bosses = list.filter(x => x.boss), mobs = list.filter(x => !x.boss).sort((a, b) => a.lvl - b.lvl);
    if (bosses.length) add(id, `Dropped by ${bosses.slice(0, 3).map(b => b.n.replace(/^The /, 'the ')).join(', ')}`);
    if (mobs.length) add(id, `Dropped by ${mobs.slice(0, 3).map(b => `${b.n.toLowerCase()}s (level ${b.lvl})`).join(', ')}${mobs.length > 3 ? ' and more' : ''}`);
  }
  for (const [obj, sh] of Object.entries(SHOPS)) for (const [id, price] of sh!.stock) add(id, `Sold by ${sh!.title} for ${price.toLocaleString()} cr${OBJ[obj as ObjType]?.where ? ` ${OBJ[obj as ObjType].where}` : ''}`);
  for (const b of BOUNTY_SHOP) if (b.item) add(b.item, `Bounty Master Kol, for ${b.cost} points`);
  for (const [w, wb] of Object.entries(WORLD_BOSS)) { add(wb!.unique, `A rare drop from ${ENEMY[wb!.kind].name} (world boss)`); add(wb!.mat, `World bosses on ${w[0].toUpperCase() + w.slice(1)}`); }
  for (const [id, , , lo, hi] of CHARMS) add(id, `Very rarely dropped by ordinary enemies of level ${lo}–${hi === 999 ? '150' : hi}`);
  for (const t of TANKS) add(t.id, `The Hall of Tanks in Haven Outpost. ${t.what}`);
  for (const [id, p] of Object.entries(PETS)) add(id, p.from[0].toUpperCase() + p.from.slice(1));
  return sources = m;
}
export function itemSources(id: ItemId): string[] {
  const base = unnote(id), out = [...(index().get(base) ?? [])];
  const g = gemOf(base);
  if (g) out.push(g.type === 'insight' ? 'Only ever found by luck while mining' : g.tier > 1 ? 'Merge three of the tier below in the forge’s Gems tab' : 'Enemies (about 1 in 300), bosses, meteors, space debris and random events');
  if (ITEMS[base].rare && !out.length) out.push('A rare find while gathering');
  if (ITEMS[base].base) out.push(`Upgraded or socketed ${ITEMS[ITEMS[base].base!].name.toLowerCase()} (the forge)`);
  if (!out.length) out.push('Quests, the market board, or other pilots');
  return out;
}

/** The effects line for jewellery, tanks and charms: everything beyond plain stats. */
export function effects(id: ItemId): string[] {
  const it = ITEMS[id], e: string[] = [];
  if (it.xpPct) e.push(`+${it.xpPct}% xp in every skill`);
  if (it.skillXp) e.push(`+${it.skillXp[1]}% ${SKILL_NAME[it.skillXp[0]]} xp`);
  if (it.twice) e.push(`${it.twice}% chance to strike twice`);
  if (it.leech) e.push(`Heals ${it.leech}% of damage dealt`);
  if (it.teleDr) e.push(`${it.teleDr}% less damage from red tiles`);
  if (it.luck) e.push(`Luck +${it.luck}%`);
  if (it.dmgPct) e.push(`Damage +${it.dmgPct}%`);
  if (it.evaPct) e.push(`Evasion +${it.evaPct}%`);
  if (it.eva) e.push(`Evasion +${it.eva}%`);
  if (it.credPct) e.push(`+${it.credPct}% credits from enemies`);
  if (it.gatherPct) e.push(`+${it.gatherPct}% gathering success`);
  if (it.regen) e.push('Slowly restores health');
  if (it.splash) e.push('Flames splash onto nearby enemies');
  if (it.twoHand) e.push('Two-handed');
  for (const gid of it.gems ?? []) if (gid) { const g = gemOf(gid); if (g) e.push(`${GEMS[g.type].name} gem: +${g.val}${g.type === 'focus' ? '' : '%'} ${GEMS[g.type].stat}`); }
  return e;
}

type Stats = ReturnType<typeof combatStats>;
/** Your stats now, and with this item put on in place of what is in its slot. */
function compare(save: PlayerSave, id: ItemId): { now: Stats; then: Stats; slot: EquipSlot; old: ItemId | null } | null {
  const it = ITEMS[id]; if (!it.slot) return null;
  const agi = levelOf(save.xp.agility || 0, 'agility');
  const eq = { ...save.eq }, slot = it.slot, old = eq[slot];
  eq[slot] = id;
  if (slot === 'weapon' && it.twoHand) eq.off = null;
  if (slot === 'off' && save.eq.weapon && ITEMS[save.eq.weapon].twoHand) eq.weapon = null;
  return { now: combatStats(save.xp, save.eq, agi, save.agility), then: combatStats(save.xp, eq, agi, save.agility), slot, old };
}

export function tooltipHtml(id: ItemId, save: PlayerSave | null, qty = 1, extra = ''): string {
  const base = unnote(id), it = ITEMS[base];
  const head = `<b class="${it.rare ? 'rare' : ''}">${esc(it.name)}${isNote(id) ? ' (noted)' : ''}</b>${qty > 1 ? ` <span class="q">× ${qty.toLocaleString()}</span>` : ''}${save?.locked?.includes(base) ? ' <span class="lk">🔒 locked</span>' : ''}`;
  const rows: string[] = [];
  if (it.heal) rows.push(`Heals ${it.heal}`);
  const stats = [it.acc ? `accuracy +${it.acc}` : '', it.pow ? `power +${it.pow}` : '', it.def ? `armour +${it.def}` : '', it.range ? `range ${it.range}` : '', it.spd ? `${(it.spd * .6).toFixed(1)}s per attack` : ''].filter(Boolean);
  if (stats.length) rows.push(stats.join(' · '));
  for (const e of effects(base)) rows.push(e);
  if (it.req && save) { const ok = levelOf(save.xp[it.req[0]] || 0, it.req[0]) >= it.req[1]; rows.push(`<span class="${ok ? 'ok' : 'bad'}">${esc(reqText(base))}</span>`); }
  let cmp = '';
  const c = save && !isNote(id) ? compare(save, base) : null;
  if (c) {
    const d = (label: string, a: number, b: number, digits = 0, better = 1) => {
      const diff = b - a; if (Math.abs(diff) < (digits ? .05 : .5)) return '';
      const good = diff * better > 0; return `<span class="${good ? 'up' : 'down'}">${label} ${diff > 0 ? '+' : ''}${diff.toFixed(digits)}</span>`;
    };
    const parts = [d('Max hit', c.now.maxHit, c.then.maxHit), d('Accuracy', c.now.accuracy / 64, c.then.accuracy / 64), d('Armour', c.now.armour, c.then.armour),
      d('Damage reduction', c.now.dr, c.then.dr, 1), d('Evasion', c.now.evasion, c.then.evasion, 1), d('Attack time', c.now.spd * .6, c.then.spd * .6, 1, -1)].filter(Boolean);
    const vs = c.old ? `vs your ${esc(ITEMS[c.old].name.toLowerCase())}` : `vs an empty ${c.slot === 'off' ? 'offhand' : c.slot} slot`;
    if (save!.eq[c.slot] === base) cmp = '<div class="cmp">You are wearing this.</div>';
    else cmp = `<div class="cmp"><small>${vs}</small>${parts.length ? parts.join('') : '<span>No change to your combat stats</span>'}</div>`;
  }
  const src = itemSources(base).slice(0, 3).map(s => `<li>${esc(s)}</li>`).join('');
  return `${head}${rows.map(r => `<div>${r}</div>`).join('')}${cmp}<div class="src"><small>Where it comes from</small><ul>${src}</ul></div><div class="val">Worth ${it.value.toLocaleString()} cr${qty > 1 ? ` each (${(it.value * qty).toLocaleString()} in all)` : ''}</div>${extra}`;
}

let pinTip: (id: ItemId, qty: number, x: number, y: number) => void = () => {};
/** Phones have no hover: show the tooltip where they tapped, until the next tap anywhere. */
export function showInfo(id: ItemId, qty: number, x: number, y: number) { pinTip(id, qty, x, y); }
/** Shows a tooltip for any [data-item] element under the pointer. */
export function initTooltips(getSave: () => PlayerSave | null) {
  const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip);
  let cur: HTMLElement | null = null;
  const place = (x: number, y: number) => {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = x + 16, top = y + 14;
    if (left + w > innerWidth - 6) left = x - w - 12;
    if (top + h > innerHeight - 6) top = innerHeight - h - 6;
    tip.style.left = Math.max(6, left) + 'px'; tip.style.top = Math.max(6, top) + 'px';
  };
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    if (el === cur) return; cur = el;
    if (!el || !ITEMS[el.dataset.item!]) { tip.style.display = 'none'; return; }
    tip.innerHTML = tooltipHtml(el.dataset.item!, getSave(), Number(el.dataset.qty) || 1);
    tip.style.display = 'block'; place(e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', e => { if (cur && tip.style.display === 'block') place(e.clientX, e.clientY); });
  document.addEventListener('pointerdown', e => {
    // a tap on a shop or market picture (no menu there) shows its info; any other tap closes a shown tooltip
    const el = e.pointerType === 'touch' ? (e.target as HTMLElement).closest<HTMLElement>('img[data-item]') : null;
    if (el && ITEMS[el.dataset.item!]) { setTimeout(() => pinTip(el.dataset.item!, Number(el.dataset.qty) || 1, e.clientX, e.clientY)); return; }
    tip.style.display = 'none'; tip.classList.remove('pinned'); cur = null;
  });
  pinTip = (id, qty, x, y) => {
    tip.innerHTML = tooltipHtml(id, getSave(), qty) + '<div class="tclose">Tap anywhere to close</div>';
    tip.classList.add('pinned'); tip.style.display = 'block'; cur = null;
    if (innerWidth < 640) { tip.style.left = Math.max(6, (innerWidth - tip.offsetWidth) / 2) + 'px'; tip.style.top = Math.max(6, Math.min(y - tip.offsetHeight - 20, innerHeight - tip.offsetHeight - 6)) + 'px'; }
    else place(x, y);
  };
  return { hide: () => { tip.style.display = 'none'; cur = null; } };
}
