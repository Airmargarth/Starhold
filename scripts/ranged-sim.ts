// Offline simulation of the combat changes: Strength vs Attack, guns at range, walls blocking shots, save migration.
// Usage: npx tsx scripts/ranged-sim.ts
process.env.DATA_DIR = '/tmp/starhold-sim';
import { Game } from '../src/server/game.ts';
import { freshSave, xpFor, combatStats, combatLevel, levelOf } from '../src/shared/data.ts';
const maxHit = (xp: ReturnType<typeof freshSave>['xp'], weapon: string) => combatStats(xp, { ...freshSave().eq, weapon }).maxHit;
import { los, cheb } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

const fake = () => ({ readyState: 1, send() {}, close() {} }) as unknown as WebSocket;
let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };

// 1. Strength drives melee max hit, Ranged drives gun max hit
const s = freshSave(); s.xp.strength = xpFor(30);
check(maxHit(s.xp, 'ferrite_blade') > maxHit(freshSave().xp, 'ferrite_blade'), `Strength 30 raises melee max hit (${maxHit(freshSave().xp, 'ferrite_blade')} -> ${maxHit(s.xp, 'ferrite_blade')})`);
check(maxHit(s.xp, 'ferrite_pistol') === maxHit(freshSave().xp, 'ferrite_pistol'), 'Strength does not change gun damage');
{ const at = (l: number, w: string) => maxHit({ ...freshSave().xp, strength: xpFor(l) }, w); check(at(59, 'cobalt_blade') >= 22 && at(99, 'starcore_sword') >= 75 && at(1, 'ferrite_blade') <= 3, `Strength scales: ${at(1, 'ferrite_blade')} at level 1, ${at(59, 'cobalt_blade')} at 59, ${at(99, 'starcore_sword')} at 99`); }
check(combatLevel(freshSave().xp) === 3, `new pilot is combat level ${combatLevel(freshSave().xp)}`);

// 2. A pilot with a scrap pistol kills drones from range and trains Ranged, not Attack
const g = new Game();
const drone = g.enemies.find(e => e.kind === 'drone')!;
const ps = freshSave(); ps.xp.ranged = xpFor(5); ps.eq.weapon = 'ferrite_pistol'; ps.pos = [drone.x, drone.y - 4];
if (!g.world.walkable(ps.pos[0], ps.pos[1])) ps.pos = [drone.x - 4, drone.y];
const p = g.join(fake(), 'Gunner', ps);
g.handle(p, { t: 'attack', id: drone.id });
let firstShot = -1, t = 0;
while (!drone.dead && t++ < 300) { g.tick(); if (p.swing && firstShot < 0) firstShot = cheb(p.x, p.y, drone.x, drone.y); }
check(drone.dead, `drone destroyed by gunfire in ${t} ticks`);
check(firstShot > 1, `first shot fired from ${firstShot} tiles away`);
check(p.save.xp.ranged > xpFor(5) && p.save.xp.attack === 0 && p.save.xp.defence > 0, `Ranged xp ${p.save.xp.ranged - xpFor(5)}, Defence xp ${p.save.xp.defence} (guns train Defence too), Attack xp ${p.save.xp.attack}`);

// 3. Walls block line of sight
const w = g.world;
check(!los(w, 14, 30, 26, 30) || !los(w, 7, 30, 3, 30), 'outpost walls block a shot through them');
check(los(w, 14, 30, 18, 30), 'clear shot across the deck');

// 4. Aggressive style trains Strength
const g2 = new Game(); const d2 = g2.enemies.find(e => e.kind === 'drone')!;
const ms = freshSave(); ms.style = 'strength'; ms.eq.weapon = 'ferrite_blade'; ms.pos = [d2.x - 1, d2.y];
if (!g2.world.walkable(ms.pos[0], ms.pos[1])) ms.pos = [d2.x + 1, d2.y];
const m = g2.join(fake(), 'Brawler', ms); g2.handle(m, { t: 'attack', id: d2.id });
for (let k = 0; k < 200 && !d2.dead; k++) g2.tick();
check(m.save.xp.strength > 0 && m.save.xp.attack === 0, `Aggressive: Strength xp ${m.save.xp.strength}, Attack xp ${m.save.xp.attack}`);

// 5. Old saves get Strength equal to Attack
const { login, register, loadStore } = await import('../src/server/store.ts');
loadStore();
const name = 'Old' + Math.floor(Math.random() * 9000);
const acc = await register(name, 'testpass1'); if (typeof acc === 'string') throw new Error(acc);
const old = acc.save as unknown as Record<string, unknown> & { xp: Record<string, number> };
old.xp = { attack: xpFor(20), defence: 0, hull: xpFor(10), mining: 0 }; old.eq = { weapon: 'cobalt_blade', armor: 'cobalt_plate' }; old.style = 'attack';
const again = await login(name, 'testpass1'); if (typeof again === 'string') throw new Error(again);
check(levelOf(again.save.xp.strength) === 20 && again.save.eq.body === 'cobalt_plate', `migrated: Strength ${levelOf(again.save.xp.strength)}, body ${again.save.eq.body}`);

console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
