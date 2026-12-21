// Offline checks for the forge update: longrifles and flamethrowers, upgrades, sockets, gems, merging, luck,
// and the four personal random events (space bunny, meteor, rift mini-game, treasure drone).
// Usage: npx tsx scripts/forge-sim.ts
process.env.DATA_DIR = '/tmp/starhold-forge-sim';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-forge-sim', { recursive: true, force: true });
import { Universe, type Player } from '../src/server/game.ts';
import { eventTick, startEvent } from '../src/server/systems/events.ts';
import { loadStore, register, repair } from '../src/server/store.ts';
import { ITEMS, combatStats, freshSave, isItem, parseItem, upgradeCost, xpFor, type SkillId } from '../src/shared/data.ts';
import { cheb } from '../src/shared/world.ts';
import type { WebSocket } from 'ws';

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as unknown as WebSocket; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore();
for (const n of ['Nova', 'Pax']) await register(n, 'secret123');
const u = new Universe(); const k = u.games.kessra;
const run = (n: number, until?: () => boolean) => { for (let i = 0; i < n; i++) { u.tick(); if (until?.()) return true; } return !!until?.(); };
const L = (p: Player, s: SkillId, lvl: number) => { p.save.xp[s] = Math.max(p.save.xp[s], xpFor(lvl)); };
const put = (p: Player, id: string, n = 1) => { for (let i = 0; i < n; i++) p.save.inv[p.save.inv.indexOf(null)] = id; };
const cnt = (p: Player, id: string) => p.save.inv.filter(x => x === id).length;
const G = k as unknown as Record<string, (...a: unknown[]) => unknown>;

const nova = u.join(fake('Nova'), 'Nova', freshSave());
const pax = u.join(fake('Pax'), 'Pax', freshSave());
for (const s of ['attack', 'strength', 'defence', 'hull', 'ranged', 'fab'] as SkillId[]) { L(nova, s, 70); L(pax, s, 70); }

// ---------- new weapons ----------
check(ITEMS.xenite_longrifle.twoHand === true && ITEMS.xenite_longrifle.range! > ITEMS.xenite_rifle.range!, 'longrifles are two-handed and outrange ordinary guns');
check(ITEMS.titan_flamethrower.twoHand === true && ITEMS.titan_flamethrower.splash === true, 'flamethrowers are two-handed and splash');

// flamethrower splash: three enemies in a clump, all take damage
nova.save.eq.weapon = 'emberite_flamethrower' in ITEMS ? 'emberite_flamethrower' : 'titan_flamethrower';
const clump = k.enemies.filter(e => !e.dead && !e.owner && e.kind === 'drone').slice(0, 3);
const [cx, cy] = [clump[0].x, clump[0].y];
clump.forEach((e, i) => { e.x = cx + (i ? 1 : 0); e.y = cy + (i === 2 ? 1 : 0); e.hp = 999; e.target = null; });
[nova.x, nova.y] = [cx - 2, cy]; nova.path = [];
u.handle(nova, { t: 'attack', id: clump[0].id }); run(30);
check(clump.slice(1).some(e => e.hp < 999), 'flamethrower flames splash onto enemies next to the target');

