// Random events: rare, and only for one pilot (space bunny, meteor, rift mini-game, treasure drone).
// Split out of game.ts: each function takes the Game it runs in.
import { ENEMY, ITEMS, combatLevel } from '../../shared/data.ts';
import { DIRS, cheb } from '../../shared/world.ts';
import { type Step } from '../../shared/quests.ts';
import { type Game, type Player, ids, EVENT_CHANCE, the } from '../game.ts';
import { gemFor } from './forge.ts';
import { rollPet } from './progress.ts';
// ---------- random events: rare, and only for you ----------
export function eventTick(game: Game, p: Player) {
  if (game.arena || p.trade || p.mini !== null) return;
  if (!p.ev) {
    if (game.tk % 50 !== p.id % 50 || game.tk - p.active > 200) return;
    if (Math.random() < EVENT_CHANCE * (1 + p.stats().luck / 100)) startEvent(game, p);
    return;
  }
  const ev = p.ev;
  if (game.tk > ev.until) { game.msg(p, ev.kind === 'bunny' ? 'The space bunny hops off into the dark. Maybe next time.' : ev.kind === 'rift' ? 'The rift folds shut.' : 'The meteor cools and crumbles to dust.'); p.ev = null; p.evAct = false; return; }
  // the bunny keeps its distance: it hops away when you get close, but never far from where it appeared
  if (ev.kind === 'bunny' && game.tk % 2 === 0 && cheb(p.x, p.y, ev.x, ev.y) <= 3) {
    const opts = DIRS.map(([dx, dy]) => [ev.x + dx * 2, ev.y + dy * 2] as [number, number]).filter(([x, y]) => game.world.passable(x, y) && cheb(x, y, ev.home[0], ev.home[1]) <= 7 && cheb(x, y, p.x, p.y) >= cheb(ev.x, ev.y, p.x, p.y));
    if (opts.length && Math.random() < .55) [ev.x, ev.y] = opts[Math.floor(Math.random() * opts.length)];
  }
  if (!p.evAct) return;
  const d = cheb(p.x, p.y, ev.x, ev.y);
  if (d > 1) { if (!p.path.length || game.tk % 2 === 0) game.pathAdj(p, ev.x, ev.y); return; }
  p.path = [];
  if (ev.kind === 'bunny') {
    p.ev = null; p.evAct = false;
    const gem = gemFor(game, combatLevel(p.save.xp), 1); game.giveOrBank(p, gem); game.giveOrBank(p, 'space_carrot', 2);
    const cr = 500 + combatLevel(p.save.xp) * 30; p.save.credits += cr; p.dirty = true;
    p.save.stats.bunnies = (p.save.stats.bunnies || 0) + 1; rollPet(game, p, 'pet_bunny', 8);
    game.msg(p, `You catch the space bunny! It wriggles free, but leaves you a ${ITEMS[gem].name.toLowerCase()}, two space carrots and ${cr} credits.`, 'r');
    game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} caught a space bunny!`, c: 'r' });
  } else if (ev.kind === 'rift') {
    p.ev = null; p.evAct = false; p.mini = game.tk;
    game.send(p, { t: 'minigame', dur: 15 });
    game.msg(p, 'You step into the rift. Stars are falling: catch as many as you can!', 'y');
  } else if (ev.kind === 'meteor') {
    if (game.tk % 2) return; // one chunk every two ticks
    if (game.free(p) < 0) { p.evAct = false; return game.cargoFull(p); }
    p.anim = 'mining'; p.animAt = -1; p.face = Math.sign(ev.x - p.x) || p.face;
    if (Math.random() < .7) {
      game.addItem(p, 'meteorite'); ev.n--; game.gainXp(p, 'mining', 40 + p.lvl('mining') * 6);
      game.msg(p, `You chip off a meteorite chunk. (${ev.n} left)`);
      if (Math.random() < .2 * (1 + p.stats().luck / 100)) { const g = gemFor(game, p.lvl('mining')); game.giveOrBank(p, g); game.msg(p, `A ${ITEMS[g].name.toLowerCase()} was buried in the rock!`, 'r'); }
      rollPet(game, p, 'pet_pebble', 150);
      if (ev.n <= 0) { p.save.stats.meteors = (p.save.stats.meteors || 0) + 1; p.ev = null; p.evAct = false; p.anim = null; game.msg(p, 'You have mined the meteor down to nothing.', 'y'); }
    }
  }
}

export function startEvent(game: Game, p: Player, force?: 'bunny' | 'meteor' | 'rift' | 'drone') {
  const spot = () => { for (let k = 0; k < 40; k++) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3, x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r); if (game.world.passable(x, y) && !game.occupied(x, y)) return [x, y] as [number, number]; } return null; };
  const at = spot(); if (!at) return;
  const r = Math.random(), cb = combatLevel(p.save.xp);
  const kind = force ?? (r < .45 ? 'meteor' : r < .65 ? 'bunny' : r < .82 ? 'drone' : 'rift')  /* meteors are the most common event, since they are the only source of meteorite */;
  if (kind === 'drone') {
    // a golden drone only you can see: it flees, and it is stuffed with loot
    const hp = ENEMY.goldbot.hp;
    game.enemies.push({ owner: p.id, until: game.tk + 100, id: ids.enemy++, kind: 'goldbot', x: at[0], y: at[1], hx: at[0], hy: at[1], hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), teleAt: 0, pat: 0 });
    game.msg(p, 'A golden treasure drone zips past! Bring it down before it escapes. (Only you can see it.)', 'r');
    return;
  }
  p.ev = { kind, x: at[0], y: at[1], n: kind === 'meteor' ? 5 : 0, until: game.tk + (kind === 'meteor' ? 300 : 100), home: at };
  if (kind === 'meteor') { game.send(p, { t: 'meteor', x: at[0], y: at[1] }); game.msg(p, 'A meteor screams overhead and slams into the ground nearby! Mine it for meteorite before it cools. (Only you can see it.)', 'r'); }
  if (kind === 'bunny') game.msg(p, 'A space bunny hops out from behind a rock! Catch it before it gets away. (Only you can see it.)', 'r');
  if (kind === 'rift') game.msg(p, 'The air tears open: a shimmering rift appears beside you. Step in? (Only you can see it.)', 'r');
}

export function miniDone(game: Game, p: Player, raw: number) {
  const el = game.tk - p.mini!; p.mini = null;
  if (el < 20 || el > 150) return game.msg(p, 'The rift collapses.');
  const score = Math.max(0, Math.min(40, Math.floor(raw))), cb = combatLevel(p.save.xp);
  p.save.stats.riftBest = Math.max(p.save.stats.riftBest || 0, score);
  const tier = score >= 25 ? 3 : score >= 15 ? 2 : score >= 8 ? 1 : 0, cr = 200 + score * 40 + cb * 10;
  p.save.credits += cr; p.dirty = true;
  let text = `You caught ${score} stars and tumble back out of the rift with ${cr} credits`;
  if (tier) { const g = gemFor(game, [0, 20, 50, 95][tier]); game.giveOrBank(p, g); text += ` and a ${ITEMS[g].name.toLowerCase()}`; }
  if (score >= 30) { game.giveOrBank(p, 'meteorite', 2); text += ', plus two meteorite chunks'; }
  game.msg(p, text + '!', 'y');
  if (score >= 25) game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} caught ${score} stars in a cosmic rift!`, c: 'r' });
}
