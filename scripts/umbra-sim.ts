// Offline checks for the endgame update: the world of Umbra (levels 100–150) and the Derelict group dungeon.
// Crews of bots fight their way through every Derelict tier, dodging red tiles a tick late like a person would.
// Usage: npx tsx scripts/umbra-sim.ts
process.env.DATA_DIR = '/tmp/starhold-umbra-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-umbra-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { loadStore, register } = await import('../src/server/store.ts');
const { CRAFT, ENEMY, ITEMS, freshSave, xpFor } = await import('../src/shared/data.ts');
const { ADDRESS } = await import('../src/shared/glyphs.ts');
const { DIRS, DUNGEONS, W, World, cheb } = await import('../src/shared/world.ts');
type P = ReturnType<InstanceType<typeof Universe>['join']>;
type DT = keyof typeof DUNGEONS;

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore();

// ---------- the world of Umbra ----------
const um = new World('umbra');
check(um.clashes.length === 0, `Umbra builds cleanly${um.clashes.length ? ': ' + um.clashes.join('; ') : ''}`);
const reach = new Set<number>(); { const g = um.gate!; const [sx, sy] = um.spotNear(g); const q = [[sx, sy]]; reach.add(sy * W + sx); while (q.length) { const [x, y] = q.shift()!; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy, j = ny * W + nx; if (!reach.has(j) && um.passable(nx, ny)) { reach.add(j); q.push([nx, ny]); } } } }
const unreachable = um.objs.filter(o => !DIRS.some(([dx, dy]) => reach.has((o.y + dy) * W + o.x + dx)));
check(unreachable.length === 0, `every object on Umbra can be reached from the gate${unreachable.length ? ': ' + unreachable.map(o => `${o.type}@${o.x},${o.y}`).join(' ') : ''}`);
const lostSpawns = um.spawns.filter(s => !reach.has(s.y * W + s.x));
check(lostSpawns.length === 0, `every enemy on Umbra can be reached (${um.spawns.length} spawns)`);
for (const t of ['aetherium', 'umbrite', 'voidbloom', 'relic', 'sol', 'brin', 'kol_u', 'locker', 'fab', 'refinery', 'galley', 'market', 'hydro', 'derelict', 'lair']) check(um.objs.some(o => o.type === t), `Umbra has a ${t}`);
for (const w of ['kessra', 'vesper', 'zenith'] as const) check(new World(w).objs.some(o => o.type === 'derelict'), `${w} has a Derelict hatch`);
// gear
check(ITEMS.aetherium_halberd.req![1] === 105 && ITEMS.umbrite_body.req![1] === 125, 'Aetherium gear is worn from 105, Umbrite from 125');
const fabLv = Math.max(...CRAFT.fab.filter(r => r.out.startsWith('umbrite') || r.out.startsWith('aetherium')).map(r => r.lvl));
check(fabLv <= 99, `but it is all made at Fabrication 99 or lower (highest ${fabLv})`);

// ---------- getting there ----------
for (const n of ['Nova', 'Pax', 'Remi', 'Kit', 'Ash']) await register(n, 'secret123');
const u = new Universe();
const nova = u.join(fake('Nova'), 'Nova', freshSave());
const z = u.games.zenith, k = u.games.kessra;
nova.save.glyphs = Array.from({ length: 26 }, (_, i) => i);
nova.save.quests.sovereign = { step: 9, n: 0, done: true };
nova.save.gates = ['vesper', 'zenith']; nova.save.raised = ['kessra', 'vesper'];
// dialling Umbra before the story opens it
const gateK = k.world.gate!; [nova.x, nova.y] = k.world.spotNear(gateK); (nova as never as { uiGate: unknown }).uiGate = gateK; nova.ui = 'gate';
u.handle(nova, { t: 'dial', glyphs: ADDRESS.umbra });
check(said('Nova', /dormant|too far/), 'Umbra is dormant until the story opens it');
nova.save.quests.far_gate = { step: 9, n: 0, done: true }; nova.save.gates.push('umbra'); nova.save.addresses.push('umbra');
(nova as never as { dial: unknown }).dial = null; nova.ui = 'gate'; inbox.Nova.length = 0;
u.handle(nova, { t: 'dial', glyphs: ADDRESS.umbra });
check(said('Nova', /too far/), 'only a gate on Zenith can reach Umbra');
u.transfer(nova, 'zenith'); const gateZ = z.world.gate!; [nova.x, nova.y] = z.world.spotNear(gateZ);
(nova as never as { uiGate: unknown; dial: unknown }).uiGate = gateZ; (nova as never as { dial: unknown }).dial = null; nova.ui = 'gate';
u.handle(nova, { t: 'dial', glyphs: ADDRESS.umbra });
for (let i = 0; i < 20 && nova.game !== u.games.umbra; i++) u.tick();
check(nova.game === u.games.umbra, 'dialling Umbra from Zenith takes you there');
check(nova.save.world === 'umbra', 'and the save remembers where you are');

