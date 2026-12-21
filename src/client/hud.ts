// Things pinned over the game view: the quest tracker, the target frame, the timers panel, the shortcuts help,
// the low-health pulse, friend toasts and gentle "what next?" pointers. main.ts feeds it the state each tick.
import { CRAFT, CROPS, ENEMY, OBJ, SKILLS, SKILL_NAME, TANKS, combatLevel, levelOf, maxLevel, type EnemyKind, type PlayerSave, type SkillId } from '../shared/data.ts';
import { COURSES, SHRINE_LVL, WORLDS, type World, type WorldId } from '../shared/world.ts';
import { QUESTS, stepNeed, stepText, stepHint, type Step } from '../shared/quests.ts';
import { GLYPH_WORLD } from '../shared/glyphs.ts';
import { JOB_PICK_LEVEL } from '../shared/jobs.ts';
import { ACTIONS, keyName, prefs, savePrefs } from './settings.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (id: string) => document.getElementById(id)!;
const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 86400 ? `${Math.floor(s / 86400)}d ${Math.floor(s % 86400 / 3600)}h` : s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };

// ---------- the quest tracker ----------
/** The quest the tracker follows: the one you picked, else the main story chapter you are on, else any started quest. */
export function trackedQuest(save: PlayerSave, home: WorldId): string | null {
  const active = (id: string) => !!QUESTS[id] && !!save.quests[id] && !save.quests[id].done;
  if (prefs.track && active(prefs.track)) return prefs.track;
  const ids = Object.keys(QUESTS);
  return ids.find(id => active(id) && QUESTS[id].chain === 'main' && QUESTS[id].world === home)
    ?? ids.find(id => active(id) && QUESTS[id].chain === 'main')
    ?? ids.find(active)
    ?? ids.find(id => QUESTS[id].chain === 'main' && !save.quests[id] && QUESTS[id].requires.every(r => save.quests[r]?.done)) ?? null;
}
export function setTracked(id: string) { prefs.track = id; savePrefs(); }

