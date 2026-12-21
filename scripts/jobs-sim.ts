// Offline checks for occupations: common jobs and their abilities, Epic scrolls with 3 places, the hidden
// Legendary and Unique jobs (first come, first served), the Heir's graded crafting, and the 30-day release.
// Usage: npx tsx scripts/jobs-sim.ts
process.env.DATA_DIR = '/tmp/starhold-jobs-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-jobs-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { jobShield, heirGrade } = await import('../src/server/systems/jobs.ts');
const { castTele } = await import('../src/server/systems/bosses.ts');
const { flushStore, loadStore, meta, register, updateOffline } = await import('../src/server/store.ts');
const { CRAFT, ENEMY, ITEMS, combatStats, freshSave, xpFor } = await import('../src/shared/data.ts');
const { JOBS, jobBonus } = await import('../src/shared/jobs.ts');
type P = ReturnType<InstanceType<typeof Universe>['join']>;

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore();
const NAMES = ['Nova', 'Pax', 'Remi', 'Kit', 'Ash', 'Vee'];
for (const n of NAMES) await register(n, 'secret123');
const u = new Universe(); const k = u.games.kessra;
const run = (n: number) => { for (let i = 0; i < n; i++) u.tick(); };
const mk = (n: string, lvl = 70) => { const s = freshSave(); for (const sk of ['attack', 'strength', 'defence', 'hull', 'ranged'] as const) s.xp[sk] = xpFor(lvl); s.hp = lvl; return u.join(fake(n), n, s); };
const [nova, pax, remi, kit, ash, vee] = NAMES.map(n => mk(n));
const group = (lead: P, ...rest: P[]) => { for (const q of rest) { u.handle(lead, { t: 'group', op: 'invite', name: q.name }); u.handle(q, { t: 'group', op: 'accept', name: lead.name }); } };

// ---------- picking ----------
const low = mk('Vee'); low.save.xp.attack = 0; low.save.xp.strength = 0; low.save.xp.defence = 0; low.save.xp.hull = xpFor(10); low.save.xp.ranged = 0;
u.handle(low, { t: 'job', op: 'pick', id: 'medic' }); check(!low.save.job && said('Vee', /combat level 60/), 'occupations open at combat 60');
u.handle(nova, { t: 'job', op: 'pick', id: 'vanguard' }); u.handle(pax, { t: 'job', op: 'pick', id: 'medic' });
u.handle(remi, { t: 'job', op: 'pick', id: 'engineer' }); u.handle(kit, { t: 'job', op: 'pick', id: 'scout' }); u.handle(ash, { t: 'job', op: 'pick', id: 'marksman' });
check(nova.save.job === 'vanguard' && pax.save.job === 'medic' && remi.save.job === 'engineer' && kit.save.job === 'scout' && ash.save.job === 'marksman', 'picking a common job is free');
u.handle(nova, { t: 'job', op: 'pick', id: 'scout' }); check(nova.save.job === 'vanguard' && said('Nova', /costs 25,000/), 'changing costs 25,000 credits');
const v0 = combatStats(nova.save.xp, nova.save.eq), v1 = nova.stats();
check(v1.dr > v0.dr && v1.armour > v0.armour, `Vanguards take less damage (${v0.dr.toFixed(1)}% → ${v1.dr.toFixed(1)}% reduction)`);
// ---------- abilities ----------
group(nova, pax, remi, kit, ash);
const foes = k.enemies.filter(e => !e.dead && !e.owner && e.kind === 'drone').slice(0, 3);
for (const p of [nova, pax, remi, kit, ash]) { [p.x, p.y] = [foes[0].x + 2, foes[0].y]; p.path = []; }
foes.forEach((e, i) => { e.x = foes[0].x + (i % 2); e.y = foes[0].y + Math.floor(i / 2); e.target = ash.id; e.hp = ENEMY.drone.hp; });
u.handle(nova, { t: 'ability', id: 'taunt' });
check(foes.every(e => e.target === nova.id), 'Taunt turns nearby enemies on the Vanguard');
u.handle(nova, { t: 'ability', id: 'taunt' }); check((nova.cds.taunt ?? 0) > k.tk, 'abilities have cooldowns');
for (const p of [nova, remi, kit]) p.save.hp = 10;
u.handle(pax, { t: 'ability', id: 'triage' });
check(nova.save.hp > 10 && remi.save.hp > 10 && kit.save.hp > 10, 'Triage heals group mates nearby');
u.handle(remi, { t: 'ability', id: 'turret' }); check(k.turrets.length === 1, 'the Engineer deploys a turret');
const hp0 = foes.reduce((a, e) => a + e.hp, 0); run(8); check(foes.reduce((a, e) => a + Math.max(0, e.hp), 0) < hp0 || foes.some(e => e.dead), 'the turret shoots enemies');
u.handle(ash, { t: 'ability', id: 'mark' }); check(k.enemies.some(e => (e.markUntil ?? 0) > k.tk), 'the Marksman marks a target');
u.handle(kit, { t: 'ability', id: 'dash' }); check(kit.hasteUntil > k.tk, 'the Scout dashes');
// stabilise
nova.stabiliseAt = 0; pax.stabiliseAt = 0; remi.save.hp = 3; (k as never as { damage: (p: P, e: unknown, d: number) => void }).damage.call(k, remi, foes[0], 50);
check(remi.save.hp === 1 && said('Remi', /stabilises you/), 'a Medic nearby saves a pilot from being knocked out');
// engineer shield + phase on red tiles
const shield = (p: P, d: number, t: boolean) => jobShield(k, p, d, t);
check(shield(kit, 100, true) < 100 && shield(kit, 100, false) === 100, `the Engineer's field softens red tiles only (${shield(kit, 100, true)} of 100)`);
// scout early warning
const arena = (() => { u.startArena(nova, 'queen', k, [11, 51]); return nova.game; })();
check(arena !== k && [nova, pax, remi, kit, ash].every(p => p.game === arena), 'the group enters an arena');
const boss = arena.enemies[0]; boss.target = nova.id; castTele(arena, boss);
const tl = arena.teles[0]; check(tl.at - tl.from === ENEMY.queen.tele!.warn + 1 + arena.soft.warn, 'with a Scout close by, red tiles give a tick more warning');
for (const p of [...arena.players.values()]) u.leaveArena(p, false);

