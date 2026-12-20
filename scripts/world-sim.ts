// Offline checks for the shared-world update: the market board, bounties, hydroponics and world bosses.
// Usage: npx tsx scripts/world-sim.ts
process.env.DATA_DIR = '/tmp/starhold-world-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-world-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { flushStore, loadStore, meta, register, repair, takeMail } = await import('../src/server/store.ts');
const { CROPS, ENEMY, ITEMS, combatLevel, freshSave, xpFor } = await import('../src/shared/data.ts');
type P = ReturnType<InstanceType<typeof Universe>['join']>;

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore();
for (const n of ['Nova', 'Pax', 'Remi']) await register(n, 'secret123');
const u = new Universe(); const k = u.games.kessra;
const run = (n: number) => { for (let i = 0; i < n; i++) u.tick(); };
const nova = u.join(fake('Nova'), 'Nova', freshSave()), pax = u.join(fake('Pax'), 'Pax', freshSave());
const clear = (p: P) => { p.save.inv.fill(null); p.save.invQ.fill(0); };

// ---------- market ----------
clear(nova); nova.ui = 'market'; nova.save.inv[0] = 'n:titan_ingot'; nova.save.invQ[0] = 50; nova.save.inv[1] = 'void_opal';
u.handle(nova, { t: 'market', op: 'list', slot: 0, qty: 40, price: 700 });
u.handle(nova, { t: 'market', op: 'list', slot: 1, qty: 1, price: 5000 });
check(meta.market.length === 2 && nova.save.invQ[0] === 10 && !nova.save.inv[1], 'listing 40 noted titanium ingots and a void opal takes them out of cargo');
clear(pax); pax.ui = 'market'; pax.save.credits = 20000;
const ing = meta.market.find(l => l.item === 'titan_ingot')!;
u.handle(pax, { t: 'market', op: 'buy', id: ing.id, qty: 25 });
check(pax.save.inv[0] === 'n:titan_ingot' && pax.save.invQ[0] === 25 && pax.save.credits === 20000 - 25 * 700, 'buying 25 arrives as one note stack and costs 17,500');
check(nova.save.credits === 25 + Math.floor(17500 * .98) && said('Nova', /bought 25/), 'the seller is paid straight away, minus the 2% fee');
check(ing.qty === 15, 'the rest stays listed');
pax.save.credits = 100; u.handle(pax, { t: 'market', op: 'buy', id: ing.id, qty: 15 });
check(ing.qty === 15 && said('Pax', /costs/), "you can't buy what you can't afford");
u.handle(nova, { t: 'market', op: 'buy', id: ing.id, qty: 1 }); check(said('Nova', /your own listing/), "you can't buy your own listing");
// offline seller
u.leave(nova); pax.save.credits = 9999;
const opal = meta.market.find(l => l.item === 'void_opal')!; u.handle(pax, { t: 'market', op: 'buy', id: opal.id, qty: 1 });
const mailbox = takeMail('Nova');
check(pax.save.inv.includes('void_opal') && mailbox.some(t => /void opal/.test(t)), 'an offline seller gets paid and a message for next login');
u.handle(pax, { t: 'market', op: 'cancel', id: ing.id }); check(meta.market.includes(ing), 'only the seller can cancel');

// ---------- bounties ----------
const remi = u.join(fake('Remi'), 'Remi', freshSave()); clear(remi);
for (const s of ['attack', 'strength', 'defence', 'hull'] as const) remi.save.xp[s] = xpFor(40);
remi.ui = 'bounty'; u.handle(remi, { t: 'bounty', op: 'new' });
const b = remi.save.bounty!;
check(!!b && b.total >= 15 && ENEMY[b.kind].lvl <= combatLevel(remi.save.xp) + 5 && !ENEMY[b.kind].boss, `Kol hands out a bounty: ${b?.total} × ${b && ENEMY[b.kind].name}`);
u.handle(remi, { t: 'bounty', op: 'new' }); check(said('Remi', /Finish your bounty first/), 'one bounty at a time');
const G = k as never as { bountyKill: (p: P, kind: string) => void };
for (let i = 0; i < b.total; i++) G.bountyKill.call(k, remi, b.kind);
check(!remi.save.bounty && remi.save.bpts >= 10 && remi.save.xp.bounty > 0 && remi.save.stats.bounties === 1, `finishing it pays ${remi.save.bpts} points and trains Bounty`);
remi.save.bpts = 1000; remi.ui = 'bounty'; u.handle(remi, { t: 'bounty', op: 'buy', id: 'gem' });
check(remi.save.inv.some(x => /^gem_.*_3$/.test(x ?? '')) && remi.save.bpts === 920, 'points buy a gem cache');
u.handle(remi, { t: 'bounty', op: 'buy', id: 'hunter' }); check(remi.save.inv.includes('hunter_sigil'), "and a Hunter's sigil");

