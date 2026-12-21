// Spacegates and dialling, transit pads, agility courses, glyph shrines and space debris.
// Split out of game.ts: each function takes the Game it runs in.
import { ENEMY, ITEMS, moveSpeed, type EnemyKind, type ItemId, type SkillId } from '../../shared/data.ts';
import { COURSES, DIRS, PAD_NAMES, SHRINE_LVL, W, WORLDS, WORLD_ORDER, cheb, type PadId, type WorldId, type WorldObj } from '../../shared/world.ts';
import { ADDRESS, GLYPH_NAMES, GLYPH_WORLD, sameAddress } from '../../shared/glyphs.ts';
import { type Game, type Player, the, PAD_FARE, DIAL_TICKS } from '../game.ts';
import { caveLand } from './caves.ts';
import { gemFor } from './forge.ts';
import { rollPet } from './progress.ts';
import { autoSteps, jobEvent, questEvent } from './questing.ts';
// ---------- spacegates ----------
/** Is this gate standing on its pedestal for this pilot? Arrival gates always are; the two buried ones are raised by the story. */
export function gateRaised(game: Game, p: Player, o: WorldObj) {
  if (o.type === 'supergate') return p.save.raised.includes('vesper');
  return game.mapId !== 'kessra' || p.save.raised.includes('kessra');
}

export function useGate(game: Game, p: Player, o: WorldObj) {
  if (gateRaised(game, p, o)) { p.uiGate = o; return game.setUi(p, 'gate', o.type); }
  const boss: EnemyKind = o.type === 'supergate' ? 'colossus' : 'guardian';
  const ready = [...game.active(p)].some(([, , s]) => s.k === 'boss' && s.enemy === boss);
  if (!ready) return game.msg(p, o.type === 'supergate' ? 'The Super Spacegate lies buried in rubble on its pedestal. Lyss and Elder Sareth will know when it can be raised.' : 'The ring lies half-buried in rubble on its pedestal. Ilun and Commander Vale will know when it can be raised.');
  if (!game.hub.isLeader(p)) return game.msg(p, 'Only your group leader can start a boss fight.', 'w');
  const mates = game.hub.groupMates(p).filter(q => q.game === game);
  game.ask(p, o.type === 'supergate' ? 'Raise the Super Spacegate?' : 'Lift the ring?',
    `Lifting the ${o.type === 'supergate' ? 'Super Spacegate' : 'ring'} out of the rubble will wake ${ENEMY[boss].name} and start a boss fight in its own arena.${mates.length ? ` Your group (${mates.map(q => q.name).join(', ')}) will come with you.` : ''} Bring food.`,
    'Lift it', 'Not yet', () => game.hub.startArena(p, boss, game, game.world.spotNear(o)));
}

export function dial(game: Game, p: Player, glyphs: number[]) {
  const gate = p.uiGate; if (!gate || cheb(p.x, p.y, gate.x, gate.y) > 3 || p.dial) return;
  if (!glyphs.every(g => p.save.glyphs.includes(g))) return game.msg(p, "You don't know all of those glyphs yet.", 'w');
  const to = WORLD_ORDER.find(w => w !== game.mapId && sameAddress(ADDRESS[w], glyphs));
  game.setUi(p, null);
  const fail = (why: string) => { game.broadcast({ t: 'dial', obj: gate.id, glyphs, ok: false }); game.msg(p, why, 'w'); };
  if (!to) return fail('The ring spins and the chevrons lock, but nothing answers. There is no gate at that address.');
  if (to !== 'kessra' && !p.save.gates.includes(to)) return fail(`The gate locks onto ${WORLDS[to].name}, but the other side is dormant. The story has not opened that route for you yet.`);
  if (to === 'zenith' && gate.type !== 'supergate' && game.mapId !== 'umbra') return fail('This gate is not strong enough to reach Zenith. Only the Super Spacegate can.');
  if (to === 'umbra' && game.mapId !== 'zenith') return fail('Umbra is too far for game gate. Only a gate on Zenith can reach it.');
  if (!p.save.addresses.includes(to)) { p.save.addresses.push(to); p.dirty = true; }
  game.broadcast({ t: 'dial', obj: gate.id, glyphs, ok: true });
  game.msg(p, `Chevrons locking... the address of ${WORLDS[to].name}.`, 'y');
  p.dial = { at: game.tk + DIAL_TICKS, to, gate }; p.path = []; p.action = null;
}

// ---------- transit pads ----------
export function openPads(game: Game, p: Player, o: WorldObj) {
  const pad = game.world.pads.find(x => x.obj === o); if (!pad) return;
  if (!p.save.pads.includes(pad.id)) { p.save.pads.push(pad.id); p.dirty = true; game.msg(p, `Transit pad linked: ${PAD_NAMES[pad.id]}. You can now travel here from any other pad.`, 'g'); }
  game.setUi(p, 'pads', pad.id);
}

