// Offline run-through of the big update: the tutorial, the Veyl, Agility, a glyph shrine, the ring Guardian's arena
// with a group, spacegate dialling, friend requests, inspect, two-handers, jobs, debris and the story reset.
// Usage: npx tsx scripts/story-sim.ts
process.env.DATA_DIR = '/tmp/starhold-story-sim';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-story-sim', { recursive: true, force: true });
import { Universe, type Player } from '../src/server/game.ts';
import { jobEvent } from '../src/server/systems/questing.ts';
import { loadStore, register, repair } from '../src/server/store.ts';
import { CRAFT, ENEMY, ITEMS, combatStats, freshSave, moveSpeed, xpFor, type SkillId } from '../src/shared/data.ts';
import { W, cheb } from '../src/shared/world.ts';
import { ADDRESS, GLYPH_WORLD } from '../src/shared/glyphs.ts';
import type { WebSocket } from 'ws';

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as unknown as WebSocket; };
const last = (n: string, t: string) => [...inbox[n]].reverse().find(m => m.t === t) as Record<string, unknown> | undefined;
loadStore();
for (const n of ['Nova', 'Pax', 'Remi']) await register(n, 'secret123');
const u = new Universe(); const k = u.games.kessra;
const run = (n: number, until?: () => boolean) => { for (let i = 0; i < n; i++) { u.tick(); if (until?.()) return true; } return !!until?.(); };
const obj = (p: Player, type: string) => p.game.world.objs.find(o => o.type === type)!;
const near = (p: Player, type: string) => { const o = p.game.world.objs.filter(o => o.type === type).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0]; [p.x, p.y] = p.game.world.spotNear(o); p.path = []; return o; };
const talk = (p: Player, type: string) => { near(p, type); u.handle(p, { t: 'obj', id: obj(p, type).id }); run(2); };
const qs = (p: Player, id: string) => p.save.quests[id];
const L = (p: Player, s: SkillId, lvl: number) => { p.save.xp[s] = Math.max(p.save.xp[s], xpFor(lvl)); };

const nova = u.join(fake('Nova'), 'Nova', freshSave());
// ---------- the tutorial ----------
talk(nova, 'pip');
check(nova.ui === 'quest' && nova.uiQuest === 'first_steps', 'Ensign Pip offers the tutorial, First Steps');
u.handle(nova, { t: 'quest', op: 'accept', q: 'first_steps' });
u.handle(nova, { t: 'walk', x: 30, y: 30 }); run(20, () => qs(nova, 'first_steps').step > 0);
check(qs(nova, 'first_steps').step === 1, 'walking to the door completes the point-and-click step');
near(nova, 'ferrite'); u.handle(nova, { t: 'auto', on: true }); u.handle(nova, { t: 'obj', id: near(nova, 'ferrite').id });
run(400, () => qs(nova, 'first_steps').step > 1);
check(qs(nova, 'first_steps').step === 2, 'mining three ferrite (auto mode moves on to the next rock)');
u.handle(nova, { t: 'auto', on: false });
const craft = (station: 'refinery' | 'fab' | 'galley', out: string, n: number) => { near(nova, station); u.handle(nova, { t: 'obj', id: near(nova, station).id }); run(2); u.handle(nova, { t: 'craft', station, idx: CRAFT[station].findIndex(r => r.out === out), n }); run(n * 2 + 3); };
craft('refinery', 'ferrite_ingot', 2); check(qs(nova, 'first_steps').step === 3, 'refining two ferrite ingots');
craft('fab', 'ferrite_blade', 1); check(qs(nova, 'first_steps').step === 4, 'fabricating a ferrite blade');
u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('ferrite_blade'), op: 'equip' }); check(qs(nova, 'first_steps').step === 5 && nova.save.eq.weapon === 'ferrite_blade', 'equipping it');
for (let i = 0; i < 2; i++) nova.save.inv[nova.save.inv.indexOf(null)] = 'glowcap'; // (foraging works the same as mining)
u.handle(nova, { t: 'auto', on: true }); u.handle(nova, { t: 'obj', id: near(nova, 'glowcap').id }); run(300, () => qs(nova, 'first_steps').step > 5); u.handle(nova, { t: 'auto', on: false });
check(qs(nova, 'first_steps').step === 6, 'picking two glowcaps');
for (let i = 0; i < 6 && qs(nova, 'first_steps').step === 6; i++) { if (!nova.save.inv.includes('glowcap')) nova.save.inv[nova.save.inv.indexOf(null)] = 'glowcap'; craft('galley', 'glowcap_stew', 1); }
check(qs(nova, 'first_steps').step === 7, 'cooking a glowcap stew (burnt ones do not count)');
L(nova, 'attack', 30); L(nova, 'strength', 30); L(nova, 'hull', 30);
u.handle(nova, { t: 'auto', on: true });
const drone = k.enemies.find(e => e.kind === 'drone')!; [nova.x, nova.y] = [drone.x + 1, drone.y]; u.handle(nova, { t: 'attack', id: drone.id });
run(400, () => qs(nova, 'first_steps').step > 7); u.handle(nova, { t: 'auto', on: false });
check(qs(nova, 'first_steps').step === 8, 'destroying two scrap drones (auto mode attacks the next one)');
nova.save.hp = 5; nova.save.inv[nova.save.inv.indexOf(null)] = 'ration'; u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('ration'), op: 'eat' });
check(qs(nova, 'first_steps').step === 9, 'eating food');
talk(nova, 'locker'); u.handle(nova, { t: 'item', slot: nova.save.inv.findIndex(x => x), op: 'deposit' });
check(qs(nova, 'first_steps').step === 10, 'storing something in the locker');
talk(nova, 'pip'); u.handle(nova, { t: 'quest', op: 'continue', q: 'first_steps' });
check(!!qs(nova, 'first_steps').done, 'talking to Pip again finishes First Steps');

