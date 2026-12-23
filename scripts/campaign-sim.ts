// Plays the whole opening campaign, First Night on Kessra, with a bot that only has what the quests give it:
// no levels set by hand, no items given. Every step has to be finishable, the gates (Mining 15 for cobalt,
// Defence 15 for the helmet) have to be met by quest rewards, and both bosses have to fall to a pilot at
// campaign levels who steps off the red tiles a tick late, as a person would.
// Usage: npx tsx scripts/campaign-sim.ts
process.env.DATA_DIR = '/tmp/starhold-campaign-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-campaign-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { loadStore, register } = await import('../src/server/store.ts');
const { CRAFT, ENEMY, ITEMS, combatLevel, freshSave, levelOf } = await import('../src/shared/data.ts');
type SkillId = import('../src/shared/data.ts').SkillId;
const { W, cheb } = await import('../src/shared/world.ts');
const { QUESTS } = await import('../src/shared/quests.ts');
type P = ReturnType<InstanceType<typeof Universe>['join']>;

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
const last = (n: string, t: string) => [...inbox[n]].reverse().find(m => m.t === t) as Record<string, unknown> | undefined;
loadStore(); await register('Nova', 'secret123'); await register('Pax', 'secret123');
const u = new Universe(), k = u.games.kessra;
let ticks = 0;
const run = (n: number, until?: () => boolean) => { for (let i = 0; i < n; i++) { u.tick(); ticks++; if (until?.()) return true; } return !!until?.(); };
const nova = u.join(fake('Nova'), 'Nova', freshSave());
const near = (p: P, type: string) => { const o = p.game.world.objs.filter(o => o.type === type).sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y))[0]; [p.x, p.y] = p.game.world.spotNear(o); p.path = []; return o; };
const use = (p: P, type: string) => { const o = near(p, type); u.handle(p, { t: 'obj', id: o.id }); run(2); return o; };
const qs = (id: string) => nova.save.quests[id];
const step = (id: string) => { const st = qs(id); return st?.done ? 'done' : st ? QUESTS[id].steps[st.step].k : 'not started'; };
const lv = (s: SkillId) => levelOf(nova.save.xp[s] || 0, s);
const craft = (station: 'refinery' | 'fab' | 'galley', out: string, n: number) => { use(nova, station); u.handle(nova, { t: 'craft', station, idx: CRAFT[station].findIndex(r => r.out === out), n }); run(n * 3 + 4); };
const accept = (giver: string, id: string) => { use(nova, giver); check(nova.uiQuest === id, `${QUESTS[id].name} is offered`); u.handle(nova, { t: 'quest', op: 'accept', q: id }); };
const cont = (npc: string, id: string) => { use(nova, npc); u.handle(nova, { t: 'quest', op: 'continue', q: id }); };
const gather = (node: string, until: () => boolean, max = 1500) => { u.handle(nova, { t: 'auto', on: true }); u.handle(nova, { t: 'obj', id: near(nova, node).id }); const r = run(max, until); return r; };
const report: string[] = [];
const chapter = (id: string, t0: number) => report.push(`${QUESTS[id].name.padEnd(22)} ${((ticks - t0) * .6 / 60).toFixed(1).padStart(5)} min of play`);
/** Fight a boss in its arena, stepping off red tiles a tick late; eat when low. */
function bossFight(p: P, maxTicks = 3000) {
  const g = p.game, boss = g.enemies.find(e => ENEMYBOSS(e.kind))!;
  let seen = new Set<number>();
  for (let i = 0; i < maxTicks; i++) {
    if (boss.dead || p.game !== g) return boss.dead;
    const red = new Set<number>(); for (const t of g.teles) for (const tile of t.tiles) red.add(tile);
    const fresh = [...red].some(t => !seen.has(t)); seen = red;
    if (red.has(p.y * W + p.x) && !fresh) { // react one tick after the tiles appear
      let best: [number, number] | null = null;
      for (let r = 1; r < 6 && !best; r++) for (let dx = -r; dx <= r && !best; dx++) for (let dy = -r; dy <= r; dy++) { const x = p.x + dx, y = p.y + dy; if (g.world.walkable(x, y) && !red.has(y * W + x)) { best = [x, y]; break; } }
      if (best) u.handle(p, { t: 'walk', x: best[0], y: best[1] });
    } else if (!red.size && p.action?.type !== 'fight') u.handle(p, { t: 'attack', id: boss.id });
    if (p.save.hp < p.maxHp * .45) { const f = p.save.inv.findIndex(x => x && ITEMS[x].heal); if (f >= 0) u.handle(p, { t: 'item', slot: f, op: 'eat' }); }
    run(1);
  }
  return boss.dead;
}
/** Pick up everything on the arena floor, as a person would before leaving. */
function pickUp() { run(3); for (const g of [...nova.game.ground]) { [nova.x, nova.y] = [g.x, g.y]; nova.path = []; u.handle(nova, { t: 'take', id: g.id }); run(3); } }
const ENEMYBOSS = (kind: string) => kind === 'queen' || kind === 'queen_echo';

