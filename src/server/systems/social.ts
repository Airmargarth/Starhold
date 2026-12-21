// Chat, whispers, friends, inspecting and trading.
// Split out of game.ts: each function takes the Game it runs in.
import { combatLevel, type ItemId, type PlayerSave, type SkillId } from '../../shared/data.ts';
import { cheb } from '../../shared/world.ts';
import type { C2S, TradeView } from '../../shared/protocol.ts';
import { accountName, updateOffline } from '../store.ts';
import { type Game, type Player, type Trade, the, TRADE_RANGE, MAX_FRIENDS } from '../game.ts';
export function chat(game: Game, p: Player, text: unknown) {
  const t = game.clean(text); if (!t || game.spam(p)) return;
  game.hub.broadcastAll({ t: 'chat', id: p.id, name: p.name, text: t });
}

export function pm(game: Game, p: Player, to: unknown, text: unknown) {
  const t = game.clean(text); if (!t || typeof to !== 'string' || game.spam(p)) return;
  const q = game.byName(to.trim());
  if (!q) return game.msg(p, `${accountName(to.trim()) ?? to.trim().slice(0, 12)} is not online.`, 'w');
  if (q === p) return game.msg(p, 'Talking to yourself again?');
  game.send(q, { t: 'pm', from: p.name, to: q.name, text: t, out: false });
  game.send(p, { t: 'pm', from: p.name, to: q.name, text: t, out: true });
}

/** Friends are two-way: adding someone sends them a request, and both lists update when they accept. */
export function friend(game: Game, p: Player, op: string, name: unknown) {
  if (typeof name !== 'string') return;
  const n = name.trim().slice(0, 12), real = accountName(n), lc = n.toLowerCase();
  const mine = p.save.friends, hasF = (s: PlayerSave, who: string) => s.friends.some(f => f.toLowerCase() === who.toLowerCase());
  const edit = (who: string, f: (s: PlayerSave) => void) => { const q = game.byName(who); if (q) { f(q.save); q.dirty = true; return q; } updateOffline(who, f); return null; };
  if (op === 'remove') {
    const i = mine.findIndex(f => f.toLowerCase() === lc); if (i < 0) return;
    const who = mine[i]; mine.splice(i, 1); p.dirty = true;
    edit(who, s => { s.friends = s.friends.filter(f => f.toLowerCase() !== p.name.toLowerCase()); });
    return game.msg(p, `${who} removed from your friends list.`);
  }
  if (op === 'decline') { p.save.friendReqs = p.save.friendReqs.filter(f => f.toLowerCase() !== lc); p.dirty = true; return; }
  if (!real) return game.msg(p, `There is no pilot called ${n}.`, 'w');
  if (real.toLowerCase() === p.name.toLowerCase()) return game.msg(p, 'You are already your own best friend.');
  if (hasF(p.save, real)) return game.msg(p, `${real} is already on your friends list.`);
  if (mine.length >= MAX_FRIENDS) return game.msg(p, 'Your friends list is full.', 'w');
  const requested = p.save.friendReqs.some(f => f.toLowerCase() === real.toLowerCase());
  if (op === 'accept' || (op === 'add' && requested)) {
    if (!requested) return;
    p.save.friendReqs = p.save.friendReqs.filter(f => f.toLowerCase() !== real.toLowerCase());
    mine.push(real); p.dirty = true;
    const q = edit(real, s => { if (!hasF(s, p.name)) s.friends.push(p.name); s.friendReqs = s.friendReqs.filter(f => f.toLowerCase() !== p.name.toLowerCase()); });
    game.msg(p, `You and ${real} are now friends.`, 'g');
    if (q) game.msg(q, `${p.name} accepted your friend request.`, 'g');
    return;
  }
  if (op !== 'add') return;
  const q = edit(real, s => { if (!s.friendReqs.some(f => f.toLowerCase() === p.name.toLowerCase())) s.friendReqs.push(p.name); });
  if (q) game.send(q, { t: 'friendReq', from: p.name });
  game.msg(p, `Friend request sent to ${real}. They'll show up on your list when they accept.`, 'g');
}

export function inspect(game: Game, p: Player, name: string) {
  const q = game.byName(name.trim()); if (!q) return game.msg(p, `${name.trim().slice(0, 12)} is not online.`);
  const levels = Object.fromEntries(Object.keys(q.save.xp).map(s => [s, q.lvl(s as SkillId)])) as Record<SkillId, number>;
  game.send(p, { t: 'inspect', name: q.name, cb: combatLevel(q.save.xp), levels, eq: q.save.eq, agility: q.save.agility });
}

