// Offline checks for rare finds, amulets and the scenery that blocks tiles.
// Usage: npx tsx scripts/rares-sim.ts
process.env.DATA_DIR = '/tmp/starhold-sim';
import { Game } from '../src/server/game.ts';
import { repair } from '../src/server/store.ts';
import { CRAFT, ITEMS, OBJ, RARES, armourTotal, combatStats, freshSave, rollRare, xpFor, type PlayerSave } from '../src/shared/data.ts';
const st = (xp: PlayerSave['xp'], weapon: string, neck: string | null = null) => combatStats(xp, { ...freshSave().eq, weapon, neck });
const maxHit = (xp: PlayerSave['xp'], w: string, n: string | null = null) => st(xp, w, n).maxHit, accuracy = (xp: PlayerSave['xp'], w: string, n: string | null = null) => st(xp, w, n).accuracy;
import { World, W } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as unknown as WebSocket; };

// 1. how rare is rare?
let rares = 0, relics = 0; const N = 2_000_000;
for (let i = 0; i < N; i++) { const r = rollRare('mining', 1, 1, Math.random(), Math.random()); if (r === 'precursor_relic') relics++; else if (r) rares++; }
check(Math.abs(N / rares - 800) < 60, `a rare find comes about once every ${Math.round(N / rares)} gathers at your own level (aim: 800)`);
check(Math.abs(N / relics - 9000) < 1500, `the Precursor relic comes about once every ${Math.round(N / relics)} gathers (aim: 9000)`);
let boosted = 0; for (let i = 0; i < N; i++) if (rollRare('mining', 1, 99, 1, Math.random())) boosted++;
check(Math.abs(N / boosted - 533) < 50, `at 30+ levels above the rock it is about once every ${Math.round(N / boosted)} (half again as often)`);
// every gathering node has a rare that suits it
for (const [t, d] of Object.entries(OBJ)) if (d.skill && d.loot) {
  const r = rollRare(d.skill, d.lvl!, d.lvl!, 1, 0);
  check(!!r && !!ITEMS[r]?.rare, `${d.name} (level ${d.lvl}) can give ${r ? ITEMS[r].name : 'nothing'}`);
}
check(RARES.every(r => CRAFT.fab.some(c => r.item in c.need) || CRAFT.galley.some(c => r.item in c.need)), 'every rare find is used in a recipe');

// 2. a rare find in play: fanfare, broadcast, sell-all keeps it
const g = new Game('kessra');
const s = freshSave(); s.xp.mining = xpFor(30);
const rock = g.world.objs.find(o => o.type === 'ferrite')!; s.pos = g.world.spotNear(rock);
const p = g.join(fake('Miner'), 'Miner', s); const q = g.join(fake('Pal'), 'Pal', freshSave());
const real = Math.random; let calls = 0;
Math.random = () => { calls++; return calls < 4 ? 0 : real(); }; // the gather succeeds, then the relic roll hits
g.handle(p, { t: 'obj', id: rock.id }); g.tick(); g.tick();
Math.random = real;
const found = p.save.inv.filter(x => x && ITEMS[x].rare);
check(found.length === 1, `mining turned up a rare find (${found.map(x => ITEMS[x!].name).join(', ')})`);
check(inbox.Miner.some(m => m.t === 'rare'), 'the finder gets the rare-find fanfare');
check(inbox.Pal.some(m => m.t === 'msg' && m.c === 'r' && String(m.text).includes('Miner found')), 'everyone online hears about it');
g.handle(p, { t: 'obj', id: g.world.objs.find(o => o.type === 'trader')!.id }); p.ui = 'shop';
const before = p.save.credits; g.handle(p, { t: 'sellCargo' } as never);
check(p.save.inv.some(x => x && ITEMS[x].rare) && p.save.credits > before, 'Sell all sells the ore but keeps the rare find');

// 3. amulets: cut one, wear it, hit harder
const a = freshSave(); a.xp.fab = xpFor(20); a.xp.defence = xpFor(15); a.xp.strength = xpFor(20); a.xp.attack = xpFor(20);
const fab = g.world.objs.find(o => o.type === 'fab')!; a.pos = g.world.spotNear(fab);
a.inv = ['void_opal', 'aurium_ingot', 'aurium_ingot', ...Array(25).fill(null)];
const c = g.join(fake('Cutter'), 'Cutter', a);
g.handle(c, { t: 'obj', id: fab.id }); g.tick(); g.tick();
const idx = CRAFT.fab.findIndex(r => r.out === 'opal_amulet');
g.handle(c, { t: 'craft', station: 'fab', idx, n: 1 }); for (let i = 0; i < 4; i++) g.tick();
check(c.save.inv.includes('opal_amulet'), 'the fabricator cuts a void opal into an opal amulet');
const hit0 = maxHit(c.save.xp, 'aurium_sabre'), acc0 = accuracy(c.save.xp, 'aurium_sabre'), arm0 = armourTotal(c.save.eq);
g.handle(c, { t: 'item', slot: c.save.inv.indexOf('opal_amulet'), op: 'equip' });
check(c.save.eq.neck === 'opal_amulet', 'the amulet goes in the new Amulet slot');
check(accuracy(c.save.xp, 'aurium_sabre', c.save.eq.neck) > acc0 && armourTotal(c.save.eq) === arm0 + 4 && maxHit(c.save.xp, 'aurium_sabre', c.save.eq.neck) >= hit0,
  `it adds accuracy (${acc0} -> ${accuracy(c.save.xp, 'aurium_sabre', c.save.eq.neck)}), armour (+4) and power (max hit ${hit0} -> ${maxHit(c.save.xp, 'aurium_sabre', c.save.eq.neck)})`);
const top = maxHit({ ...c.save.xp, strength: xpFor(99) }, 'starcore_sword'), topA = maxHit({ ...c.save.xp, strength: xpFor(99) }, 'starcore_sword', 'precursor_amulet');
check(topA > top && topA <= top * 1.2, `the Precursor amulet adds ${topA - top} max hit on a starcore sword at 99 (${top} -> ${topA})`);
const low = freshSave(); low.inv[5] = 'prism_amulet'; const lp = g.join(fake('Low'), 'Low', low);
g.handle(lp, { t: 'item', slot: 5, op: 'equip' }); check(lp.save.eq.neck === null, 'a prism amulet needs Defence 80');

// 4. old saves and scenery
const old = freshSave() as unknown as { eq: Record<string, unknown> }; delete old.eq.neck;
check(repair(old as never).eq.neck === null, 'old saves get an empty Amulet slot');
const w = new World('kessra'); let bx = -1, by = -1;
for (let i = 0; i < W * 110 && bx < 0; i++) if (w.block[i]) { bx = i % W; by = (i / W) | 0; }
const b = freshSave(); b.pos = [bx, by]; const bp = g.join(fake('Stuck'), 'Stuck', b);
check(w.walkable(bp.x, bp.y) && Math.max(Math.abs(bp.x - bx), Math.abs(bp.y - by)) <= 2, `a pilot saved on a spot that is now a boulder (${bx},${by}) appears next to it (${bp.x},${bp.y})`);
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
