// The side window and the panels that open in it: lockers, shops, crafting, the forge, the market, bounties,
// hydroponics, jobs, quests, trades, the collection log and hiscores.
import { CAVES, CAVE_IDS, type CaveId } from '../shared/caves.ts';
import { TANKS, CRAFT, GEMS, PETS, stacks, unnote, BOUNTY_SHOP, CROPS, plotCount, GEM_TIERS, MAX_SOCKETS, MAX_UPGRADE, gemOf, mergeCost, parseItem, socketCost, upgradeCost, ENEMY, EQUIP_SLOTS, ITEMS, reqText, OBJ, SHOPS, SKILLS, SKILL_NAME, SLOT_NAME, STATION_SKILL, burnChance, combatLevel, maxLevel, type ItemId, type Job, type ObjType, type SkillId, type Station } from '../shared/data.ts';
import { COURSES, SHRINE_LVL, WORLDS, type WorldId } from '../shared/world.ts';
import { QUESTS, jobText, stepHint, stepNeed, stepText, type Step } from '../shared/quests.ts';
import { ADDRESS, GLYPH_NAMES } from '../shared/glyphs.ts';
import { glyphImg } from './glyph.ts';
import { ICON } from './icons.ts';
import { ACHIEVEMENTS, BANK_TABS, COLLECTION, bankTab, collected, type BankTab } from '../shared/extras.ts';
import { COMMON_JOBS, JOBS, JOB_PICK_LEVEL, JOB_SWITCH_COST, RARITY_COLOR, RARITY_NAME, abilitiesOf, jobBonus, jobLevel, type JobId } from '../shared/jobs.ts';
import { sfx } from './audio.ts';
import { PAD_NAMES, PAD_WORLD, type PadId } from '../shared/world.ts';
import { showInfo } from './tooltip.ts';
import { marketSold, trackedId, save, jobHolders, esc, world, count, lvl, pane, lc, name, costText, canPay, market, myName, marketTax, ago, left, qtyAt, trade, ui, win, uiQuest, STATION_TITLE, STATION_HELP, uiNpc, send, showMenu, $, invOptions } from './main.ts';

// NPC dialogue portraits live in public/portraits/<id>.webp. A few object ids share one person
// (Ibo is 'trader'; Kol and Vexa travel between worlds), so map those onto the one portrait.
const PORTRAIT: Partial<Record<ObjType, string>> = { trader: 'ibo', kol_v: 'kol', kol_z: 'kol', kol_u: 'kol', vexa_v: 'vexa', vexa_z: 'vexa' };
export function npcHead(id: ObjType, title: string) {
  return `<div class="npchead"><img src="/portraits/${PORTRAIT[id] ?? id}.webp" alt="" onerror="this.remove()"><h2>${esc(title)}</h2></div>`;
}

