// Offline checks for the quality-of-life update: noted items, loadouts, pets, the collection log,
// achievements, hiscores and save backups.
// Usage: npx tsx scripts/qol-sim.ts
process.env.DATA_DIR = '/tmp/starhold-qol-sim';
import { rmSync, existsSync, readdirSync } from 'node:fs';
rmSync('/tmp/starhold-qol-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { rollPet } = await import('../src/server/systems/progress.ts');
const { backupStore, flushStore, loadStore, register, repair } = await import('../src/server/store.ts');
const { ITEMS, freshSave, xpFor } = await import('../src/shared/data.ts');
type P = InstanceType<typeof Universe>['games']['kessra']['players'] extends Map<number, infer X> ? X : never;

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
loadStore();
for (const n of ['Nova', 'Pax']) await register(n, 'secret123');
const u = new Universe(); const k = u.games.kessra;
const run = (n: number) => { for (let i = 0; i < n; i++) u.tick(); };
const nova = u.join(fake('Nova'), 'Nova', freshSave()) as P, pax = u.join(fake('Pax'), 'Pax', freshSave()) as P;
const clear = (p: P) => { p.save.inv.fill(null); p.save.invQ.fill(0); };

// ---------- seeds stack ----------
{
  const { repair } = await import('../src/server/store.ts'), { freshSave } = await import('../src/shared/data.ts');
  clear(nova); for (let i = 0; i < 40; i++) nova.game.addItem(nova, 'seed_glowcap'); nova.game.addItem(nova, 'seed_starbloom');
  check(nova.save.inv.filter(Boolean).length === 2 && nova.game.count(nova, 'seed_glowcap') === 40, 'forty glowcap seeds share one cargo slot, and another kind takes its own');
  nova.ui = 'hydro'; nova.save.plots[0] = null; u.handle(nova, { t: 'hydro', op: 'plant', plot: 0, slot: 0 }); check(nova.game.count(nova, 'seed_glowcap') === 39, 'planting takes one from the stack'); nova.save.plots[0] = null;
  nova.ui = 'bank'; u.handle(nova, { t: 'item', slot: 0, op: 'deposit' }); check(nova.save.bank.seed_glowcap === 39 && !nova.save.inv[0], 'the whole stack goes into the locker');
  u.handle(nova, { t: 'withdraw', item: 'seed_glowcap', n: 39, noted: true }); check(nova.save.inv.includes('seed_glowcap') && !nova.save.bank.seed_glowcap, 'and comes back out as one stack, with no notes needed'); nova.ui = null;
  nova.save.inv = Array(28).fill('ferrite'); nova.save.inv[3] = 'seed_glowcap'; nova.save.invQ = Array(28).fill(0); nova.save.invQ[3] = 5; nova.game.giveOrBank(nova, 'seed_glowcap', 2); check(nova.save.invQ[3] === 7, 'with a full cargo, more seeds still join their stack');
  const o = freshSave(); o.inv = Array(28).fill(null); o.inv[0] = 'seed_glowcap'; o.inv[4] = 'seed_glowcap'; o.inv[5] = 'n:seed_glowcap'; o.invQ[5] = 10; const r = repair(o);
  check(r.inv.filter(Boolean).length === 1 && r.invQ[0] === 12, 'loose and noted seeds in older saves are gathered into one stack'); clear(nova); nova.save.bank = {};
}
// ---------- noted items ----------
clear(nova); nova.save.bank = { ferrite: 500, titan_ingot: 40 }; nova.ui = 'bank';
u.handle(nova, { t: 'withdraw', item: 'ferrite', n: 300, noted: true });
check(nova.save.inv[0] === 'n:ferrite' && nova.save.invQ[0] === 300 && nova.save.bank.ferrite === 200, 'withdrawing 300 ferrite as notes takes one cargo slot');
u.handle(nova, { t: 'withdraw', item: 'ferrite', n: 50, noted: true });
check(nova.save.invQ[0] === 350 && nova.save.inv.filter(Boolean).length === 1, 'more notes stack onto the same slot');
u.handle(nova, { t: 'withdraw', item: 'titan_ingot', n: 5 });
check(nova.save.inv.filter(x => x === 'titan_ingot').length === 5, 'withdrawing as items still works');
check(ITEMS['n:ferrite'].name === 'Ferrite ore (noted)' || /noted/.test(ITEMS['n:ferrite'].name), `notes are named "${ITEMS['n:ferrite'].name}"`);
nova.ui = 'shop'; nova.uiQuest = 'trader'; const c0 = nova.save.credits;
u.handle(nova, { t: 'item', slot: 0, op: 'sell' });
check(nova.save.invQ[0] === 349 && nova.save.credits === c0 + ITEMS.ferrite.value, 'selling a note sells one item from the stack');
u.handle(nova, { t: 'item', slot: 0, op: 'sellAll' });
check(!nova.save.inv[0] && nova.save.credits === c0 + ITEMS.ferrite.value * 350, `"Sell all" sells the whole stack (${(ITEMS.ferrite.value * 350).toLocaleString()} credits)`);
nova.ui = 'bank'; u.handle(nova, { t: 'withdraw', item: 'ferrite', n: 100, noted: true });
u.handle(nova, { t: 'depositAll' });
check(nova.save.bank.ferrite === 150 && nova.save.bank.titan_ingot === 40 && !nova.save.inv.some(Boolean), 'depositing notes turns them back into items in the locker');
// trading a stack
u.handle(nova, { t: 'withdraw', item: 'ferrite', n: 120, noted: true }); nova.ui = null;
[pax.x, pax.y] = [nova.x + 1, nova.y]; clear(pax);
u.handle(nova, { t: 'trade', op: 'request', id: pax.id }); u.handle(pax, { t: 'trade', op: 'request', id: nova.id });
u.handle(nova, { t: 'item', slot: 0, op: 'offer' });
const tv = [...inbox.Pax].reverse().find(m => m.t === 'trade') as { view: { theirs: { qs: number[] } } };
check(tv?.view.theirs.qs?.[0] === 120, 'the trade window shows the stack size');
for (let i = 0; i < 2; i++) { u.handle(nova, { t: 'trade', op: 'accept' }); u.handle(pax, { t: 'trade', op: 'accept' }); }
check(pax.save.inv[0] === 'n:ferrite' && pax.save.invQ[0] === 120 && !nova.save.inv[0], 'trading moves the whole stack in one slot');
// dropping and picking up a stack
u.handle(pax, { t: 'item', slot: 0, op: 'drop' }); const g = k.ground.find(x => x.item === 'n:ferrite');
check(!!g && g.q === 120, 'dropping a note drops the whole stack');
u.handle(pax, { t: 'take', id: g!.id }); run(3);
check(pax.save.invQ[0] === 120 && pax.save.inv[0] === 'n:ferrite', 'and it can be picked up again');
check(!ITEMS['n:pet_bunny'] && !ITEMS['n:n:ferrite'] && !ITEMS['n:nothing'], 'pets, notes and unknown items cannot be noted');
u.handle(pax, { t: 'item', slot: 0, op: 'equip' }); u.handle(pax, { t: 'item', slot: 0, op: 'eat' });
check(pax.save.inv[0] === 'n:ferrite', 'notes cannot be eaten or equipped');

// ---------- loadouts ----------
clear(nova); nova.save.eq = { ...nova.save.eq, weapon: 'ferrite_blade', off: 'ferrite_shield', body: 'ferrite_plate' };
u.handle(nova, { t: 'loadout', op: 'save', k: 0 });
for (const s of ['attack', 'defence', 'ranged'] as const) nova.save.xp[s] = xpFor(40);
nova.save.eq = { ...nova.save.eq, weapon: null, off: null, body: null };
nova.save.inv[0] = 'xenite_longrifle'; nova.save.inv[1] = 'xenite_shell';
nova.save.eq.weapon = 'xenite_longrifle'; nova.save.eq.body = 'xenite_shell'; nova.save.inv[0] = null; nova.save.inv[1] = null;
u.handle(nova, { t: 'loadout', op: 'save', k: 1 });
nova.ui = 'bank'; nova.save.bank = { ferrite_blade: 1, ferrite_shield: 1, ferrite_plate: 1 };
u.handle(nova, { t: 'loadout', op: 'wear', k: 0 });
check(nova.save.eq.weapon === 'ferrite_blade' && nova.save.eq.off === 'ferrite_shield' && nova.save.eq.body === 'ferrite_plate' && nova.save.bank.xenite_longrifle === 1, 'at a locker, a loadout swaps gear with storage');
nova.ui = null; nova.save.inv[0] = 'xenite_longrifle'; nova.save.bank.xenite_longrifle = 0;
nova.save.inv[1] = 'xenite_shell'; delete nova.save.bank.xenite_shell;
u.handle(nova, { t: 'loadout', op: 'wear', k: 1 });
check(nova.save.eq.weapon === 'xenite_longrifle' && nova.save.eq.body === 'xenite_shell' && !nova.save.eq.off && nova.save.inv.includes('ferrite_shield'), 'away from a locker it swaps with cargo, and the two-hander takes the shield off');

// ---------- pets, collection log, achievements ----------
clear(nova); const r = Math.random; Math.random = () => 0;
try { rollPet(k, nova, 'pet_bunny', 8); } finally { Math.random = r; }
check(nova.save.inv.includes('pet_bunny') && (nova.save.clog.pet_bunny ?? 0) === 1 && said('Nova', /being followed/), 'a pet drop lands in your cargo and the collection log');
u.handle(nova, { t: 'item', slot: nova.save.inv.indexOf('pet_bunny'), op: 'summon' }); run(1);
const tick = [...inbox.Pax].reverse().find(m => m.t === 'tick') as { players: { name: string; pet: string | null }[] };
check(nova.save.pet === 'pet_bunny' && tick.players.find(p => p.name === 'Nova')?.pet === 'pet_bunny', 'summoning a pet makes it follow you, and others see it');
u.handle(nova, { t: 'pet' }); check(!nova.save.pet && nova.save.inv.includes('pet_bunny'), 'dismissing puts it back in your cargo');
k.addItem(nova, 'void_opal'); check(nova.save.clog.void_opal === 1, 'rare finds go in the collection log');
nova.ui = 'bank'; u.handle(nova, { t: 'depositAll' }); u.handle(nova, { t: 'withdraw', item: 'void_opal', n: 1 });
check(nova.save.clog.void_opal === 1, 'taking things out of the locker does not count again');
nova.save.quests.first_night = { step: 9, n: 0, done: true }; nova.save.stats.bunnies = 1; run(12);
check(nova.save.ach.includes('tutorial') && nova.save.ach.includes('bunny') && nova.save.ach.includes('pet'), `achievements unlock with a reward (${nova.save.ach.join(', ')})`);

// ---------- hiscores ----------
u.handle(nova, { t: 'hiscores' }); u.persistAll(); flushStore();
const hs = [...inbox.Nova].reverse().find(m => m.t === 'hiscores') as { rows: { name: string; total: number }[] };
check(!!hs && hs.rows.some(x => x.name === 'Nova') && hs.rows.some(x => x.name === 'Pax'), 'hiscores list every pilot');

// ---------- saves ----------
const s2 = repair(JSON.parse(JSON.stringify({ ...pax.save })));
check(s2.inv[0] === 'n:ferrite' && s2.invQ[0] === 120, 'note stacks survive saving and loading');
const old = repair({ xp: { attack: 0 } } as never);
check(Array.isArray(old.invQ) && old.loadouts.length === 4 && typeof old.clog === 'object' && Array.isArray(old.ach), 'old saves get the new fields');
backupStore();
const files = existsSync('/tmp/starhold-qol-sim/backups') ? readdirSync('/tmp/starhold-qol-sim/backups') : [];
check(files.some(f => f.startsWith('hourly-')) && files.some(f => f.startsWith('daily-')), `backups are written (${files.join(', ')})`);

console.log(ok ? '\nAll quality-of-life checks passed.' : '\nSome checks FAILED.'); process.exit(ok ? 0 : 1);
