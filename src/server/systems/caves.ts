// Archaeology and the Deep Places: digging, unsealing caves, getting through them, and what waits at the end.
import { ITEMS, type ItemId } from '../../shared/data.ts';
import { CAVES, newCave, siteXp, slipChance, type CaveId } from '../../shared/caves.ts';
import { cheb, type WorldObj } from '../../shared/world.ts';
import { weekKey } from '../../shared/quests.ts';
import { type Game, type Player } from '../game.ts';
import { gemFor } from './forge.ts';
import { giveStack } from './economy.ts';
import { questEvent } from './questing.ts';

/** What has happened in this run of a cave: shared by the group, but every pilot opens the cache for themselves. */
export class CaveRun { looted = new Set<number>(); bonus = new Set<number>(); crossed = new Set<string>(); slips = new Set<number>(); }

export const hasBrush = (p: Player) => p.save.inv.some(i => i === 'field_brush' || i === 'n:field_brush') || (p.save.bank.field_brush ?? 0) > 0;
const NO_BRUSH = 'You need a field brush to dig. Make one at the fabricator (1 ferrite ingot and 1 silkweed), and keep it in your cargo or locker.';
/** The first find at each dig site is a discovery, worth many ordinary digs. */
export function siteFound(game: Game, p: Player, o: WorldObj, lvl: number) {
  const key = `${game.mapId}:${o.x}:${o.y}`; if (p.save.digs.includes(key)) return;
  p.save.digs.push(key); p.dirty = true; game.gainXp(p, 'arch', siteXp(lvl));
  game.msg(p, `New dig site! ${siteXp(lvl)} Archaeology xp for the discovery. (${p.save.digs.length} found)`, 'y');
}
export function canDig(game: Game, p: Player) { if (hasBrush(p)) return true; game.msg(p, NO_BRUSH, 'w'); return false; }

/** Standing at a cave's entrance: dig at the seal, or go in if it is open to you or to someone in your group beside you. Returns true while digging goes on. */
export function entrance(game: Game, p: Player, o: WorldObj, started: boolean): boolean {
  const id = o.cave!, C = CAVES[id], sv = p.save.caves[id], need = `${C.name} needs Archaeology ${C.arch} to unseal and Agility ${C.agil} to get through.`;
  const opener = sv?.open ? p : game.hub.groupMates(p).find(q => q.game === game && q.save.caves[id]?.open && cheb(q.x, q.y, o.x, o.y) <= 8);
  if (opener) { enter(game, p, o, opener); return false; }
  if (p.lvl('arch') < C.arch) { game.msg(p, `${need} Your Archaeology is ${p.lvl('arch')}.`, 'w'); return false; }
  if (!canDig(game, p)) return false;
  if (!started) game.msg(p, `You start clearing the stone from ${C.name}. ${need}`);
  p.anim = 'arch'; p.animAt = o.id;
  if (Math.random() >= Math.min(.9, .4 + (p.lvl('arch') - C.arch) * .025)) return true;
  const s = p.save.caves[id] ??= newCave(); s.dig++; p.dirty = true;
  game.gainXp(p, 'arch', 12 + C.arch * 2);
  if (s.dig < C.digs) { game.msg(p, `You pull a stone free. (${s.dig}/${C.digs})`); return true; }
  s.open = true; p.anim = null; game.gainXp(p, 'arch', C.xp.unseal);
  game.msg(p, `Cold air rushes out. You have unsealed ${C.name}! Your group can use the way you opened.`, 'y');
  questEvent(game, p, { k: 'unseal', cave: id });
  return false;
}

/** Everyone makes the squeeze for themselves: Archaeology is shared, Agility is personal. */
const fits = (p: Player, id: CaveId) => p.save.agility && p.lvl('agility') >= CAVES[id].agil;
function enter(game: Game, p: Player, o: WorldObj, opener: Player) {
  const id = o.cave!, C = CAVES[id];
  if (!p.save.agility) return game.msg(p, 'You cannot see how anyone could fit through that. Perhaps the Veyl could teach you to move.', 'w');
  if (!fits(p, id)) return game.msg(p, `You get one arm in and no further. You need Agility ${C.agil} to squeeze into ${C.name} (yours is ${p.lvl('agility')}).`, 'w');
  const mates = () => game.hub.groupMates(p).filter(q => q.game === game && !q.trade && cheb(q.x, q.y, o.x, o.y) <= 8);
  const come = mates().filter(q => fits(q, id)), stay = mates().filter(q => !fits(q, id));
  game.ask(p, `Squeeze into ${C.name}?`, `${C.blurb} Slipping costs a little health and nothing else.${opener !== p ? ` ${opener.name} opened the way.` : ''}${come.length ? ` Coming with you: ${come.map(q => q.name).join(', ')}.` : ''}${stay.length ? ` Not agile enough yet: ${stay.map(q => q.name).join(', ')}.` : ''}`,
    'Squeeze in', 'Not yet', () => {
      if (p.game !== game || cheb(p.x, p.y, o.x, o.y) > 3) return;
      const crew = [p, ...mates().filter(q => fits(q, id))];
      for (const q of mates()) if (!crew.includes(q)) game.msg(q, `You need Agility ${C.agil} to follow the others into ${C.name}.`, 'w');
      game.hub.startCave(crew, id, game, game.world.spotNear(o));
    });
}