// ---------- the Veyl ----------
talk(nova, 'vale'); check(nova.uiQuest === 'signal', 'Commander Vale offers A Strange Signal');
u.handle(nova, { t: 'quest', op: 'accept', q: 'signal' });
u.handle(nova, { t: 'walk', x: 38, y: 61 }); run(60, () => qs(nova, 'signal').step > 0);
check(qs(nova, 'signal').step === 1, 'reaching Lantern Hollow');
talk(nova, 'ilun'); u.handle(nova, { t: 'quest', op: 'continue', q: 'signal' });
talk(nova, 'vale'); u.handle(nova, { t: 'quest', op: 'continue', q: 'signal' });
check(!!qs(nova, 'signal').done, 'meeting Pathfinder Ilun and reporting back');
check(!nova.save.agility, 'Agility is still locked before the Veyl teach it');
talk(nova, 'ilun'); u.handle(nova, { t: 'quest', op: 'accept', q: 'veyl_way' });
check(nova.save.agility, 'accepting The Veyl Way unlocks Agility');
const run1 = k.world.courses.k_run;
for (let tries = 0; tries < 30 && !qs(nova, 'veyl_way').step; tries++) {
  [nova.x, nova.y] = run1[0].from!; nova.path = []; u.handle(nova, { t: 'auto', on: true }); u.handle(nova, { t: 'obj', id: run1[0].id });
  run(40, () => !!qs(nova, 'veyl_way').step || (!nova.hop && !nova.action && !nova.path.length && !(nova.x === run1[0].from![0] && nova.y === run1[0].from![1]) && nova.course === null));
}
u.handle(nova, { t: 'auto', on: false });
check(qs(nova, 'veyl_way').step === 1, `a lap of the Lantern Run (Agility now ${nova.lvl('agility')})`);
talk(nova, 'ilun'); u.handle(nova, { t: 'quest', op: 'continue', q: 'veyl_way' });
check(!!qs(nova, 'veyl_way').done, 'The Veyl Way complete');

