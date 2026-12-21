// Things you collect: the collection log, pets, job scrolls, loadouts and achievements.
// Split out of game.ts: each function takes the Game it runs in.
import { ENEMY, EQUIP_SLOTS, PETS, unnote, ITEMS, SKILL_NAME, type EnemyKind, type ItemId, type Job } from '../../shared/data.ts';
import { meta } from '../store.ts';
import { ACHIEVEMENTS, COLLECTABLE } from '../../shared/extras.ts';
import { JOBS, SECRETS } from '../../shared/jobs.ts';
import { type Game, type Player, the } from '../game.ts';
import { questEvent } from './questing.ts';
/** Collection log: the first time (and how many times) you get something notable. */
export function logGet(game: Game, p: Player, id: ItemId, q: number) {
  const b = unnote(id); if (!COLLECTABLE.has(b)) return;
  const first = !p.save.clog[b]; p.save.clog[b] = (p.save.clog[b] || 0) + q; p.dirty = true;
  if (first) game.msg(p, `New collection log entry: ${ITEMS[b].name}.`, 'r');
}

/** Job scrolls: very rare, from bosses, world bosses and the harder Derelict. They can be traded and sold. */
export function rollScroll(game: Game, p: Player, kind: EnemyKind) {
  const E = ENEMY[kind], luck = 1 + p.stats().luck / 100;
  const epic = ['scroll_bulwark', 'scroll_lifeweaver', 'scroll_artificer', 'scroll_pathfinder', 'scroll_deadeye'], legend = ['scroll_voidwalker', 'scroll_lightwarden'];
  let pool: string[] | null = null;
  if (E.world) { if (Math.random() < luck / 250) pool = legend; }
  else if (kind === 'empress') { if (Math.random() < luck / 60) pool = legend; else if (Math.random() < luck / 30) pool = epic; }
  else if (kind === 'overseer_omega') { if (Math.random() < luck / 150) pool = legend; else if (Math.random() < luck / 60) pool = epic; }
  else if (Math.random() < luck / (kind === 'overseer' || kind === 'overseer_mk2' ? 90 : 120)) pool = epic;
  if (!pool) return;
  const id = pool[Math.floor(Math.random() * pool.length)]; game.giveOrBank(p, id); game.send(p, { t: 'rare', item: id });
  game.hub.broadcastAll({ t: 'msg', text: `★★ ${p.name} found a ${ITEMS[id].name}!`, c: 'r' });
}

/** Very rare pets. */
export function rollPet(game: Game, p: Player, pet: string, oneIn: number) {
  if (Math.random() >= (1 + p.stats().luck / 100) / oneIn) return;
  const owned = p.save.pet === pet || p.save.inv.includes(pet) || (p.save.bank[pet] ?? 0) > 0;
  game.giveOrBank(p, pet);
  game.msg(p, owned ? `You have a funny feeling you are being followed... another ${PETS[pet].name} joins you!` : `You have a funny feeling you are being followed... ${PETS[pet].name} wants to come with you! (Summon it from your cargo.)`, 'r');
  game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} found a pet: ${PETS[pet].name}!`, c: 'r' });
}

/** Gear loadouts: save your gear to a slot, or put a saved set on (from cargo, and from the locker when you are at one). */
export function loadout(game: Game, p: Player, op: string, k: number) {
  const L = p.save.loadouts;
  if (op === 'save') { L[k] = { name: L[k]?.name ?? `Set ${k + 1}`, eq: { ...p.save.eq } }; p.dirty = true; return game.msg(p, `Saved your gear to loadout ${k + 1}.`, 'g'); }
  if (op === 'clear') { L[k] = null; p.dirty = true; return; }
  const set = L[k]; if (!set) return game.msg(p, 'That loadout is empty. Save your current gear to it first.');
  const atBank = p.ui === 'bank', eq = p.save.eq, missing: string[] = [];
  const stash = (id: ItemId | null) => { if (!id) return true; if (atBank) { p.save.bank[id] = (p.save.bank[id] || 0) + 1; return true; } return game.addItem(p, id, 1, false); };
  // a two-handed weapon in the set means the offhand comes off first
  const wantW = set.eq.weapon;
  if (wantW && ITEMS[wantW]?.twoHand && eq.off && !set.eq.off) { if (stash(eq.off)) eq.off = null; }
  for (const slot of EQUIP_SLOTS) {
    const want = set.eq[slot]; if (!want || eq[slot] === want) continue;
    const it = ITEMS[want]; if (it.req && p.lvl(it.req[0]) < it.req[1]) { missing.push(`${it.name} (needs ${SKILL_NAME[it.req[0]]} ${it.req[1]})`); continue; }
    const i = p.save.inv.indexOf(want);
    if (i >= 0) { p.save.inv[i] = null; const old = eq[slot]; eq[slot] = want; if (old) { p.save.inv[i] = old; } continue; }
    if (atBank && (p.save.bank[want] ?? 0) > 0) { p.save.bank[want]--; if (!p.save.bank[want]) delete p.save.bank[want]; const old = eq[slot]; eq[slot] = want; stash(old); continue; }
    missing.push(it.name);
  }
  p.dirty = true;
  game.msg(p, missing.length ? `You put on loadout ${k + 1}, but couldn't find: ${missing.join(', ')}.${atBank ? '' : ' (At a locker, loadouts also take gear from storage.)'}` : `You put on loadout ${k + 1}.`, missing.length ? 'w' : 'g');
  questEvent(game, p, { k: 'equip' });
}

/** Achievements are checked every few seconds. */
export function achTick(game: Game, p: Player) {
  // the first check after logging in catches up on everything already done, quietly, in one message
  const first = !p.achReady; p.achReady = true; let n = 0, cr = 0;
  for (const [k, S] of Object.entries(SECRETS)) if (!p.save.stats[`wh_${k}`] && S.trigger(p.save, q => p.lvl(q)) && (meta.jobs[S.job]?.length ?? 0) < JOBS[S.job].cap) { p.save.stats[`wh_${k}`] = 1; p.dirty = true; game.msg(p, S.whisper, 'r'); game.send(p, { t: 'rare', item: 'whisper' }); }
  for (const a of ACHIEVEMENTS) {
    if (p.save.ach.includes(a.id)) continue;
    const [have, need] = a.prog(p.save); if (have < need) continue;
    p.save.ach.push(a.id); p.save.credits += a.credits; p.dirty = true;
    if (first) { n++; cr += a.credits; continue; }
    game.msg(p, `Achievement unlocked: ${a.name}!${a.credits ? ` (+${a.credits.toLocaleString()} credits)` : ''}`, 'r');
    game.send(p, { t: 'rare', item: 'ach' });
    game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} earned the achievement "${a.name}".`, c: 'y' });
  }
  if (n) { game.msg(p, `You earned ${n} achievement${n === 1 ? '' : 's'} for things you had already done (+${cr.toLocaleString()} credits). See your log (L).`, 'r'); game.send(p, { t: 'rare', item: 'ach' }); }
}