// ---------- trading ----------
export function tradeMsg(game: Game, p: Player, m: Extract<C2S, { t: 'trade' }>) {
  if (m.op === 'request') {
    const q = [...game.players.values()].find(x => x.id === m.id);
    if (!q || q === p) return;
    if (p.trade) return;
    if (cheb(p.x, p.y, q.x, q.y) > TRADE_RANGE) return game.msg(p, `Get closer to ${q.name} to trade.`);
    if (q.trade) return game.msg(p, `${q.name} is busy trading.`);
    if (q.tradeReq && q.tradeReq.to === p.id) return openTrade(game, q, p);
    p.tradeReq = { to: q.id, at: game.tk };
    game.msg(p, `You ask ${q.name} to trade.`);
    game.send(q, { t: 'tradeReq', from: p.name, id: p.id });
    return;
  }
  const tr = p.trade; if (!tr) return;
  const mine = tr.offer.get(p.id)!;
  if (m.op === 'decline') { game.setUi(p, null); return; }
  if (m.op === 'accept') {
    tr.ok.add(p.id);
    if (tr.ok.size === 2) {
      if (tr.stage === 1) { tr.stage = 2; tr.ok.clear(); }
      else return completeTrade(game, tr);
    }
    return sendTrade(game, tr);
  }
  if (tr.stage === 2) return; // offers are locked on the confirm screen
  if (m.op === 'unoffer' && Number.isInteger(m.idx) && m.idx >= 0 && m.idx < mine.slots.length) mine.slots.splice(m.idx, 1);
  else if (m.op === 'credits' && Number.isInteger(m.amount) && m.amount >= 0) mine.credits = Math.min(m.amount, p.save.credits);
  else return;
  tr.ok.clear(); sendTrade(game, tr);
}

export function openTrade(game: Game, a: Player, b: Player) {
  a.tradeReq = b.tradeReq = null;
  for (const p of [a, b]) { game.stop(p); p.path = []; }
  const tr: Trade = { a, b, offer: new Map([[a.id, { slots: [], credits: 0 }], [b.id, { slots: [], credits: 0 }]]), ok: new Set(), stage: 1 };
  a.trade = b.trade = tr;
  game.setUi(a, 'trade'); game.setUi(b, 'trade');
  sendTrade(game, tr);
}

export function tradeOffer(game: Game, p: Player, slot: number) {
  const tr = p.trade; if (!tr || tr.stage === 2) return;
  const mine = tr.offer.get(p.id)!;
  if (mine.slots.includes(slot)) return;
  mine.slots.push(slot); tr.ok.clear(); sendTrade(game, tr);
}

export function sendTrade(game: Game, tr: Trade) {
  for (const [me, them] of [[tr.a, tr.b], [tr.b, tr.a]] as [Player, Player][]) {
    const mo = tr.offer.get(me.id)!, to = tr.offer.get(them.id)!;
    const view: TradeView = {
      with: them.name, stage: tr.stage,
      mine: { items: mo.slots.map(s => me.save.inv[s]).filter((x): x is ItemId => !!x), qs: mo.slots.filter(s => me.save.inv[s]).map(s => game.qty(me, s)), credits: mo.credits },
      theirs: { items: to.slots.map(s => them.save.inv[s]).filter((x): x is ItemId => !!x), qs: to.slots.filter(s => them.save.inv[s]).map(s => game.qty(them, s)), credits: to.credits },
      mySlots: mo.slots, meOk: tr.ok.has(me.id), themOk: tr.ok.has(them.id), theirFree: game.freeCount(them) + to.slots.length,
    };
    game.send(me, { t: 'trade', view });
  }
}

export function completeTrade(game: Game, tr: Trade) {
  const { a, b } = tr, oa = tr.offer.get(a.id)!, ob = tr.offer.get(b.id)!;
  const items = (p: Player, o: { slots: number[] }) => o.slots.filter(s => p.save.inv[s]).map(s => [p.save.inv[s]!, game.qty(p, s)] as [ItemId, number]);
  const ia = items(a, oa), ib = items(b, ob);
  const fail = (why: string) => { game.msg(a, why, 'w'); game.msg(b, why, 'w'); endTrade(game, tr); };
  if (ia.length !== oa.slots.length || ib.length !== ob.slots.length) return fail('Trade cancelled: something changed.');
  if (a.save.credits < oa.credits || b.save.credits < ob.credits) return fail('Trade cancelled: not enough credits.');
  if (game.freeCount(a) + oa.slots.length < ib.length) return fail(`Trade cancelled: ${a.name} doesn't have enough cargo space.`);
  if (game.freeCount(b) + ob.slots.length < ia.length) return fail(`Trade cancelled: ${b.name} doesn't have enough cargo space.`);
  for (const s of oa.slots) { a.save.inv[s] = null; a.save.invQ[s] = 0; }
  for (const s of ob.slots) { b.save.inv[s] = null; b.save.invQ[s] = 0; }
  a.save.credits += ob.credits - oa.credits; b.save.credits += oa.credits - ob.credits;
  for (const [id, q] of ib) game.addItem(a, id, q, false);
  for (const [id, q] of ia) game.addItem(b, id, q, false);
  a.dirty = b.dirty = true;
  game.msg(a, `Trade with ${b.name} complete.`, 'g'); game.msg(b, `Trade with ${a.name} complete.`, 'g');
  console.log(`Trade: ${a.name} gave [${ia.map(x => x.join('×'))}] +${oa.credits}cr, ${b.name} gave [${ib.map(x => x.join('×'))}] +${ob.credits}cr`);
  endTrade(game, tr);
}

export function endTrade(game: Game, tr: Trade) {
  for (const p of [tr.a, tr.b]) { p.trade = null; if (p.ui === 'trade') { p.ui = null; game.send(p, { t: 'ui', kind: null }); } }
}

export function cancelTrade(game: Game, p: Player, why: string) {
  const tr = p.trade; if (!tr) return;
  const other = tr.a === p ? tr.b : tr.a;
  game.msg(other, why, 'w');
  endTrade(game, tr);
}