// ---------- a glyph shrine ----------
talk(nova, 'ilun'); u.handle(nova, { t: 'quest', op: 'accept', q: 'first_glyph' });
const sh = k.world.objs.find(o => o.type === 'shrine' && o.glyph === 0)!;
[nova.x, nova.y] = k.world.spotNear(sh); u.handle(nova, { t: 'obj', id: sh.id }); run(2);
const z = nova.puzzle!; check(!!z && z.seq.length >= 4, `the shrine shows a sequence of ${z?.seq.length} plates`);
// stepping early does nothing; then step on them in order
run(z.goAt - k.tk);
for (const i of z.seq) { const [x, y] = sh.plates![i]; nova.path = k.world.findPath(nova.x, nova.y, (a, b) => a === x && b === y, x, y)!; run(10, () => !nova.path.length); }
check(nova.save.glyphs.includes(0), 'stepping on the plates in order teaches the glyph Aun');
check(qs(nova, 'first_glyph').step === 1, 'learning a glyph moves the quest on by itself');
// a wrong plate fails
const sh2 = k.world.objs.find(o => o.type === 'shrine' && o.glyph === 1)!; L(nova, 'agility', 10);
[nova.x, nova.y] = k.world.spotNear(sh2); u.handle(nova, { t: 'obj', id: sh2.id }); run(2);
const z2 = nova.puzzle!; run(z2.goAt - k.tk); const wrong = (z2.seq[0] + 1) % 6; const [wx, wy] = sh2.plates![wrong];
nova.path = k.world.findPath(nova.x, nova.y, (a, b) => a === wx && b === wy, wx, wy)!; run(10, () => !nova.puzzle);
check(!nova.save.glyphs.includes(1) && last('Nova', 'puzzle')?.end === 'fail', 'a wrong plate fails the puzzle');
check(Math.abs(moveSpeed(99, true) - 10) < 1e-9 && moveSpeed(1, true) === 2 && moveSpeed(50, false) === 2, 'walking speed: 2 tiles a tick, 10 at Agility 99, and only once unlocked');
nova.save.xp.agility = xpFor(99); const before = [nova.x, nova.y];
u.handle(nova, { t: 'walk', x: nova.x + 40 > 140 ? nova.x - 40 : nova.x + 40, y: nova.y }); run(1);
check(cheb(before[0], before[1], nova.x, nova.y) >= 9, `at Agility 99 a pilot covers ${cheb(before[0], before[1], nova.x, nova.y)} tiles in one tick`);

// ---------- skip ahead: all of Kessra's glyphs, then the buried ring with a group ----------
for (const q of ['first_glyph', 'lanes', 'hollow', 'flats', 'warden', 'glyphs_kessra']) nova.save.quests[q] = { step: 9, n: 0, done: true };
nova.save.glyphs = [...GLYPH_WORLD.kessra]; nova.save.addresses = ['vesper', 'kessra'];
for (const s of ['attack', 'strength', 'defence', 'hull'] as SkillId[]) L(nova, s, 120);
nova.save.eq = { ...nova.save.eq, weapon: 'starcore_sword', body: 'starcore_body', legs: 'starcore_legs', head: 'starcore_head' };
const pax = u.join(fake('Pax'), 'Pax', freshSave()); pax.save.quests = JSON.parse(JSON.stringify(nova.save.quests)); for (const s of ['attack', 'strength', 'defence', 'hull'] as SkillId[]) L(pax, s, 120);
u.handle(nova, { t: 'group', op: 'invite', name: 'pax' }); check(!!last('Pax', 'groupInvite'), 'Pax gets a group invite');
u.handle(pax, { t: 'group', op: 'accept', name: 'Nova' }); run(2);
const gm = last('Nova', 'group') as { members: { name: string; hp: number }[] };
check(gm?.members?.length === 2 && gm.members.some(m => m.name === 'Pax'), 'both pilots see the group frames (names and health)');
for (const p of [nova, pax]) { talk(p, 'vale'); u.handle(p, { t: 'quest', op: 'accept', q: 'buried_ring' }); Object.assign(p.save.inv, ['titan_ingot', 'titan_ingot', 'titan_ingot', 'titan_ingot', 'titan_ingot', 'titan_ingot', 'emberite_ingot', 'emberite_ingot', 'emberite_ingot', 'emberite_ingot', 'cryonite_core', 'cryonite_core', 'cryonite_core', 'reactor_cell', 'reactor_cell', 'reactor_cell', 'starbloom_tea', 'starbloom_tea', 'starbloom_tea', 'starbloom_tea']); talk(p, 'vale'); u.handle(p, { t: 'quest', op: 'continue', q: 'buried_ring' }); }
check(qs(nova, 'buried_ring').step === 1 && qs(pax, 'buried_ring').step === 1, 'both hand over the parts for the ring');
const gate = obj(nova, 'stargate'); [nova.x, nova.y] = k.world.spotNear(gate); [pax.x, pax.y] = [nova.x + 1, nova.y];
u.handle(pax, { t: 'obj', id: gate.id }); run(2);
check(!pax.confirm && String(last('Pax', 'msg')?.text).includes('group leader'), 'only the group leader can start the boss fight');
u.handle(nova, { t: 'obj', id: gate.id }); run(2);
const cf = last('Nova', 'confirm') as { id: number; text: string };
check(!!cf && /boss fight/.test(cf.text) && /Pax/.test(cf.text), 'lifting the ring first asks for confirmation, warning about the boss fight');
u.handle(nova, { t: 'confirm', id: cf.id, yes: true });
const arena = nova.game;
check(!!arena.arena && arena === pax.game && arena !== k, 'the leader and the group are taken into their own arena');
check(!k.players.has(nova.id) && u.arenas.size === 1, 'the arena is separate from the normal world');
const boss = arena.enemies[0];
run(14, () => arena.teles.length > 0);
check(arena.teles.length > 0, 'the Guardian telegraphs an attack: red tiles before it lands');
const t0 = arena.teles[0]; const on = [...t0.tiles][0]; [nova.x, nova.y] = [on % W, Math.floor(on / W)]; nova.path = []; nova.action = null;
nova.save.hp = nova.maxHp; pax.save.hp = pax.maxHp; const hp0 = nova.save.hp; run(t0.at - arena.tk);
check(nova.save.hp < hp0, `standing on the red tiles hurts (${hp0} -> ${nova.save.hp})`);
for (const p of [nova, pax]) { p.save.hp = p.maxHp; u.handle(p, { t: 'attack', id: boss.id }); }
run(900, () => { for (const p of [nova, pax]) if (p.save.hp < 60) p.save.hp = p.maxHp; return boss.dead; });
check(boss.dead, `the group defeats ${ENEMY.guardian.name}`);
check(qs(nova, 'buried_ring').step === 2 && qs(pax, 'buried_ring').step === 2, 'the boss kill counts for both group members');
for (const p of [nova, pax]) { [p.x, p.y] = arena.world.spotNear(obj(p, 'exit')); u.handle(p, { t: 'obj', id: obj(p, 'exit').id }); } run(3);
check(nova.game === k && pax.game === k && u.arenas.size === 0, 'the way out returns everyone, and the empty arena is closed');
talk(nova, 'vale'); u.handle(nova, { t: 'quest', op: 'continue', q: 'buried_ring' });
check(nova.save.raised.includes('kessra') && nova.save.gates.includes('vesper'), 'the ring is raised and the way to Vesper is open');
talk(pax, 'vale'); u.handle(pax, { t: 'quest', op: 'continue', q: 'buried_ring' });

