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
    send({ t: 'quest', op: 'accept', q: 'first_night' }); await until(() => save.quests.first_night?.step === 0 && ui === 'quest', 3000, 'accept First Night');
    console.log('First Night accepted; Pip shows the kits');
    send({ t: 'quest', op: 'kit', q: 'first_night', kit: 'gun' }); await until(() => save.eq.weapon === 'ferrite_pistol' && save.quests.first_night.step === 1, 3000, 'choose the gun kit');
    console.log('Gun kit equipped');
    send({ t: 'auto', on: true });
    const drone = () => tick!.enemies.filter(e => e.kind === 'drone').sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    send({ t: 'attack', id: drone().id });
    await until(() => save.quests.first_night.step === 2, 120000, 'shoot three drones on auto');
    send({ t: 'auto', on: false });
    console.log('Three drones down. Ranged xp', save.xp.ranged);
    send({ t: 'item', slot: save.inv.indexOf('ration'), op: 'eat' }); await until(() => save.quests.first_night.step === 3, 3000, 'eat (even at full health, the tutorial counts it)');
    console.log('Ate a ration');
    send({ t: 'item', slot: save.inv.indexOf('ration'), op: 'drop' }); await sleep(1500);
    const g = tick!.ground.find(g => g.mine && g.item === 'ration');
    if (g) { const c = count('ration'); send({ t: 'take', id: g.id }); await until(() => count('ration') > c, 15000, 'pick up'); console.log('Dropped and picked up a ration'); }
    send({ t: 'obj', id: objOf('locker')[0].id }); await until(() => ui === 'bank', 15000, 'reach locker');
    send({ t: 'depositAll' }); await until(() => save.inv.every(x => !x), 3000, 'deposit');
    const stored = Object.keys(save.bank)[0]; // whatever went in (the dropped ration may still be on the floor)
    send({ t: 'withdraw', item: stored, n: 1 }); await until(() => count(stored) === 1, 3000, 'withdraw');
    console.log('Bank and equip OK. Bank:', JSON.stringify(save.bank));
    console.log('PASS');
    process.exit(0);
  } catch (e) { console.error('FAIL', (e as Error).message); process.exit(1); }
});