// ---------- the Derelict ----------
interface Crew { tier: DT; n: number; lvl: number; ag: number; gear: string; weapon: string; food: string }
const CREWS: Crew[] = [
  { tier: 'normal', n: 3, lvl: 65, ag: 45, gear: 'cryonite', weapon: 'cryonite_lance', food: 'frostberry_tart' },
  { tier: 'hard', n: 4, lvl: 95, ag: 70, gear: 'voidsteel', weapon: 'voidsteel_maul', food: 'starbloom_tea' },
  { tier: 'nightmare', n: 5, lvl: 128, ag: 95, gear: 'aetherium', weapon: 'aetherium_halberd', food: 'voidbloom_stew' },
];
for (const c of CREWS) {
  const names = ['Pax', 'Remi', 'Kit', 'Ash', 'Nova'].slice(0, c.n);
  const crew: P[] = names.map(n => { const p = u.byName(n); if (p) u.leave(p); const s = freshSave(); for (const sk of ['attack', 'strength', 'defence', 'hull'] as const) s.xp[sk] = xpFor(c.lvl); s.xp.agility = xpFor(c.ag); s.agility = true;
    s.eq = { ...s.eq, weapon: c.weapon, head: `${c.gear}_head`, body: `${c.gear}_body`, legs: `${c.gear}_legs`, hands: `${c.gear}_hands`, feet: `${c.gear}_feet` }; s.inv = Array(28).fill(c.food); s.invQ = Array(28).fill(0); s.hp = c.lvl; return u.join(fake(n), n, s); });
  const home = u.games.kessra;
  for (let i = 1; i < crew.length; i++) { u.handle(crew[0], { t: 'group', op: 'invite', name: crew[i].name }); u.handle(crew[i], { t: 'group', op: 'accept', name: crew[0].name }); }
  for (const p of crew) { if (p.game !== home) u.transfer(p, 'kessra'); [p.x, p.y] = [27, 33]; }
  u.startArena(crew[0], DUNGEONS[c.tier].boss, home, [27, 33]);
  const g = crew[0].game;
  check(!!g.dtier && crew.every(p => p.game === g), `${DUNGEONS[c.tier].name}: the whole group goes in together`);
  u.tick();
  const boss = g.enemies.find(e => ENEMY[e.kind].boss)!;
  check(boss.hp === Math.round(ENEMY[boss.kind].hp * (.7 + .3 * c.n)), `enemies get tougher for a bigger group (${boss.hp.toLocaleString()} health for ${c.n})`);
  const danger = () => { const s = new Set<number>(); for (const tl of g.teles) if (g.tk > tl.from) for (const i of tl.tiles) s.add(i); return s; };
  let t = 0, ko = 0; const doorsAt: number[] = [];
  const orig = g.broadcast.bind(g); g.broadcast = (m: never) => { const mm = m as { t: string; text?: string }; if (mm.t === 'msg' && /knocked out/.test(mm.text ?? '')) ko++; if (mm.t === 'doors') doorsAt.push(t); orig(m); };
  while (!boss.dead && t++ < 9000 && crew.some(p => p.game === g)) {
    const bad = danger();
    for (const p of crew) {
      if (p.game !== g) continue;
      if (bad.has(p.y * W + p.x)) {
        const seen = new Set([p.y * W + p.x]), q: [number, number][] = [[p.x, p.y]]; let goal: [number, number] | null = null;
        while (q.length && !goal) { const [x, y] = q.shift()!; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy, j = ny * W + nx; if (seen.has(j) || !g.world.passable(nx, ny)) continue; seen.add(j); if (!bad.has(j)) { goal = [nx, ny]; break; } q.push([nx, ny]); } }
        if (goal) { p.action = null; p.path = g.world.findPath(p.x, p.y, (a, b) => a === goal![0] && b === goal![1], goal[0], goal[1]) ?? []; }
        continue;
      }
      if (p.save.hp < p.maxHp * .5) { const i = p.save.inv.indexOf(c.food); if (i >= 0) g.handle(p, { t: 'item', slot: i, op: 'eat' }); }
      if (bad.size) { if (p.action?.type === 'fight' && p.path.length) { p.action = null; p.path = []; } continue; }
      if (!p.action && !p.path.length) {
        const live = g.enemies.filter(e => !e.dead && g.world.findPath(p.x, p.y, (a, b) => cheb(a, b, e.x, e.y) <= 1, e.x, e.y)).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
        if (live[0]) g.handle(p, { t: 'attack', id: live[0].id });
      }
    }
    u.tick();
  }
  check(doorsAt.length >= 4, `clearing rooms opens the doors one by one (${doorsAt.length} doors)`);
  const food = crew.reduce((a, p) => a + p.save.inv.filter(x => x !== c.food).length, 0);
  check(boss.dead, `${c.n} × level ${c.lvl} clear it in ${(t * .6 / 60).toFixed(1)} min with ${ko} knockouts and ${food} food eaten`);
  check(crew.every(p => said(p.name, /Derelict cleared/)), 'everyone gets their own loot');
  check(crew.every(p => (p.save.stats[`dungeon_${c.tier}`] ?? 0) === 1), 'clears are counted for achievements');
  for (const p of crew) if (p.game === g) u.leaveArena(p, false);
}
console.log(ok ? '\nAll endgame checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
