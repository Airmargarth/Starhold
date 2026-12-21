// Offline checks for the interface update's server side: item locks, cargo sorting, the auto-eat threshold,
// the target id each pilot sends, market last-sold prices and the next world boss time.
// Usage: npx tsx scripts/hud-sim.ts
process.env.DATA_DIR = '/tmp/starhold-hud-sim'; process.env.NO_WORLD_BOSS = '1';
import { rmSync } from 'node:fs';
rmSync('/tmp/starhold-hud-sim', { recursive: true, force: true });
const { Universe } = await import('../src/server/game.ts');
const { loadStore, register, repair, meta } = await import('../src/server/store.ts');
const { ITEMS, freshSave } = await import('../src/shared/data.ts');

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const inbox: Record<string, Record<string, unknown>[]> = {};
const fake = (n: string) => { inbox[n] = []; return { readyState: 1, send: (s: string) => inbox[n].push(JSON.parse(s)), close() {} } as never; };
const said = (n: string, re: RegExp) => inbox[n].some(m => m.t === 'msg' && re.test(String(m.text)));
const last = (n: string, t: string) => [...inbox[n]].reverse().find(m => m.t === t) as Record<string, unknown> | undefined;
loadStore(); for (const n of ['Nova', 'Pax']) await register(n, 'secret123');
const u = new Universe(), k = u.games.kessra;
const nova = u.join(fake('Nova'), 'Nova', freshSave()), pax = u.join(fake('Pax'), 'Pax', freshSave());

// ---------- old saves ----------
const old = repair({ ...freshSave(), eatAt: undefined, locked: undefined } as never);
check(old.eatAt === 40 && Array.isArray(old.locked) && !old.locked.length, 'old saves get auto-eat at 40% and no locked items');
check(repair({ ...freshSave(), eatAt: 500, locked: ['ferrite', 'not_an_item', 'ferrite'] } as never).eatAt === 90 && repair({ ...freshSave(), locked: ['ferrite', 'not_an_item', 'ferrite'] } as never).locked.length === 1, 'bad values are cleaned up');

// ---------- locks ----------
nova.save.inv = ['ferrite_blade', 'ferrite', 'ferrite', 'ration', ...Array(24).fill(null)]; nova.save.invQ.fill(0);
u.handle(nova, { t: 'lock', slot: 1 });
check(nova.save.locked.includes('ferrite') && said('Nova', /locked/), 'right-click Lock locks every item of that kind');
u.handle(nova, { t: 'item', slot: 1, op: 'drop' });
check(nova.save.inv[1] === 'ferrite' && said('Nova', /is locked/), 'a locked item cannot be dropped');
nova.ui = 'shop'; nova.uiQuest = 'trader';
u.handle(nova, { t: 'item', slot: 1, op: 'sellAll' });
check(nova.save.inv.filter(x => x === 'ferrite').length === 2, 'or sold with Sell all');
const cr = nova.save.credits; u.handle(nova, { t: 'sellCargo' });
check(nova.save.inv.filter(x => x === 'ferrite').length === 2 && !nova.save.inv.includes('ferrite_blade') && nova.save.credits > cr && said('Nova', /locked or rare/), 'selling the whole cargo keeps locked items');
u.handle(nova, { t: 'lock', slot: 1 });
check(!nova.save.locked.includes('ferrite'), 'Unlock undoes it');
nova.ui = null;

// ---------- sorting ----------
nova.save.inv = ['ferrite', 'ration', null, 'ferrite_blade', 'n:ferrite', 'ferrite', null, 'medgel', ...Array(20).fill(null)]; nova.save.invQ.fill(0); nova.save.invQ[4] = 50;
u.handle(nova, { t: 'sort' });
const inv = nova.save.inv;
check(inv[0] === 'ferrite_blade' && ITEMS[inv[1]!].heal && ITEMS[inv[2]!].heal && inv.indexOf('n:ferrite') > inv.lastIndexOf('ferrite') && !inv.slice(0, 6).includes(null), `sort puts gear, food, materials, then notes, with no gaps (${inv.slice(0, 6).join(', ')})`);
check(nova.save.invQ[inv.indexOf('n:ferrite')] === 50, 'and a noted stack keeps its size');

// ---------- auto-eat threshold ----------
u.handle(nova, { t: 'prefs', eatAt: 65 }); check(nova.save.eatAt === 65, 'auto-eat threshold is saved');
u.handle(nova, { t: 'prefs', eatAt: 300 }); check(nova.save.eatAt === 65, 'out-of-range values are ignored');
u.handle(nova, { t: 'prefs', eatAt: 0 }); check(nova.save.eatAt === 0, '0 means never');

// ---------- target id ----------
const foe = k.enemies.find(e => e.kind === 'drone' && !e.dead)!;
[nova.x, nova.y] = k.world.spotNear({ x: foe.x, y: foe.y } as never); nova.path = []; nova.save.hp = 10;
u.handle(nova, { t: 'attack', id: foe.id }); u.tick();
const tick = last('Nova', 'tick') as { players: { name: string; tg: number }[] };
check(tick.players.find(p => p.name === 'Nova')?.tg === foe.id, 'each pilot sends the enemy they are fighting (the target frame)');
check(tick.players.find(p => p.name === 'Pax')?.tg === -1, 'and -1 when not fighting');

// ---------- market last-sold ----------
pax.save.inv[5] = 'cobalt_ingot'; pax.ui = 'market'; nova.ui = 'market'; nova.save.credits = 10000;
u.handle(pax, { t: 'market', op: 'list', slot: 5, qty: 1, price: 777 });
const l = meta.market.find(x => x.seller === 'Pax')!;
u.handle(nova, { t: 'market', op: 'buy', id: l.id, qty: 1 });
check(meta.sold.cobalt_ingot?.price === 777, 'a market sale records the price paid');
u.handle(nova, { t: 'market', op: 'view' });
check((last('Nova', 'market') as { sold?: Record<string, { price: number }> }).sold?.cobalt_ingot?.price === 777, 'and the market board sends last-sold prices');

// ---------- world boss timer ----------
check(inbox.Nova.some(m => m.t === 'wboss' && 'next' in m), 'joining sends when the next world boss is due');

// ---------- auto mode never stalls when every rock nearby is picked clean ----------
pax.ui = null; pax.save.inv = Array(28).fill(null); pax.save.invQ.fill(0);
const rocks = k.world.objs.filter(o => o.type === 'ferrite');
const rock = rocks[0]; [pax.x, pax.y] = k.world.spotNear(rock); pax.path = [];
u.handle(pax, { t: 'auto', on: true }); u.handle(pax, { t: 'obj', id: rock.id }); for (let i = 0; i < 3; i++) u.tick();
// every ferrite rock on the map runs dry at the same moment, for 10 ticks
for (const o of rocks) k.depleted.set(o.id, k.tk + 10);
const have = () => pax.save.inv.filter(x => x === 'ferrite').length, before = have();
for (let i = 0; i < 5; i++) u.tick();
check(said('Pax', /waiting for the ferrite/), 'auto mode says it is waiting when every rock nearby is picked clean');
for (let i = 0; i < 60 && have() === before; i++) u.tick();
check(have() > before, `and starts mining again by itself when one grows back (${have() - before} more ore)`);
u.handle(pax, { t: 'auto', on: false });

console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