export function jobHtml() {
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
/** Everything a skill unlocks, by level, for the unlocks window. */
export function unlocksFor(s: SkillId): { lvl: number; text: string; icon?: string }[] {
  const out: { lvl: number; text: string; icon?: string }[] = [];
  for (const [t, d] of Object.entries(OBJ)) if (d.skill === s && d.lvl) out.push({ lvl: d.lvl, text: `${d.act} ${d.name.toLowerCase()}`, icon: d.loot ? ICON[d.loot[0][0]]?.u : undefined }), void t;
  for (const [st, list] of Object.entries(CRAFT) as [Station, (typeof CRAFT)[Station]][]) if (STATION_SKILL[st] === s) for (const r of list) out.push({ lvl: r.lvl, text: `Make ${ITEMS[r.out].name.toLowerCase()}`, icon: ICON[r.out].u });
  for (const [id, it] of Object.entries(ITEMS)) if (it.req && it.req[0] === s && it.req[1] > 1) out.push({ lvl: it.req[1], text: `${s === 'defence' ? 'Wear' : 'Wield'} ${it.name.toLowerCase()}`, icon: ICON[id].u });
  if (s === 'agility') {
    for (const c of Object.values(COURSES)) out.push({ lvl: c.lvl, text: `Run the ${c.name} (${WORLDS[c.world].name}, near ${c.near})` });
    SHRINE_LVL.forEach((L, g) => out.push({ lvl: L, text: `Glyph shrine: ${GLYPH_NAMES[g]} (${WORLDS[g < 9 ? 'kessra' : g < 18 ? 'vesper' : 'zenith'].name})`, icon: glyphImg(g, '#8ad8ff', 28) }));
    out.push({ lvl: 1, text: 'Every level: walk a little faster (5× at 99) and dodge a little more often' });
  }
  if (s === 'agility' || s === 'arch') for (const c of Object.values(CAVES)) out.push({ lvl: s === 'arch' ? c.arch : c.agil, text: s === 'arch' ? `Unseal ${c.name} (needs Agility ${c.agil} too), near ${c.near}` : `Squeeze into ${c.name}, near ${c.near}` });
  if (s === 'arch') out.push({ lvl: 1, text: 'The first find at each new dig site is worth far more than the rest' });
  if (s === 'hull') out.push({ lvl: 1, text: 'Every level: one more point of health' });
  if (s === 'hydro') { for (const c of CROPS) out.push({ lvl: c.lvl, text: `Grow ${c.name.toLowerCase()} (${c.mins >= 60 ? `${c.mins / 60} h` : `${c.mins} min`})`, icon: ICON[c.seed].u }); out.push({ lvl: 30, text: 'A fifth planter' }, { lvl: 60, text: 'A sixth planter' }); }
  if (s === 'bounty') { out.push({ lvl: 1, text: 'Bounties from Kol, matched to your combat level' }, { lvl: 60, text: 'Boss bounties (bosses you have beaten before)' }); out.push({ lvl: 1, text: 'Every 10 levels: more points per bounty' }); }
  if (s === 'attack' || s === 'ranged') out.push({ lvl: 1, text: 'Every level: hit more often' });
  if (s === 'strength') out.push({ lvl: 1, text: 'Every level: hit harder in melee' });
  return out.sort((a, b) => a.lvl - b.lvl);
}
/** One line for a step: what to do, how far along you are, and a hint. */
export function stepLine(s: Step, n: number) {
  const need = stepNeed(s), prog = s.k === 'give' ? Object.entries(s.items).map(([i, q]) => `${Math.min(count(i), q)}/${q}`).join(', ') : need > 1 ? `${Math.min(n, need)}/${need}` : '';
  const hint = stepHint(s);
  return `<li class="step">${esc(stepText(s, save!))}${prog ? ` (${prog})` : ''}${hint ? `<br><span class="hint">${esc(hint)}</span>` : ''}</li>`;
}
export function questBox(id: string) {
  const d = QUESTS[id], st = save!.quests[id];
  const locked = d.requires.some(r => !save!.quests[r]?.done);
  const body = !st ? `<p class="cap">${locked ? `Finish ${d.requires.map(r => QUESTS[r].name).join(', ')} first.` : `Talk to ${OBJ[d.giver].name} ${OBJ[d.giver].where ?? ''}.`} <span class="hint">${esc(d.rec)}</span></p>`
    : st.done ? `<p class="cap done">Complete. ${esc(d.summary)}</p>`
      : `<ul>${stepLine(d.steps[st.step], st.n)}</ul><p class="cap">Step ${st.step + 1} of ${d.steps.length}. ${esc(d.rec)}</p>`;
  const trk = st && !st.done ? `<button class="trk ${trackedId === id ? 'on' : ''}" data-track="${id}" title="Show this quest in the tracker">${trackedId === id ? 'Tracking' : 'Track'}</button>` : '';
  return `<div class="q"><h3>${esc(d.name)}${st?.done ? ' ✓' : ''}${trk}</h3>${body}</div>`;
}
/** Names for objects that depend on what they hold: lairs, shrines, obstacles, debris. */
export function objName(o: { type: ObjType; cave?: CaveId; risk?: number; boss?: string; glyph?: number; course?: string; debris?: number }) {
  if (o.type === 'cave' && o.cave) { const C = CAVES[o.cave]; return `${C.name} (Archaeology ${C.arch} · Agility ${C.agil})`; }
  if (o.type === 'lair' && o.boss) return `Lair of ${ENEMY[o.boss as keyof typeof ENEMY].name}`;
  if (o.type === 'shrine') return `Glyph shrine (Agility ${SHRINE_LVL[o.glyph!]})`;
  if (o.course) return `${OBJ[o.type].name} (${COURSES[o.course].name}, Agility ${COURSES[o.course].lvl})`;
  if (o.type === 'stargate' && world.id === 'kessra' && !save?.raised.includes('kessra')) return 'Buried ring';
  if (o.type === 'supergate' && !save?.raised.includes('vesper')) return 'Buried Super Spacegate';
  return OBJ[o.type].name;
}
export function objExamine(o: { type: ObjType; cave?: CaveId; risk?: number; glyph?: number; debris?: number }) {
  if (o.type === 'shrine') return save?.glyphs.includes(o.glyph!) ? `The glyph ${GLYPH_NAMES[o.glyph!]}. You know this one.` : OBJ.shrine.examine;
  if (o.type === 'cave' && o.cave) { const s = save?.caves[o.cave], C = CAVES[o.cave]; return s?.open ? `${C.blurb} You have cleared it ${s.clears} time${s.clears === 1 ? '' : 's'}.` : `A crack packed with old stone${s?.dig ? ` (${s.dig}/${C.digs} cleared)` : ''}. Unsealing it takes Archaeology ${C.arch}; squeezing through takes Agility ${C.agil}.`; }
  if (o.risk) return 'A long jump to a ledge. You are more likely to slip here, but there is something on the other side.';
  if (o.type === 'debris') return save?.debris.includes(o.debris!) ? 'You already emptied this pod.' : OBJ.debris.examine;
  return OBJ[o.type].examine;
}

export function craftRows(st: Station) {
  const skill = STATION_SKILL[st], L = lvl(skill);
  const rows = CRAFT[st].map((r, i) => ({ r, i, lvlOk: L >= r.lvl, matOk: Object.entries(r.need).every(([n, q]) => count(n) >= q) }))
    .filter(x => !pane.onlyCan || (x.lvlOk && x.matOk));
  if (!rows.length) return '<p>Nothing you can make right now. Gather or refine more materials.</p>';
  return rows.map(({ r, i, lvlOk, matOk }) => {
    const ok = lvlOk && matOk, it = ITEMS[r.out];
    const mats = Object.entries(r.need).map(([n, q]) => `<span class="${count(n) >= q ? 'have' : 'miss'}">${q} ${esc(lc(name(n)))}</span>`).join(', ');
    const stat = (it.def ? ` · +${it.def} armour` : it.range ? ` · +${it.pow} power, range ${it.range}` : it.pow ? ` · +${it.pow} power` : it.heal ? ` · heals ${it.heal}` : '') + (it.req ? ` · ${esc(reqText(r.out))}` : '');
    const burn = st === 'galley' && lvlOk ? ` · ${Math.round(burnChance(L, r.lvl) * 100)}% burn` : '';
    return `<div class="row ${lvlOk ? '' : 'locked'}"><img src="${ICON[r.out].u}" alt=""><div class="t">${esc(it.name)}<small><span class="${lvlOk ? 'have' : 'miss'}">Level ${r.lvl}</span> · ${mats} · ${r.xp} xp${stat}${burn}</small></div><button class="btn ${ok ? '' : 'off'}" data-m="${i}" data-n="1">1</button><button class="btn alt ${ok ? '' : 'off'}" data-m="${i}" data-n="28">All</button></div>`;
  }).join('');
}
export function forgeHtml() {
  const inv = save!.inv, weapons = inv.map((id, i) => [id, i] as const).filter(([id]) => id && parseItem(id));
  if (pane.forgeSel !== null && !(inv[pane.forgeSel] && parseItem(inv[pane.forgeSel]!))) pane.forgeSel = null;
  if (pane.forgeSel === null && weapons.length) pane.forgeSel = weapons[0][1];
  let h = `<p>Upgrade a weapon from your cargo (up to +${MAX_UPGRADE}: each level adds 4% damage and 3% accuracy), drill up to ${MAX_SOCKETS} sockets, and set gems in them. Unequip a weapon first to work on it.</p>`;
  if (!weapons.length) return h + '<p class="cap">No weapons in your cargo.</p>';
  h += `<div class="bank">${weapons.map(([id, i]) => `<button data-fs="${i}" class="${pane.forgeSel === i ? 'sel' : ''}" title="${esc(name(id!))}"><img src="${ICON[id!].u}" alt="${esc(name(id!))}"></button>`).join('')}</div>`;
  const id = inv[pane.forgeSel!]!, it = ITEMS[id], v = parseItem(id)!;
  h += `<h3>${esc(it.name)}</h3><p class="cap">+${it.pow} power, +${it.acc ?? 0} accuracy${it.range ? `, range ${it.range}` : ''}${it.twoHand ? ' · two-handed' : ''}</p>`;
  if (v.upg < MAX_UPGRADE) { const c = upgradeCost(id); h += `<div class="row"><div class="t">Upgrade to +${v.upg + 1}<small>${costText(c.credits, c.need)}</small></div><button class="btn ${canPay(c.credits, c.need) ? '' : 'off'}" data-fo="upgrade:${pane.forgeSel}">Upgrade</button></div>`; }
  else h += '<p class="cap">Fully upgraded.</p>';
  if (v.gems.length < MAX_SOCKETS) { const c = socketCost(id); h += `<div class="row"><div class="t">Drill socket ${v.gems.length + 1}<small>${costText(c.credits, c.need)}</small></div><button class="btn ${canPay(c.credits, c.need) ? '' : 'off'}" data-fo="socket:${pane.forgeSel}">Drill</button></div>`; }
  v.gems.forEach((g, k) => { const o = g ? gemOf(g) : null;
    h += `<div class="row">${g ? `<img src="${ICON[g].u}" alt="">` : ''}<div class="t">Socket ${k + 1}<small>${o ? `${esc(name(g!))}: +${o.val}% ${GEMS[o.type].stat}` : 'Empty'}</small></div>${g ? `<button class="btn alt ${save!.credits >= 300 ? '' : 'off'}" data-fo="remove:${pane.forgeSel}:${k}">Remove (300 cr)</button>` : ''}</div>`; });
  const gems = inv.map((g, i) => [g, i] as const).filter(([g]) => g && gemOf(g));
  if (v.gems.includes(null)) h += gems.length ? `<p>Click a gem to set it in the empty socket:</p><div class="bank">${gems.map(([g, i]) => `<button data-fo="insert:${pane.forgeSel}:${i}" title="${esc(name(g!))}"><img src="${ICON[g!].u}" alt="${esc(name(g!))}"></button>`).join('')}</div>` : '<p class="cap">No gems in your cargo. Gems drop rarely from enemies, bosses, meteors and random events.</p>';
  return h;
}
export function gemsHtml() {
  const have = new Map<ItemId, number[]>(); save!.inv.forEach((g, i) => { if (g && gemOf(g)) have.set(g, [...(have.get(g) ?? []), i]); });
  let h = `<p>Merge three identical gems into one of the next tier. Gems go in weapon sockets (Upgrade & sockets tab).</p><table class="gt"><tr><th>Gem</th>${GEM_TIERS.map(t => `<th>${t}</th>`).join('')}</tr>${Object.entries(GEMS).map(([k, g]) => `<tr><td style="color:${g.color}">${g.name}<small>${g.stat}</small></td>${g.vals.map(v => `<td>+${v}%</td>`).join('')}</tr>`).join('')}</table>`;
  if (!have.size) return h + '<p class="cap">You have no gems in your cargo yet.</p>';
  for (const [g, slots] of have) { const o = gemOf(g)!, ok = slots.length >= 3 && o.tier < 5 && save!.credits >= mergeCost(o.tier);
    h += `<div class="row"><img src="${ICON[g].u}" alt=""><div class="t">${esc(name(g))} × ${slots.length}<small>+${o.val}% ${GEMS[o.type].stat}${o.tier < 5 ? ` · merge 3 for ${mergeCost(o.tier).toLocaleString()} cr → +${GEMS[o.type].vals[o.tier]}%` : ' · top tier'}</small></div>${o.tier < 5 ? `<button class="btn ${ok ? '' : 'off'}" data-fo="merge:${slots[0]}">Merge</button>` : ''}</div>`; }
  return h;
}
export function marketHtml() {
  const mine = market.filter(l => l.seller === myName), q = pane.marketQ.toLowerCase();
  const rows = (pane.marketTab === 'mine' ? mine : market.filter(l => l.seller !== myName && (!q || name(l.item).toLowerCase().includes(q) || l.seller.toLowerCase().includes(q)))).slice(0, 150);
  return `<h2>Market board</h2><p>Buy from other pilots, or click an item in your cargo to list it. You get paid even while you're offline (a ${marketTax * 100}% fee goes to the station). Bigger amounts arrive as notes.</p>
  <div class="tabs2"><button data-mt="buy" class="${pane.marketTab === 'buy' ? 'on' : ''}">Browse (${market.length - mine.length})</button><button data-mt="mine" class="${pane.marketTab === 'mine' ? 'on' : ''}">My listings (${mine.length}/10)</button></div>
  ${pane.marketTab === 'buy' ? `<div class="banktop"><input id="mq" type="search" placeholder="Search items or sellers" value="${esc(pane.marketQ)}" aria-label="Search the market"></div>` : ''}
  ${rows.map(l => `<div class="row"><img src="${ICON[l.item].u}" alt="" data-item="${l.item}"><div class="t">${esc(name(l.item))} × ${l.qty.toLocaleString()}<small><b class="have">${l.price.toLocaleString()} cr</b> each · ${esc(l.seller)} · ${ago(l.at)}${marketSold[l.item] ? ` · last sold ${marketSold[l.item].price.toLocaleString()} (${ago(marketSold[l.item].at)})` : ''}${ITEMS[l.item].value ? ` · shops pay ${ITEMS[l.item].value.toLocaleString()}` : ''}</small></div>${pane.marketTab === 'mine' ? `<button class="btn alt" data-mc="${l.id}">Cancel</button>` : `<button class="btn ${save!.credits >= l.price ? '' : 'off'}" data-mb="${l.id}" data-n="1">Buy 1</button>${l.qty > 1 ? `<button class="btn alt" data-mb="${l.id}" data-n="x">Buy X</button>` : ''}`}</div>`).join('') || `<p class="cap">${pane.marketTab === 'mine' ? 'You have nothing listed. Click an item in your cargo to sell it.' : 'Nothing for sale right now.'}</p>`}`;
}
export function bountyHtml() {
  const b = save!.bounty, L = lvl('bounty');
  return `${npcHead('kol', 'Bounty Master Kol')}<p class="say">"${b ? `Still ${b.left} to go. Don't come back empty-handed.` : 'Looking for work? I have targets that need hunting.'}"</p>
  <div class="row"><div class="t">${b ? `Hunt ${b.total} × ${esc(ENEMY[b.kind].name.replace(/^The /, ''))}` : 'No bounty'}<small>${b ? `${b.total - b.left}/${b.total} done${ENEMY[b.kind].boss ? ' (a boss bounty)' : ''}` : 'Ask Kol for one. Bounties suit your combat and Bounty levels.'}</small></div>${b ? '' : '<button class="btn" id="bnew">New bounty</button>'}</div>
  ${b ? `<div class="jb"><i style="width:${(b.total - b.left) / b.total * 100}%"></i></div>` : ''}
  <p>Bounty level <b>${L}</b> · <b>${save!.bpts}</b> points · streak <b>${save!.bstreak}</b>. Every kill on your bounty trains Bounty; every bounty pays points and credits, and every 10th in a row pays 5× the points.</p>
  <h3>Spend points</h3>${BOUNTY_SHOP.map(it => `<div class="row">${it.item ? `<img src="${ICON[it.item].u}" alt="">` : ''}<div class="t">${esc(it.name)}<small>${esc(it.desc)}</small></div><button class="btn ${save!.bpts >= it.cost ? '' : 'off'}" data-bb="${it.id}">${it.cost} pts</button></div>`).join('')}`;
}
export function hydroHtml() {
  const L = lvl('hydro'), n = plotCount(L), now = Date.now();
  const seeds = save!.inv.map((id, i) => [id, i] as const).filter(([id]) => id && CROPS.some(c => c.seed === unnote(id)));
  return `<h2>Hydroponics bay</h2><p>Hydroponics level <b>${L}</b>. Your planters are the same at every bay, and crops keep growing while you're offline. Click a seed in your cargo to plant it. Seeds come from foraging, Botanist Fen and Kol.</p>
  <div class="plots">${Array.from({ length: 6 }, (_, k) => {
    if (k >= n) return `<div class="plot locked"><b>Planter ${k + 1}</b><small>Unlocks at Hydroponics ${k === 4 ? 30 : 60}</small></div>`;
    const pl = save!.plots[k]; if (!pl) return `<div class="plot"><b>Planter ${k + 1}</b><small>Empty</small></div>`;
    const c = CROPS.find(x => x.seed === pl.seed)!, end = pl.at + c.mins * 60000, f = Math.min(1, (now - pl.at) / (c.mins * 60000)), ready = now >= end;
    return `<div class="plot ${ready ? 'ready' : ''}"><img src="${ICON[c.crop].u}" alt=""><b>${esc(c.name)}</b><div class="jb"><i style="width:${f * 100}%;background:${c.color}"></i></div><small>${ready ? 'Ready!' : left(end - now)}</small>${ready ? `<button class="btn" data-hv="${k}">Harvest</button>` : ''}</div>`;
  }).join('')}</div>
  ${seeds.length ? `<h3>Your seeds</h3><div class="bank">${seeds.map(([id, i]) => `<button data-pl="${i}" title="${esc(name(id!))}"><img src="${ICON[id!].u}" alt="${esc(name(id!))}">${stacks(id) ? `<b>${qtyAt(i)}</b>` : ''}</button>`).join('')}</div>` : ''}
  <h3>Crops</h3><table class="gt"><tr><th>Seed</th><th>Level</th><th>Grows</th><th>Yield</th></tr>${CROPS.map(c => `<tr class="${L >= c.lvl ? '' : 'dim'}"><td>${esc(c.name)}</td><td>${c.lvl}</td><td>${c.mins >= 60 ? `${c.mins / 60}h` : `${c.mins}m`}</td><td>${c.yield[0]}–${c.yield[1]}+</td></tr>`).join('')}</table>`;
}
export function offerList(o: { items: ItemId[]; qs?: number[]; credits: number }, mine: boolean) {
  const items = o.items.map((id, i) => { const q = o.qs?.[i] ?? 1; return `<button ${mine && trade!.stage === 1 ? `data-un="${i}"` : 'disabled'} data-item="${id}" data-qty="${q}"><img src="${ICON[id].u}" alt="${esc(name(id))}">${q > 1 ? `<b>${q.toLocaleString()}</b>` : ''}</button>`; }).join('');
  // what the offer is worth at shop prices (plus last market prices where known), so lopsided trades stand out
  const shop = o.items.reduce((a, id, i) => a + ITEMS[id].value * (o.qs?.[i] ?? 1), 0);
  const mkt = o.items.reduce((a, id, i) => a + (marketSold[unnote(id)]?.price ?? ITEMS[id].value) * (o.qs?.[i] ?? 1), 0);
  return `<div class="bank">${items || '<p>Nothing yet.</p>'}</div><p>${o.credits ? `+ ${o.credits.toLocaleString()} credits` : 'No credits'}</p><p class="tv">Worth ${(shop + o.credits).toLocaleString()} cr at shop prices${mkt !== shop ? `, about ${(mkt + o.credits).toLocaleString()} at recent market prices` : ''}</p>`;
}
export function drawWin() {
  if (!ui && pane.local && save) return drawLocal();
  if (!ui || !save || (ui === 'trade' && !trade)) { win.style.display = 'none'; return; }
  win.style.display = 'block'; let h = '';
  if (ui === 'bank') {
    const all = (Object.entries(save.bank) as [ItemId, number][]).filter(([id, q]) => q > 0 && ITEMS[id]);
    const e = all.filter(([id]) => (pane.bankT === 'all' || bankTab(id) === pane.bankT) && (!pane.bankQ || name(id).toLowerCase().includes(pane.bankQ.toLowerCase())));
    h = `<h2>Storage locker</h2><p>Click a stored item to take one out; right-click for 5, 10, X or all. Click cargo to put it in.</p>
    <div class="banktop"><input id="bq" type="search" placeholder="Search the locker" value="${esc(pane.bankQ)}" aria-label="Search the locker"><button class="btn ${pane.bankNoted ? '' : 'alt'}" id="bnote" aria-pressed="${pane.bankNoted}" title="Take items out as stackable notes: one cargo slot holds any amount. Good for selling and trading in bulk.">${pane.bankNoted ? 'Withdraw: notes' : 'Withdraw: items'}</button></div>
    <div class="tabs2">${BANK_TABS.map(([k, n]) => `<button data-bt="${k}" class="${pane.bankT === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="bank">${e.length ? e.map(([id, q]) => `<button data-w="${id}" data-item="${id}" data-qty="${q}"><img src="${ICON[id].u}" alt="${esc(name(id))}"><b>${q}</b></button>`).join('') : `<p>${all.length ? 'Nothing matches.' : 'Empty.'}</p>`}</div><button class="btn" id="depall">Deposit all cargo</button>`;
  }
  if (ui === 'shop') {
    const shopId = (uiQuest || 'trader') as ObjType, shop = SHOPS[shopId as keyof typeof SHOPS] ?? SHOPS.trader!;
    h = `${npcHead(shopId, shop.title)}<p class="say">"${esc(shop.greeting)}"</p>${shop.stock.map(([id, p]) => `<div class="row"><img src="${ICON[id].u}" alt="" data-item="${id}"><div class="t">${esc(name(id))}<small>${esc(ITEMS[id].examine)}${ITEMS[id].req ? ' ' + esc(reqText(id)) + '.' : ''}</small></div><button class="btn ${save!.credits < p ? 'off' : ''}" data-b="${id}">${p.toLocaleString()} cr</button></div>`).join('')}<p>Click cargo to sell one. Right-click to sell all of a kind.</p>${(() => { const v = save!.inv.reduce((a, id) => a + (id ? ITEMS[id].value : 0), 0); const armed = Date.now() - pane.sellConfirm < 4000; return v ? `<button class="btn ${armed ? '' : 'alt'}" id="sellcargo">${armed ? `Click again to sell everything for ${v.toLocaleString()} cr` : `Sell all cargo (${v.toLocaleString()} cr)`}</button>` : ''; })()}`;
  }
  if (ui === 'gate') {
    const known = new Set(save.glyphs), book = (Object.keys(ADDRESS) as WorldId[]).filter(w => w !== world.id && save!.addresses.includes(w));
    const sup = uiQuest === 'supergate';
    h = `<h2>${sup ? 'Super Spacegate' : 'Spacegate'}</h2><p>Dial a seven-glyph address. You can only use glyphs you have learned at the shrines (${known.size}/26).</p>
    <div class="addr">${Array.from({ length: 7 }, (_, i) => pane.dialSel[i] !== undefined ? `<img src="${glyphImg(pane.dialSel[i], '#6ab8ff', 36)}" alt="${GLYPH_NAMES[pane.dialSel[i]]}" title="${GLYPH_NAMES[pane.dialSel[i]]}">` : '<span class="slot"></span>').join('')}</div>
    <div class="dial">${Array.from({ length: 26 }, (_, g) => `<button data-g="${g}" class="${known.has(g) ? '' : 'off'} ${pane.dialSel.includes(g) ? 'sel' : ''}" ${known.has(g) ? '' : 'disabled'} title="${known.has(g) ? GLYPH_NAMES[g] : 'Not learned yet'}" aria-label="${known.has(g) ? GLYPH_NAMES[g] : 'Unknown glyph'}"><img src="${glyphImg(g, known.has(g) ? '#c8f0ff' : '#3a4a6a', 34)}" alt=""></button>`).join('')}</div>
    <div class="two"><button class="btn ${pane.dialSel.length === 7 ? '' : 'off'}" id="dialgo">Dial</button><button class="btn alt" id="dialclr">Clear</button></div>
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
    const tabs = st === 'fab' ? `<div class="tabs2">${(['make', 'forge', 'gems'] as const).map(t => `<button class="${pane.fabTab === t ? 'on' : ''}" data-ft="${t}">${{ make: 'Make', forge: 'Upgrade & sockets', gems: 'Gems' }[t]}</button>`).join('')}</div>` : '';
    if (st === 'fab' && pane.fabTab === 'forge') h = `<h2>Fabricator</h2>${tabs}${forgeHtml()}`;
    else if (st === 'fab' && pane.fabTab === 'gems') h = `<h2>Fabricator</h2>${tabs}${gemsHtml()}`;
    else h = `<h2>${STATION_TITLE[st]}</h2>${tabs}<p>${SKILL_NAME[STATION_SKILL[st]]} level ${lvl(STATION_SKILL[st])}. ${STATION_HELP[st]}</p>
    <label class="chk"><input type="checkbox" id="onlycan" ${pane.onlyCan ? 'checked' : ''}> Only show what I can make now</label>${craftRows(st)}`;
  }
  if (ui === 'quest' && uiQuest && QUESTS[uiQuest]) {
    const d = QUESTS[uiQuest], st = save.quests[uiQuest], npc = uiNpc ?? d.giver, who = OBJ[npc].name;
    const reward = `<p>Reward: ${d.reward.credits.toLocaleString()} credits${d.reward.items.length ? ', ' + d.reward.items.map(i => lc(name(i))).join(', ') : ''}${d.reward.xp.length ? ', ' + d.reward.xp.map(([s, x]) => `${x.toLocaleString()} ${SKILL_NAME[s]} xp`).join(', ') : ''}${d.unlock?.agility ? ', and the Agility skill' : ''}${d.unlock?.gate ? `, and the way to ${WORLDS[d.unlock.gate].name}` : ''}.</p>`;
    const step = st && !st.done ? d.steps[st.step] : null;
    if (!st) h = `${npcHead(npc, who)}<h3>${esc(d.name)} <small class="hint">${d.chain === 'main' ? 'Main story' : 'Side quest'} · ${esc(d.rec)}</small></h3><p class="say">"${esc(d.intro)}"</p><ul>${d.steps.map(s => `<li>${esc(stepText(s, save!))}</li>`).join('')}</ul>${reward}<button class="btn" id="qa">I'll do it</button> <button class="btn alt" id="qn">Not now</button>`;
    else if (st.done) h = `${npcHead(npc, who)}<h3>${esc(d.name)} ✓</h3><p class="say">"${esc(d.outro)}"</p><button class="btn alt" id="qn">Thanks</button>`;
    else if (step && step.k === 'kit') {
      const kit = (k: string, items: ItemId[], title: string, blurb: string) => `<button class="kit" data-kit="${k}"><span class="ki">${items.map(i => `<img src="${ICON[i].u}" alt="">`).join('')}</span><b>${title}</b><small>${blurb}</small></button>`;
      h = `${npcHead(npc, who)}<h3>${esc(d.name)}</h3><p class="say">"Pick your kit. You can always make the others later at the fabricator."</p><div class="kits">
        ${kit('blade', ['ferrite_blade', 'ferrite_dagger'], 'Blade and dagger', 'Fast melee: your dagger strikes right after your blade. The most damage to one target.')}
        ${kit('gun', ['ferrite_pistol', 'ferrite_sight'], 'Pistol and sight', 'Shoot from range and stay out of reach. Trains Ranged.')}
        ${kit('shield', ['ferrite_blade', 'ferrite_shield'], 'Blade and shield', 'Steady melee: the most armour, the fewest knockouts.')}</div>`;
    }
    else if (step && (step.k === 'talk' || step.k === 'give') && step.npc === npc) {
      const ready = step.k === 'talk' || Object.entries(step.items).every(([i, q]) => count(i) >= q);
      h = `${npcHead(npc, who)}<h3>${esc(d.name)}</h3><p class="say">"${esc(step.k === 'give' && !ready ? `I still need ${stepText(step, save!).replace(/^Bring /, '').replace(/ to .*$/, '')}.` : step.say)}"</p>${step.k === 'give' ? `<ul>${stepLine(step, st.n)}</ul>` : ''}${ready ? `<button class="btn" id="qc">${step.k === 'give' ? 'Hand it over' : 'Continue'}</button>` : '<button class="btn alt" id="qn">Back to work</button>'}`;
    } else h = `${npcHead(npc, who)}<h3>${esc(d.name)}</h3><p class="say">"Keep at it. You know what to do."</p><ul>${step ? stepLine(step, st.n) : ''}</ul><button class="btn alt" id="qn">Back to work</button>`;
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
    const id = b.dataset.w as ItemId, w = (n: number) => () => send({ t: 'withdraw', item: id, n, noted: pane.bankNoted });
    const x = () => { const v = Math.floor(Number(prompt(`How many ${name(id).toLowerCase()}?`, '100'))); if (v > 0) w(v)(); };
    b.onclick = w(1);
    b.oncontextmenu = e => { e.preventDefault(); const k = pane.bankNoted ? ' as notes' : ''; showMenu([{ v: 'Withdraw 1', n: name(id), f: w(1) }, { v: `Withdraw 5${k}`, n: name(id), f: w(5) }, { v: `Withdraw 10${k}`, n: name(id), f: w(10) }, { v: `Withdraw X${k}`, n: name(id), f: x }, { v: `Withdraw all${k}`, n: name(id), f: w(1e9) }, { v: 'Info', n: `${name(id)}: stats, compare, where from`, f: () => showInfo(id, save!.bank[id] ?? 1, e.clientX, e.clientY) }], e.clientX, e.clientY, name(id)); };
  });
  win.querySelectorAll<HTMLButtonElement>('[data-bt]').forEach(b => b.onclick = () => { pane.bankT = b.dataset.bt as BankTab; drawWin(); });
  win.querySelector<HTMLButtonElement>('#bnote')?.addEventListener('click', () => { pane.bankNoted = !pane.bankNoted; drawWin(); });
  win.querySelector<HTMLInputElement>('#bq')?.addEventListener('input', ev => { pane.bankQ = (ev.target as HTMLInputElement).value; const pos = (ev.target as HTMLInputElement).selectionStart; drawWin(); const q = $<HTMLInputElement>('bq'); q.focus(); q.setSelectionRange(pos, pos); });
  win.querySelector<HTMLButtonElement>('#sellcargo')?.addEventListener('click', () => {
    if (Date.now() - pane.sellConfirm > 4000) { pane.sellConfirm = Date.now(); drawWin(); setTimeout(drawWin, 4100); return; }
    pane.sellConfirm = 0; send({ t: 'sellCargo' });
  });
  win.querySelector<HTMLButtonElement>('#depall')?.addEventListener('click', () => send({ t: 'depositAll' }));
  win.querySelectorAll<HTMLButtonElement>('[data-b]').forEach(b => b.onclick = () => send({ t: 'buy', item: b.dataset.b as ItemId }));
  win.querySelectorAll<HTMLButtonElement>('[data-g]').forEach(b => b.onclick = () => { const g = Number(b.dataset.g); if (pane.dialSel.length < 7 && !pane.dialSel.includes(g)) { pane.dialSel.push(g); sfx.click(); drawWin(); } });
  win.querySelector('#dialclr')?.addEventListener('click', () => { pane.dialSel = []; drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-book]').forEach(b => b.onclick = () => { pane.dialSel = ADDRESS[b.dataset.book as WorldId].slice(); drawWin(); });
  win.querySelector('#dialgo')?.addEventListener('click', () => { if (pane.dialSel.length === 7) { send({ t: 'dial', glyphs: pane.dialSel }); pane.dialSel = []; } });
  win.querySelectorAll<HTMLButtonElement>('[data-go]').forEach(b => b.onclick = () => { send({ t: 'travel', to: b.dataset.go! }); sfx.level(); });
  win.querySelectorAll<HTMLButtonElement>('[data-m]').forEach(b => b.onclick = () => send({ t: 'craft', station: ui as Station, idx: Number(b.dataset.m), n: Number(b.dataset.n) }));
  win.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach(b => b.onclick = () => send({ t: 'tank', id: b.dataset.tk! }));
  win.querySelectorAll<HTMLButtonElement>('[data-mt]').forEach(b => b.onclick = () => { pane.marketTab = b.dataset.mt as 'buy' | 'mine'; drawWin(); });
  win.querySelector<HTMLInputElement>('#mq')?.addEventListener('input', ev => { pane.marketQ = (ev.target as HTMLInputElement).value; const pos = (ev.target as HTMLInputElement).selectionStart; drawWin(); const q = $<HTMLInputElement>('mq'); q.focus(); q.setSelectionRange(pos, pos); });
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
  win.querySelectorAll<HTMLButtonElement>('[data-ft]').forEach(b => b.onclick = () => { pane.fabTab = b.dataset.ft as typeof pane.fabTab; drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-fs]').forEach(b => b.onclick = () => { pane.forgeSel = Number(b.dataset.fs); drawWin(); });
  win.querySelectorAll<HTMLButtonElement>('[data-fo]').forEach(b => b.onclick = () => { const [op, a, c] = b.dataset.fo!.split(':'); send({ t: 'forge', op: op as 'upgrade', slot: Number(a), ...(op === 'insert' ? { gem: Number(c) } : op === 'remove' ? { idx: Number(c) } : {}) }); });
  win.querySelector<HTMLInputElement>('#onlycan')?.addEventListener('change', e => { pane.onlyCan = (e.target as HTMLInputElement).checked; drawWin(); });
  win.querySelector<HTMLButtonElement>('#qa')?.addEventListener('click', () => send({ t: 'quest', op: 'accept', q: uiQuest! }));
  win.querySelector<HTMLButtonElement>('#qc')?.addEventListener('click', () => send({ t: 'quest', op: 'continue', q: uiQuest! }));
  win.querySelectorAll<HTMLButtonElement>('[data-kit]').forEach(b => b.onclick = () => send({ t: 'quest', op: 'kit', q: uiQuest!, kit: b.dataset.kit as 'blade' | 'gun' | 'shield' }));
  win.querySelector<HTMLButtonElement>('#qn')?.addEventListener('click', () => send({ t: 'close' }));
  win.querySelectorAll<HTMLButtonElement>('[data-un]').forEach(b => b.onclick = () => send({ t: 'trade', op: 'unoffer', idx: Number(b.dataset.un) }));
  win.querySelector('#crf')?.addEventListener('submit', e => { e.preventDefault(); send({ t: 'trade', op: 'credits', amount: Math.max(0, Math.floor(Number($<HTMLInputElement>('cramt').value) || 0)) }); });
  win.querySelector<HTMLButtonElement>('#tacc')?.addEventListener('click', () => send({ t: 'trade', op: 'accept' }));
  win.querySelector<HTMLButtonElement>('#tdec')?.addEventListener('click', () => send({ t: 'trade', op: 'decline' }));
}

/** Windows the client opens by itself: a skill's unlocks, or another pilot's levels. */
export function drawLocal() {
  if (!pane.local || !save) return;
  let h = '';
  if (pane.local.kind === 'unlocks') {
    const s = pane.local.skill, L = lvl(s), list = unlocksFor(s);
    h = `<h2>${SKILL_NAME[s]} unlocks</h2><p>You are level ${L}${s === 'agility' && !save.agility ? ' (the Veyl have not taught you yet)' : ''}. Up to ${maxLevel(s)}.</p>${list.map(u => `<div class="ul ${u.lvl <= L ? 'done' : ''}"><b>${u.lvl}</b>${u.icon ? `<img src="${u.icon}" alt="">` : ''}<span>${esc(u.text)}</span></div>`).join('') || '<p>Nothing to unlock.</p>'}`;
  } else if (pane.local.kind === 'job') {
    h = jobHtml();
  } else if (pane.local.kind === 'log') {
    const tab = pane.local.tab, n = collected(save), tot = COLLECTION.reduce((a, c) => a + c.items.length, 0);
    h = `<h2>Pilot log</h2><div class="tabs2"><button data-lt="col" class="${tab === 'col' ? 'on' : ''}">Collection log (${n}/${tot})</button><button data-lt="ach" class="${tab === 'ach' ? 'on' : ''}">Achievements (${save.ach.length}/${ACHIEVEMENTS.length})</button><button data-lt="jour" class="${tab === 'jour' ? 'on' : ''}">Journal (${save.tablets.length}/${CAVE_IDS.length})</button></div>`;
    if (tab === 'jour') h += `<p class="cap">Lore tablets from the Deep Places. Each sealed cave holds one.</p>` + CAVE_IDS.map(c => { const C = CAVES[c], got = save!.tablets.includes(c), sv = save!.caves[c]; return `<h3>${got ? esc(C.tablet.title) : 'Not found yet'} <small>${esc(C.name)} · Archaeology ${C.arch} · Agility ${C.agil}${sv?.clears ? ` · cleared ${sv.clears}×${sv.flawless ? ', once without a slip' : ''}` : ''}</small></h3>${got ? C.tablet.text.map(t => `<p>${esc(t)}</p>`).join('') : `<p class="cap">${esc(C.name)} is near ${esc(C.near)}.</p>`}`; }).join('');
    else
    if (tab === 'col') {
      const kc = Object.entries(save.kc).filter(([, v]) => v > 0);
      h += COLLECTION.map(c => `<h3>${c.title} <small>${c.items.filter(i => save!.clog[i]).length}/${c.items.length}</small></h3><div class="bank clog">${c.items.map(i => { const got = save!.clog[i] ?? 0; return `<button disabled class="${got ? '' : 'miss'}" title="${esc(name(i))}${got ? ` × ${got}` : ' (not found yet)'}${ITEMS[i].pet ? `\nFrom: ${esc(PETS[i].from)}` : ''}"><img src="${ICON[i].u}" alt="${esc(name(i))}">${got > 1 ? `<b>${got}</b>` : ''}</button>`; }).join('')}</div>`).join('')
        + `<h3>Boss kills</h3><p>${kc.length ? kc.map(([k, v]) => `${esc(ENEMY[k as keyof typeof ENEMY]?.name ?? k)}: <b>${v}</b>`).join(' · ') : 'None yet.'}</p>`;
    } else {
      h += ACHIEVEMENTS.map(a => { const done = save!.ach.includes(a.id), [have, need] = a.prog(save!); return `<div class="job ${done ? 'done' : ''}"><b>${esc(a.name)}</b>${done ? ' ✓' : ''} · ${esc(a.desc)}<div class="jb"><i style="width:${Math.min(100, have / need * 100)}%"></i></div><small>${done ? 'Done' : `${have.toLocaleString()}/${need.toLocaleString()}`}${a.credits ? ` · reward ${a.credits.toLocaleString()} credits` : ''}</small></div>`; }).join('');
    }
  } else if (pane.local.kind === 'hiscores') {
    const L = pane.local, sk = L.skill, rows = L.rows ? [...L.rows].sort((a, b) => sk === 'total' ? b.total - a.total || b.xp - a.xp : sk === 'cb' ? b.cb - a.cb : (b.lv[sk] ?? 0) - (a.lv[sk] ?? 0)) : null;
    h = `<h2>Hiscores</h2><label class="chk">Rank by <select id="hssk"><option value="total">Total level</option><option value="cb">Combat level</option>${SKILLS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
    ${rows ? `<table class="gt hs"><tr><th>#</th><th>Pilot</th><th>${sk === 'total' ? 'Total' : sk === 'cb' ? 'Combat' : SKILL_NAME[sk as SkillId]}</th><th>Combat</th></tr>${rows.map((r, i) => `<tr class="${r.name === myName ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${sk === 'total' ? r.total : sk === 'cb' ? r.cb : r.lv[sk]}</td><td>${r.cb}</td></tr>`).join('')}</table>` : '<p>Loading…</p>'}`;
  } else {
    const d = pane.local.data;
    h = `<h2>${esc(d.name)}</h2><p>Combat level <b>${d.cb}</b>. Total level ${Object.values(d.levels).reduce((a, b) => a + b, 0)}.</p>
    <div class="insp">${SKILLS.map(([k, n]) => `<div>${n}<b>${k === 'agility' && !d.agility ? '–' : d.levels[k]}</b></div>`).join('')}</div>
    <h3>Gear</h3><div class="bank">${EQUIP_SLOTS.map(sl => d.eq[sl] ? `<button disabled title="${esc(SLOT_NAME[sl])}: ${esc(name(d.eq[sl]!))}"><img src="${ICON[d.eq[sl]!].u}" alt="${esc(name(d.eq[sl]!))}"></button>` : '').join('') || '<p>Nothing equipped.</p>'}</div>
    <div class="two"><button class="btn" id="insinv">Invite to group</button><button class="btn alt" id="insfr">Add friend</button></div>`;
  }
  win.style.display = 'block';
  win.innerHTML = `<button class="x" aria-label="Close">✕</button>` + h;
  win.querySelector<HTMLButtonElement>('.x')!.onclick = () => { pane.local = null; win.style.display = 'none'; };
  win.querySelectorAll<HTMLButtonElement>('[data-jp]').forEach(b => b.onclick = () => { const k = b.dataset.jp!; if (save?.job && !confirm(`Change to ${JOBS[k as JobId].name} for ${JOB_SWITCH_COST.toLocaleString()} credits?`)) return; send({ t: 'job', op: 'pick', id: k }); });
  win.querySelector('#jab')?.addEventListener('click', () => { if (confirm('Really give up your job? Someone else may take the place.')) send({ t: 'job', op: 'abandon' }); });
  win.querySelectorAll<HTMLButtonElement>('[data-lt]').forEach(b => b.onclick = () => { pane.local = { kind: 'log', tab: b.dataset.lt as 'col' | 'ach' | 'jour' }; drawWin(); });
  const hs = win.querySelector<HTMLSelectElement>('#hssk'); if (hs && pane.local.kind === 'hiscores') { hs.value = pane.local.skill; hs.onchange = () => { if (pane.local?.kind === 'hiscores') { pane.local.skill = hs.value; drawWin(); } }; }
  if (pane.local.kind === 'inspect') { const n = pane.local.data.name; win.querySelector('#insinv')?.addEventListener('click', () => send({ t: 'group', op: 'invite', name: n })); win.querySelector('#insfr')?.addEventListener('click', () => send({ t: 'friend', op: 'add', name: n })); }
}