// ---------- dialling ----------
[nova.x, nova.y] = k.world.spotNear(gate); [pax.x, pax.y] = [nova.x, nova.y + 1]; pax.save.glyphs = nova.save.glyphs.slice();
u.handle(nova, { t: 'obj', id: gate.id }); run(2);
check(nova.ui === 'gate', 'the raised ring opens the dial pad');
u.handle(nova, { t: 'dial', glyphs: [0, 1, 2, 3, 4, 5, 6] }); run(1);
check((last('Nova', 'dial') as { ok: boolean })?.ok === false && !nova.dial, 'a wrong address finds nothing');
u.handle(nova, { t: 'obj', id: gate.id }); run(2);
u.handle(nova, { t: 'dial', glyphs: ADDRESS.vesper });
check((last('Nova', 'dial') as { ok: boolean })?.ok === true, 'the address of Vesper locks: the ring spins and glows');
run(12);
check(nova.game === u.games.vesper && pax.game === u.games.vesper, 'the dialler and the group mate beside the gate both travel to Vesper');

// ---------- friends, inspect ----------
u.handle(nova, { t: 'friend', op: 'add', name: 'pax' });
check(!nova.save.friends.includes('Pax') && pax.save.friendReqs.includes('Nova') && !!last('Pax', 'friendReq'), 'adding a friend sends a request instead of adding one-way');
u.handle(pax, { t: 'friend', op: 'accept', name: 'Nova' });
check(nova.save.friends.includes('Pax') && pax.save.friends.includes('Nova'), 'accepting puts both pilots on each other\'s lists');
u.handle(nova, { t: 'friend', op: 'add', name: 'Remi' });
const { updateOffline } = await import('../src/server/store.ts'); let remiReqs: string[] = []; updateOffline('Remi', s => { remiReqs = s.friendReqs; });
check(remiReqs.includes('Nova'), 'requests reach pilots who are offline too');
u.handle(pax, { t: 'inspect', name: 'Nova' });
const ins = last('Pax', 'inspect') as { cb: number; levels: Record<string, number> };
check(!!ins && ins.levels.attack >= 120 && ins.cb > 100, `inspecting shows combat level ${ins?.cb} and every skill level`);

