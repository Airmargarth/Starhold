// Offline checks for skill tanks (back slot) and bracelets (wrist slot).
// Usage: npx tsx scripts/tanks-sim.ts
process.env.DATA_DIR = '/tmp/starhold-tanks-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-tanks-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { gemFor } = await import('../src/server/systems/forge.ts');
const { jobShield } = await import('../src/server/systems/jobs.ts');
const { loadStore, register, repair } = await import('../src/server/store.ts');
const { CRAFT, ITEMS, SKILLS, TANKS, combatStats, freshSave, xpFor } = await import('../src/shared/data.ts');
await import('../src/shared/extras.ts');

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore(); for (const n of ['Nova', 'Pax']) await register(n, 'secret123');
const u = new Universe(), k = u.games.kessra;
const nova = u.join(fake('Nova'), 'Nova', freshSave()), pax = u.join(fake('Pax'), 'Pax', freshSave());

check(SKILLS.every(([s]) => ITEMS[`tank_${s}`]?.slot === 'back') && TANKS.length === SKILLS.length + 5, `a tank for every skill plus 5 for great deeds (${TANKS.length})`);
check(k.world.objs.some(o => o.type === 'tanks'), 'Haven Outpost has a Hall of Tanks');
nova.ui = 'tanks'; nova.save.credits = 5e6;
u.handle(nova, { t: 'tank', id: 'tank_mining' }); check(!nova.save.inv.includes('tank_mining') && said('Nova', /haven't earned/), "you can't buy a tank you haven't earned");
nova.save.xp.mining = xpFor(99); u.handle(nova, { t: 'tank', id: 'tank_mining' });
check(nova.save.inv.includes('tank_mining') && nova.save.credits === 5e6 - 99000, 'at Mining 99 the Mining tank costs 99,000');
u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('tank_mining'), op: 'equip' }); check(nova.save.eq.back === 'tank_mining', 'it goes on your back');
pax.save.inv[0] = 'tank_mining'; u.handle(pax, { t: 'item', slot: 0, op: 'equip' }); check(pax.save.eq.back !== 'tank_mining' && said('Pax', /Only pilots who have earned/), 'someone who has not earned it cannot wear it (even if traded)');
// mining perk
const rock = k.world.objs.find(o => o.type === 'ferrite')!; [nova.x, nova.y] = k.world.spotNear(rock); nova.path = []; nova.save.inv.fill(null); nova.save.invQ.fill(0);
const r = Math.random; Math.random = () => .01; u.handle(nova, { t: 'obj', id: rock.id }); for (let i = 0; i < 8; i++) u.tick(); Math.random = r;
check(nova.save.inv.filter(x => x === 'ferrite').length >= 2 && said('Nova', /second one/), 'the Mining tank sometimes gives a second ore');
// combat tanks
nova.save.xp.attack = xpFor(99); const a0 = combatStats(nova.save.xp, { ...nova.save.eq, back: null }).accuracy, a1 = combatStats(nova.save.xp, { ...nova.save.eq, back: 'tank_attack' }).accuracy;
check(a1 > a0, `the Attack tank adds accuracy (${a0} → ${a1})`);
// bracelets
check(CRAFT.fab.some(r => r.out === 'band_fortune') && CRAFT.fab.some(r => r.out === 'titan_band'), 'bracelets are made at the fabricator, plain and gem-set');
const st = combatStats(nova.save.xp, { ...nova.save.eq, wrist: 'band_fortune' }); check(st.luck === 6, 'the Band of Fortune gives +6% luck');
const st2 = combatStats(nova.save.xp, { ...nova.save.eq, wrist: 'band_wrath', weapon: 'titan_maul' }), st3 = combatStats(nova.save.xp, { ...nova.save.eq, weapon: 'titan_maul', wrist: null });
check(st2.maxHit >= st3.maxHit && st2.armour === st3.armour, 'the Band of Wrath adds damage');
nova.save.eq.wrist = 'band_vigour'; nova.save.hp = 5; for (let i = 0; i < 10; i++) u.tick(); check(nova.save.hp > 5, 'the Band of Vigour heals over time');
// saves
const s2 = repair(JSON.parse(JSON.stringify(nova.save))); check(s2.eq.back === 'tank_mining' && s2.eq.wrist === 'band_vigour', 'tanks and bracelets survive saving');
const old = repair({ eq: { weapon: 'ferrite_blade' } } as never); check(old.eq.back === null && old.eq.wrist === null && old.eq.weapon === 'ferrite_blade', 'old saves get empty back and wrist slots');
// ---------- boss amulets, boss bracelets, charms and xp ----------
const { ENEMY, BOSS_GEAR, CHARMS } = await import('../src/shared/data.ts');
for (const b of ['queen', 'warden', 'hydra', 'sovereign', 'empress'] as const) check(ENEMY[b].drops.filter(d => ITEMS[d[0]].slot === 'neck' || ITEMS[d[0]].slot === 'wrist').length === 2, `${ENEMY[b].name} drops an amulet and a bracelet`);
const xpGear = Object.entries(ITEMS).filter(([, it]) => (it.xpPct || it.skillXp) && (it.slot === 'neck' || it.slot === 'wrist')).map(([id]) => id);
check(xpGear.every(id => BOSS_GEAR.some(b => b[0] === id)), `only boss amulets and bracelets give xp (${xpGear.length} of them)`);
check(!ITEMS.band_insight.xpPct, 'the crafted Band of Insight no longer gives xp');
const gf = (l: number) => gemFor(k, l); let ins = 0; for (let i = 0; i < 2000; i++) if (gf(50).includes('insight')) ins++;
check(ins === 0, 'Insight gems never drop from enemies or events');
nova.save.eq.back = null; nova.save.eq.wrist = null; nova.save.eq.neck = null; nova.save.xp.forage = 0;
k.gainXp(nova, 'forage', 1000); const base = nova.save.xp.forage; nova.save.eq.neck = 'queen_locket'; k.gainXp(nova, 'forage', 1000);
check(nova.save.xp.forage - base === 1040, "the Hollow Queen's locket gives +4% Foraging xp");
nova.save.eq.neck = 'warden_eye'; const c0 = nova.save.xp.cook; k.gainXp(nova, 'cook', 1000); check(nova.save.xp.cook - c0 === 1020, "the Warden's eye gives +2% xp in every skill");
const sh = (p: typeof nova, d: number, t: boolean) => jobShield(k, p, d, t); check(sh(nova, 100, true) === 90, "the Warden's eye takes 10% off red-tile hits");
// mining luck
nova.save.inv.fill(null); nova.save.invQ.fill(0); nova.save.eq.neck = null; [nova.x, nova.y] = k.world.spotNear(rock); nova.path = []; nova.action = null;
Math.random = () => 0.0001; u.handle(nova, { t: 'obj', id: rock.id }); for (let i = 0; i < 6; i++) u.tick(); Math.random = r;
check(nova.save.inv.some(x => x?.startsWith('gem_insight')) || Object.keys(nova.save.bank).some(x => x.startsWith('gem_insight')), 'mining can turn up an Insight gem by sheer luck');
// charms
const foe = k.enemies.find(e => !e.dead && !e.owner && !ENEMY[e.kind].boss && ENEMY[e.kind].lvl < 30)!;
Math.random = () => 0.0001; (k as never as { kill: (e: unknown, p: unknown) => void }).kill.call(k, foe, nova); Math.random = r;
check(k.ground.some(g => g.item === 'scavenger_charm'), `ordinary enemies very rarely drop a charm (${CHARMS.length} kinds)`);
check(combatStats(nova.save.xp, { ...nova.save.eq, neck: 'hydra_fang' }).twice === 4, 'the Hydra fang necklace has a 4% chance to strike twice');
console.log(ok ? '\nAll tank and bracelet checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