/** Landing after a cave obstacle. A slip leaves you where you started. */
export function caveLand(game: Game, p: Player, o: WorldObj, rev: boolean) {
  const C = CAVES[o.cave!], run = game.cave!, risk = o.risk ?? 0;
  if (Math.random() < slipChance(p.lvl('agility'), C.agil, risk)) {
    const dmg = Math.min(p.save.hp - 1, 1 + Math.round(C.agil / 8) + (risk ? 2 : 0));
    if (dmg > 0) { p.save.hp -= dmg; game.splats.push({ on: 'p', id: p.id, d: dmg }); }
    run.slips.add(p.id); p.dirty = true;
    return game.msg(p, `You slip, and scramble back to where you started.${dmg > 0 ? ` (-${dmg} health)` : ''} Try again.`, 'w');
  }
  [p.x, p.y] = rev ? o.from! : o.to!;
  // xp for the first crossing only, so going back and forth is never the best training
  const key = `${p.id}:${o.id}`; if (run.crossed.has(key)) return;
  run.crossed.add(key); game.gainXp(p, 'agility', Math.round((25 + C.agil * 4) * (risk ? 2 : 1)));
}

export function readTablet(game: Game, p: Player, o: WorldObj) {
  const id = o.cave!, C = CAVES[id];
  if (!p.save.tablets.includes(id)) {
    p.save.tablets.push(id); p.dirty = true; game.gainXp(p, 'arch', C.xp.tablet);
    game.msg(p, `Lore tablet found: ${C.tablet.title}. It is in your journal now (Log, then Journal).`, 'y');
  }
  game.send(p, { t: 'tablet', cave: id });
}

export function openVault(game: Game, p: Player, o: WorldObj) {
  const id = o.cave!, C = CAVES[id], run = game.cave!;
  if (run.looted.has(p.id)) return game.msg(p, 'You already emptied this cache. The way out is close by.');
  if (!p.save.tablets.includes(id)) return game.msg(p, 'The lid is locked by a pattern of glyphs. The tablet nearby uses the same ones: read it first.', 'w');
  run.looted.add(p.id);
  const s = p.save.caves[id] ??= newCave(), first = !s.clears, fresh = s.week !== weekKey(), flawless = !run.slips.has(p.id);
  s.clears++; s.week = weekKey(); if (flawless) s.flawless = true; p.dirty = true;
  const n = (first ? 6 : 2) + Math.floor(Math.random() * 3), got: string[] = [`${n} relic fragments`]; giveStack(game, p, 'fragment', n);
  if (first) {
    game.gainXp(p, 'arch', C.xp.clear); game.gainXp(p, 'agility', C.xp.agil);
    game.giveOrBank(p, C.relic); game.send(p, { t: 'rare', item: C.relic }); got.push(ITEMS[C.relic].name);
    game.hub.broadcastAll({ t: 'msg', text: `${p.name} has cleared ${C.name}!`, c: 'y' });
  } else game.gainXp(p, 'arch', Math.round(C.xp.clear * .05));
  if (first || fresh) { const cr = first ? C.credits : Math.round(C.credits / 2); p.save.credits += cr; got.push(`${cr.toLocaleString()} credits`); }
  // the rare table, on every clear
  if (Math.random() < (1 + p.stats().luck / 100) / 20) { const g: ItemId = gemFor(game, C.arch * 2); game.giveOrBank(p, g); got.push(ITEMS[g].name.toLowerCase()); }
  game.msg(p, `The cache opens: ${got.join(', ')}.${flawless ? ' Not one slip on the way!' : ''}${!first && !fresh ? ' (The full reward comes back each week.)' : ''}`, 'y');
  questEvent(game, p, { k: 'cave', cave: id });
}
export function openBonus(game: Game, p: Player, o: WorldObj) {
  const run = game.cave!, C = CAVES[o.cave!];
  if (run.bonus.has(p.id)) return game.msg(p, 'Empty. You already have what was in here.');
  run.bonus.add(p.id); const n = 2 + Math.floor(Math.random() * 2), cr = 20 + C.arch * 5; giveStack(game, p, 'fragment', n); p.save.credits += cr; p.dirty = true;
  game.msg(p, `Worth the jump: ${n} relic fragments and ${cr} credits.`, 'g');
}
