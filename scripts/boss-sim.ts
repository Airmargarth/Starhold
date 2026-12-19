// Offline simulation: three geared pilots fight the Hollow Queen, no network needed.
// Usage: npx tsx scripts/boss-sim.ts
import { Game } from '../src/server/game.ts';
import { freshSave, xpFor } from '../src/shared/data.ts';
import type { WebSocket } from 'ws';

process.env.DATA_DIR = '/tmp/starhold-sim';
const game = new Game();
const log: string[] = [];
const fake = (n: string) => ({ readyState: 1, send: (s: string) => { const m = JSON.parse(s); if (m.t === 'msg' && /Queen|destroyed|burst/.test(m.text)) log.push(`[${n}] ${m.text}`); }, close() {} }) as unknown as WebSocket;
const queen = game.enemies.find(e => e.kind === 'queen')!;
const crew = ['Ash', 'Bex', 'Cy'].map((n, i) => {
  const s = freshSave();
  s.xp.attack = s.xp.strength = s.xp.defence = xpFor(32); s.xp.hull = xpFor(40); s.hp = 40;
  s.eq = { ...s.eq, weapon: 'xenite_lance', body: 'xenite_shell' };
  s.inv = Array(28).fill(null).map((_, k) => k < 12 ? 'spore_pie' : null);
  s.quests.queen = { stage: 1, kills: {} };
  s.pos = [queen.x - 2 + i, queen.y - 2];
  return game.join(fake(n), n, s);
});
for (const p of crew) game.handle(p, { t: 'attack', id: queen.id });
let ticks = 0, ate = 0;
while (!queen.dead && ticks < 2000) {
  game.tick(); ticks++;
  for (const p of crew) {
    if (p.save.hp < 18) { const i = p.save.inv.indexOf('spore_pie'); if (i >= 0) { game.handle(p, { t: 'item', slot: i, op: 'eat' }); ate++; } }
    if (!p.action) game.handle(p, { t: 'attack', id: queen.id });
  }
}
console.log(log.slice(-6).join('\n'));
console.log(`Queen dead: ${queen.dead} after ${ticks} ticks (${(ticks * .6 / 60).toFixed(1)} min), pies eaten ${ate}`);
console.log('Quest kills:', crew.map(p => `${p.name}=${p.save.quests.queen.kills.queen ?? 0}`).join(' '));
console.log('Drops:', game.ground.map(g => `${g.item}x${g.q}`).join(', '));
if (!queen.dead || crew.some(p => p.save.quests.queen.kills.queen !== 1)) { console.log('FAIL'); process.exit(1); }
// Solo pilot at level 10 should lose
const before = log.length;
// a lone level-20 pilot should not be able to solo her
const g2 = new Game(); const q2 = g2.enemies.find(e => e.kind === 'queen')!;
const s = freshSave(); s.xp.attack = s.xp.defence = xpFor(20); s.xp.hull = xpFor(20); s.hp = 20; s.eq = { ...s.eq, weapon: 'cobalt_blade', body: 'cobalt_plate' }; s.pos = [q2.x - 1, q2.y];
const solo = g2.join(fake('Solo'), 'Solo', s); g2.handle(solo, { t: 'attack', id: q2.id });
let died = false; for (let k = 0; k < 400 && !died; k++) { g2.tick(); if (solo.x === 14 && solo.y === 30) died = true; }
console.log(`Solo level-20 pilot beamed home: ${died}, queen hp left ${q2.hp}`);
if (!died) { console.log('FAIL: too easy solo'); process.exit(1); }
void before;
console.log('PASS'); process.exit(0);