export function travel(game: Game, p: Player, to: PadId) {
  const pad = game.world.pads.find(x => x.id === to);
  if (!pad || !p.save.pads.includes(to) || p.uiQuest === to) return;
  if (p.save.credits < PAD_FARE) return game.msg(p, `The pad needs ${PAD_FARE} credits of power.`, 'w');
  const spot = DIRS.map(([dx, dy]) => [pad.obj.x + dx, pad.obj.y + dy]).find(([x, y]) => game.world.passable(x, y));
  if (!spot) return;
  p.save.credits -= PAD_FARE; p.dirty = true;
  game.stop(p); p.path = []; [p.x, p.y] = spot as [number, number];
  for (const e of game.enemies) if (e.target === p.id) e.target = null;
  game.msg(p, `You arrive at ${PAD_NAMES[to]}.`, 'g');
}

/** Through the wormhole, with any group mates standing at the gate who can make the trip. */
export function gateTravel(game: Game, p: Player, to: WorldId, gate: WorldObj) {
  if (cheb(p.x, p.y, gate.x, gate.y) > 3) return game.msg(p, 'You walked away from the gate and the wormhole closed.');
  const crew = [p, ...game.hub.groupMates(p).filter(q => q.game === game && cheb(q.x, q.y, gate.x, gate.y) <= 3 && (to === 'kessra' || q.save.gates.includes(to)) && !q.dial)];
  for (const q of crew) game.hub.transfer(q, to);
}

// ---------- agility: obstacles and glyph shrines ----------
export function obstacle(game: Game, p: Player, o: WorldObj) {
  const c = COURSES[o.course!];
  if (!p.save.agility) return game.msg(p, 'You have no idea how to get across that. Perhaps the Veyl could teach you.', 'w');
  if (p.lvl('agility') < c.lvl) return game.msg(p, `You need Agility level ${c.lvl} for the ${c.name}.`, 'w');
  if (p.x !== o.from![0] || p.y !== o.from![1]) return;
  p.hop = { obj: o, at: game.tk + 2 }; p.path = []; p.anim = 'agility'; p.animAt = o.id; p.face = 1;
}

export function land(game: Game, p: Player) {
  if (p.hop!.obj.cave) { const { obj, rev } = p.hop!; p.hop = null; p.anim = null; p.action = null; return caveLand(game, p, obj, !!rev); }
  const o = p.hop!.obj, c = COURSES[o.course!], L = p.lvl('agility'); p.hop = null; p.anim = null; p.action = null;
  const fail = Math.max(0, .12 - (L - c.lvl) * .012);
  if (Math.random() < fail) {
    const dmg = Math.max(1, Math.round(c.lvl / 12 + 1)); p.save.hp = Math.max(1, p.save.hp - dmg); p.dirty = true;
    game.splats.push({ on: 'p', id: p.id, d: dmg });
    p.course = null; game.msg(p, `You slip and fall, and climb back up bruised. (-${dmg} health)`, 'w');
    return;
  }
  [p.x, p.y] = o.to!;
  game.gainXp(p, 'agility', c.xp);
  const list = game.world.courses[o.course!];
  if (o.idx === 0) p.course = { id: o.course!, next: 1 };
  else { const pc = p.course; if (pc && pc.id === o.course && pc.next === o.idx) pc.next++; else p.course = null; }
  if (p.course && p.course.next === list.length) {
    p.course = null; game.gainXp(p, 'agility', c.lap);
    game.msg(p, `Lap complete! The ${c.name} bonus: ${c.lap} Agility xp.`, 'y');
    rollPet(game, p, 'pet_glider', 250);
    questEvent(game, p, { k: 'lap', course: o.course! });
    jobEvent(game, p, 'lap', o.course!);
  }
  // keep running the course: click the next obstacle for them
  const next = list[o.idx! + 1];
  if (next && p.auto) game.useObj(p, next);
}

export function shrine(game: Game, p: Player, o: WorldObj) {
  const g = o.glyph!, need = SHRINE_LVL[g];
  if (!p.save.agility) return game.msg(p, 'The shrine is covered in strange marks. The Veyl might be able to explain it.', 'w');
  if (p.lvl('agility') < need) return game.msg(p, `The plates race faster than you can follow. You need Agility level ${need} for game shrine.`, 'w');
  if (p.puzzle) return;
  // the sequence: plates in a random order, never the same plate twice in a row
  const len = 4 + Math.floor(need / 25), seq: number[] = [];
  while (seq.length < len) { const k = Math.floor(Math.random() * o.plates!.length); if (k !== seq[seq.length - 1]) seq.push(k); }
  // time to run it: the distance at the shrine's level speed, plus a little slack
  let dist = 0, [lx, ly] = [p.x, p.y];
  for (const k of seq) { const [x, y] = o.plates![k]; dist += cheb(lx, ly, x, y); [lx, ly] = [x, y]; }
  const ticks = Math.ceil(dist * 1.3 / moveSpeed(need, true)) + 3 + Math.ceil(len / 2);
  const goAt = game.tk + len + 2;
  p.puzzle = { shrine: o, seq, idx: 0, goAt, until: goAt + ticks };
  sendPuzzle(game, p);
  game.msg(p, `The shrine wakes. Watch the plates light up, then step on them in the same order. You will have ${(ticks * .6).toFixed(1)} seconds.`, 'y');
}