// ---------- hydroponics ----------
clear(remi); remi.ui = 'hydro'; remi.save.inv[0] = 'n:seed_glowcap'; remi.save.invQ[0] = 3; remi.save.inv[1] = 'seed_starbloom';
u.handle(remi, { t: 'hydro', op: 'plant', plot: 0, slot: 0 });
check(remi.save.plots[0]?.seed === 'seed_glowcap' && remi.save.invQ[0] === 2 && remi.save.xp.hydro > 0, 'planting a glowcap seed from a note stack');
u.handle(remi, { t: 'hydro', op: 'plant', plot: 1, slot: 1 }); check(!remi.save.plots[1] && said('Remi', /level 75/), 'starbloom needs Hydroponics 75');
u.handle(remi, { t: 'hydro', op: 'harvest', plot: 0 }); check(!!remi.save.plots[0] && said('Remi', /not ready/), 'crops take real time to grow');
u.handle(remi, { t: 'hydro', op: 'plant', plot: 4, slot: 0 }); check(!remi.save.plots[4] && said('Remi', /unlocks at Hydroponics 30/), 'the fifth planter is locked at first');
remi.save.plots[0]!.at -= 16 * 60000; u.handle(remi, { t: 'hydro', op: 'harvest', plot: 0 });
const got = remi.save.inv.filter(x => x === 'n:glowcap').length ? remi.save.invQ[remi.save.inv.indexOf('n:glowcap')] : remi.save.inv.filter(x => x === 'glowcap').length;
check(!remi.save.plots[0] && got >= 6, `harvesting after 15 minutes gives ${got} glowcaps`);
const s2 = repair(JSON.parse(JSON.stringify({ ...remi.save, plots: [{ seed: 'seed_glowcap', at: 123 }, { seed: 'bogus', at: 1 }] })));
check(s2.plots[0]?.seed === 'seed_glowcap' && !s2.plots[1] && s2.plots.length === 6, 'planters survive a save, bad ones are dropped');

// ---------- world boss ----------
const e = u.spawnWorldBoss('kessra')!;
check(!!e && e.kind === 'behemoth' && said('Pax', /WORLD BOSS/), 'a world boss lands and everyone is told');
const wb = [...inbox.Pax].reverse().find(m => m.t === 'wboss') as { b: { kind: string } | null };
check(wb?.b?.kind === 'behemoth', 'clients get its position for the map');
const kill = (k as never as { kill: (e: unknown, p: P) => void }).kill;
for (const p of [pax, remi]) { p.save.inv.fill(null); p.save.invQ.fill(0); }
e.dmg.set(pax.id, 5000); e.dmg.set(remi.id, 2000); const pc = pax.save.credits, rc = remi.save.credits;
kill.call(k, e, pax); run(2);
check(pax.save.credits > pc && remi.save.credits > rc && pax.save.inv.some(x => x?.startsWith('gem_')) && remi.save.inv.some(x => x?.startsWith('gem_')), 'everyone who helped gets their own credits, gem and materials');
check(pax.save.inv.includes('n:titan_ingot') && (pax.save.kc.behemoth ?? 0) === 1, 'materials come as notes, and it counts as a boss kill');
check(!u.wboss && meta.nextBoss > Date.now() + 100 * 60000, 'the next world boss is two to three hours away');
const e2 = u.spawnWorldBoss('vesper')!; e2.until = u.games.vesper.tk + 1; run(3);
check(!u.wboss && said('Pax', /got away/), 'a world boss that is not beaten in time flies off');

// ---------- seeds from foraging ----------
check(CROPS.filter(c => c.from).every(c => ITEMS[c.seed]), 'every crop has a seed item');
flushStore();
console.log(ok ? '\nAll shared-world checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