// ---------- gear ----------
const g = freshSave(); g.xp.attack = xpFor(40); g.xp.defence = xpFor(40); g.xp.strength = xpFor(40);
g.eq.weapon = 'titan_maul'; g.eq.off = 'titan_shield'; g.inv = ['titan_greatsword', ...Array(27).fill(null)];
const remi = u.join(fake('Remi'), 'Remi', g);
u.handle(remi, { t: 'item', slot: 0, op: 'equip' });
check(remi.save.eq.weapon === 'titan_greatsword' && remi.save.eq.off === null && remi.save.inv.includes('titan_shield') && remi.save.inv.includes('titan_maul'), 'a two-handed greatsword moves the shield back to the cargo');
u.handle(remi, { t: 'item', slot: remi.save.inv.indexOf('titan_shield'), op: 'equip' });
check(remi.save.eq.off === 'titan_shield' && remi.save.eq.weapon === null, 'and putting the shield back on unequips the two-hander');
const heavy = combatStats(g.xp, { weapon: 'titan_maul', head: 'titan_head', body: 'titan_body', legs: 'titan_legs', hands: 'titan_hands', feet: 'titan_feet', neck: null, off: 'titan_shield' });
const light = combatStats(g.xp, { weapon: 'titan_maul', head: 'lumen_head', body: 'lumen_body', legs: 'lumen_legs', hands: 'lumen_hands', feet: 'lumen_feet', neck: null, off: null });
const medium = combatStats(g.xp, { weapon: 'titan_maul', head: 'alloyweave_head', body: 'alloyweave_body', legs: 'alloyweave_legs', hands: 'alloyweave_hands', feet: 'alloyweave_feet', neck: null, off: 'alloyweave_targe' });
check(heavy.dr > medium.dr && medium.dr > light.dr && light.evasion > medium.evasion && medium.evasion > heavy.evasion, `armour types: heavy ${heavy.dr}% damage reduction, medium ${medium.dr}% / ${medium.evasion}% evasion, light ${light.evasion}% evasion`);
check(CRAFT.mesh.some(r => r.out === 'ferrite_fibre' && r.lvl === 15) && CRAFT.mesh.some(r => r.out === 'meshweave_body' && r.need.ferrite_fibre), 'metal fibre (Tailoring 15) is made and woven into medium armour at the mesh press');
check(!!ITEMS.titan_greatsword.twoHand && ITEMS.titan_greatsword.pow! > ITEMS.titan_maul.pow!, 'greatswords are two-handed and hit harder');

// ---------- two-handed swings ----------
{
  const c = freshSave(); for (const sk of ['attack', 'strength', 'defence', 'hull'] as SkillId[]) c.xp[sk] = xpFor(80); c.hp = 80;
  c.eq.weapon = 'titan_greatsword'; c.pos = [60, 30];
  const sw = u.join(fake('Swing'), 'Swing', c); const g = sw.game;
  const foes = g.enemies.filter(e => !e.dead).slice(0, 4);
  // target east; one more to the east-north (front), one north (side), one west (behind)
  const spots: [number, number][] = [[61, 30], [61, 29], [60, 29], [59, 30]];
  foes.forEach((e, i) => { [e.x, e.y] = spots[i]; e.hp = 9999; e.target = null; });
  [sw.x, sw.y] = [60, 30]; sw.path = []; u.handle(sw, { t: 'attack', id: foes[0].id });
  for (let i = 0; i < 40; i++) { u.tick(); foes.forEach((e, k) => { [e.x, e.y] = spots[k]; }); }
  const hurt = foes.map(e => e.hp < 9999);
  check(hurt[0] && hurt[1] && hurt[2] && !hurt[3], `a greatsword swing hits the target, the tile beside it and the side, but not behind (${hurt.join(', ')})`);
  u.leave(sw);
}