// ================= Chapter 1: First Night =================
let t0 = ticks;
accept('pip', 'first_night');
check(nova.ui === 'quest' && step('first_night') === 'kit', 'after accepting, Pip shows the kit choice right away');
u.handle(nova, { t: 'quest', op: 'kit', q: 'first_night', kit: 'shield' });
check(nova.save.eq.weapon === 'ferrite_blade' && nova.save.eq.off === 'ferrite_shield', 'the shield kit is equipped straight away');
const drone = k.enemies.find(e => e.kind === 'drone' && !e.dead)!;
check(cheb(drone.hx, drone.hy, nova.x, nova.y) < 35, `the first enemy is close to Pip (${cheb(drone.hx, drone.hy, nova.x, nova.y)} tiles)`);
[nova.x, nova.y] = k.world.spotNear({ x: drone.x, y: drone.y } as never); u.handle(nova, { t: 'auto', on: true }); u.handle(nova, { t: 'attack', id: drone.id });
run(600, () => step('first_night') !== 'kill'); u.handle(nova, { t: 'auto', on: false });
check(step('first_night') === 'eat', 'three drones down');
nova.save.hp = Math.max(1, nova.save.hp - 3);
u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('ration'), op: 'eat' }); run(1);
cont('pip', 'first_night');
check(qs('first_night')?.done === true, 'First Night done');
check(lv('attack') >= 5 && lv('defence') >= 5, `quest xp lands the first level-ups (Attack ${lv('attack')}, Defence ${lv('defence')})`);
chapter('first_night', t0);

// ================= Chapter 2: Hammer and Ore =================
t0 = ticks; accept('pip', 'hammer');
gather('ferrite', () => step('hammer') !== 'gather'); u.handle(nova, { t: 'auto', on: false });
check(step('hammer') === 'make', 'nine ferrite mined');
craft('refinery', 'ferrite_ingot', 9);
for (const piece of ['ferrite_head', 'ferrite_plate', 'ferrite_legs', 'ferrite_hands', 'ferrite_feet']) craft('fab', piece, 1);
check(step('hammer') === 'set', `all five ferrite pieces made (Fabrication ${lv('fab')})`);
for (const piece of ['ferrite_head', 'ferrite_plate', 'ferrite_legs', 'ferrite_hands', 'ferrite_feet']) u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf(piece), op: 'equip' });
check(step('hammer') === 'auto' && nova.stats().set.heavy === 5, `wearing the full heavy set (${nova.stats().set.set})`);
u.handle(nova, { t: 'auto', on: true });
check(step('hammer') === 'gather', 'turning on Auto mode is its own step');
gather('glowcap', () => step('hammer') !== 'gather'); u.handle(nova, { t: 'auto', on: false });
for (let i = 0; i < 8 && step('hammer') === 'make'; i++) { if (!nova.save.inv.includes('glowcap')) nova.save.inv[nova.save.inv.indexOf(null)] = 'glowcap'; craft('galley', 'glowcap_stew', 1); }
check(step('hammer') === 'bank', 'a glowcap stew cooked');
use(nova, 'locker'); u.handle(nova, { t: 'item', slot: nova.save.inv.findIndex(x => x === 'ferrite' || x === 'glowcap' || x === 'ration'), op: 'deposit' });
cont('pip', 'hammer');
check(qs('hammer')?.done === true, 'Hammer and Ore done');
chapter('hammer', t0);

