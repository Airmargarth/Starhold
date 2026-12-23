// Occupations: picking and claiming jobs, abilities, and the protections and growth they give.
// Split out of game.ts: each function takes the Game it runs in.
import { powerScale, rollHit, gradedId, ITEMS, combatLevel, type ItemId } from '../../shared/data.ts';
import { DIRS, cheb, los, type WorldObj } from '../../shared/world.ts';
import { meta, touchMeta } from '../store.ts';
import { COMMON_JOBS, HEIR_CAP, HEIR_GROWTH, JOBS, JOB_PICK_LEVEL, JOB_SWITCH_COST, SCROLLS, SECRETS, abilitiesOf, jobLevel, type AbilityId, type JobId } from '../../shared/jobs.ts';
import { type Game, type Player, pick, the } from '../game.ts';
// ---------- occupations ----------
export function jobXp(game: Game, p: Player, amt: number) {
  if (!p.save.job) return; const before = jobLevel(p.save); p.save.jxp += Math.round(amt); p.dirty = true;
  const L = jobLevel(p.save); if (L > before) { game.msg(p, `Your ${JOBS[p.save.job as JobId].name} level is now ${L}.`, 'g'); if (L % 25 === 0 || L === 99) game.hub.broadcastAll({ t: 'msg', text: `${p.name} reached ${JOBS[p.save.job as JobId].name} level ${L}!`, c: 'y' }); }
}

export function jobOp(game: Game, p: Player, op: string, id?: string) {
  const cur = game.job(p), cb = combatLevel(p.save.xp);
  if (op === 'holders') return game.send(p, { t: 'jobs', holders: meta.jobs });
  if (op === 'pick') {
    if (!id || !COMMON_JOBS.includes(id as JobId)) return;
    if (cb < JOB_PICK_LEVEL) return game.msg(p, `You can take up an occupation at combat level ${JOB_PICK_LEVEL}.`, 'w');
    if (cur && JOBS[cur].rarity !== 'common') return game.msg(p, `You are a ${JOBS[cur].name}. Give that up first if you really want a common job.`, 'w');
    if (cur === id) return;
    if (cur) { if (p.save.credits < JOB_SWITCH_COST) return game.msg(p, `Changing occupation costs ${JOB_SWITCH_COST.toLocaleString()} credits.`, 'w'); p.save.credits -= JOB_SWITCH_COST; }
    p.save.job = id; p.dirty = true; p.cds = {};
    game.msg(p, `You are now a ${JOBS[id as JobId].name}. Your abilities are on the bar at the bottom of the screen (keys 1 and 2).`, 'y');
    return game.sendCds(p);
  }
  if (op === 'abandon') {
    if (!cur || JOBS[cur].rarity === 'common') return;
    game.releaseJob(p.name, cur); p.save.job = JOBS[cur].base ?? null; p.dirty = true; p.cds = {};
    game.msg(p, `You give up being the ${JOBS[cur].name}. Its place is free for someone else.`, 'w');
    game.hub.broadcastAll({ t: 'msg', text: `★ A place for ${JOBS[cur].name} is free again: ${p.name} gave it up.`, c: 'y' });
  }
}

/** Claim a limited job, if a place is free. */
export function claimJob(game: Game, p: Player, id: JobId) {
  const J = JOBS[id], list = meta.jobs[id] ??= [];
  if (list.includes(p.name)) return true;
  if (list.length >= J.cap) { game.msg(p, `All the places for ${J.name} are taken (${list.join(', ')}).`, 'w'); return false; }
  const cur = game.job(p); if (cur && JOBS[cur].rarity !== 'common') game.releaseJob(p.name, cur);
  list.push(p.name); touchMeta(); p.save.job = id; p.dirty = true; p.cds = {};
  game.send(p, { t: 'rare', item: 'job' });
  game.msg(p, `You are now the ${J.name}! (${J.rarity === 'unique' ? 'The only one there is.' : `${list.length}/${J.cap} places taken.`})`, 'r');
  game.hub.broadcastAll({ t: 'msg', text: `★★ ${p.name} has become ${J.rarity === 'unique' ? 'the one and only' : 'a'} ${J.name}, a ${J.rarity} job!`, c: 'r' });
  game.sendCds(p); return true;
}

