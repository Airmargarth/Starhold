// Offline checks for the expansion: vendors, Trade vs Talk-to, transit pads, new quests and the Rift Warden.
// Usage: npx tsx scripts/expansion-sim.ts
process.env.DATA_DIR = '/tmp/starhold-sim';
import { Game } from '../src/server/game.ts';
import { freshSave, xpFor } from '../src/shared/data.ts';
import { cheb } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const sent: Record<string, unknown>[] = [];
const fake = () => ({ readyState: 1, send: (s: string) => sent.push(JSON.parse(s)), close() {} }) as unknown as WebSocket;
const g = new Game();
const run = (n: number) => { for (let i = 0; i < n; i++) g.tick(); };
const objOf = (t: string) => g.world.objs.find(o => o.type === t)!;
const nextTo = (t: string) => { const o = objOf(t); return [o.x + (g.world.passable(o.x + 1, o.y) ? 1 : -1), o.y] as [number, number]; };

// a pilot standing next to Armourer Kade
const s = freshSave(); s.credits = 5000; s.pos = nextTo('kade');
const p = g.join(fake(), 'Tester', s);
g.handle(p, { t: 'obj', id: objOf('kade').id }); run(2);
check(p.ui === 'quest' && p.uiQuest === 'business', `Talk-to Kade opens his quest (${p.ui} ${p.uiQuest})`);
g.handle(p, { t: 'obj', id: objOf('kade').id, alt: true }); run(2);
check(p.ui === 'shop' && p.uiQuest === 'kade', `Trade with Kade opens his shop (${p.ui} ${p.uiQuest})`);
g.handle(p, { t: 'buy', item: 'aurium_ingot' });
check(p.save.inv.includes('aurium_ingot') && p.save.credits === 5000 - 60, `bought an aurium ingot from Kade (credits ${p.save.credits})`);
g.handle(p, { t: 'buy', item: 'cobalt_carbine' });
check(!p.save.inv.includes('cobalt_carbine'), 'cannot buy Rho\'s stock at Kade\'s stall');

// transit pads
g.handle(p, { t: 'close' });
p.x = objOf('pad').x + 1; p.y = objOf('pad').y; // the outpost pad
const bazaarPad = g.world.pads.find(x => x.id === 'bazaar')!.obj;
g.handle(p, { t: 'obj', id: objOf('pad').id }); run(2);
check(p.ui === 'pads', 'outpost pad opens the travel menu');
g.handle(p, { t: 'travel', to: 'bazaar' }); run(1);
check(cheb(p.x, p.y, bazaarPad.x, bazaarPad.y) > 1, 'cannot travel to a pad you have not linked');
p.x = bazaarPad.x + 1; p.y = bazaarPad.y; g.handle(p, { t: 'obj', id: bazaarPad.id }); run(2);
check(p.save.pads.includes('bazaar'), 'using the bazaar pad links it');
const c0 = p.save.credits; g.handle(p, { t: 'travel', to: 'outpost' }); run(1);
const op = g.world.pads.find(x => x.id === 'outpost')!.obj;
check(cheb(p.x, p.y, op.x, op.y) === 1 && p.save.credits === c0 - 15, `travelled back to the outpost for 15 credits (now at ${p.x},${p.y})`);

// quest: Bazaar Business
p.x = nextTo('kade')[0]; p.y = nextTo('kade')[1];
g.handle(p, { t: 'obj', id: objOf('kade').id }); run(2); g.handle(p, { t: 'quest', op: 'accept', q: 'business' });
for (let i = 0; i < 5; i++) p.save.inv[10 + i] = 'aurium_ingot';
g.handle(p, { t: 'obj', id: objOf('kade').id }); run(2); g.handle(p, { t: 'quest', op: 'turnin', q: 'business' });
check(p.save.quests.business?.stage === 2 && p.save.inv.includes('aurium_head'), 'Bazaar Business completes and gives an aurium helmet');
g.handle(p, { t: 'obj', id: objOf('kade').id }); run(2);
check(p.ui === 'shop', 'once his quest is done, talking to Kade opens his shop');

// crafting: new tier recipes exist and work
p.save.xp.fab = xpFor(15); p.save.inv = Array(28).fill(null); for (let i = 0; i < 3; i++) p.save.inv[i] = 'aurium_ingot';
p.x = objOf('fab').x + 1; p.y = objOf('fab').y; g.handle(p, { t: 'obj', id: objOf('fab').id }); run(2);
const { CRAFT } = await import('../src/shared/data.ts');
g.handle(p, { t: 'craft', station: 'fab', idx: CRAFT.fab.findIndex(r => r.out === 'aurium_body'), n: 1 });
check(p.save.inv.includes('aurium_body'), 'fabricated aurium plating from 3 ingots');

// the Rift Warden: a geared crew can kill it, and it hits back hard
const g2 = new Game(); const w = g2.enemies.find(e => e.kind === 'warden')!;
const crew = ['A', 'B', 'C', 'D'].map((n, i) => { const c = freshSave(); for (const k of ['attack', 'strength', 'defence', 'hull'] as const) c.xp[k] = xpFor(55); c.hp = 55; c.eq = { ...c.eq, weapon: 'cryonite_lance', body: 'cryonite_body', head: 'cryonite_head', legs: 'cryonite_legs' }; c.inv = Array(28).fill('frostberry_tart'); c.pos = [w.x - 2 + i, w.y - 2]; c.quests.warden = { stage: 1, kills: {} }; return g2.join(fake(), n, c); });
for (const c of crew) g2.handle(c, { t: 'attack', id: w.id });
let t = 0, ate = 0; while (!w.dead && t++ < 3000) { g2.tick(); for (const c of crew) { if (c.save.hp < 30) { const i = c.save.inv.indexOf('frostberry_tart'); if (i >= 0) { g2.handle(c, { t: 'item', slot: i, op: 'eat' }); ate++; } } if (!c.action) g2.handle(c, { t: 'attack', id: w.id }); } }
check(w.dead && crew.every(c => c.save.quests.warden.kills.warden === 1), `4 level-55 pilots beat the Warden in ${(t * .6 / 60).toFixed(1)} min, eating ${ate} tarts`);
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
