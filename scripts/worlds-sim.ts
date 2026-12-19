// Offline checks for the multi-world update: stargate unlocks, travel between worlds, cross-world chat, the new bosses.
// Usage: npx tsx scripts/worlds-sim.ts
process.env.DATA_DIR = '/tmp/starhold-sim';
import { Universe, Game } from '../src/server/game.ts';
import { freshSave, xpFor } from '../src/shared/data.ts';
import { cheb } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as unknown as WebSocket; };
const u = new Universe();
const run = (n: number) => { for (let i = 0; i < n; i++) u.tick(); };
const k = u.games.kessra, gate = k.world.gate!;

// a veteran next to Commander Vale with everything for the Stargate quest
const s = freshSave(); for (const q of ['lanes', 'queen', 'ridge', 'warden', 'flats', 'cold']) s.quests[q] = { stage: 2, kills: {} };
const vale = k.world.objs.find(o => o.type === 'vale')!; s.pos = [vale.x - 1, vale.y];
const need = { titan_ingot: 8, emberite_ingot: 5, cryonite_core: 4, reactor_cell: 4, mesh_liner: 6 }; let i = 0;
s.inv = Array(28).fill(null); for (const [id, n] of Object.entries(need)) for (let j = 0; j < n; j++) s.inv[i++] = id;
const p = u.join(fake('Vet'), 'Vet', s);
const friend = u.join(fake('Pal'), 'Pal', { ...freshSave() });

// dormant gate first
p.x = gate.x - 1; p.y = gate.y; u.handle(p, { t: 'obj', id: gate.id }); run(2);
u.handle(p, { t: 'gate', to: 'vesper' }); run(1);
check(p.save.world === 'kessra', 'the stargate is dormant before the quest');
p.x = vale.x - 1; p.y = vale.y; u.handle(p, { t: 'obj', id: vale.id }); run(2);
check(p.ui === 'quest' && p.uiQuest === 'stargate', `Vale offers The Stargate (${p.uiQuest})`);
u.handle(p, { t: 'quest', op: 'accept', q: 'stargate' }); u.handle(p, { t: 'obj', id: vale.id }); run(2); u.handle(p, { t: 'quest', op: 'turnin', q: 'stargate' });
check(p.save.gates.includes('vesper'), 'finishing The Stargate opens the route to Vesper');
// travel
p.x = gate.x - 1; p.y = gate.y; u.handle(p, { t: 'obj', id: gate.id }); run(2);
u.handle(p, { t: 'gate', to: 'vesper' }); run(1);
const v = u.games.vesper;
check(p.save.world === 'vesper' && v.players.has(p.id) && !k.players.has(p.id), 'stepped through to Vesper');
check(cheb(p.x, p.y, v.world.gate!.x, v.world.gate!.y) <= 3, `arrived next to Vesper's stargate (${p.x},${p.y})`);
check(inbox.Vet.some(m => m.t === 'world' && m.id === 'vesper'), 'client was told to load Vesper');
u.handle(p, { t: 'gate', to: 'zenith' }); run(1);
check(p.save.world === 'vesper', 'cannot reach Zenith before the Super Stargate');
// cross-world chat and whispers still work
const before = inbox.Pal.length; u.handle(p, { t: 'chat', text: 'hello from vesper' }); 
check(inbox.Pal.slice(before).some(m => m.t === 'chat' && m.text === 'hello from vesper'), 'chat reaches a friend on another world');
(p as unknown as { lastChat: number }).lastChat = 0;
u.handle(p, { t: 'pm', to: 'Pal', text: 'psst' });
check(inbox.Pal.some(m => m.t === 'pm' && m.text === 'psst'), 'whispers reach another world');
// tick state only shows your own world's players
run(1); const lastTick = [...inbox.Pal].reverse().find(m => m.t === 'tick') as { players: { name: string }[] };
check(!lastTick.players.some(x => x.name === 'Vet'), 'players on other worlds are not drawn in yours');
// save carries the world; a fresh login lands on Vesper
p.save.pos = [p.x, p.y]; u.leave(p);
const p2 = u.join(fake('Vet2'), 'Vet', p.save);
check(u.games.vesper.players.has(p2.id), 'logging back in returns you to Vesper');
// knocked out on Vesper -> back to Vesper's base, not Kessra
p2.save.hp = 1; (u.games.vesper as unknown as { die(p: unknown): void }).die(p2);
check(p2.save.world === 'vesper' && cheb(p2.x, p2.y, u.games.vesper.world.pads[0].obj.x, u.games.vesper.world.pads[0].obj.y) <= 3, 'knocked out on Vesper respawns at Verdant Landing');
void friend;

// bosses: a strong crew can beat the Hydra and the Sovereign, a weaker one cannot
function bossFight(world: 'vesper' | 'zenith', kind: 'hydra' | 'sovereign', lvl: number, gear: Record<string, string>, food: string, n: number, meals = 28) {
  const g = new Game(world), b = g.enemies.find(e => e.kind === kind)!;
  const crew = Array.from({ length: n }, (_, i) => { const c = freshSave(); for (const sk of ['attack', 'strength', 'defence', 'hull'] as const) c.xp[sk] = xpFor(lvl); c.hp = lvl; c.eq = { ...c.eq, ...gear }; c.inv = Array(28).fill(null).map((_, j) => j < meals ? food : null); c.pos = [b.x - 2 + (i % 4), b.y - 2 - Math.floor(i / 4)]; c.world = world; return g.join(fake('c' + i), 'C' + i, c); });
  for (const c of crew) g.handle(c, { t: 'attack', id: b.id });
  let t = 0, ate = 0, kos = 0; while (!b.dead && t++ < 4000) { g.tick(); for (const c of crew) { if (c.save.hp === c.maxHp && c.action === null && cheb(c.x, c.y, b.x, b.y) > 6) kos++; if (c.save.hp < lvl * .5) { const j = c.save.inv.indexOf(food); if (j >= 0) { g.handle(c, { t: 'item', slot: j, op: 'eat' }); ate++; } } if (!c.action) g.handle(c, { t: 'attack', id: b.id }); } if (crew.every(c => !c.save.inv.includes(food))) break; }
  return { dead: b.dead, min: +(t * .6 / 60).toFixed(1), ate, hpLeft: b.hp };
}
const h = bossFight('vesper', 'hydra', 75, { weapon: 'solarite_lance', head: 'solarite_head', body: 'solarite_body', legs: 'solarite_legs' }, 'glowfruit_salad', 4);
check(h.dead, `4 level-75 pilots in solarite beat the Hydra in ${h.min} min, eating ${h.ate} salads`);
const h2 = bossFight('vesper', 'hydra', 62, { weapon: 'viridium_blade', body: 'viridium_body' }, 'glowfruit_salad', 2, 8);
check(!h2.dead, `2 under-prepared level-62 pilots with 8 salads each fail against the Hydra (hp left ${h2.hpLeft} of 3600)`);
const sv = bossFight('zenith', 'sovereign', 95, { weapon: 'starcore_sword', head: 'starcore_head', body: 'starcore_body', legs: 'starcore_legs', hands: 'starcore_hands', feet: 'starcore_feet' }, 'starbloom_tea', 5);
check(sv.dead, `5 level-95 pilots in starcore beat the Sovereign in ${sv.min} min, eating ${sv.ate} teas`);
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