export function readScroll(game: Game, p: Player, id: ItemId) {
  const j = SCROLLS[id]; if (!j) return; const J = JOBS[j], cur = game.job(p);
  if (combatLevel(p.save.xp) < JOB_PICK_LEVEL) return game.msg(p, `You need combat level ${JOB_PICK_LEVEL} to understand game scroll.`, 'w');
  if (J.base && cur !== J.base) return game.msg(p, `This scroll answers only to a ${JOBS[J.base].name}. (You could sell or trade it.)`, 'w');
  if (cur === j) return game.msg(p, `You already are a ${J.name}.`);
  if (claimJob(game, p, j)) game.removeItem(p, id, 1);
}

export function secret(game: Game, p: Player, o: WorldObj) {
  const S = SECRETS[o.type as keyof typeof SECRETS]; if (!S) return;
  const J = JOBS[S.job];
  if (!S.trigger(p.save, k => p.lvl(k))) return game.msg(p, S.locked);
  if (game.job(p) === S.job) return game.msg(p, 'It recognises you.');
  const list = meta.jobs[S.job] ?? [];
  if (list.length >= J.cap) return game.msg(p, `It stirs, then falls still. ${J.cap === 1 ? `${list[0]} already carries game power.` : 'Every place for game power is taken.'}`, 'w');
  if (!game.hasAll(p, S.need)) return game.msg(p, `It wakes and waits. It wants: ${Object.entries(S.need).map(([i, n]) => `${n} × ${ITEMS[i].name.toLowerCase()}`).join(', ')}.`, 'y');
  game.ask(p, `Become the ${J.name}?`, `${J.desc} This is a ${J.rarity} job${J.cap === 1 ? ' that only one pilot can hold' : ` with ${J.cap} places`}. It replaces your current occupation, and it goes back to the pool if you stay away for 30 days. The offering will be used up.`, 'Accept', 'Not yet', () => {
    if (!game.hasAll(p, S.need)) return;
    if (claimJob(game, p, S.job)) for (const [i, n] of Object.entries(S.need)) game.removeItem(p, i, n);
  });
}

