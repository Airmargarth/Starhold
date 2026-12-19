// End-to-end test: a bot logs in and plays through the starter quest against a running server.
// Usage: npm start (in one terminal), then: npx tsx scripts/bot-test.ts
import WebSocket from 'ws';
import { World } from '../src/shared/world.ts';
import type { S2C, C2S } from '../src/shared/protocol.ts';
import type { PlayerSave } from '../src/shared/data.ts';

const world = new World();
const ws = new WebSocket(process.env.URL || 'ws://localhost:2567/ws');
const name = 'Bot' + Math.floor(Math.random() * 9000 + 1000);
let save: PlayerSave, me = { x: 0, y: 0 }, myId = -1, tick: Extract<S2C, { t: 'tick' }> | null = null, ui: string | null = null;
const log: string[] = [];
const send = (m: C2S) => ws.send(JSON.stringify(m));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
ws.on('message', d => {
  const m = JSON.parse(String(d)) as S2C;
  if (m.t === 'welcome') { save = m.save; myId = m.id; }
  if (m.t === 'self') save = m.save;
  if (m.t === 'ui') ui = m.kind;
  if (m.t === 'msg') log.push(m.text);
  if (m.t === 'authFail') { console.error('auth failed', m.reason); process.exit(1); }
  if (m.t === 'tick') { tick = m; const p = m.players.find(p => p.id === myId); if (p) me = { x: p.x, y: p.y }; }
});
const count = (id: string) => save.inv.filter(x => x === id).length;
async function until(f: () => boolean, ms: number, what: string) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('Timed out: ' + what + '\n' + log.slice(-8).join('\n')); await sleep(100); } }
const objOf = (type: string) => world.objs.filter(o => o.type === type);
const near = (type: string) => objOf(type).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));

ws.on('open', async () => {
  try {
    send({ t: 'auth', mode: 'register', name, pass: 'testpass1' });
    await until(() => myId >= 0, 3000, 'login');
    console.log('Logged in as', name);
    send({ t: 'obj', id: objOf('vale')[0].id }); await until(() => ui === 'quest', 15000, 'reach Vale');
    send({ t: 'quest', op: 'accept', q: 'lanes' }); await until(() => save.quests.lanes?.stage === 1, 3000, 'accept quest');
    console.log('Quest accepted');
    while (count('ferrite') < 5) {
      const rock = near('ferrite').find(o => !tick!.dep.includes(o.id))!;
      send({ t: 'obj', id: rock.id });
      const before = count('ferrite');
      await until(() => count('ferrite') > before || tick!.dep.includes(rock.id), 30000, 'mine');
    }
    console.log('Mined 5 ferrite. Mining xp', save.xp.mining);
    // kill drones
    while ((save.quests.lanes.kills.drone || 0) < 3) {
      const d = tick!.enemies.filter(e => e.kind === 'drone').sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (!d) { await sleep(600); continue; }
      send({ t: 'attack', id: d.id });
      const k = save.quests.lanes.kills.drone || 0;
      await until(() => (save.quests.lanes.kills.drone || 0) > k || !tick!.enemies.some(e => e.id === d.id), 90000, 'kill drone', );
      if (save.hp < 5) { const r = save.inv.findIndex(x => x === 'ration'); if (r >= 0) send({ t: 'item', slot: r, op: 'eat' }); }
    }
    console.log('Killed 3 drones. Attack xp', save.xp.attack, 'hp', save.hp);
    // pick up any credits on the ground near us
    const g = tick!.ground.find(g => g.mine && g.item === 'credits');
    if (g) { const c = save.credits; send({ t: 'take', id: g.id }); await until(() => save.credits > c, 15000, 'take credits'); console.log('Picked up credits:', save.credits); }
    send({ t: 'obj', id: objOf('vale')[0].id }); await until(() => ui === 'quest', 40000, 'return to Vale');
    send({ t: 'quest', op: 'turnin', q: 'lanes' }); await until(() => save.quests.lanes.stage === 2, 3000, 'turn in');
    console.log('Quest complete. Credits', save.credits, 'has cutter', save.inv.includes('plasma_cutter'));
    send({ t: 'obj', id: objOf('locker')[0].id }); await until(() => ui === 'bank', 15000, 'reach locker');
    send({ t: 'depositAll' }); await until(() => save.inv.every(x => !x), 3000, 'deposit');
    send({ t: 'withdraw', item: 'plasma_cutter', all: false }); await until(() => save.inv.includes('plasma_cutter'), 3000, 'withdraw');
    send({ t: 'item', slot: save.inv.indexOf('plasma_cutter'), op: 'equip' }); await until(() => save.eq.weapon === 'plasma_cutter', 3000, 'equip');
    console.log('Bank and equip OK. Bank:', JSON.stringify(save.bank));
    console.log('PASS');
    process.exit(0);
  } catch (e) { console.error('FAIL', (e as Error).message); process.exit(1); }
});