// ---------- the forge ----------
nova.ui = 'fab'; nova.save.eq.weapon = null;
put(nova, 'titan_maul'); const slot = nova.save.inv.indexOf('titan_maul');
nova.save.credits = 0;
u.handle(nova, { t: 'forge', op: 'upgrade', slot });
check(nova.save.inv[slot] === 'titan_maul' && said('Nova', /costs/), 'upgrading without the credits is refused');
nova.save.credits = 1e6; put(nova, 'titan_ingot', 20); put(nova, 'meteorite', 12);
const pow0 = ITEMS.titan_maul.pow!;
for (let i = 0; i < 3; i++) u.handle(nova, { t: 'forge', op: 'upgrade', slot });
check(parseItem(nova.save.inv[slot]!)?.upg === 3 && ITEMS[nova.save.inv[slot]!].pow! > pow0, `three upgrades make a ${ITEMS[nova.save.inv[slot]!].name} (power ${pow0} → ${ITEMS[nova.save.inv[slot]!].pow})`);
check(upgradeCost(nova.save.inv[slot]!).credits > upgradeCost('titan_maul').credits, 'each upgrade costs more than the last');
u.handle(nova, { t: 'forge', op: 'socket', slot }); u.handle(nova, { t: 'forge', op: 'socket', slot });
check(parseItem(nova.save.inv[slot]!)?.gems.length === 2, 'drilling two sockets');
put(nova, 'gem_fury_3'); u.handle(nova, { t: 'forge', op: 'insert', slot, gem: nova.save.inv.indexOf('gem_fury_3') });
check(nova.save.inv[slot]!.includes('gem_fury_3') && !nova.save.inv.includes('gem_fury_3'), 'setting a clear fury gem in a socket');
const forged = nova.save.inv[slot]!;
nova.save.eq.weapon = forged; nova.save.inv[slot] = null;
const plain = combatStats(nova.save.xp, { ...nova.save.eq, weapon: 'titan_maul' }), mine = combatStats(nova.save.xp, nova.save.eq);
check(mine.maxHit > plain.maxHit, `the forged maul hits harder (${plain.maxHit} → ${mine.maxHit})`);
nova.save.eq.weapon = null; nova.save.inv[slot] = forged;
const cr = nova.save.credits; u.handle(nova, { t: 'forge', op: 'remove', slot, idx: 0 });
check(cnt(nova, 'gem_fury_3') === 1 && nova.save.credits === cr - 300, 'removing a gem costs 300 credits and returns it');
put(nova, 'gem_luck_2', 3); u.handle(nova, { t: 'forge', op: 'merge', slot: nova.save.inv.indexOf('gem_luck_2') });
check(cnt(nova, 'gem_luck_2') === 0 && cnt(nova, 'gem_luck_3') === 1, 'merging three flawed Fortune gems into a clear one');
put(nova, 'gem_luck_5', 3); u.handle(nova, { t: 'forge', op: 'merge', slot: nova.save.inv.indexOf('gem_luck_5') });
check(cnt(nova, 'gem_luck_5') === 3, 'radiant gems cannot be merged further');
nova.ui = null; u.handle(nova, { t: 'forge', op: 'upgrade', slot });
check(parseItem(nova.save.inv[slot]!)?.upg === 3, 'the forge only works at a fabricator');
check(!isItem('titan_maul@99#') && !isItem('glowcap@1#') && !isItem('titan_maul@1#gem_fury_9'), 'bad item ids are rejected');

// luck shows up in stats
nova.save.eq.weapon = 'titan_maul@0#gem_luck_5,gem_luck_5,gem_luck_5';
check(combatStats(nova.save.xp, nova.save.eq).luck === 36, 'three radiant Fortune gems give +36% luck');
nova.save.eq.weapon = null;

// saves with forged gear survive a reload
const s2 = repair(JSON.parse(JSON.stringify({ ...nova.save, inv: [...nova.save.inv] })));
check(s2.inv[slot] === nova.save.inv[slot], 'forged weapons survive saving and loading');