export function sendPuzzle(game: Game, p: Player, end?: 'ok' | 'fail') {
  const z = p.puzzle!; game.send(p, { t: 'puzzle', shrine: z.shrine.id, seq: z.seq, idx: z.idx, goAt: z.goAt, until: z.until, tk: game.tk, end });
}

/** Called for every tile a pilot steps on. */
export function onStep(game: Game, p: Player, x: number, y: number) {
  const z = p.puzzle; if (!z || game.tk < z.goAt) return;
  if (game.world.plateAt[y * W + x] !== z.shrine.id) return;
  const k = z.shrine.plates!.findIndex(([px, py]) => px === x && py === y);
  if (k === z.seq[z.idx]) { z.idx++; if (z.idx >= z.seq.length) return puzzleDone(game, p, true); sendPuzzle(game, p); }
  else if (k !== z.seq[z.idx - 1]) puzzleDone(game, p, false);
}

export function puzzleDone(game: Game, p: Player, ok: boolean) {
  const z = p.puzzle!; sendPuzzle(game, p, ok ? 'ok' : 'fail'); p.puzzle = null;
  if (!ok) return game.msg(p, 'Wrong plate, or too slow. The shrine goes dark. Study it again to retry.', 'w');
  const g = z.shrine.glyph!, need = SHRINE_LVL[g];
  if (p.save.glyphs.includes(g)) { game.gainXp(p, 'agility', need * 6); return game.msg(p, `The glyph ${GLYPH_NAMES[g]} glows again. You already know it.`, 'g'); }
  p.save.glyphs.push(g); p.dirty = true;
  game.gainXp(p, 'agility', 150 + need * 40);
  game.msg(p, `You learned the glyph ${GLYPH_NAMES[g]}!`, 'y');
  for (const [id] of [...game.active(p)]) autoSteps(game, p, id);
  const left = GLYPH_WORLD[game.home].filter(x => !p.save.glyphs.includes(x)).length;
  if (left) game.msg(p, `${left} glyph${left === 1 ? '' : 's'} of ${WORLDS[game.home].name} still to find.`);
  else game.msg(p, `You know every glyph on ${WORLDS[game.home].name}.`, 'y');
}

// ---------- space debris ----------
export function debris(game: Game, p: Player, o: WorldObj) {
  if (p.save.debris.includes(o.debris!)) return game.msg(p, 'You already emptied game pod.');
  if (game.freeCount(p) < 3) return game.msg(p, 'You need three free cargo slots to search the pod.', 'w');
  p.save.debris.push(o.debris!); p.dirty = true;
  const tot = Object.keys(p.save.xp).reduce((a, s) => a + p.lvl(s as SkillId), 0), avg = tot / Object.keys(p.save.xp).length;
  const pool: ItemId[] = avg < 15 ? ['ferrite_ingot', 'cobalt_ingot', 'medgel', 'circuit', 'glowcap_stew', 'aurium_ingot']
    : avg < 35 ? ['cobalt_ingot', 'iridium_ingot', 'xenite_core', 'circuit', 'medgel', 'spore_pie', 'mesh_liner']
      : avg < 60 ? ['titan_ingot', 'emberite_ingot', 'reactor_cell', 'frostberry_tart', 'mesh_liner', 'cryonite_core']
        : ['cryonite_core', 'reactor_cell', 'viridium_ingot', 'glowfruit_salad', 'lumen_thread', 'solarite_core'];
  const got: string[] = [];
  for (let k = 0; k < 3; k++) { const it = pool[Math.floor(Math.random() * pool.length)], n = 1 + Math.floor(Math.random() * 3); game.giveOrBank(p, it, n); got.push(`${n} × ${ITEMS[it].name.toLowerCase()}`); }
  const cr = Math.round(80 + tot * 4); p.save.credits += cr;
  game.msg(p, `You pry the pod open: ${got.join(', ')} and ${cr} credits. (${p.save.debris.length}/5 pods found)`, 'y');
  if (Math.random() < .12) game.rareFind(p, avg < 30 ? 'void_opal' : 'sunstone', 'salvage');
  if (Math.random() < .4) { const g = gemFor(game, avg); game.giveOrBank(p, g); game.msg(p, `Tucked in the pod's lining: a ${ITEMS[g].name.toLowerCase()}!`, 'r'); }
}
