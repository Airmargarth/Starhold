// The forge at the fabricator: upgrades, sockets, gems and merging.
// Split out of game.ts: each function takes the Game it runs in.
import { GEMS, ITEMS, MAX_SOCKETS, MAX_UPGRADE, gemOf, mergeCost, parseItem, socketCost, upgradeCost, variantId, type ItemId } from '../../shared/data.ts';
import { questEvent } from './questing.ts';
import { type Game, type Player, GEM_DROP, the } from '../game.ts';
// ---------- the forge: upgrades, sockets and gems (at the fabricator) ----------
export function forge(game: Game, p: Player, op: string, slot: number, gemSlot?: number, idx?: number) {
  const id = p.save.inv[slot]; if (!id) return;
  const pay = (credits: number, need: Record<ItemId, number>) => {
    if (p.save.credits < credits) { game.msg(p, `That costs ${credits.toLocaleString()} credits.`, 'w'); return false; }
    if (!game.hasAll(p, need)) { game.msg(p, `You need ${Object.entries(need).map(([i, n]) => `${n} ${ITEMS[i].name.toLowerCase()}`).join(' and ')}.`, 'w'); return false; }
    p.save.credits -= credits; for (const [i, n] of Object.entries(need)) game.removeItem(p, i, n); return true;
  };
  const done = (text: string) => { p.dirty = true; game.send(p, { t: 'forged', text }); game.msg(p, text, 'g'); };
  if (op === 'merge') {
    const g = gemOf(id); if (!g) return; if (g.tier >= 5) return game.msg(p, 'Radiant gems are as good as gems get.');
    if (game.count(p, id) < 3) return game.msg(p, 'You need three of the same gem to merge.', 'w');
    if (p.save.credits < mergeCost(g.tier)) return game.msg(p, `Merging costs ${mergeCost(g.tier)} credits.`, 'w');
    p.save.credits -= mergeCost(g.tier); game.removeItem(p, id, 3); const out = `gem_${g.type}_${g.tier + 1}`; game.addItem(p, out); if (g.tier + 1 === 5) p.save.stats.radiant = (p.save.stats.radiant || 0) + 1;
    return done(`Three gems fuse into a ${ITEMS[out].name.toLowerCase()}!`);
  }
  const v = parseItem(id); if (!v) return game.msg(p, 'Only weapons can go in the forge.', 'w');
  if (op === 'upgrade') {
    if (v.upg >= MAX_UPGRADE) return game.msg(p, `That weapon is already +${MAX_UPGRADE}.`);
    const c = upgradeCost(id); if (!pay(c.credits, c.need)) return;
    const out = variantId(v.base, v.upg + 1, v.gems); p.save.inv[slot] = out; p.save.stats.bestUpg = Math.max(p.save.stats.bestUpg || 0, v.upg + 1); game.gainXp(p, 'fab', 60 * (v.upg + 1));
    questEvent(game, p, { k: 'forge', op: 'upgrade' });
    return done(`The forge hums. Your weapon is now ${ITEMS[out].name}.`);
  }
  if (op === 'socket') {
    if (v.gems.length >= MAX_SOCKETS) return game.msg(p, `A weapon can hold at most ${MAX_SOCKETS} sockets.`);
    const c = socketCost(id); if (!pay(c.credits, c.need)) return;
    p.save.inv[slot] = variantId(v.base, v.upg, [...v.gems, null]); game.gainXp(p, 'fab', 200);
    questEvent(game, p, { k: 'forge', op: 'drill' });
    return done(`You drill a socket into the ${ITEMS[v.base].name.toLowerCase()}. (${v.gems.length + 1}/${MAX_SOCKETS})`);
  }
  if (op === 'insert') {
    const gid = gemSlot !== undefined ? p.save.inv[gemSlot] : null, g = gid ? gemOf(gid) : null; if (!gid || !g || gemSlot === undefined) return;
    const k = v.gems.indexOf(null); if (k < 0) return game.msg(p, 'No empty socket. Drill another, or take a gem out.', 'w');
    const gems = v.gems.slice(); gems[k] = gid; p.save.inv[gemSlot] = null; p.save.inv[slot] = variantId(v.base, v.upg, gems);
    questEvent(game, p, { k: 'forge', op: 'set' });
    return done(`You set the ${ITEMS[gid].name.toLowerCase()} into your weapon: +${g.val}% ${GEMS[g.type].stat}.`);
  }
  if (op === 'remove') {
    if (!Number.isInteger(idx) || !v.gems[idx!]) return;
    if (game.free(p) < 0) return game.msg(p, 'You need a free cargo slot for the gem.', 'w');
    if (!pay(300, {})) return;
    const gems = v.gems.slice(), gid = gems[idx!]!; gems[idx!] = null; p.save.inv[slot] = variantId(v.base, v.upg, gems); game.addItem(p, gid, 1, false);
    return done(`You pry the ${ITEMS[gid].name.toLowerCase()} out of its socket.`);
  }
}

/** A gem, scaled to how tough the thing was. */
export function gemFor(game: Game, lvl: number, bonus = 0): ItemId {
  const types = GEM_DROP, t = types[Math.floor(Math.random() * types.length)];
  const tier = Math.max(1, Math.min(5, (lvl < 30 ? 1 : lvl < 60 ? 1 + Math.round(Math.random()) : lvl < 90 ? 2 : 2 + Math.round(Math.random())) + bonus));
  return `gem_${t}_${tier}`;
}
