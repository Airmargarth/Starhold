// Offline balance check for the boss arenas. A crew of bots fights each boss; whenever red tiles appear under a bot,
// it runs for the nearest safe tile a tick later, as a person would (at its real walking speed), then goes back to fighting. It eats when low.
// Each fight runs twice: once with the Agility the story expects by then, once without Agility, to show how much
// dodging matters for the later bosses.
// Usage: npx tsx scripts/boss-sim.ts
process.env.DATA_DIR = '/tmp/starhold-sim';
import { Game, type Player } from '../src/server/game.ts';
import { ENEMY, freshSave, xpFor, type EnemyKind, type SkillId } from '../src/shared/data.ts';
import { DIRS, W } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

const fake = () => ({ readyState: 1, send() {}, close() {} }) as unknown as WebSocket;
interface Crew { boss: EnemyKind; n: number; lvl: number; ag: number; gear: string; weapon: string; food: string }
const FIGHTS: Crew[] = [
  { boss: 'queen', n: 3, lvl: 42, ag: 20, gear: 'xenite', weapon: 'xenite_lance', food: 'spore_pie' },
  { boss: 'warden', n: 4, lvl: 58, ag: 30, gear: 'cryonite', weapon: 'cryonite_lance', food: 'frostberry_tart' },
  { boss: 'guardian', n: 3, lvl: 62, ag: 40, gear: 'cryonite', weapon: 'cryonite_lance', food: 'frostberry_tart' },
  { boss: 'hydra', n: 4, lvl: 85, ag: 66, gear: 'solarite', weapon: 'solarite_lance', food: 'glowfruit_salad' },
  { boss: 'colossus', n: 4, lvl: 94, ag: 70, gear: 'voidsteel', weapon: 'voidsteel_maul', food: 'starbloom_tea' },
  { boss: 'sovereign', n: 5, lvl: 112, ag: 95, gear: 'starcore', weapon: 'starcore_sword', food: 'starbloom_tea' },
  { boss: 'empress', n: 5, lvl: 140, ag: 99, gear: 'umbrite', weapon: 'umbrite_reaver', food: 'voidbloom_stew' },
  // world bosses (fought in the open, here in an arena for the numbers)
  { boss: 'behemoth', n: 4, lvl: 72, ag: 55, gear: 'solarite', weapon: 'solarite_lance', food: 'glowfruit_salad' },
  { boss: 'leviathan', n: 4, lvl: 105, ag: 85, gear: 'starcore', weapon: 'starcore_sword', food: 'starbloom_tea' },
  { boss: 'starwyrm', n: 5, lvl: 135, ag: 99, gear: 'starcore', weapon: 'starcore_sword', food: 'starbloom_tea' },
];
const JOBS5 = ['vanguard', 'medic', 'engineer', 'scout', 'marksman'];
function fight(c: Crew, agility: boolean, jobs = false) {
  const origin = new Game('kessra');
  const g = new Game(`arena_${c.boss}`, undefined, { boss: c.boss, origin, exit: [14, 30], won: 0 });
  let deaths = 0;
  const crew: Player[] = Array.from({ length: c.n }, (_, i) => {
    const s = freshSave(); s.quests.hollow = { step: 3, n: 0, done: true }; // past the campaign: bosses at full strength
    for (const k of ['attack', 'strength', 'defence', 'hull'] as SkillId[]) s.xp[k] = xpFor(c.lvl);
    s.xp.agility = xpFor(c.ag); s.agility = agility; s.hp = c.lvl;
    s.eq = { ...s.eq, weapon: c.weapon, head: `${c.gear}_head`, body: `${c.gear}_body`, legs: `${c.gear}_legs`, hands: `${c.gear}_hands`, feet: `${c.gear}_feet` };
    s.inv = Array(28).fill(c.food); if (jobs) { s.job = JOBS5[i % 5]; s.jxp = xpFor(50); }
    const p = g.join(fake(), 'Bot' + i, s); [p.x, p.y] = [73 + i, 63]; return p;
  });
  const orig = g.broadcast.bind(g);
  g.broadcast = m => { if (m.t === 'msg' && /knocked out/.test(m.text)) deaths++; orig(m); };
  const boss = g.enemies[0];
  if (jobs) g.hub.groupMates = (p: Player) => crew.filter(q => q !== p);
  let t = 0, hits = 0, dodges = 0;
  // bots react a tick late, like a person seeing the red tiles and clicking away
  const danger = () => { const s = new Set<number>(); for (const tl of g.teles) if (g.tk > tl.from) for (const i of tl.tiles) s.add(i); return s; };
  while (!boss.dead && t++ < 6000 && crew.some(p => p.save.inv.includes(c.food))) {
    const bad = danger();
    if (jobs) for (const p of crew) {
      // bots use their abilities the simple way: taunt when the boss is on someone else, heal when someone is hurt, always turret and mark
      const j = p.save.job; const use = (id: string) => g.handle(p, { t: 'ability', id });
      if (j === 'vanguard' && boss.target !== p.id) use('taunt');
      if (j === 'medic' && crew.some(q => q.save.hp < q.maxHp * .6)) use('triage');
      if (j === 'engineer' && boss.target !== null) use('turret');
      if (j === 'marksman' && boss.target !== null) use('mark');
    }
    for (const p of crew) {
      if (bad.has(p.y * W + p.x)) {
        // run: breadth-first search for the nearest tile outside the red zone
        const seen = new Set([p.y * W + p.x]), q: [number, number][] = [[p.x, p.y]];
        let goal: [number, number] | null = null;
        while (q.length && !goal) { const [x, y] = q.shift()!; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy, j = ny * W + nx; if (seen.has(j) || !g.world.passable(nx, ny)) continue; seen.add(j); if (!bad.has(j)) { goal = [nx, ny]; break; } q.push([nx, ny]); } }
        if (goal) { p.action = null; p.path = g.world.findPath(p.x, p.y, (a, b) => a === goal![0] && b === goal![1], goal[0], goal[1]) ?? []; }
        continue;
      }
      if (p.save.hp < p.maxHp * .45) { const i = p.save.inv.indexOf(c.food); if (i >= 0) g.handle(p, { t: 'item', slot: i, op: 'eat' }); }
      // a sensible pilot waits until the red tiles are gone before walking back in
      if (bad.size) { if (p.action?.type === 'fight' && p.path.length) { p.action = null; p.path = []; } const e = p.action?.type === 'fight' ? p.action : null; if (e && Math.max(Math.abs(p.x - boss.x), Math.abs(p.y - boss.y)) > 1) p.action = null; continue; }
      if (!p.action && !p.path.length) g.handle(p, { t: 'attack', id: boss.id });
    }
    const before = new Map(crew.map(p => [p.id, p.save.hp]));
    const teles = g.teles.filter(tl => tl.at === g.tk + 1);
    g.tick();
    for (const tl of teles) for (const p of crew) { if (tl.tiles.has(p.y * W + p.x)) hits++; else if ((before.get(p.id) ?? 0) > 0) dodges++; }
  }
  return { dead: boss.dead, min: +(t * .6 / 60).toFixed(1), deaths, hits, dodges, food: crew.reduce((a, p) => a + 28 - p.save.inv.filter(x => x === c.food).length, 0) };
}
let ok = true;
for (const c of FIGHTS) {
  const a = fight(c, true), b = fight(c, false), jb = c.lvl >= 60 ? fight(c, false, true) : null, E = ENEMY[c.boss];
  console.log(`${E.name.padEnd(22)} ${c.n} × level ${c.lvl}, Agility ${c.ag}: ${a.dead ? 'won' : 'LOST'} in ${a.min} min, ${a.deaths} knockouts, ${a.hits} red-tile hits, ${a.food} food eaten`);
  console.log(`${''.padEnd(22)} same crew without Agility: ${b.dead ? 'won' : 'lost'} in ${b.min} min, ${b.deaths} knockouts, ${b.hits} red-tile hits, ${b.food} food eaten`);
  if (jb) console.log(`${''.padEnd(22)} no Agility, with occupations: ${jb.dead ? 'won' : 'lost'} in ${jb.min} min, ${jb.deaths} knockouts, ${jb.hits} red-tile hits, ${jb.food} food eaten`);
  if (!a.dead || a.deaths > c.n) { ok = false; console.log('  FAIL: the expected crew should win without being wiped'); }
  if (a.min < 1.2) { ok = false; console.log('  FAIL: too quick'); }
  if (['hydra', 'colossus', 'sovereign'].includes(c.boss) && b.hits <= a.hits) { ok = false; console.log('  FAIL: Agility should help dodge'); }
}
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
