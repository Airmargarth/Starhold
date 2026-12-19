// End-to-end test of the crafting chain and armour slots against a running server.
// Usage: npm start (in one terminal), then: npx tsx scripts/craft-test.ts
import WebSocket from 'ws';
import { World } from '../src/shared/world.ts';
import { CRAFT, armourTotal, type PlayerSave } from '../src/shared/data.ts';
import type { S2C, C2S } from '../src/shared/protocol.ts';

const world = new World();
const ws = new WebSocket(process.env.URL || 'ws://localhost:2567/ws');
let save!: PlayerSave, id = -1, ui: string | null = null, tick: Extract<S2C, { t: 'tick' }> | null = null; const log: string[] = [];
let me = { x: 0, y: 0 };
const send = (m: C2S) => ws.send(JSON.stringify(m));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const count = (i: string) => save.inv.filter(x => x === i).length;
async function until(f: () => boolean, ms: number, what: string) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`timed out: ${what}\n${log.slice(-5).join('\n')}`); await sleep(100); } }
ws.on('message', d => { const m = JSON.parse(String(d)) as S2C;
  if (m.t === 'welcome') { save = m.save; id = m.id; } if (m.t === 'self') save = m.save; if (m.t === 'ui') ui = m.kind; if (m.t === 'msg') log.push(m.text);
  if (m.t === 'tick') { tick = m; const p = m.players.find(p => p.id === id); if (p) me = { x: p.x, y: p.y }; } });
const obj = (t: string) => world.objs.filter(o => o.type === t).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
const idx = (st: keyof typeof CRAFT, out: string) => CRAFT[st].findIndex(r => r.out === out);

ws.on('open', async () => {
  try {
    // an account saved before armour slots existed still loads, with its old body armour moved to "body"
    send({ t: 'auth', mode: 'login', name: 'Nova', pass: 'secret123' });
    await until(() => id >= 0 || log.length > 0, 3000, 'old login');
    if (id >= 0) console.log('Old account loaded. Slots:', Object.keys(save.eq).join(','), '| skills:', Object.keys(save.xp).length);
    ws.close(); 
  } catch (e) { console.error('FAIL', (e as Error).message); process.exit(1); }
});
ws.on('close', async () => {
  const w2 = new WebSocket(process.env.URL || 'ws://localhost:2567/ws');
  w2.on('message', d => ws.emit('message', d));
  (ws as unknown as { send: (s: string) => void }).send = (s: string) => w2.send(s);
  w2.on('open', async () => {
    try {
      id = -1; send({ t: 'auth', mode: 'register', name: 'Smith' + Math.floor(Math.random() * 900 + 100), pass: 'testpass1' });
      await until(() => id >= 0, 3000, 'register'); tick = null; await until(() => !!tick, 3000, 'first tick');
      while (count('ferrite') < 4) {
        const rock = obj('ferrite').find(o => !tick!.dep.includes(o.id))!; const b = count('ferrite');
        send({ t: 'obj', id: rock.id }); await until(() => count('ferrite') > b || tick!.dep.includes(rock.id), 30000, 'mine');
      }
      send({ t: 'obj', id: obj('refinery')[0].id }); await until(() => ui === 'refinery', 20000, 'reach refinery');
      send({ t: 'craft', station: 'refinery', idx: idx('refinery', 'ferrite_ingot'), n: 28 });
      await until(() => count('ferrite') === 0 && count('ferrite_ingot') === 4, 10000, 'refine all');
      console.log('Refined 4 ingots. Refining xp', save.xp.refine);
      send({ t: 'obj', id: obj('fab')[0].id }); await until(() => ui === 'fab', 20000, 'reach fab');
      send({ t: 'craft', station: 'fab', idx: idx('fab', 'ferrite_hands'), n: 1 });
      await until(() => count('ferrite_hands') === 1, 3000, 'make gauntlets');
      send({ t: 'obj', id: obj('fab')[0].id }); await until(() => ui === 'fab', 5000, 'reopen fab');
      send({ t: 'craft', station: 'fab', idx: idx('fab', 'ferrite_blade'), n: 1 });
      await until(() => count('ferrite_blade') === 1, 3000, 'make blade');
      send({ t: 'item', slot: save.inv.indexOf('ferrite_hands'), op: 'equip' }); send({ t: 'item', slot: save.inv.indexOf('ferrite_blade'), op: 'equip' });
      await until(() => save.eq.hands === 'ferrite_hands' && save.eq.weapon === 'ferrite_blade', 3000, 'equip');
      console.log('Made and equipped gauntlets + blade. Armour total', armourTotal(save.eq), 'Fab xp', save.xp.fab);
      // ingots from the shop, plus the loom: spools need silkweed, which needs Foraging 8 -> just check the loom opens and refuses
      send({ t: 'obj', id: obj('loom')[0].id }); await until(() => ui === 'loom', 20000, 'reach loom');
      send({ t: 'craft', station: 'loom', idx: idx('loom', 'fiber_spool'), n: 1 }); await sleep(800);
      if (!log.some(l => l.includes("don't have the materials"))) throw new Error('loom did not refuse without silkweed');
      console.log('Loom refuses without materials: OK');
      for (const t of ['titanium', 'silkweed', 'refinery', 'loom']) {
        const os = world.objs.filter(o => o.type === t);
        const bad = os.filter(o => !world.findPath(14, 30, (x, y) => Math.max(Math.abs(x - o.x), Math.abs(y - o.y)) === 1, o.x, o.y));
        console.log(`${t}: ${os.length} placed, ${bad.length} unreachable`); if (bad.length || !os.length) throw new Error(t + ' placement');
      }
      console.log('Golems:', tick!.enemies.filter(e => e.kind === 'golem').length);
      console.log('PASS'); process.exit(0);
    } catch (e) { console.error('FAIL', (e as Error).message); process.exit(1); }
  });
});
