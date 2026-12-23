// The market board, bounties, hydroponics and the Hall of Tanks.
// Split out of game.ts: each function takes the Game it runs in.
import { baseHp, TANKS, hasTank, BOUNTY_SHOP, CROPS, plotCount, ENEMY, unnote, INV_SIZE, ITEMS, combatLevel, isItem, type EnemyKind, type ItemId } from '../../shared/data.ts';
import type { C2S } from '../../shared/protocol.ts';
import { mail, meta, touchMeta, updateOffline } from '../store.ts';
import { questEvent } from './questing.ts';
import { type Game, type Player, int, GEM_DROP, MARKET_TAX, MARKET_MAX, the } from '../game.ts';
// ---------- the market board: sell to other pilots, even while they are offline ----------
export function marketView(game: Game, p: Player) {
  const now = Date.now();
  game.send(p, { t: 'market', listings: meta.market.slice(-400).reverse(), tax: MARKET_TAX, now, sold: meta.sold });
}

export function marketOp(game: Game, p: Player, m: Extract<C2S, { t: 'market' }>) {
  if (m.op === 'view') return marketView(game, p);
  if (m.op === 'list') {
    if (!int(m.slot, 0, INV_SIZE - 1) || !int(m.qty, 1, 1e9) || !int(m.price, 1, 2e9)) return;
    const id = p.save.inv[m.slot]; if (!id) return;
    const base = unnote(id), have = game.count(p, id), qty = Math.min(m.qty, have);
    if (ITEMS[base].pet) return game.msg(p, 'Pets are not for sale.');
    if (meta.market.filter(l => l.seller === p.name).length >= MARKET_MAX) return game.msg(p, `You can have ${MARKET_MAX} listings at once. Cancel one first.`, 'w');
    game.removeItem(p, id, qty);
    meta.market.push({ id: meta.nextId++, seller: p.name, item: base, qty, price: m.price, at: Date.now() }); touchMeta();
    game.msg(p, `You list ${qty.toLocaleString()} × ${ITEMS[base].name.toLowerCase()} at ${m.price.toLocaleString()} credits each.`, 'g');
    questEvent(game, p, { k: 'list' });
    return game.hub.sendMarket();
  }
  const l = meta.market.find(x => x.id === m.id); if (!l) { game.msg(p, 'That listing is gone.'); return marketView(game, p); }
  if (m.op === 'cancel') {
    if (l.seller !== p.name) return;
    meta.market.splice(meta.market.indexOf(l), 1); touchMeta();
    giveStack(game, p, l.item, l.qty, false);
    game.msg(p, `You take back ${l.qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()}.`);
    return game.hub.sendMarket();
  }
  if (m.op === 'buy') {
    if (!int(m.qty, 1, 1e9)) return;
    if (l.seller === p.name) return game.msg(p, 'That is your own listing.');
    const qty = Math.min(m.qty, l.qty), cost = qty * l.price;
    if (p.save.credits < cost) return game.msg(p, `That costs ${cost.toLocaleString()} credits.`, 'w');
    p.save.credits -= cost; l.qty -= qty; if (l.qty <= 0) meta.market.splice(meta.market.indexOf(l), 1);
    meta.sold[l.item] = { price: l.price, at: Date.now() }; touchMeta(); // the last price paid, shown when listing
    giveStack(game, p, l.item, qty, false);
    const paid = Math.floor(cost * (1 - MARKET_TAX));
    game.msg(p, `You buy ${qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()} for ${cost.toLocaleString()} credits.`, 'g');
    const text = `Market: ${p.name} bought ${qty.toLocaleString()} × ${ITEMS[l.item].name.toLowerCase()} from you for ${paid.toLocaleString()} credits (after the ${MARKET_TAX * 100}% fee).`;
    const seller = game.hub.byName(l.seller);
    if (seller) { seller.save.credits += paid; seller.save.stats.sold = (seller.save.stats.sold || 0) + 1; seller.dirty = true; seller.game.msg(seller, text, 'g'); }
    else { updateOffline(l.seller, sv => { sv.credits += paid; sv.stats.sold = (sv.stats.sold || 0) + 1; }); mail(l.seller, text); }
    console.log(`Market: ${p.name} bought ${qty}x ${l.item} from ${l.seller} for ${cost}`);
    return game.hub.sendMarket();
  }
}

