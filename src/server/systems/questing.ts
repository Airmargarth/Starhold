// Quests, daily and weekly jobs.
// Split out of game.ts: each function takes the Game it runs in.
import { ITEMS, OBJ, SHOPS, SKILL_NAME, type EnemyKind, type ItemId, type Job, type ObjType, type SkillId } from '../../shared/data.ts';
import { WORLDS, cheb } from '../../shared/world.ts';
import { QUESTS, dayKey, jobText, lastDoneFor, makeJobs, questFor, stepNeed, stepText, weekKey } from '../../shared/quests.ts';
import { GLYPH_WORLD } from '../../shared/glyphs.ts';
import { type Game, type Player, the, lcFirst } from '../game.ts';
/** Something happened that a quest step might be waiting for. */
export function questEvent(game: Game, p: Player, ev: { k: 'gather' | 'make'; item: ItemId } | { k: 'kill' | 'boss'; enemy: EnemyKind } | { k: 'lap'; course: string } | { k: 'equip' | 'eat' | 'bank' }) {
  for (const [id, st, s] of [...game.active(p)]) {
    const hit = s.k === ev.k && (
      ev.k === 'gather' || ev.k === 'make' ? (s as { item: ItemId }).item === ev.item
        : ev.k === 'kill' || ev.k === 'boss' ? (s as { enemy: EnemyKind }).enemy === ev.enemy
          : ev.k === 'lap' ? (s as { course: string }).course === ev.course : true);
    if (!hit) continue;
    st.n++; p.dirty = true;
    const need = stepNeed(s);
    if (st.n >= need) advance(game, p, id);
    else game.msg(p, `${QUESTS[id].name}: ${stepText(s, p.save)} (${st.n}/${need})`, 'g');
  }
}

export function advance(game: Game, p: Player, id: string) {
  const d = QUESTS[id], st = p.save.quests[id];
  st.step++; st.n = 0; p.dirty = true;
  if (st.step >= d.steps.length) return completeQuest(game, p, id);
  game.msg(p, `${d.name}: next, ${lcFirst(stepText(d.steps[st.step], p.save))}.`, 'g');
  autoSteps(game, p, id);
}

/** Steps that may already be done when you reach them, like knowing enough glyphs. */
export function autoSteps(game: Game, p: Player, id: string) {
  const d = QUESTS[id], st = p.save.quests[id]; if (!st || st.done) return;
  const s = d.steps[st.step]; if (!s) return;
  if (s.k === 'glyph' && p.save.glyphs.length >= s.n) advance(game, p, id);
  else if (s.k === 'glyphs' && GLYPH_WORLD[s.world].every(g => p.save.glyphs.includes(g))) advance(game, p, id);
}

export function completeQuest(game: Game, p: Player, id: string) {
  const d = QUESTS[id], st = p.save.quests[id];
  st.done = true; p.save.credits += d.reward.credits;
  for (const [s, x] of d.reward.xp) game.gainXp(p, s, x);
  for (const it of d.reward.items) game.giveOrBank(p, it);
  game.msg(p, `Quest complete: ${d.name}! You receive ${d.reward.credits.toLocaleString()} credits${d.reward.items.length ? ' and ' + d.reward.items.map(i => ITEMS[i].name.toLowerCase()).join(', ') : ''}.`, 'y');
  game.hub.broadcastAll({ t: 'msg', text: `${p.name} has completed ${d.name}!`, c: 'y' });
  const u = d.unlock;
  if (u?.address) for (const w of u.address) if (!p.save.addresses.includes(w)) p.save.addresses.push(w);
  if (u?.raise && !p.save.raised.includes(u.raise)) p.save.raised.push(u.raise);
  if (u?.gate && !p.save.gates.includes(u.gate)) {
    p.save.gates.push(u.gate);
    game.msg(p, `The way to ${WORLDS[u.gate].name} is open. Dial its address at the spacegate.`, 'y');
    game.hub.broadcastAll({ t: 'msg', text: `${p.name} has opened the way to ${WORLDS[u.gate].name}!`, c: 'y' });
  }
  p.dirty = true;
}

