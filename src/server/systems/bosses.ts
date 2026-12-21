// Boss lairs, red-tile telegraphs, world bosses and the Derelict dungeon.
// Split out of game.ts: each function takes the Game it runs in.
import { WORLD_BOSS, ENEMY, ITEMS, type EnemyKind, type ItemId } from '../../shared/data.ts';
import { DUNGEONS, H, TICK_MS, W, cheb, type WorldObj } from '../../shared/world.ts';
import { GLYPH_WORLD } from '../../shared/glyphs.ts';
import { type Game, type Player, type Enemy, ids, GEM_DROP, the } from '../game.ts';
import { giveStack } from './economy.ts';
import { rollPet } from './progress.ts';
/** Boss lairs: confirm, then the leader takes the group into the arena. */
export function lair(game: Game, p: Player, o: WorldObj) {
  // while Echo of the Hollow is open, the Queen's lair holds her echo instead
  const echo = o.boss === 'queen' && [...game.active(p)].some(([, , s]) => s.k === 'boss' && s.enemy === 'queen_echo');
  const boss = echo ? 'queen_echo' : o.boss!, E = ENEMY[boss];
  if (boss === 'sovereign' && !GLYPH_WORLD.zenith.every(g => p.save.glyphs.includes(g))) return game.msg(p, 'A seal of eight glyphs bars the throne room. Seer Oma says you must learn every glyph of Zenith first.', 'w');
  if (!game.hub.isLeader(p)) return game.msg(p, 'Only your group leader can start a boss fight.', 'w');
  const mates = game.hub.groupMates(p).filter(q => q.game === game);
  game.ask(p, `Enter the lair of ${E.name}?`, `${E.name} (level ${E.lvl}) waits inside. The fight happens in its own arena, away from everyone else.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ' Bring a group if you can.'} Watch for red tiles on the ground: that is where its big attacks will land.`,
    'Enter', 'Not yet', () => game.hub.startArena(p, boss, game, game.world.spotNear(o)));
}

/** A boss winds up: mark the tiles it will hit, in red, a moment before it lands. */
export function castTele(game: Game, e: Enemy) {
  const T = ENEMY[e.kind].tele!, pat = T.pats[e.pat++ % T.pats.length], tiles = new Set<number>();
  const add = (x: number, y: number) => { if (game.world.walkable(x, y)) tiles.add(y * W + x); };
  const R = 14;
  for (let y = e.y - R; y <= e.y + R; y++) for (let x = e.x - R; x <= e.x + R; x++) {
    const db = Math.hypot(x - e.x, y - e.y);
    if (pat === 'nova' && db <= T.r + 1) add(x, y);
    if (pat === 'ring' && db >= 3 && db <= R) add(x, y);
    if (pat === 'cross' && (Math.abs(x - e.x) <= 1 || Math.abs(y - e.y) <= 1)) add(x, y);
  }
  if (pat === 'circle') {
    // small circles land on everyone; big ones mark one pilot at a time, so there is always somewhere to run
    const near = [...game.players.values()].filter(p => cheb(p.x, p.y, e.x, e.y) <= R);
    const marked = T.r <= 4 ? near : near.length ? [near[Math.floor(Math.random() * near.length)]] : [];
    for (const p of marked) {
      if (T.r > 4) game.msg(p, 'You are marked! Run!', 'w');
      for (let y = p.y - T.r; y <= p.y + T.r; y++) for (let x = p.x - T.r; x <= p.x + T.r; x++) if (Math.hypot(x - p.x, y - p.y) <= T.r + .3) add(x, y);
    }
  }
  if (!tiles.size) return;
  // Scouts see it coming: a tick sooner (two for a Pathfinder) when one is close by
  const early = Math.max(0, ...[...game.players.values()].filter(q => cheb(q.x, q.y, e.x, e.y) <= 20).map(q => q.save.job === 'pathfinder' ? 2 : q.save.job === 'scout' ? 1 : 0));
  game.teles.push({ id: game.nextTele++, tiles, from: game.tk, at: game.tk + T.warn + early + game.soft.warn, dmg: T.dmg });
  game.broadcast({ t: 'msg', text: T.msg, c: 'w' });
}