/** Use a job ability. */
export function ability(game: Game, p: Player, id: AbilityId) {
  const ab = abilitiesOf(p.save).find(a => a.id === id); if (!ab) return;
  if ((p.cds[id] ?? 0) > game.tk) return;
  const j = game.job(p)!, L = jobLevel(p.save), epic = JOBS[j].rarity === 'epic';
  const fx = (c: string) => game.broadcast({ t: 'fx', id, x: p.x, y: p.y, c });
  if (id === 'taunt') {
    const R = epic ? 9 : 6; let n = 0;
    for (const e of game.enemies) if (!e.dead && !e.owner && cheb(e.x, e.y, p.x, p.y) <= R) { e.target = p.id; n++; }
    p.tauntUntil = game.tk + 8; fx('#ff6b4a'); jobXp(game, p, 30 + n * 20);
    game.msg(p, n ? `You roar a challenge. ${n} ${n === 1 ? 'enemy turns' : 'enemies turn'} on you.` : 'You roar a challenge. Nothing answers.');
  } else if (id === 'triage') {
    let healed = 0;
    for (const q of game.near(p, epic ? 8 : 6)) { const h = Math.min(q.maxHp - q.save.hp, Math.round((q.maxHp * .08 + L / 3) * (epic ? 2 : 1))); if (h > 0) { q.save.hp += h; healed += h; q.dirty = true; if (q !== p) game.msg(q, `${p.name} patches you up (+${h}).`, 'g'); } }
    fx('#7dffb0'); jobXp(game, p, 20 + healed * 2);
  } else if (id === 'turret') {
    const n = epic ? 2 : 1, spots = DIRS.map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number]).filter(([x, y]) => game.world.passable(x, y) && !game.turrets.some(t => t.x === x && t.y === y));
    for (let k = 0; k < n && k < spots.length; k++) game.turrets.push({ x: spots[k][0], y: spots[k][1], owner: p.id, until: game.tk + 25, next: game.tk + 1, max: Math.round((5 + L / 4) * powerScale(L) * (epic ? 1.6 : 1)) });
    fx('#ffd25a');
  } else if (id === 'dash') { p.hasteUntil = game.tk + (epic ? 9 : 6); fx('#8ad8ff'); }
  else if (id === 'mark') {
    const t = p.action?.type === 'fight' ? p.action.e : game.enemies.filter(e => !e.dead && (!e.owner || e.owner === p.id) && cheb(e.x, e.y, p.x, p.y) <= 8).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0];
    if (!t) return game.msg(p, 'Nothing nearby to mark.');
    t.markUntil = game.tk + 15; t.markPct = epic ? 25 : 15; game.broadcast({ t: 'fx', id, x: t.x, y: t.y, c: '#ff4a4a' }); jobXp(game, p, 40);
  } else if (id === 'phase') { p.phaseUntil = game.tk + 5; fx('#b48aff'); }
  else if (id === 'aegis') { for (const q of game.near(p, 8)) { q.aegisUntil = game.tk + 6; if (q !== p) game.msg(q, `${p.name} raises the Aegis of Light over you.`, 'g'); } fx('#ffe08a'); jobXp(game, p, 60); }
  else if (id === 'shatter') { p.shatterUntil = game.tk + 10; fx('#ffb35a'); }
  else if (id === 'armory') { p.armoryUntil = game.tk + 10; fx('#ffb35a'); game.msg(p, 'Every weapon you ever forged answers your call!', 'r'); }
  p.cds[id] = game.tk + ab.cd; game.sendCds(p);
}

export function jobTick(game: Game) {
  game.turrets = game.turrets.filter(t => game.tk < t.until && game.players.has(t.owner));
  for (const t of game.turrets) {
    if (game.tk < t.next) continue;
    const own = game.players.get(t.owner)!, e = game.enemies.filter(e => !e.dead && (!e.owner || e.owner === own.id) && cheb(e.x, e.y, t.x, t.y) <= 7 && los(game.world, t.x, t.y, e.x, e.y)).sort((a, b) => cheb(a.x, a.y, t.x, t.y) - cheb(b.x, b.y, t.x, t.y))[0];
    if (!e) continue;
    t.next = game.tk + 3;
    const d = Math.min(e.hp, Math.round((1 + Math.floor(Math.random() * t.max)) * (e.markUntil && e.markUntil >= game.tk ? 1 + (e.markPct ?? 0) / 100 : 1)));
    e.hp -= d; e.dmg.set(own.id, (e.dmg.get(own.id) || 0) + d); game.splats.push({ on: 'e', id: e.id, d }); game.broadcast({ t: 'fx', id: 'shot', x: t.x, y: t.y, c: '#ffd25a', tx: e.x, ty: e.y });
    if (e.target === null) e.target = own.id;
    jobXp(game, own, d * 1.5);
    if (e.hp <= 0) game.kill(e, own);
  }
  for (const p of game.players.values()) {
    if (game.tk % 5 === 0 && p.save.hp > 0 && p.save.hp < p.maxHp) { const rg = p.stats().regen; if (rg) { p.save.hp = Math.min(p.maxHp, p.save.hp + rg); p.dirty = true; } }
    if (p.armoryUntil >= game.tk && p.action?.type === 'fight') { const e = p.action.e; if (!e.dead && cheb(e.x, e.y, p.x, p.y) <= 6) { const d = Math.min(e.hp, rollHit(p.stats().maxHit * .4)); e.hp -= d; e.dmg.set(p.id, (e.dmg.get(p.id) || 0) + d); game.splats.push({ on: 'e', id: e.id, d }); if (e.hp <= 0) game.kill(e, p); } }
    if (p.save.job === 'lightwarden' && game.tk % 5 === 0) for (const q of game.near(p, 6)) if (q.save.hp < q.maxHp) { q.save.hp = Math.min(q.maxHp, q.save.hp + Math.max(1, Math.round(q.maxHp * .015))); q.dirty = true; }
  }
}

