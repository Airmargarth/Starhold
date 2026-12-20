// End-to-end test of the social and cooking features with two bots.
// Usage: npm start (in one terminal), then: npx tsx scripts/social-test.ts
import WebSocket from 'ws';
import { World } from '../src/shared/world.ts';
import type { S2C, C2S, TradeView } from '../src/shared/protocol.ts';
import type { PlayerSave } from '../src/shared/data.ts';

const world = new World();
const URL = process.env.URL || 'ws://localhost:2567/ws';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
class Bot {
  ws: WebSocket; save!: PlayerSave; id = -1; x = 0; y = 0; ui: string | null = null; log: string[] = []; trade: TradeView | null = null; reqFrom = -1; pms: string[] = []; group: unknown[] | null = null;
  tick: Extract<S2C, { t: 'tick' }> | null = null;
  constructor(public name: string) {
    this.ws = new WebSocket(URL);
    this.ws.on('message', d => {
      const m = JSON.parse(String(d)) as S2C;
      if (m.t === 'welcome') { this.save = m.save; this.id = m.id; }
      if (m.t === 'self') this.save = m.save;
      if (m.t === 'ui') { this.ui = m.kind; if (m.kind !== 'trade') this.trade = null; }
      if (m.t === 'trade') this.trade = m.view;
      if (m.t === 'tradeReq') this.reqFrom = m.id;
      if (m.t === 'pm') this.pms.push(`${m.from}>${m.to}:${m.text}`);
      if (m.t === 'group') this.group = m.members;
      if (m.t === 'msg') this.log.push(m.text);
      if (m.t === 'authFail') throw new Error(m.reason);
      if (m.t === 'tick') { this.tick = m; const p = m.players.find(p => p.id === this.id); if (p) { this.x = p.x; this.y = p.y; } }
    });
  }
  send(m: C2S) { this.ws.send(JSON.stringify(m)); }
  open() { return new Promise<void>(r => this.ws.on('open', () => r())); }
  count(id: string) { return this.save.inv.filter(x => x === id).length; }
  async until(f: () => boolean, ms: number, what: string) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`${this.name} timed out: ${what}\n` + this.log.slice(-6).join('\n')); await sleep(100); } }
}
const obj = (t: string) => world.objs.filter(o => o.type === t);
const nearest = (b: Bot, t: string) => obj(t).sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y));