/** Items that may be a big stack: one goes in as an item, more go in as a note (or to the locker if there is no room). */
export function giveStack(game: Game, p: Player, item: ItemId, qty: number, log = true) {
  if (qty === 1 || !isItem(`n:${item}`)) { for (let k = 0; k < qty; k++) if (!game.addItem(p, item, 1, log)) { p.save.bank[item] = (p.save.bank[item] || 0) + (qty - k); p.dirty = true; game.msg(p, 'Your cargo is full, so the rest went to your locker.'); break; } return; }
  if (!game.addItem(p, `n:${item}`, qty, log)) { p.save.bank[item] = (p.save.bank[item] || 0) + qty; p.dirty = true; game.msg(p, 'Your cargo is full, so they went to your locker.'); }
}

// ---------- bounties ----------
export function bountyOp(game: Game, p: Player, op: string, id?: string) {
  const sv = p.save, L = p.lvl('bounty');
  if (op === 'new') {
    if (sv.bounty) return game.msg(p, `Finish your bounty first: ${sv.bounty.left} ${ENEMY[sv.bounty.kind].name.toLowerCase()} left. (Or skip it for 30 points.)`);
    const cb = combatLevel(sv.xp);
    let kinds = game.hub.bountyKinds(p).filter(k => { const E = ENEMY[k]; return !E.boss && !E.world && k !== 'goldbot' && E.lvl <= cb + 5 && E.lvl <= L * 1.2 + 15 && E.lvl >= Math.min(cb * .35, 60); });
    if (!kinds.length) kinds = game.hub.bountyKinds(p).filter(k => !ENEMY[k].boss && k !== 'goldbot' && ENEMY[k].lvl <= cb + 5);
    // at Bounty 60, Kol sometimes asks for a boss you have beaten before
    const bosses = Object.keys(sv.kc).filter(k => ENEMY[k as EnemyKind]?.boss && !ENEMY[k as EnemyKind].world && !ENEMY[k as EnemyKind].story) as EnemyKind[];
    let kind: EnemyKind, total: number;
    if (L >= 60 && bosses.length && Math.random() < .15) { kind = bosses[Math.floor(Math.random() * bosses.length)]; total = 3 + Math.floor(Math.random() * 3); }
    else { if (!kinds.length) return game.msg(p, 'Kol has nothing for you yet.'); kind = kinds[Math.floor(Math.random() * kinds.length)]; total = 15 + Math.floor(Math.random() * 26) + Math.floor(L / 5); }
    sv.bounty = { kind, left: total, total }; p.dirty = true;
    game.msg(p, `Kol: "Bring down ${total} × ${ENEMY[kind].name.replace(/^The /, '')}. Come back when it's done."`, 'y');
    return game.send(p, { t: 'ui', kind: 'bounty' });
  }
  if (op === 'buy') {
    const it = BOUNTY_SHOP.find(x => x.id === id); if (!it) return;
    if (sv.bpts < it.cost) return game.msg(p, `That costs ${it.cost} bounty points. You have ${sv.bpts}.`, 'w');
    if (it.id === 'skip') { if (!sv.bounty) return game.msg(p, 'You have no bounty to skip.'); sv.bounty = null; }
    else if (it.id === 'gem') { const types = GEM_DROP; game.giveOrBank(p, `gem_${types[Math.floor(Math.random() * types.length)]}_3`); }
    else if (it.id === 'seeds') { const ok = CROPS.filter(c => c.lvl <= p.lvl('hydro') && c.crop !== 'moonpetal'); for (let k = 0; k < 5; k++) game.giveOrBank(p, ok[Math.floor(Math.random() * ok.length)].seed); }
    else if (it.item) game.giveOrBank(p, it.item, it.n ?? 1);
    sv.bpts -= it.cost; p.dirty = true;
    game.msg(p, `You spend ${it.cost} bounty points: ${it.name}.`, 'g');
    return game.send(p, { t: 'ui', kind: 'bounty' });
  }
}