export function teleTick(game: Game) {
  for (const t of game.teles) if (game.tk >= t.at) {
    for (const p of [...game.players.values()]) if (t.tiles.has(p.y * W + p.x)) {
      const boss = game.enemies.find(e => !e.dead && ENEMY[e.kind].tele); if (!boss) continue;
      game.damage(p, boss, t.dmg[0] + Math.floor(Math.random() * (t.dmg[1] - t.dmg[0] + 1)), true);
    }
  }
  game.teles = game.teles.filter(t => game.tk < t.at);
}

export function landWorldBoss(game: Game, kind: EnemyKind, mins: number) {
  if (!game.bossSpots) {
    // open ground, away from camps, objects and enemy spawns
    game.bossSpots = [];
    for (let y = 8; y < H - 8; y += 3) for (let x = 8; x < W - 8; x += 3) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) if (!game.world.walkable(x + dx, y + dy)) ok = false;
      if (!ok || game.world.objs.some(o => cheb(o.x, o.y, x, y) <= 5) || game.world.objs.some(o => (o.type === 'locker' || o.type === 'pad') && cheb(o.x, o.y, x, y) < 22)) continue;
      game.bossSpots.push([x, y]);
    }
  }
  if (!game.bossSpots.length) return null;
  const [x, y] = game.bossSpots[Math.floor(Math.random() * game.bossSpots.length)];
  const e: Enemy = { until: game.tk + Math.round(mins * 60000 / TICK_MS), id: ids.enemy++, kind, x, y, hx: x, hy: y, hp: ENEMY[kind].hp, cd: 0, dead: false, resp: 0, target: null, face: 1, swing: false, dmg: new Map(), teleAt: 0, pat: 0 };
  game.enemies.push(e); return e;
}

/** Everyone who helped gets their own loot, by how much they did. */
export function worldBossLoot(game: Game, e: Enemy, crew: Set<Player>) {
  const wb = WORLD_BOSS[game.home] ?? WORLD_BOSS.zenith!, E = ENEMY[e.kind];
  for (const p of crew) {
    const d = e.dmg.get(p.id) ?? 0; if (d < E.hp * .005) { if (crew.size) game.msg(p, 'You did not do enough damage to earn a share of the loot.'); continue; }
    const share = Math.min(1, Math.max(.3, d / E.hp * 4)), luck = 1 + p.stats().luck / 100;
    const cr = Math.round(wb.credits * share); p.save.credits += cr;
    const types = GEM_DROP, gem = `gem_${types[Math.floor(Math.random() * types.length)]}_${Math.min(5, wb.gem + (Math.random() < .3 ? 1 : 0))}`; game.giveOrBank(p, gem);
    const n = wb.mats[0] + Math.floor(Math.random() * (wb.mats[1] - wb.mats[0] + 1)); giveStack(game, p, wb.mat, n);
    p.dirty = true;
    game.msg(p, `Your share of the loot: ${cr.toLocaleString()} credits, a ${ITEMS[gem].name.toLowerCase()} and ${n} × ${ITEMS[wb.mat].name.toLowerCase()}.`, 'y');
    const cuff = ({ behemoth: 'titan_cuff', leviathan: 'tide_band', starwyrm: 'wyrm_bangle' } as Record<string, ItemId>)[e.kind];
    if (cuff && Math.random() < share / 30 * luck) { game.giveOrBank(p, cuff); game.send(p, { t: 'rare', item: cuff }); game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} received a ${ITEMS[cuff].name} from ${E.name}!`, c: 'r' }); }
    if (Math.random() < share / 20 * luck) {
      game.giveOrBank(p, wb.unique); game.send(p, { t: 'rare', item: wb.unique });
      game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} received ${ITEMS[wb.unique].name} from ${E.name}!`, c: 'r' });
    }
  }
}