/** Damage after job protections: Taunt, Aegis, the Warden's aura, the Engineer's shield (red tiles) and Phase (red tiles). */
export function jobShield(game: Game, p: Player, dmg: number, tele: boolean) {
  if (!dmg) return 0;
  const j = game.job(p); let k = 1;
  if (p.tauntUntil >= game.tk) k *= j === 'bulwark' ? .55 : .7;
  if (p.aegisUntil >= game.tk) k *= .4;
  const mates = game.near(p, 6);
  if (mates.some(q => q.save.job === 'lightwarden')) k *= .95;
  if (tele) {
    if (p.phaseUntil >= game.tk) return 0;
    const td = p.stats().teleDr; if (td) k *= 1 - Math.min(40, td) / 100;
    const eng = mates.map(q => q.save.job === 'artificer' ? .2 + .15 * Math.min(1, jobLevel(q.save) / 99) : q.save.job === 'engineer' ? .1 + .1 * Math.min(1, jobLevel(q.save) / 99) : 0);
    k *= 1 - Math.max(0, ...eng);
  }
  return Math.max(1, Math.round(dmg * k));
}

/** Medics: save a pilot from being knocked out. */
export function stabilise(game: Game, p: Player) {
  for (const q of game.near(p, 6)) {
    const j = q.save.job; if (j !== 'medic' && j !== 'lifeweaver') continue;
    if (q.stabiliseAt > game.tk) continue;
    q.stabiliseAt = game.tk + (j === 'lifeweaver' ? 50 : 100); p.save.hp = 1;
    game.msg(p, q === p ? 'You stabilise yourself just in time!' : `${q.name} stabilises you just in time!`, 'g');
    if (q !== p) game.msg(q, `You saved ${p.name} from being knocked out.`, 'g');
    jobXp(game, q, 300); return true;
  }
  return false;
}

/** The Heir of the First Forge: gear they make can come out graded, and each good piece makes them stronger. */
export function heirGrade(game: Game, p: Player, out: ItemId): ItemId {
  if (p.save.job !== 'heir' || !ITEMS[out].slot) return out;
  const r = Math.random() / (1 + jobLevel(p.save) / 200 + p.stats().luck / 100);
  const g = r < .015 ? 4 : r < .08 ? 3 : r < .25 ? 2 : r < .6 ? 1 : 0;
  if (!g) return out;
  const id = gradedId(out, g, p.name), h = p.save.heir; h.g[g] = (h.g[g] || 0) + 1;
  const grow = HEIR_GROWTH[g];
  if (grow) { const k = (['acc', 'pow', 'def'] as const)[Math.floor(Math.random() * 3)]; h[k] = Math.min(HEIR_CAP, h[k] + grow); game.msg(p, `The forge answers you: your ${k === 'acc' ? 'accuracy' : k === 'pow' ? 'power' : 'armour'} grows by ${grow} for good (${h[k]}/${HEIR_CAP}).`, 'r'); }
  jobXp(game, p, [0, 60, 150, 400, 1500][g]); p.dirty = true;
  if (g >= 3) game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name}, Heir of the First Forge, has forged ${g === 4 ? 'a Legendary' : 'an Epic'} item: ${ITEMS[id].name}!`, c: g === 4 ? 'r' : 'y' });
  if (g === 4 && h.g[4] === 3) game.msg(p, 'Three Legendary works. Your forged weapons will now answer your call: you have learned Armory.', 'r');
  return id;
}