export function bountyKill(game: Game, p: Player, kind: EnemyKind) {
  const b = p.save.bounty; if (!b || b.kind !== kind) return;
  b.left--; game.gainXp(p, 'bounty', Math.round(baseHp(kind) * (ENEMY[kind].boss ? .6 : 1.2))); p.dirty = true;
  if (b.left > 0) { if (b.left % 10 === 0) game.msg(p, `Bounty: ${b.left} left.`); return; }
  p.save.bstreak++; const L = p.lvl('bounty'), bonus = p.save.bstreak % 10 === 0 ? 5 : 1;
  const pts = (10 + Math.floor(L / 10) * 2) * bonus + (hasTank(p.save, 'bounty') ? 3 : 0), cr = b.total * ENEMY[kind].lvl * 3;
  p.save.bpts += pts; p.save.credits += cr; p.save.bounty = null; p.save.stats.bounties = (p.save.stats.bounties || 0) + 1;
  game.msg(p, `Bounty complete! +${pts} bounty points${bonus > 1 ? ` (×5 for a ${p.save.bstreak}-bounty streak)` : ''} and ${cr.toLocaleString()} credits. Visit Kol for another.`, 'y');
}

// ---------- hydroponics ----------
export function hydroOp(game: Game, p: Player, op: string, plot: number, slot?: number) {
  const L = p.lvl('hydro'), plots = p.save.plots;
  if (plot >= plotCount(L)) return game.msg(p, `That planter unlocks at Hydroponics ${plot === 4 ? 30 : 60}.`);
  if (op === 'plant') {
    if (plots[plot]) return game.msg(p, 'Something is already growing there.');
    if (!int(slot, 0, INV_SIZE - 1)) return;
    const id = p.save.inv[slot!]; const c = id ? CROPS.find(x => x.seed === unnote(id)) : null; if (!id || !c) return;
    if (L < c.lvl) return game.msg(p, `You need Hydroponics level ${c.lvl} to plant that.`, 'w');
    game.removeItem(p, id, 1); plots[plot] = { seed: c.seed, at: Date.now() }; p.dirty = true;
    game.gainXp(p, 'hydro', c.xpPlant); questEvent(game, p, { k: 'plant' });
    game.msg(p, `You plant the ${c.name.toLowerCase()} seed. It will be ready in ${c.mins >= 60 ? `${c.mins / 60} hour${c.mins > 60 ? 's' : ''}` : `${c.mins} minutes`}.`);
  } else if (op === 'harvest') {
    const pl = plots[plot]; if (!pl) return;
    const c = CROPS.find(x => x.seed === pl.seed)!;
    if (Date.now() < pl.at + c.mins * 60000) return game.msg(p, 'It is not ready yet.');
    const n = c.yield[0] + Math.floor(Math.random() * (c.yield[1] - c.yield[0] + 1)) + Math.floor(Math.max(0, L - c.lvl) / 15) + (hasTank(p.save, 'hydro') ? 1 : 0);
    plots[plot] = null; giveStack(game, p, c.crop, n); game.gainXp(p, 'hydro', c.xpEach * n);
    p.save.stats.harvests = (p.save.stats.harvests || 0) + n;
    game.msg(p, `You harvest ${n} × ${ITEMS[c.crop].name.toLowerCase()}.`, 'g');
    if (c.crop === 'starbloom' && Math.random() < 1 / 15 * (1 + p.stats().luck / 100)) { game.giveOrBank(p, 'seed_moonpetal'); game.msg(p, 'A moonpetal seed was hiding in the starbloom!', 'r'); }
  }
  game.send(p, { t: 'ui', kind: 'hydro' });
}

// ---------- the Hall of Tanks ----------
export function buyTank(game: Game, p: Player, id: string) {
  const t = TANKS.find(x => x.id === id); if (!t) return;
  if (!t.check(p.save)) return game.msg(p, `You haven't earned the ${t.name} yet: ${t.what}`, 'w');
  if (p.save.credits < t.price) return game.msg(p, `The ${t.name} costs ${t.price.toLocaleString()} credits.`, 'w');
  if (game.free(p) < 0) return game.cargoFull(p);
  p.save.credits -= t.price; game.addItem(p, t.id); p.dirty = true;
  game.msg(p, `The archivist hands you your ${t.name}. Wear it with pride.`, 'r');
  if (t.price >= 250000) game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} has claimed the ${t.name}!`, c: 'r' });
}