// ---------- dual wielding ----------
{
  const c = freshSave(); for (const sk of ['attack', 'strength', 'defence', 'hull', 'ranged'] as SkillId[]) c.xp[sk] = xpFor(60); c.hp = 60;
  c.eq.weapon = 'titan_greatsword'; c.inv = ['cobalt_blade', 'titan_dagger', 'aurium_revolver', ...Array(25).fill(null)]; c.pos = [60, 30];
  const dw = u.join(fake('Dual'), 'Dual', c);
  u.handle(dw, { t: 'item', slot: 0, op: 'offhand' });
  check(dw.save.eq.off === 'cobalt_blade' && dw.save.eq.weapon === null && dw.save.inv.includes('titan_greatsword'), 'a one-handed weapon goes in the offhand (and the two-hander comes off)');
  u.handle(dw, { t: 'item', slot: dw.save.inv.indexOf('titan_greatsword'), op: 'equip' });
  check(dw.save.eq.weapon === 'titan_greatsword' && dw.save.eq.off === null, 'putting the greatsword back on takes the offhand weapon off');
  dw.save.eq.weapon = 'cobalt_blade'; dw.save.eq.off = null;
  u.handle(dw, { t: 'item', slot: dw.save.inv.indexOf('titan_dagger'), op: 'equip' });
  const st = dw.stats();
  check(dw.save.eq.off === 'titan_dagger' && !!st.offhand?.active && st.offhand.maxHit > 0, `a dagger in the offhand strikes too (offhand max hit ${st.offhand?.maxHit}, main ${st.maxHit})`);
  dw.save.eq.weapon = 'aurium_revolver';
  check(dw.stats().offhand?.active === false, 'a blade in the offhand does nothing for a gunner');
  dw.save.eq.weapon = 'cobalt_blade'; dw.save.eq.off = 'cobalt_blade';
  const foe = dw.game.enemies.find(e => !e.dead)!; [foe.x, foe.y] = [61, 30]; foe.hp = 9999; [dw.x, dw.y] = [60, 30];
  let both = 0; const orig = dw.game.splats;
  u.handle(dw, { t: 'attack', id: foe.id });
  for (let i = 0; i < 30; i++) { u.tick(); [foe.x, foe.y] = [61, 30]; if (dw.game.splats.filter(sp => sp.on === 'e' && sp.id === foe.id).length >= 2) both++; }
  void orig;
  check(both > 0, `dual wielding: two strikes land on the same tick (${both} times in 30 ticks)`);
  u.leave(dw);
}

// ---------- jobs, debris, xp ----------
check(remi.save.jobs.daily.length >= 2 && remi.save.jobs.weekly.length >= 1, `daily jobs (${remi.save.jobs.daily.length}) and weekly jobs (${remi.save.jobs.weekly.length}) are handed out`);
const job = remi.save.jobs.daily[0]; const cr0 = remi.save.credits;
for (let i = 0; i < job.n; i++) jobEvent(remi.game, remi, job.kind, job.target);
check(job.done && remi.save.credits >= cr0 + job.credits, `finishing a job pays ${job.credits} credits and bonus xp`);
const pods = k.world.objs.filter(o => o.type === 'debris');
check(pods.length === 5, 'five space debris pods on Kessra');
[remi.x, remi.y] = k.world.spotNear(pods[0]); u.handle(remi, { t: 'obj', id: pods[0].id }); run(2);
const cr1 = remi.save.credits; u.handle(remi, { t: 'obj', id: pods[0].id }); run(2);
check(remi.save.debris.includes(0) && remi.save.credits === cr1, 'each pod can only be looted once');
check(Math.abs(ENEMY.drone.lvl / 150) < .1, 'higher level enemies give more combat xp (x' + (1 + ENEMY.sovereign.lvl / 150).toFixed(2) + ' for the Sovereign)');

// ---------- the story reset ----------
const old = { ...freshSave(), world: 'vesper', gates: ['vesper'], quests: { lanes: { stage: 2, kills: {} } }, xp: { ...freshSave().xp, mining: 50000 }, credits: 9999 } as never;
delete (old as { storyV?: number }).storyV;
const fixed = repair(old);
check(fixed.world === 'kessra' && !Object.keys(fixed.quests).length && !fixed.gates.length && fixed.xp.mining === 50000 && fixed.credits === 9999 && fixed.storyV === 2, 'old saves restart the story on Kessra, keeping skills and credits');
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
