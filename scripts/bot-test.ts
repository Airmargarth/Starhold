// End-to-end test: a bot creates a pilot and starts the tutorial against a running server: walking, auto mining, the locker.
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
    send({ t: 'look', look: { skin: 2, suit: 5, accent: 3, head: 1, body: 2, made: true } }); await until(() => save.look.made && save.look.suit === 5, 3000, 'save look');
    console.log('Character created');
    send({ t: 'obj', id: objOf('pip')[0].id }); await until(() => ui === 'quest', 15000, 'reach Pip');
    send({ t: 'quest', op: 'accept', q: 'first_steps' }); await until(() => save.quests.first_steps?.step === 0, 3000, 'accept the tutorial');
    console.log('Tutorial accepted');
    send({ t: 'walk', x: 30, y: 30 }); await until(() => save.quests.first_steps.step === 1, 20000, 'walk to the door');
    console.log('Walked to the door');
    send({ t: 'auto', on: true });
    send({ t: 'obj', id: near('ferrite').find(o => !tick!.dep.includes(o.id))!.id });
    await until(() => save.quests.first_steps.step === 2, 120000, 'mine three ferrite on auto');
    send({ t: 'auto', on: false });
    console.log('Mined 3 ferrite on auto mode. Mining xp', save.xp.mining);
    send({ t: 'item', slot: save.inv.indexOf('ration'), op: 'drop' }); await sleep(800);
    const g = tick!.ground.find(g => g.mine && g.item === 'ration');
    if (g) { const c = count('ration'); send({ t: 'take', id: g.id }); await until(() => count('ration') > c, 15000, 'pick up'); console.log('Dropped and picked up a ration'); }
    send({ t: 'obj', id: objOf('locker')[0].id }); await until(() => ui === 'bank', 15000, 'reach locker');
    send({ t: 'depositAll' }); await until(() => save.inv.every(x => !x), 3000, 'deposit');
    send({ t: 'withdraw', item: 'ferrite', n: 2 }); await until(() => count('ferrite') === 2, 3000, 'withdraw');
    console.log('Bank and equip OK. Bank:', JSON.stringify(save.bank));
    console.log('PASS');
    process.exit(0);
  } catch (e) { console.error('FAIL', (e as Error).message); process.exit(1); }
});
