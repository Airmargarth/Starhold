// Archaeology and the Deep Places: gates, group rules, slips, rewards, the weekly lockout and old saves.
// Usage: npx tsx scripts/caves-sim.ts
process.env.DATA_DIR = '/tmp/starhold-caves-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-caves-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { loadStore, register, repair } = await import('../src/server/store.ts');
const { freshSave, levelOf, xpFor } = await import('../src/shared/data.ts');
const { CAVES, CAVE_IDS } = await import('../src/shared/caves.ts');
const { World, cheb } = await import('../src/shared/world.ts');
type P = ReturnType<InstanceType<typeof Universe>['join']>;
let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore(); for (const n of ['Nova', 'Pax', 'Remi']) await register(n, 'secret123');
const u = new Universe(), k = u.games.kessra, run = (n: number, until?: () => boolean) => { for (let i = 0; i < n; i++) { u.tick(); if (until?.()) return true; } return !!until?.(); };
const join = (n: string) => { const p = u.join(fake(n), n, freshSave()); p.save.agility = true; return p; };
const [nova, pax, remi] = ['Nova', 'Pax', 'Remi'].map(join);
const set = (p: P, s: 'arch' | 'agility', L: number) => { p.save.xp[s] = xpFor(L); };
const at = (p: P, o: { x: number; y: number }) => { [p.x, p.y] = k.world.spotNear(o as never); p.path = []; p.action = null; };
const door = (id: string) => k.world.objs.find(o => o.type === 'cave' && o.cave === id)!;
const click = (p: P, o: { id: number }) => u.handle(p, { t: 'obj', id: o.id });
const yes = (p: P) => { const c = [...inbox[p.name]].reverse().find(m => m.t === 'confirm'); if (c) u.handle(p, { t: 'confirm', id: Number(c.id), yes: true }); run(1); };

// the maps
for (const id of CAVE_IDS) {
  const w = new World(`cave_${id}`), seen = new Set<string>(), todo: [number, number][] = [w.start!];
  while (todo.length) { const [x, y] = todo.pop()!, key = `${x},${y}`; if (seen.has(key)) continue; seen.add(key);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.passable(x + dx, y + dy)) todo.push([x + dx, y + dy]);
    for (const o of w.objs) if (o.from) { if (o.from.join() === key) todo.push(o.to!); if (o.to!.join() === key) todo.push(o.from); } }
  const touch = (o: { x: number; y: number }) => [...seen].some(s => { const [x, y] = s.split(',').map(Number); return cheb(x, y, o.x, o.y) === 1; });
  check(w.objs.filter(o => !o.from).every(touch) && w.sig() === new World(`cave_${id}`).sig(), `${CAVES[id].name}: everything can be reached (${w.objs.filter(o => o.from).length} obstacles)`);
  const plain = new Set<string>(), t2: [number, number][] = [w.start!]; while (t2.length) { const [x, y] = t2.pop()!, key = `${x},${y}`; if (plain.has(key)) continue; plain.add(key); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (w.passable(x + dx, y + dy)) t2.push([x + dx, y + dy]); }
  const v = w.objs.find(o => o.type === 'cave_vault')!; check(![...plain].some(s => { const [x, y] = s.split(',').map(Number); return cheb(x, y, v.x, v.y) === 1; }), 'and the cache cannot be reached by walking alone');
}
const spots = k.world.objs.filter(o => o.type === 'cave' || o.type.startsWith('dig_'));
check(spots.every(o => { const [x, y] = k.world.spotNear(o); return !!k.world.findPath(14, 30, (a, b) => a === x && b === y, x, y); }), `all ${spots.length} dig sites and caves on Kessra can be walked to`);

// digging
const mound = k.world.objs.find(o => o.type === 'dig_mound')!;
at(nova, mound); click(nova, mound); run(3); check(said('Nova', /need a field brush/), 'no brush, no digging');
nova.save.bank.field_brush = 1; click(nova, mound); run(60, () => nova.save.digs.length > 0);
check(nova.save.digs.length === 1 && levelOf(nova.save.xp.arch, 'arch') >= 4, `a brush in the locker works, and the first find at a site is a discovery (Archaeology ${levelOf(nova.save.xp.arch, 'arch')})`);

// the gates
const h = door('hollow'); set(nova, 'arch', 4); at(nova, h); click(nova, h); run(2);
check(said('Nova', /Archaeology 5 to unseal and Agility 5 to get through/) && !nova.save.caves.hollow, 'too low: told both requirements');
set(nova, 'arch', 5); set(nova, 'agility', 4); click(nova, h); run(120, () => !!nova.save.caves.hollow?.open);
check(nova.save.caves.hollow?.open, 'dug open at Archaeology 5');
click(nova, h); run(2); check(said('Nova', /You need Agility 5 to squeeze/) && nova.game === k, 'but Agility 4 does not fit through the crack');