export function dungeonTick(game: Game) {
  if (!game.dtier || !game.players.size) return;
  if (!game.dscaled) {
    // tougher for bigger groups: +30% health per extra pilot
    game.dscaled = true; const mult = .7 + .3 * game.players.size;
    for (const e of game.enemies) { e.mhp = Math.round(ENEMY[e.kind].hp * mult); e.hp = e.mhp; }
    game.broadcast({ t: 'msg', text: `${DUNGEONS[game.dtier].name}: clear each room to open the next door. The Overseer waits at the end.`, c: 'y' });
  }
  if (game.droom > 5) return;
  const inRoom = game.enemies.filter(e => game.world.spawns.find(s => s.id === e.id)?.room === game.droom);
  if (inRoom.length && inRoom.every(e => e.dead) && game.droom <= 4) {
    const door = game.world.doors[game.droom] ?? [];
    for (const i of door) { game.world.block[i] = 0; game.world.decor[i] = 0; }
    game.openDoors.push(...door); game.broadcast({ t: 'doors', open: game.openDoors });
    game.broadcast({ t: 'msg', text: game.droom === 4 ? 'The last door grinds open. The Overseer\'s core chamber lies ahead!' : `Room ${game.droom} clear. A door slides open.`, c: 'g' });
    game.droom++;
  }
}

export function dungeonLoot(game: Game, crew: Set<Player>) {
  const t = game.dtier!, tierN = t === 'normal' ? 1 : t === 'hard' ? 2 : 3;
  const unique = t === 'normal' ? 'overseer_core' : t === 'hard' ? 'overseer_visor' : 'omega_core';
  const mat = t === 'normal' ? 'titan_ingot' : t === 'hard' ? 'viridium_ingot' : 'aetherium_ingot';
  for (const p of crew) {
    const cr = [4000, 12000, 30000][tierN - 1] + Math.floor(Math.random() * 2000 * tierN); p.save.credits += cr;
    const types = GEM_DROP, gem = `gem_${types[Math.floor(Math.random() * types.length)]}_${Math.min(5, tierN + 1 + (Math.random() < .25 ? 1 : 0))}`; game.giveOrBank(p, gem);
    const n = 6 + Math.floor(Math.random() * 8); giveStack(game, p, mat, n);
    p.save.stats[`dungeon_${t}`] = (p.save.stats[`dungeon_${t}`] || 0) + 1; p.dirty = true;
    game.msg(p, `Derelict cleared! Your loot: ${cr.toLocaleString()} credits, a ${ITEMS[gem].name.toLowerCase()} and ${n} × ${ITEMS[mat].name.toLowerCase()}.`, 'y');
    if (Math.random() < (1 + p.stats().luck / 100) / 10) { game.giveOrBank(p, unique); game.send(p, { t: 'rare', item: unique }); game.hub.broadcastAll({ t: 'msg', text: `★ ${p.name} pulled ${ITEMS[unique].name} from the Derelict!`, c: 'r' }); }
    rollPet(game, p, 'pet_overseer', 60);
  }
}

/** Derelict hatches: confirm, then the leader takes the group in. */
export function derelict(game: Game, p: Player, o: WorldObj) {
  const t = o.tier ?? 'normal', D = DUNGEONS[t];
  if (!game.hub.isLeader(p)) return game.msg(p, 'Only your group leader can open the hatch.', 'w');
  const mates = game.hub.groupMates(p).filter(q => q.game === game);
  game.ask(p, `Enter ${D.name}?`, `A dead ship full of its old security machines, and the ${ENEMY[D.boss].name} at the end (recommended ${D.rec}, best with a group of 3 to 5). Clear each of the four rooms to open the next door. Everyone who makes it to the end gets their own loot.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ' Going in alone is very hard.'}`,
    'Enter', 'Not yet', () => game.hub.startArena(p, D.boss, game, game.world.spotNear(o)));
}