/** Where on this map the tracked step wants you: a place, a person, a lair, the nearest of an enemy or a node, a course. */
export function stepGoal(s: Step | null, world: World, from: { x: number; y: number } | null): { x: number; y: number; exact: boolean } | null {
  if (!s) return null;
  const nearest = <T extends { x: number; y: number }>(list: T[]) => !list.length ? null : from ? list.reduce((a, b) => Math.hypot(b.x - from.x, b.y - from.y) < Math.hypot(a.x - from.x, a.y - from.y) ? b : a) : list[0];
  switch (s.k) {
    case 'visit': return s.world === world.id ? { x: s.x, y: s.y, exact: true } : null;
    case 'talk': case 'give': { const o = world.objs.find(o => o.type === s.npc); return o ? { x: o.x, y: o.y, exact: true } : null; }
    case 'boss': { const o = world.objs.find(o => o.type === 'lair' && o.boss === s.enemy); return o ? { x: o.x, y: o.y, exact: true } : null; }
    case 'kill': { const n = nearest(world.spawns.filter(sp => sp.kind === s.enemy)); return n ? { x: n.x, y: n.y, exact: false } : null; }
    case 'unseal': case 'cave': { const o = world.objs.find(o => o.cave === s.cave && (o.type === 'cave' || o.type === 'cave_vault')); return o ? { x: o.x, y: o.y, exact: true } : null; }
    case 'gather': { const n = nearest(world.objs.filter(o => !o.hidden && o.type !== 'dig_rubble' && OBJ[o.type].loot?.some(([i]) => i === s.item))); return n ? { x: n.x, y: n.y, exact: false } : null; }
    case 'lap': { const c = world.courses[s.course]?.[0]; return c ? { x: c.x, y: c.y, exact: true } : null; }
    case 'use': case 'plant': case 'list': case 'forge': case 'bank': {
      const type = s.k === 'use' ? s.obj : s.k === 'plant' ? 'hydro' : s.k === 'list' ? 'market' : s.k === 'forge' ? 'fab' : 'locker';
      const n = nearest(world.objs.filter(o => o.type === type)); return n ? { x: n.x, y: n.y, exact: true } : null;
    }
    case 'make': { const st = (['refinery', 'fab', 'galley', 'loom', 'mesh'] as const).find(t => CRAFT[t].some(r => r.out === s.item)); const n = st ? nearest(world.objs.filter(o => o.type === st)) : null; return n ? { x: n.x, y: n.y, exact: true } : null; }
    case 'glyph': case 'glyphs': return null;
    default: return null;
  }
}
export function currentStep(save: PlayerSave, id: string | null): Step | null {
  if (!id) return null; const st = save.quests[id]; if (!st || st.done) return null;
  return QUESTS[id].steps[st.step] ?? null;
}
export function renderTracker(save: PlayerSave | null, home: WorldId, world: World, onClick: () => void) {
  const el = $('tracker');
  if (!save || !prefs.tracker) { el.style.display = 'none'; return; }
  const id = trackedQuest(save, home); if (!id) { el.style.display = 'none'; return; }
  const q = QUESTS[id], st = save.quests[id], s = currentStep(save, id);
  let line: string, prog = '', hint = '';
  if (!st) { line = `Talk to ${OBJ[q.giver].name} ${OBJ[q.giver].where ?? ''} to start it.`.replace(/\s+\./, '.'); }
  else if (s) { line = stepText(s, save); const n = stepNeed(s); if (n > 1) prog = `${st.n}/${n}`; hint = stepHint(s); }
  else { el.style.display = 'none'; return; }
  const where = st && s && !stepGoal(s, world, null) && (s.k === 'visit' || s.k === 'talk' || s.k === 'give') ? (s.k === 'visit' ? WORLDS[s.world].name : '') : '';
  el.style.display = 'block';
  el.innerHTML = `<small>${q.chain === 'main' ? 'Main story' : 'Side quest'} · ${esc(WORLDS[q.world].name)}</small><b>${esc(q.name)}</b><div>${esc(line)}${prog ? ` <em>${prog}</em>` : ''}</div>${hint ? `<p>${esc(hint)}</p>` : ''}${where ? `<p>On ${esc(where)}.</p>` : ''}<span class="tk">Click to show on the map</span>`;
  el.onclick = onClick;
}

// ---------- the target frame ----------
export function renderTarget(t: { kind: EnemyKind; hp: number; mhp?: number } | null) {
  const el = $('target');
  if (!t) { el.style.display = 'none'; return; }
  const E = ENEMY[t.kind], max = t.mhp ?? E.hp, f = Math.max(0, Math.min(1, t.hp / max));
  el.style.display = 'block';
  const face = E.boss ? `<img class="tface" src="portraits/${t.kind}.webp" alt="" onerror="this.remove()">` : '';
  el.innerHTML = `<div class="trow">${face}<div class="tmain"><div class="tn"><b>${esc(E.name)}</b><small>level ${E.lvl}${E.boss ? ' · boss' : ''}</small></div><div class="hb ${f < .25 ? 'low' : ''}"><i style="width:${(f * 100).toFixed(1)}%"></i><span>${Math.max(0, t.hp).toLocaleString()} / ${max.toLocaleString()}</span></div></div></div>`;
}
/** A red pulse round the screen while your health is low. */
export function lowHealth(hp: number, max: number) { $('view').classList.toggle('lowhp', max > 0 && hp / max < .3 && hp > 0); }