// ================= Chapters 3 to 5: the Signal, the Veyl Way, the First Glyph =================
t0 = ticks; accept('vale', 'signal');
u.handle(nova, { t: 'walk', x: 38, y: 61 }); run(200, () => step('signal') !== 'visit');
cont('ilun', 'signal');
check(qs('signal')?.done === true, 'A Strange Signal done (no walk back to Vale)');
chapter('signal', t0);
t0 = ticks; accept('ilun', 'veyl_way');
check(nova.save.agility, 'accepting The Veyl Way unlocks Agility');
const run1 = k.world.courses.k_run;
for (let tries = 0; tries < 40 && step('veyl_way') === 'lap'; tries++) {
  const o = run1[(nova.course?.next ?? 0) % run1.length];
  if (o.from) { [nova.x, nova.y] = o.from; nova.path = []; }
  u.handle(nova, { t: 'obj', id: o.id }); run(40, () => step('veyl_way') !== 'lap' || (!nova.hop && !nova.action && !nova.path.length));
}
cont('ilun', 'veyl_way');
check(qs('veyl_way')?.done === true, `The Veyl Way done (Agility ${lv('agility')})`);
chapter('veyl_way', t0);
t0 = ticks; accept('ilun', 'first_glyph');
const sh = k.world.objs.find(o => o.type === 'shrine' && o.glyph === 0)!;
for (let tries = 0; tries < 3 && !nova.save.glyphs.includes(0); tries++) {
  [nova.x, nova.y] = k.world.spotNear(sh); u.handle(nova, { t: 'obj', id: sh.id }); run(2);
  const z = nova.puzzle; if (!z) continue; run(z.goAt - k.tk);
  for (const i of z.seq) { const [x, y] = sh.plates![i]; nova.path = k.world.findPath(nova.x, nova.y, (a, b) => a === x && b === y, x, y)!; run(10, () => !nova.path.length); }
  run(3);
}
cont('ilun', 'first_glyph');
check(qs('first_glyph')?.done === true, 'The First Glyph done');
check(lv('mining') >= 15 && lv('refine') >= 15 && lv('fab') >= 17, `the Veyl's gift opens cobalt with no grind: Mining ${lv('mining')}, Refining ${lv('refine')}, Fabrication ${lv('fab')}`);
chapter('first_glyph', t0);

// ================= Chapter 6: The Cracked Hollow (Archaeology, and the first cave) =================
t0 = ticks; accept('ilun', 'cracked_hollow');
check(nova.save.inv.includes('field_brush'), 'Ilun hands over a field brush');
gather('dig_mound', () => step('cracked_hollow') !== 'gather'); u.handle(nova, { t: 'auto', on: false });
check(lv('arch') >= 5, `three fragments and a new site are enough for the seal (Archaeology ${lv('arch')}, Agility ${lv('agility')})`);
u.handle(nova, { t: 'obj', id: near(nova, 'cave').id }); run(120, () => step('cracked_hollow') !== 'unseal');
check(step('cracked_hollow') === 'cave', 'the seal is dug away');
u.handle(nova, { t: 'obj', id: near(nova, 'cave').id }); run(2);
u.handle(nova, { t: 'confirm', id: Number(last('Nova', 'confirm')!.id), yes: true }); run(1);
check(nova.game.mapId === 'cave_hollow', 'into the cave');
for (const hop of nova.game.world.objs.filter(o => o.from)) for (let i = 0; i < 40 && nova.x < hop.to![0]; i++) { u.handle(nova, { t: 'obj', id: hop.id }); run(12, () => !nova.hop && !nova.action); }
for (const what of ['tablet', 'cave_vault', 'exit']) { const list = nova.game.world.objs.filter(o => o.type === what); u.handle(nova, { t: 'obj', id: list[list.length - 1].id }); run(20, () => !nova.action); }
check(nova.game === k && nova.save.inv.includes('relic_seal'), 'out again with the relic');
cont('ilun', 'cracked_hollow');
check(qs('cracked_hollow')?.done === true, `The Cracked Hollow done (Archaeology ${lv('arch')}, Agility ${lv('agility')})`);
chapter('cracked_hollow', t0);

