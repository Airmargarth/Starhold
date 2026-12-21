// The Deep Places: sealed caves. Archaeology opens the door, Agility gets you through it.
// Each cave is a small private map (see World.cave): a chain of obstacles, a lore tablet and a cache.
import type { ItemId } from './data.ts';
import type { WorldId } from './world.ts';

export type CaveId = 'hollow' | 'cache';
export interface CaveDef {
  name: string; world: WorldId; arch: number; agil: number; blurb: string; near: string;
  digs: number;        // successful digs to unseal the entrance
  xp: { unseal: number; tablet: number; clear: number; agil: number }; // discovery xp: once per pilot
  credits: number; relic: ItemId;                                      // first clear
  tablet: { title: string; text: string[] };
}
export const CAVES: Record<CaveId, CaveDef> = {
  hollow: {
    name: 'The Cracked Hollow', world: 'kessra', arch: 5, agil: 5, digs: 5, near: 'Lantern Hollow', blurb: 'A tight squeeze, a jump, and something left behind.',
    xp: { unseal: 400, tablet: 500, clear: 800, agil: 700 }, credits: 400, relic: 'relic_seal',
    tablet: { title: 'The Door Below', text: [
      'We set our lamps here first, under the dust, where the wind could not read over our shoulders.',
      'The ones who walk like light asked why we bury what we build. We told them: a thing above the ground belongs to whoever finds it. A thing below belongs to whoever looks.',
      'If you are reading this, you looked. Go deeper. There are seven doors on this moon, and this was the easy one.',
    ] },
  },
  cache: {
    name: "Pip's Lost Cache", world: 'kessra', arch: 10, agil: 12, digs: 8, near: 'the hills east of Haven Outpost', blurb: 'A rope over the dark, a narrow beam, a climb, and a ledge nobody has to risk.',
    xp: { unseal: 900, tablet: 1000, clear: 2000, agil: 1500 }, credits: 1200, relic: 'relic_compass',
    tablet: { title: 'A Note Over an Older Note', text: [
      'Someone has scratched a newer message across the Builder glyphs, in a hurried hand:',
      '"PROPERTY OF ENSIGN PIP. Emergency snacks, spare socks, one lucky compass. If found, DO NOT tell the Commander." The compass is still here. The snacks are not.',
      'Under the scratches, the old words are still clear: "We left supplies at every door, for whoever came after. Take what you need. Leave the door open."',
    ] },
  },
};
export const CAVE_IDS = Object.keys(CAVES) as CaveId[];
/** What a pilot has done at each cave: digs so far at the seal, whether it is open to them, clears, the week of their last full reward, and a run without a fall. */
export interface CaveSave { dig: number; open: boolean; clears: number; week: string; flawless: boolean }
export const newCave = (): CaveSave => ({ dig: 0, open: false, clears: 0, week: '', flawless: false });
/** Discovery xp for the first find at a dig site: worth many ordinary digs. */
export const siteXp = (lvl: number) => 360 + 60 * lvl;
/** Chance to slip on a cave obstacle. Risky shortcuts add to it. */
export const slipChance = (agil: number, need: number, risk = 0) => Math.max(risk ? .08 : .02, .16 + risk - (agil - need) * .012);