// ---------- the timers panel ----------
const nextUtcMidnight = (t: number) => Math.floor(t / 864e5 + 1) * 864e5;
/** Weekly jobs roll over on Mondays at 00:00 UTC (see weekKey in quests.ts). */
const nextWeek = (t: number) => ((Math.floor((t / 864e5 + 3) / 7) + 1) * 7 - 3) * 864e5;
export function renderTimers(save: PlayerSave | null, wb: { world: string; kind: EnemyKind; hp: number; max: number; until: number } | null, nextBoss: number, hydroLvl: number) {
  const el = $('timers');
  if (!save || !prefs.timers) { el.style.display = 'none'; return; }
  const now = Date.now(), rows: [string, string, string?][] = [];
  if (wb) rows.push(['World boss', `${ENEMY[wb.kind].name.replace(/^The /, '')} on ${WORLDS[wb.world as WorldId]?.name ?? wb.world}, ${Math.round(wb.hp / wb.max * 100)}%, leaves in ${left(wb.until - now)}`, 'hot']);
  else if (nextBoss > 0) rows.push(['World boss', nextBoss > now ? `next in about ${left(nextBoss - now)}` : 'any minute now']);
  const plots = save.plots.slice(0, 4 + (hydroLvl >= 30 ? 1 : 0) + (hydroLvl >= 60 ? 1 : 0));
  const grow = plots.filter(Boolean).map(p => { const c = CROPS.find(c => c.seed === p!.seed); return c ? p!.at + c.mins * 60000 : now; });
  if (grow.length) { const ready = grow.filter(t => t <= now).length, next = Math.min(...grow.filter(t => t > now)); rows.push(['Hydroponics', ready ? `${ready} planter${ready === 1 ? '' : 's'} ready to harvest${grow.length > ready ? `, next in ${left(next - now)}` : ''}` : `next crop in ${left(next - now)}`, ready ? 'ok' : undefined]); }
  else if (save.xp.hydro > 0) rows.push(['Hydroponics', `${plots.length} planters empty`]);
  const d = save.jobs.daily, w = save.jobs.weekly;
  if (d.length) rows.push(['Daily jobs', `${d.filter(j => j.done).length}/${d.length} done, new in ${left(nextUtcMidnight(now) - now)}`, d.every(j => j.done) ? 'ok' : undefined]);
  if (w.length) rows.push(['Weekly jobs', `${w.filter(j => j.done).length}/${w.length} done, new in ${left(nextWeek(now) - now)}`, w.every(j => j.done) ? 'ok' : undefined]);
  if (save.bounty) rows.push(['Bounty', `${save.bounty.left} ${ENEMY[save.bounty.kind].name.toLowerCase()}${save.bounty.left === 1 ? '' : 's'} left · streak ${save.bstreak}${(save.bstreak + 1) % 10 === 0 ? ' (next one pays 5×)' : ''}`]);
  else if (save.bstreak || save.xp.bounty) rows.push(['Bounty', `none assigned · streak ${save.bstreak}`]);
  if (!rows.length) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.innerHTML = `<h4>Timers <button aria-label="Hide timers" id="tmx">✕</button></h4>${rows.map(([a, b, c]) => `<div class="${c ?? ''}"><b>${a}</b><span>${esc(b)}</span></div>`).join('')}`;
  $('tmx').onclick = () => { prefs.timers = false; savePrefs(); el.style.display = 'none'; };
}

// ---------- the shortcuts help (?) ----------
export function toggleHelp() {
  const el = $('help');
  if (el.style.display === 'grid') { el.style.display = 'none'; return; }
  el.style.display = 'grid';
  el.innerHTML = `<div class="setbox"><h2>Shortcuts</h2><button class="x" aria-label="Close" onclick="this.closest('#help').style.display='none'">✕</button>
    <div class="keys">${ACTIONS.filter(([a]) => prefs.keys[a]).map(([a, n]) => `<div class="krow"><span>${n}</span><kbd>${keyName(prefs.keys[a])}</kbd></div>`).join('')}
    <div class="krow"><span>Chat</span><kbd>Enter</kbd></div><div class="krow"><span>Close windows</span><kbd>Esc</kbd></div></div>
    <h3>Mouse</h3><ul><li>Click to walk, or to use what you click on. Right-click (long-press on phones) for every option.</li><li>Scroll to zoom. Hover an item to compare it with your gear.</li><li>Right-click a cargo item to lock it, so selling and dropping leave it alone.</li></ul>
    <h3>Chat commands</h3><ul><li><kbd>/w name: message</kbd> whisper, <kbd>/r message</kbd> reply</li><li><kbd>/invite name</kbd>, <kbd>/leave</kbd> groups</li><li><kbd>/inspect name</kbd></li><li><kbd>/mute name</kbd>, <kbd>/unmute name</kbd></li></ul>
    <p class="cap">Change any key in Settings (${keyName(prefs.keys.settings) || 'the ⚙ button'}).</p></div>`;
}