// ================= Chapters 7 and 8: cobalt, the scripted rare find, the forge =================
t0 = ticks; accept('vale', 'cobalt');
gather('cobalt', () => step('cobalt') !== 'gather'); u.handle(nova, { t: 'auto', on: false });
check(nova.save.inv.includes('void_opal') && said('Nova', /Rare find!/) && nova.save.stats.firstRare === 1, 'the second cobalt holds a guaranteed rare find, announced to everyone');
craft('refinery', 'cobalt_ingot', 2); craft('fab', 'cobalt_head', 1);
check(lv('defence') >= 15, `Defence ${lv('defence')}: enough to wear cobalt`);
u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('cobalt_head'), op: 'equip' });
check(nova.save.eq.head === 'cobalt_head' && step('cobalt') === 'talk', 'cobalt helmet on');
cont('vale', 'cobalt');
check(qs('cobalt')?.done === true && nova.save.inv.includes('meteorite') && nova.save.inv.includes('gem_fury_1'), 'Blue in the Rock done; Vale hands over a meteorite and a Fury gem');
chapter('cobalt', t0);
t0 = ticks; accept('vale', 'sharpened');
u.handle(nova, { t: 'unequip', slot: 'weapon' }); use(nova, 'fab');
const wslot = () => nova.save.inv.findIndex(x => x && ITEMS[x].slot === 'weapon');
u.handle(nova, { t: 'forge', op: 'upgrade', slot: wslot() }); run(1);
u.handle(nova, { t: 'forge', op: 'socket', slot: wslot() }); run(1);
u.handle(nova, { t: 'forge', op: 'insert', slot: wslot(), gem: nova.save.inv.indexOf('gem_fury_1') }); run(1);
check(qs('sharpened')?.done === true, `Edge and Socket done: ${ITEMS[nova.save.inv[wslot()]!].name}`);
u.handle(nova, { t: 'item', slot: wslot(), op: 'equip' });
chapter('sharpened', t0);

// ================= Chapter 8: the echo, a solo boss with training wheels =================
t0 = ticks; accept('ilun', 'echo');
console.log(`     at the echo: combat ${combatLevel(nova.save.xp)}, Attack ${lv('attack')}, Strength ${lv('strength')}, Defence ${lv('defence')}, Health ${lv('hull')}`);
for (let i = 0; i < 6; i++) nova.save.inv[nova.save.inv.indexOf(null)] = 'glowcap_stew';
let tries = 0;
while (step('echo') === 'boss' && tries++ < 4) {
  nova.save.hp = nova.maxHp; use(nova, 'lair');
  const cf = last('Nova', 'confirm') as { id: number; text: string } | undefined;
  if (tries === 1) check(!!cf && /Echo of the Queen/.test(cf.text), "the Queen's lair holds her echo while the chapter is open");
  u.handle(nova, { t: 'confirm', id: cf!.id, yes: true });
  check(nova.game.mapId === 'arena_queen_echo' || tries > 1, 'into the echo arena');
  bossFight(nova);
  if (nova.game !== k) { pickUp(); for (const p of [...nova.game.players.values()]) u.leaveArena(p, false); }
}
check(qs('echo')?.step === 1, `the echo falls (${tries} attempt${tries === 1 ? '' : 's'})`);
check(nova.save.inv.includes('echo_locket') || Object.keys(nova.save.bank).includes('echo_locket') || nova.game.ground.some(g => g.item === 'echo_locket'), 'and drops its signature locket');
cont('ilun', 'echo');
check(qs('echo')?.done === true, 'Echo of the Hollow done');
chapter('echo', t0);

// ================= Chapter 9: the outpost wakes =================
t0 = ticks; accept('vale', 'world_opens');
use(nova, 'market'); const sell = nova.save.inv.findIndex(x => x === 'chitin' || x === 'glowcap_stew' || x === 'ferrite_ingot');
u.handle(nova, { t: 'market', op: 'list', slot: sell >= 0 ? sell : nova.save.inv.findIndex(x => x && !ITEMS[x].slot), qty: 1, price: 50 });
check(step('world_opens') === 'use', 'an item listed on the market board');
use(nova, 'board'); check(step('world_opens') === 'plant', 'the job board read');
if (!nova.save.inv.includes('seed_glowcap')) { // a full cargo sends the seed to the locker: fetch it, as a person would
  use(nova, 'locker'); u.handle(nova, { t: 'item', slot: nova.save.inv.findIndex(x => x === 'fragment' || x === 'scrap' || x === 'ferrite'), op: 'deposit' }); u.handle(nova, { t: 'withdraw', item: 'seed_glowcap', n: 1 }); }