async function main() {
  const tag = Math.floor(Math.random() * 900 + 100);
  const A = new Bot('Ana' + tag), B = new Bot('Ben' + tag);
  await Promise.all([A.open(), B.open()]);
  for (const b of [A, B]) b.send({ t: 'auth', mode: 'register', name: b.name, pass: 'testpass1' });
  await A.until(() => A.id >= 0, 3000, 'login'); await B.until(() => B.id >= 0, 3000, 'login');
  console.log('Both logged in');

  // friends + whisper
  A.send({ t: 'friend', op: 'add', name: B.name.toLowerCase() });
  await B.until(() => B.save.friendReqs.includes(A.name), 3000, 'friend request arrives');
  B.send({ t: 'friend', op: 'accept', name: A.name });
  await A.until(() => A.save.friends.includes(B.name), 3000, 'request accepted');
  await B.until(() => B.save.friends.includes(A.name), 3000, 'both lists');
  // group up: the group frames arrive for both
  A.send({ t: 'group', op: 'invite', name: B.name }); await sleep(300); B.send({ t: 'group', op: 'accept', name: A.name });
  await A.until(() => (A.group?.length ?? 0) === 2, 4000, 'group frames');
  A.send({ t: 'friend', op: 'add', name: 'NoSuchPilot' });
  await sleep(300);
  A.send({ t: 'pm', to: B.name, text: 'psst' });
  await B.until(() => B.pms.some(p => p.endsWith(':psst')), 3000, 'receive pm');
  console.log('Friends and whispers OK:', A.save.friends, B.pms);

  // forage glowcaps, then cook them
  while (A.count('glowcap') < 3) {
    const patch = nearest(A, 'glowcap').find(o => !A.tick!.dep.includes(o.id))!;
    const before = A.count('glowcap'); A.send({ t: 'obj', id: patch.id });
    await A.until(() => A.count('glowcap') > before || A.tick!.dep.includes(patch.id), 40000, 'forage');
  }
  console.log('Foraged 3 glowcaps. Foraging xp', A.save.xp.forage);
  A.send({ t: 'obj', id: obj('galley')[0].id }); await A.until(() => A.ui === 'galley', 20000, 'reach galley');
  A.send({ t: 'craft', station: 'galley', idx: 0, n: 28 });
  await A.until(() => A.count('glowcap') === 0, 15000, 'cook all');
  console.log('Cooked: stew', A.count('glowcap_stew'), 'burnt', A.count('burnt_food'), 'Cooking xp', A.save.xp.cook);

  // trade: A gives B one stew (or burnt food) and 10 credits; B gives a ration
  const give = A.save.inv.findIndex(x => x === 'glowcap_stew' || x === 'burnt_food');
  const gave = A.save.inv[give];
  B.send({ t: 'walk', x: A.x + 1, y: A.y }); await sleep(2500);
  A.send({ t: 'trade', op: 'request', id: B.id });
  await B.until(() => B.reqFrom === A.id, 3000, 'trade request');
  B.send({ t: 'trade', op: 'request', id: A.id });
  await A.until(() => !!A.trade, 3000, 'trade open');
  A.send({ t: 'item', slot: give, op: 'offer' }); A.send({ t: 'trade', op: 'credits', amount: 10 });
  B.send({ t: 'item', slot: B.save.inv.indexOf('ration'), op: 'offer' });
  await B.until(() => !!B.trade && B.trade.theirs.items.length === 1 && B.trade.theirs.credits === 10 && B.trade.mine.items.length === 1, 3000, 'offers');
  const credA = A.save.credits, credB = B.save.credits, rationsA = A.count('ration');
  A.send({ t: 'trade', op: 'accept' }); B.send({ t: 'trade', op: 'accept' });
  await A.until(() => A.trade?.stage === 2, 3000, 'confirm screen');
  A.send({ t: 'trade', op: 'accept' }); B.send({ t: 'trade', op: 'accept' });
  await A.until(() => !A.trade && A.save.credits === credA - 10, 3000, 'trade complete');
  await B.until(() => B.save.credits === credB + 10 && B.count(gave!) >= 1, 3000, 'B received');
  if (A.count('ration') !== rationsA + 1) throw new Error('A did not get the ration');
  console.log(`Trade OK: ${A.name} gave ${gave} + 10cr, got a ration`);

  // trade cancels when someone walks away
  A.send({ t: 'trade', op: 'request', id: B.id }); await B.until(() => B.reqFrom === A.id, 3000, 'req2');
  B.send({ t: 'trade', op: 'request', id: A.id }); await A.until(() => !!A.trade, 3000, 'trade2 open');
  B.send({ t: 'walk', x: 14, y: 28 });
  await A.until(() => !A.trade && A.log.some(l => l.includes('declined')), 3000, 'cancel on walk');
  console.log('Trade cancel OK');

  // Hungry Crew quest can be started
  A.send({ t: 'obj', id: obj('pip')[0].id }); await A.until(() => A.ui === 'quest', 20000, 'reach Pip');
  A.send({ t: 'quest', op: 'accept', q: 'first_steps' }); await A.until(() => !!A.save.quests.first_steps, 3000, 'accept the tutorial');
  console.log('First Steps accepted from Ensign Pip');

  // the queen exists and the lair is reachable
  const q = world.objs.find(o => o.type === 'lair' && o.boss === 'queen');
  const path = world.findPath(14, 30, (x, y) => Math.max(Math.abs(x - q!.x), Math.abs(y - q!.y)) === 1, q!.x, q!.y);
  const sp = world.objs.filter(o => o.type === 'sporepod').map(o => world.findPath(14, 30, (x, y) => Math.max(Math.abs(x - o.x), Math.abs(y - o.y)) === 1, o.x, o.y));
  if (!q || !path) throw new Error("Queen's lair missing or unreachable");
  if (sp.some(p => !p)) throw new Error('A spore pod cluster is unreachable');
  console.log(`Queen's lair at ${q.x},${q.y}, ${path.length} steps from the outpost; ${sp.length} spore pod clusters reachable`);
  console.log('PASS'); process.exit(0);
}
main().catch(e => { console.error('FAIL', e.message); process.exit(1); });