// groups: Archaeology is shared, Agility is personal
set(nova, 'agility', 5); set(pax, 'agility', 6); set(remi, 'agility', 2);
for (const q of [pax, remi]) { u.handle(nova, { t: 'group', op: 'invite', name: q.name }); u.handle(q, { t: 'group', op: 'accept', name: 'Nova' }); at(q, h); }
at(nova, h); click(pax, h); run(2); yes(pax);
const g = nova.game;
check(g !== k && g === pax.game && g.mapId === 'cave_hollow', 'Pax (Archaeology 1) leads the way in through the seal Nova opened, and Nova comes too');
check(remi.game === k && said('Remi', /You need Agility 5/), 'Remi (Agility 2) stays outside, and is told why');
check(!pax.save.caves.hollow, 'going in with a friend does not unseal it for Pax for good');

// inside
const [vault, tab] = ['cave_vault', 'tablet'].map(t => g.world.objs.find(o => o.type === t)!), hops = g.world.objs.filter(o => o.from);
click(nova, vault); run(3); check(said('Nova', /can't reach/), 'the cache is out of reach from the entrance');
let slips = 0; const cross = (p: P, back = false) => { for (const o of back ? [...hops].reverse() : hops) for (let i = 0; i < 60 && (back ? p.x > o.from![0] : p.x < o.to![0]); i++) { const hp = p.save.hp; click(p, o); run(14, () => !p.hop && !p.action && !p.path.length); if (p.save.hp < hp) slips++; } };
cross(nova); const ax = nova.save.xp.agility; cross(nova, true); cross(nova);
check(nova.save.xp.agility === ax, `both ways work, xp only for the first crossing (${slips} slips, ${nova.save.hp} health left)`);
click(nova, vault); run(12); check(said('Nova', /read it first/) && !nova.save.caves.hollow.clears, 'the cache wants the tablet read first');
click(nova, tab); run(12); check(nova.save.tablets.includes('hollow') && inbox.Nova.some(m => m.t === 'tablet'), 'the tablet goes in the journal');
const cr = nova.save.credits; click(nova, vault); run(12);
check(nova.save.caves.hollow.clears === 1 && nova.save.inv.includes('relic_seal') && nova.save.credits - cr >= CAVES.hollow.credits, 'first clear: relic and full credits');
click(nova, vault); run(6); check(nova.save.caves.hollow.clears === 1, 'only once per run');
check(!pax.save.caves.hollow?.clears, 'Pax still has to get there for their own');
const again = () => { const e = g2().world.objs.filter(o => o.type === 'exit').pop()!; click(nova, e); run(14, () => nova.game === k); }, g2 = () => nova.game;
again(); check(nova.game === k && cheb(nova.x, nova.y, h.x, h.y) <= 3, 'out, back beside the entrance');
const second = () => { at(nova, h); click(nova, h); run(2); yes(nova); const w = nova.game.world; for (const o of w.objs.filter(o => o.from)) for (let i = 0; i < 60 && nova.x < o.to![0]; i++) { click(nova, o); run(14, () => !nova.hop && !nova.action && !nova.path.length); } click(nova, w.objs.find(o => o.type === 'cave_vault')!); run(12); again(); };
let c0 = nova.save.credits; second(); check(nova.save.caves.hollow.clears === 2 && nova.save.credits === c0, 'same week: fragments only');
nova.save.caves.hollow.week = 'w1'; c0 = nova.save.credits; second(); check(nova.save.credits - c0 === CAVES.hollow.credits / 2, 'a new week: the weekly credits are back');

// a knockout or a logout inside never loses anything or strands anyone
at(nova, h); click(nova, h); run(2); yes(nova); check(nova.game !== k, 'back inside'); u.leave(nova);
check(nova.save.world === 'kessra' && cheb(nova.save.pos[0], nova.save.pos[1], h.x, h.y) <= 3, 'logging out inside puts you by the entrance');

// the ledge in Pip's cache
set(pax, 'arch', 10); set(pax, 'agility', 12); pax.save.bank.field_brush = 1; const c = door('cache'); if (pax.game !== k) u.leaveArena(pax, false);
at(pax, c); click(pax, c); run(200, () => !!pax.save.caves.cache?.open); click(pax, c); run(2); yes(pax);
const w2 = pax.game.world, ledge = w2.objs.find(o => o.risk)!, first = w2.objs.find(o => o.from)!;
for (const [o, done] of [[first, () => pax.x >= first.to![0]], [ledge, () => pax.y <= ledge.to![1]]] as const) for (let i = 0; i < 80 && !done(); i++) { click(pax, o); run(14, () => !pax.hop && !pax.action && !pax.path.length); }
click(pax, w2.objs.find(o => o.type === 'cave_bonus')!); run(10); check(said('Pax', /Worth the jump/), 'the risky ledge pays out');

// old saves
const old = freshSave() as unknown as Record<string, unknown>; delete old.caves; delete old.tablets; delete old.digs; delete (old.xp as Record<string, number>).arch;
const r = repair(old as never); check(r.xp.arch === 0 && !!r.caves && Array.isArray(r.tablets) && Array.isArray(r.digs), 'older saves gain Archaeology at level 1');
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