// ---------- "what next?" ----------
let lastTip = '', lastTipAt = 0;
/** One gentle pointer toward something worth doing next, or null. Never the same one twice in ten minutes. */
export function whatNext(save: PlayerSave, home: WorldId): string | null {
  const L = (s: SkillId) => levelOf(save.xp[s] || 0, s), cb = combatLevel(save.xp);
  const tips: string[] = [];
  const nextMain = Object.keys(QUESTS).find(id => QUESTS[id].chain === 'main' && !save.quests[id] && QUESTS[id].requires.every(r => save.quests[r]?.done));
  if (nextMain && !Object.keys(save.quests).some(id => QUESTS[id]?.chain === 'main' && !save.quests[id].done)) { const q = QUESTS[nextMain]; tips.push(`Your next chapter, ${q.name}, is waiting with ${OBJ[q.giver].name}${OBJ[q.giver].where ? ' ' + OBJ[q.giver].where : ''}.`); }
  for (const w of [home, 'kessra', 'vesper', 'zenith', 'umbra'] as WorldId[]) {
    if (w !== 'kessra' && !save.gates.includes(w)) continue;
    const missing = GLYPH_WORLD[w].filter(g => !save.glyphs.includes(g));
    if (!missing.length || !save.agility) continue;
    const need = Math.min(...missing.map(g => SHRINE_LVL[g])), have = L('agility');
    tips.push(have >= need ? `A glyph shrine on ${WORLDS[w].name} is within your reach (Agility ${need}). You know ${GLYPH_WORLD[w].length - missing.length} of ${GLYPH_WORLD[w].length} there.` : need - have <= 5 ? `${WORLDS[w].name}'s next glyph shrine needs Agility ${need}. You're ${have}: ${need - have} more level${need - have === 1 ? '' : 's'}. Try ${Object.values(COURSES).filter(c => c.lvl <= have).sort((a, b) => b.lvl - a.lvl)[0]?.name ?? 'an agility course'}.` : '');
    break;
  }
  if (cb >= JOB_PICK_LEVEL && !save.job) tips.push(`At combat level ${JOB_PICK_LEVEL} you can choose an occupation. Press ${keyName(prefs.keys.job) || 'J'} to see them.`);
  const owned = new Set([save.eq.back, ...save.inv, ...Object.keys(save.bank)].filter(Boolean) as string[]);
  const tank = SKILLS.map(([k]) => k).find(k => L(k) >= maxLevel(k) && maxLevel(k) === 99 && !owned.has(`tank_${k}`) && TANKS.some(t => t.id === `tank_${k}`));
  if (tank) tips.push(`You've mastered ${SKILL_NAME[tank]}: its skill tank is waiting at the Hall of Tanks in Haven Outpost.`);
  if (!save.bounty && cb >= 20) tips.push('Bounty Master Kol, in every outpost, has kill assignments that pay points and credits.');
  const daily = save.jobs.daily.filter(j => !j.done).length; if (daily) tips.push(`You have ${daily} daily job${daily === 1 ? '' : 's'} left (see the Quests tab).`);
  const tip = tips.find(t => t && !(t === lastTip && Date.now() - lastTipAt < 600000));
  if (!tip) return null;
  lastTip = tip; lastTipAt = Date.now(); return tip;
}

// ---------- friend toasts ----------
export function toast(text: string) {
  const box = $('toasts'), d = document.createElement('div'); d.textContent = text; box.append(d);
  setTimeout(() => d.classList.add('out'), 3800); setTimeout(() => d.remove(), 4400);
}