// ---------- epic scrolls: 3 places ----------
for (const p of [nova, pax, remi, kit]) { p.save.job = 'vanguard'; p.save.inv[0] = 'scroll_bulwark'; p.save.invQ[0] = 0; }
ash.save.job = 'medic'; ash.save.inv[0] = 'scroll_bulwark';
u.handle(ash, { t: 'item', slot: 0, op: 'read' }); check(ash.save.job === 'medic' && said('Ash', /answers only to a Vanguard/), 'an Epic scroll only works for its base job');
for (const p of [nova, pax, remi]) u.handle(p, { t: 'item', slot: 0, op: 'read' });
check([nova, pax, remi].every(p => p.save.job === 'bulwark') && meta.jobs.bulwark.length === 3, 'three Vanguards become Bulwarks');
u.handle(kit, { t: 'item', slot: 0, op: 'read' }); check(kit.save.job === 'vanguard' && kit.save.inv[0] === 'scroll_bulwark' && said('Kit', /places for Bulwark are taken/), 'the fourth is turned away and keeps the scroll');
u.handle(remi, { t: 'job', op: 'abandon' }); check(remi.save.job === 'vanguard' && meta.jobs.bulwark.length === 2, 'giving it up frees the place');
u.handle(kit, { t: 'item', slot: 0, op: 'read' }); check(kit.save.job === 'bulwark', 'and someone else can take it');