export function startQuest(game: Game, p: Player, id: string) {
  const d = QUESTS[id];
  p.save.quests[id] = { step: 0, n: 0 }; p.dirty = true;
  game.msg(p, `Quest started: ${d.name}. ${stepText(d.steps[0], p.save)}.`, 'g');
  if (d.unlock?.agility && !p.save.agility) {
    p.save.agility = true;
    game.msg(p, 'Ilun touches your shoulder, and a faint light settles around you. You can now train Agility.', 'y');
  }
  autoSteps(game, p, id);
}

/** Talk to someone: a step that needs them comes first, then a quest they offer, then their shop. */
export function talk(game: Game, p: Player, npc: ObjType) {
  for (const [id, , s] of game.active(p)) if ((s.k === 'talk' || s.k === 'give') && s.npc === npc) return game.setUi(p, 'quest', id, npc);
  const offer = questFor(npc, p.save);
  if (offer) return game.setUi(p, 'quest', offer, npc);
  if (SHOPS[npc]) return game.setUi(p, 'shop', npc);
  const last = lastDoneFor(npc, p.save);
  if (last) return game.setUi(p, 'quest', last, npc);
  const busy = [...game.active(p)].find(([id]) => QUESTS[id].giver === npc);
  if (busy) return game.setUi(p, 'quest', busy[0], npc);
  game.msg(p, `${OBJ[npc].name} has nothing for you right now.`);
}

export function questOp(game: Game, p: Player, id: string, op: string) {
  const d = QUESTS[id], st = p.save.quests[id];
  if (op === 'accept') {
    if (st || questFor(p.uiNpc!, p.save) !== id) return;
    startQuest(game, p, id); game.setUi(p, null); return;
  }
  if (op === 'continue' && st && !st.done) {
    const s = d.steps[st.step];
    if ((s.k !== 'talk' && s.k !== 'give') || s.npc !== p.uiNpc) return;
    if (s.k === 'give') {
      if (!game.hasAll(p, s.items)) return game.msg(p, "You don't have everything yet.", 'w');
      for (const [n, c] of Object.entries(s.items)) game.removeItem(p, n, c);
    }
    advance(game, p, id);
    game.setUi(p, 'quest', id, p.uiNpc); // redraw: next step, or the thank-you
  }
}

export function checkVisits(game: Game, p: Player) {
  for (const [id, , s] of [...game.active(p)]) if (s.k === 'visit' && s.world === game.mapId && cheb(p.x, p.y, s.x, s.y) <= s.r) advance(game, p, id);
}

// ---------- daily and weekly jobs ----------
export function ensureJobs(game: Game, p: Player) {
  const j = p.save.jobs, d = dayKey(), w = weekKey();
  if (j.day !== d) { j.day = d; j.daily = makeJobs(p.save, p.name, d, false); p.dirty = true; }
  if (j.week !== w) { j.week = w; j.weekly = makeJobs(p.save, p.name, w, true); p.dirty = true; }
}

export function jobEvent(game: Game, p: Player, kind: Job['kind'], target: string) {
  ensureJobs(game, p);
  for (const job of [...p.save.jobs.daily, ...p.save.jobs.weekly]) {
    if (job.done || job.kind !== kind || job.target !== target) continue;
    job.have++; p.dirty = true;
    if (job.have < job.n) { if (job.have % 5 === 0) game.msg(p, `Job: ${jobText(job)} (${job.have}/${job.n})`); continue; }
    job.done = true; p.save.credits += job.credits;
    const skill: SkillId = job.kind === 'kill' || job.kind === 'boss' ? (p.stats().ranged ? 'ranged' : p.save.style) : job.skill;
    game.gainXp(p, skill, job.xp);
    game.msg(p, `Job done: ${jobText(job)}! You earn ${job.credits.toLocaleString()} credits and ${job.xp.toLocaleString()} bonus ${SKILL_NAME[skill]} xp.`, 'y');
  }
}