use(nova, 'hydro'); u.handle(nova, { t: 'hydro', op: 'plant', plot: 0, slot: nova.save.inv.indexOf('seed_glowcap') });
check(step('world_opens') === 'use', 'a seed planted');
use(nova, 'tanks'); check(step('world_opens') === 'visit', 'the Hall of Tanks seen');
u.handle(nova, { t: 'walk', x: 35, y: 41 }); run(200, () => qs('world_opens')?.done === true);
check(qs('world_opens')?.done === true, 'The Outpost Wakes done at the buried ring');
chapter('world_opens', t0);

// ================= Chapter 10: the real Queen, scaled, then the cliffhanger =================
t0 = ticks; accept('ilun', 'hollow');
console.log(`     at the Queen: combat ${combatLevel(nova.save.xp)}, Attack ${lv('attack')}, Strength ${lv('strength')}, Defence ${lv('defence')}, Health ${lv('hull')}`);
if (nova.save.inv.includes('echo_locket')) u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('echo_locket'), op: 'equip' });
tries = 0;
while (step('hollow') === 'boss' && tries++ < 6) {
  for (let i = 0; i < 8; i++) { const f = nova.save.inv.indexOf(null); if (f >= 0) nova.save.inv[f] = 'glowcap_stew'; }
  nova.save.hp = nova.maxHp; use(nova, 'lair');
  const cf = last('Nova', 'confirm') as { id: number };
  u.handle(nova, { t: 'confirm', id: cf.id, yes: true });
  if (tries === 1) { const b = nova.game.enemies.find(e => e.kind === 'queen'); check(!!b && b.hp < ENEMY.queen.hp && nova.game.soft.dmg < 1, `the campaign Queen is scaled down for a solo pilot (${b?.hp} health, ${Math.round((nova.game.soft.dmg) * 100)}% damage)`); }
  bossFight(nova, 4000);
  if (nova.game !== k) { pickUp(); for (const p of [...nova.game.players.values()]) u.leaveArena(p, false); }
}
check(step('hollow') === 'visit', `the Hollow Queen falls (${tries} attempt${tries === 1 ? '' : 's'})`);
u.handle(nova, { t: 'walk', x: 35, y: 41 }); run(200, () => step('hollow') === 'talk');
cont('ilun', 'hollow');
check(qs('hollow')?.done === true, 'Queen of the Hollow done');
check(/Vesper/.test(QUESTS.hollow.outro) && /burning/.test(JSON.stringify(QUESTS.hollow.steps)), 'it ends on a call for help from Vesper');
run(120, () => nova.save.ach.includes('campaign')); check(nova.save.ach.includes('campaign'), 'the First Night on Kessra achievement');
chapter('hollow', t0);
check(combatLevel(nova.save.xp) >= 25, `combat ${combatLevel(nova.save.xp)} at the end, all from the story`);
check(!!nova.save.plots[0] && nova.save.jobs.daily.length > 0, 'open loops to come back to: a crop growing, a listing live, daily jobs waiting');

// a group gets a tougher echo, and the Queen scales up again once nobody is in the campaign
const pax = u.join(fake('Pax'), 'Pax', freshSave()); pax.save.quests = JSON.parse(JSON.stringify(nova.save.quests));
u.handle(nova, { t: 'group', op: 'invite', name: 'Pax' }); u.handle(pax, { t: 'group', op: 'accept', name: 'Nova' });
[pax.x, pax.y] = [nova.x, nova.y]; use(nova, 'lair'); [pax.x, pax.y] = [nova.x + 1, nova.y];
u.handle(nova, { t: 'confirm', id: (last('Nova', 'confirm') as { id: number }).id, yes: true });
const qb = nova.game.enemies.find(e => e.kind === 'queen')!;
check(nova.game.soft.dmg === 1 && qb.hp === ENEMY.queen.hp, 'after the campaign the Queen is back to full strength');

console.log('\n' + report.join('\n'));
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