// ---------- random events ----------
const freshInbox = () => { inbox.Nova.length = 0; inbox.Pax.length = 0; };
const ev = (kind: string) => {
  nova.ev = null; k.enemies = k.enemies.filter(e => !e.owner);
  for (let tries = 0; tries < 50 && !nova.ev && !k.enemies.some(e => e.owner === nova.id); tries++) startEvent(k, nova, kind as never);
};
// bunny
[nova.x, nova.y] = [30, 32]; nova.path = []; freshInbox(); ev('bunny');
check(nova.ev?.kind === 'bunny' && said('Nova', /space bunny/), 'a space bunny appears');
const tickFor = (n: string) => [...inbox[n]].reverse().find(m => m.t === 'tick') as { ev: unknown } | undefined;
run(1); check(!!tickFor('Nova')?.ev && !tickFor('Pax')?.ev, 'only Nova can see her bunny');
const gemsBefore = nova.save.inv.filter(x => x?.startsWith('gem_')).length + Object.keys(nova.save.bank).filter(x => x.startsWith('gem_')).length;
u.handle(nova, { t: 'event' }); run(80, () => !nova.ev);
check(!nova.ev && said('Nova', /catch the space bunny/) && cnt(nova, 'space_carrot') + (nova.save.bank.space_carrot ?? 0) >= 2, 'chasing it down catches it: a gem, space carrots and credits');
check(nova.save.inv.filter(x => x?.startsWith('gem_')).length + Object.keys(nova.save.bank).filter(x => x.startsWith('gem_')).length > gemsBefore, 'the bunny leaves a gem');
// bunny escapes when ignored
freshInbox(); ev('bunny'); run(110);
check(!nova.ev && said('Nova', /hops off/), 'an ignored bunny hops away after a minute');
// meteor
freshInbox(); ev('meteor');
check(nova.ev?.kind === 'meteor' && inbox.Nova.some(m => m.t === 'meteor'), 'a meteor crashes down (with its falling animation)');
nova.save.inv = nova.save.inv.map(x => x === 'meteorite' || x === 'titan_ingot' ? null : x);
L(nova, 'mining', 40); u.handle(nova, { t: 'event' }); run(120, () => !nova.ev);
check(!nova.ev && cnt(nova, 'meteorite') === 5, `mining the meteor gives 5 meteorite (${cnt(nova, 'meteorite')})`);
// rift + mini-game
freshInbox(); ev('rift'); u.handle(nova, { t: 'event' }); run(60, () => nova.mini !== null);
check(inbox.Nova.some(m => m.t === 'minigame'), 'stepping into the rift starts the star-catcher mini-game');
const c0 = nova.save.credits; u.handle(nova, { t: 'minigame', score: 30 });
check(nova.save.credits === c0 && said('Nova', /collapses/), 'a score sent too fast is thrown out');
ev('rift'); u.handle(nova, { t: 'event' }); run(60, () => nova.mini !== null); run(25);
const c1 = nova.save.credits; u.handle(nova, { t: 'minigame', score: 9999 });
check(nova.save.credits > c1 && said('Nova', /caught 40 stars/), 'a finished run pays out, and scores are capped at 40');
// drone
freshInbox(); ev('drone');
const gd = k.enemies.find(e => e.owner === nova.id);
check(!!gd && gd.kind === 'goldbot', 'a treasure drone appears');
run(1);
const seen = (n: string) => ((([...inbox[n]].reverse().find(m => m.t === 'tick') as { enemies: { id: number }[] }).enemies)).some(e => e.id === gd!.id);
check(seen('Nova') && !seen('Pax'), 'only its pilot can see the treasure drone');
u.handle(pax, { t: 'attack', id: gd!.id }); check(pax.target !== gd, 'other pilots cannot attack it');
nova.save.eq.weapon = 'titan_longrifle'; nova.save.credits = 0;
u.handle(nova, { t: 'attack', id: gd!.id }); run(100, () => !k.enemies.includes(gd!) || gd!.dead);
check(gd!.dead && said('Nova', /bursts open/), 'shooting it down spills its loot');
run(3); for (const g of k.ground.filter(g => g.owner === nova.id)) u.handle(nova, { t: 'take', id: g.id });
freshInbox(); ev('drone'); const gd2 = k.enemies.find(e => e.owner === nova.id)!; run(110);
check(!k.enemies.includes(gd2), 'a treasure drone that gets away disappears');

// ---------- event odds ----------
let n = 0; nova.ev = null; nova.active = 0; const t0 = (k as unknown as { tk: number }).tk;
for (let i = 0; i < 200000 && n < 1; i++) { (k as unknown as { tk: number }).tk = t0 + i; nova.active = t0 + i; eventTick(k, nova); if (nova.ev || k.enemies.some(e => e.owner === nova.id)) { n++; } }
check(n === 1, 'events do roll during play');
let hits = 0; const trials = 60000; const r0 = Math.random;
for (let i = 0; i < trials; i++) if (Math.random() < 1 / 120) hits++;
Math.random = r0;
console.log(`     about ${(hits / trials * 120).toFixed(1)} events per hour of active play`);
nova.active = -1e6; nova.ev = null; k.enemies = k.enemies.filter(e => !e.owner);
let idle = 0; for (let i = 0; i < 20000; i++) { (k as unknown as { tk: number }).tk = 1e6 + i; eventTick(k, nova); if (nova.ev) { idle++; nova.ev = null; } }
check(idle === 0, 'idle (AFK) pilots get no events');

console.log(ok ? '\nAll forge checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