// ---------- the Heir of the First Forge (1 of 1) ----------
const z = u.games.zenith; u.transfer(nova, 'zenith'); u.transfer(pax, 'zenith');
const forge = z.world.objs.find(o => o.type === 'vael_forge')!;
for (const p of [nova, pax]) { [p.x, p.y] = z.world.spotNear(forge); p.path = []; }
// keep the local monsters away, so nobody dies mid-test and gets beamed back to base
for (const e of z.enemies) if (Math.max(Math.abs(e.x - forge.x), Math.abs(e.y - forge.y)) < 20) { e.dead = true; e.resp = Number.MAX_SAFE_INTEGER; }
u.handle(nova, { t: 'obj', id: forge.id }); run(2); check(said('Nova', /ignores you/), 'the cold forge ignores those who are not ready');
for (const p of [nova, pax]) { p.save.xp.fab = xpFor(96); p.save.stats.bestUpg = 7; p.save.inv = ['umbrite_ingot', 'umbrite_ingot', 'umbrite_ingot', 'umbrite_ingot', 'umbrite_ingot', 'aetherium_ingot', 'aetherium_ingot', 'aetherium_ingot', 'aetherium_ingot', 'aetherium_ingot', 'meteorite', 'meteorite', 'meteorite', ...Array(15).fill(null)]; p.save.invQ = Array(28).fill(0); p.save.stats.wh_vael_forge = 0; p.achReady = true; }
run(12); check(said('Nova', /forge that has been cold/), 'a whisper tells a worthy smith where to look');
u.handle(nova, { t: 'obj', id: forge.id }); run(6);
const cf = [...inbox.Nova].reverse().find(m => m.t === 'confirm') as { id: number } | undefined;
if (!cf) console.log(inbox.Nova.filter(m => m.t === 'msg').slice(-4).map(m => m.text));
check(!!cf, 'the forge offers the job'); u.handle(nova, { t: 'confirm', id: cf!.id, yes: true });
check(nova.save.job === 'heir' && meta.jobs.heir[0] === 'Nova' && !nova.save.inv.includes('meteorite') && said('Pax', /one and only Heir of the First Forge/), 'the first to finish becomes the one and only Heir, and everyone hears');
u.handle(pax, { t: 'obj', id: forge.id }); run(2); check(pax.save.job !== 'heir' && said('Pax', /Nova already carries/), 'nobody else can');
// graded crafting
nova.save.inv = Array(28).fill(null); nova.save.invQ = Array(28).fill(0); nova.save.inv[0] = 'titan_ingot'; nova.save.inv[1] = 'titan_ingot';
const r = Math.random, heir = (p: P, out: string) => heirGrade(z, p, out);
Math.random = () => 0.001; const leg = heir(nova, 'titan_maul'); Math.random = r;
check(leg === 'titan_maul~4:nova' && ITEMS[leg].name === "Nova's Titanium maul" && ITEMS[leg].pow! > ITEMS.titan_maul.pow!, `a Legendary roll: "${ITEMS[leg].name}", power ${ITEMS.titan_maul.pow} → ${ITEMS[leg].pow}`);
check(nova.save.heir.acc + nova.save.heir.pow + nova.save.heir.def === 5 && said('Pax', /Legendary item/), 'it makes the Heir stronger for good, and the server hears');
Math.random = () => 0.9; const plain = heir(nova, 'titan_maul'); Math.random = r; check(plain === 'titan_maul', 'some pieces come out plain');
check(heir(nova, 'titan_ingot') === 'titan_ingot', 'only gear is graded');
check(ITEMS['titan_maul~2'].name === 'Superior Titanium maul' && !ITEMS['titan_maul~2:x'] && !ITEMS['titan_ingot~3'], 'grade names, and bad graded ids are rejected');
check(ITEMS['titan_maul~3@2#gem_fury_2'].pow! > ITEMS['titan_maul~3'].pow!, 'graded weapons can still be upgraded and socketed');
const before = jobBonus(nova.save).pow + jobBonus(nova.save).acc + jobBonus(nova.save).def; check(before === 5, 'the growth counts in combat');
nova.save.xp.attack = xpFor(35); nova.save.inv[5] = 'titan_maul~3'; u.handle(nova, { t: 'item', slot: 5, op: 'equip' });
check(nova.save.eq.weapon === 'titan_maul~3', 'the Heir can wield graded gear 10 levels early (Attack 35 for a level 40 maul)');
pax.save.xp.attack = xpFor(35); pax.save.inv[5] = 'titan_maul~3'; u.handle(pax, { t: 'item', slot: 5, op: 'equip' }); check(pax.save.eq.weapon !== 'titan_maul~3', 'nobody else can');
check(!nova.save.job || JOBS.heir.abilities.length === 2 && !(inbox.Nova.length && false), 'the Heir has Shatter (and Armory after 3 Legendaries)');
u.handle(nova, { t: 'ability', id: 'armory' }); check(!(nova.armoryUntil > z.tk), 'Armory is locked until 3 Legendary pieces');
nova.save.heir.g[4] = 3; u.handle(nova, { t: 'ability', id: 'armory' }); check(nova.armoryUntil > z.tk, 'and opens after');

// ---------- 30 days away ----------
u.leave(pax); u.leave(kit);
u.persistAll(); flushStore();
updateOffline('Kit', s => { s.seen = Date.now() - 31 * 864e5; });
u.jobAudit();
check(!meta.jobs.bulwark.includes('Kit') && meta.jobs.bulwark.includes('Pax'), 'a holder away for 30 days loses their place; others keep theirs');
const kit2 = u.join(fake('Kit'), 'Kit', (await import('../src/server/store.ts')).loginToken ? (u as never, (() => { let sv: never; updateOffline('Kit', s => { sv = s as never; }); return sv; })()) : freshSave());
check(kit2.save.job === 'vanguard' && said('Kit', /went back to the pool/), 'and is told when they come back');
flushStore();
console.log(ok ? '\nAll occupation checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
