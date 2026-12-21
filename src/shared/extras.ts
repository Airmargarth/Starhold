// The collection log, achievements and item categories (for bank tabs).
import { CHARMS, setTankRefs, ENEMY, ITEMS, PETS, SKILLS, combatLevel, gemOf, levelOf, maxLevel, type ItemId, type PlayerSave, type SkillId } from './data.ts';
import { QUESTS } from './quests.ts';
import { CAVES, CAVE_IDS } from './caves.ts';

// ---- Collection log ----
const bossDrops: ItemId[] = [];
for (const e of Object.values(ENEMY)) if (e.boss) for (const [id, , , ch] of e.drops) if (ch < 1 && id !== 'credits' && !bossDrops.includes(id)) bossDrops.push(id);
const baseIds = Object.keys(ITEMS);
export const COLLECTION: { title: string; items: ItemId[] }[] = [
  { title: 'Rare finds', items: baseIds.filter(id => ITEMS[id].rare) },
  { title: 'Boss drops', items: bossDrops },
  { title: 'Gems', items: baseIds.filter(id => gemOf(id)) },
  { title: 'Pets', items: Object.keys(PETS) },
  { title: 'World bosses', items: ['behemoth_plate', 'leviathan_fang', 'starwyrm_cannon', 'titan_cuff', 'tide_band', 'wyrm_bangle'] },
  { title: 'Charms', items: CHARMS.map(c => c[0]) },
  { title: 'The Derelict', items: ['overseer_core', 'overseer_visor', 'omega_core'] },
  { title: 'Umbra', items: ['eclipse_crown', 'umbrite_ore', 'aetherium_ore'] },
  { title: 'Events', items: ['space_carrot', 'meteorite'] },
  { title: 'Hydroponics', items: ['seed_moonpetal'] },
  { title: 'The Deep Places', items: ['fragment', ...Object.values(CAVES).map(c => c.relic)] },
];
export const COLLECTABLE = new Set(COLLECTION.flatMap(c => c.items));
export const collected = (s: PlayerSave) => [...COLLECTABLE].filter(id => (s.clog[id] ?? 0) > 0).length;

// ---- Achievements ----
export const totalLevel = (s: PlayerSave) => SKILLS.reduce((a, [k]) => a + levelOf(s.xp[k], k), 0);
const BOSSES = ['queen', 'warden', 'guardian', 'hydra', 'colossus', 'sovereign', 'empress'];
const mainQuests = () => Object.keys(QUESTS);
export interface Achievement { id: string; name: string; desc: string; credits: number; prog: (s: PlayerSave) => [number, number] }
const A = (id: string, name: string, desc: string, credits: number, prog: Achievement['prog']): Achievement => ({ id, name, desc, credits, prog });
const maxed = (s: PlayerSave) => SKILLS.filter(([k]) => levelOf(s.xp[k], k) >= 99).length;
export const ACHIEVEMENTS: Achievement[] = [
  A('tutorial', 'Fresh pilot', 'Finish First Night with Ensign Pip.', 200, s => [s.quests.first_night?.done ? 1 : 0, 1]),
  A('campaign', 'First Night on Kessra', 'Finish the opening campaign: defeat the Hollow Queen and hear the call from Vesper.', 3000, s => [s.quests.hollow?.done ? 1 : 0, 1]),
  A('total100', 'Getting started', 'Reach a total level of 100.', 1000, s => [Math.min(100, totalLevel(s)), 100]),
  A('total500', 'Seasoned', 'Reach a total level of 500.', 10000, s => [Math.min(500, totalLevel(s)), 500]),
  A('total1000', 'Veteran', 'Reach a total level of 1,000.', 50000, s => [Math.min(1000, totalLevel(s)), 1000]),
  A('cb50', 'Brawler', 'Reach combat level 50.', 2500, s => [Math.min(50, combatLevel(s.xp)), 50]),
  A('cb100', 'Warlord', 'Reach combat level 100.', 25000, s => [Math.min(100, combatLevel(s.xp)), 100]),
  A('cb150', 'Unstoppable', 'Reach combat level 150.', 100000, s => [Math.min(150, combatLevel(s.xp)), 150]),
  A('max1', 'Mastery', 'Reach level 99 in any skill.', 20000, s => [Math.min(1, maxed(s)), 1]),
  A('max5', 'Polymath', 'Reach level 99 in five skills.', 100000, s => [Math.min(5, maxed(s)), 5]),
  A('combat150', 'Legend', 'Reach level 150 in a combat skill.', 100000, s => [(['attack', 'strength', 'defence', 'ranged', 'hull'] as SkillId[]).some(k => levelOf(s.xp[k], k) >= maxLevel(k)) ? 1 : 0, 1]),
  A('bosses', 'Boss hunter', 'Defeat every boss at least once.', 30000, s => [BOSSES.filter(b => (s.kc[b] ?? 0) > 0).length, BOSSES.length]),
  A('queen25', 'Royal pain', 'Defeat the Hollow Queen 25 times.', 15000, s => [Math.min(25, s.kc.queen ?? 0), 25]),
  A('sov10', 'Regicide', 'Defeat the Zenith Sovereign 10 times.', 50000, s => [Math.min(10, s.kc.sovereign ?? 0), 10]),
  A('worlds', 'Gate runner', 'Visit Vesper and Zenith.', 5000, s => [1 + s.gates.filter(g => g === 'vesper' || g === 'zenith').length, 3]),
  A('umbra', 'Into the dark', 'Open the gate to Umbra.', 25000, s => [s.gates.includes('umbra') ? 1 : 0, 1]),
  A('empress', 'Sunbringer', 'Defeat the Eclipse Empress.', 150000, s => [Math.min(1, s.kc.empress ?? 0), 1]),
  A('derelict', 'Salvage rights', 'Clear the Derelict.', 5000, s => [Math.min(1, (s.stats.dungeon_normal ?? 0) + (s.stats.dungeon_hard ?? 0) + (s.stats.dungeon_nightmare ?? 0)), 1]),
  A('derelict_hard', 'Hard reboot', 'Clear the Derelict on hard.', 20000, s => [Math.min(1, s.stats.dungeon_hard ?? 0), 1]),
  A('derelict_night', 'Nightmare fuel', 'Clear the Derelict on nightmare.', 75000, s => [Math.min(1, s.stats.dungeon_nightmare ?? 0), 1]),
  A('glyphs', 'Glyph scholar', 'Learn all 26 spacegate glyphs.', 20000, s => [s.glyphs.length, 26]),
  A('quests', 'Storyteller', 'Complete every quest.', 50000, s => [mainQuests().filter(q => s.quests[q]?.done).length, mainQuests().length]),
  A('bunny', 'Bunny wrangler', 'Catch a space bunny.', 1000, s => [Math.min(1, s.stats.bunnies ?? 0), 1]),
  A('meteor5', 'Stargazer', 'Mine 5 meteors down to nothing.', 5000, s => [Math.min(5, s.stats.meteors ?? 0), 5]),
  A('rift30', 'Star catcher', 'Catch 30 stars in a cosmic rift.', 5000, s => [Math.min(30, s.stats.riftBest ?? 0), 30]),
  A('drone', 'Gold rush', 'Shoot down a treasure drone.', 1500, s => [Math.min(1, s.stats.drones ?? 0), 1]),
  A('plus10', 'Master smith', 'Upgrade a weapon to +10.', 25000, s => [Math.min(10, s.stats.bestUpg ?? 0), 10]),
  A('gems', 'Jeweller', 'Merge a Radiant gem.', 25000, s => [Math.min(1, s.stats.radiant ?? 0), 1]),
  A('log10', 'Collector', 'Fill 10 collection log slots.', 5000, s => [Math.min(10, collected(s)), 10]),
  A('log30', 'Curator', 'Fill 30 collection log slots.', 25000, s => [Math.min(30, collected(s)), 30]),
  A('pet', 'Best friend', 'Get a pet.', 10000, s => [Object.keys(PETS).some(p => (s.clog[p] ?? 0) > 0) ? 1 : 0, 1]),
  A('rich', 'Tycoon', 'Hold 1,000,000 credits at once.', 0, s => [Math.min(1e6, s.credits), 1e6]),
  A('wboss', 'Giant slayer', 'Help defeat a world boss.', 10000, s => [(s.kc.behemoth ?? 0) + (s.kc.leviathan ?? 0) + (s.kc.starwyrm ?? 0) > 0 ? 1 : 0, 1]),
  A('wboss3', 'Titan hunter', 'Help defeat all three world bosses.', 60000, s => [['behemoth', 'leviathan', 'starwyrm'].filter(b => (s.kc[b] ?? 0) > 0).length, 3]),
  A('bounty1', 'Bounty hunter', 'Complete a bounty for Kol.', 1000, s => [Math.min(1, s.stats.bounties ?? 0), 1]),
  A('bounty50', 'Most wanted', 'Complete 50 bounties.', 30000, s => [Math.min(50, s.stats.bounties ?? 0), 50]),
  A('harvest100', 'Green thumb', 'Harvest 100 crops.', 3000, s => [Math.min(100, s.stats.harvests ?? 0), 100]),
  A('harvest1000', 'Space farmer', 'Harvest 1,000 crops.', 25000, s => [Math.min(1000, s.stats.harvests ?? 0), 1000]),
  A('market', 'Merchant', 'Sell something on the market board.', 500, s => [Math.min(1, s.stats.sold ?? 0), 1]),
  A('delve', 'Into the deep', 'Clear a sealed cave.', 1000, s => [CAVE_IDS.some(c => s.caves[c]?.clears) ? 1 : 0, 1]),
  A('flawless', 'Sure-footed', "Clear a cave of Agility 12 or more without a single slip.", 5000, s => [CAVE_IDS.some(c => CAVES[c].agil >= 12 && s.caves[c]?.flawless) ? 1 : 0, 1]),
  A('digs8', 'Field notes', 'Make a find at 8 different dig sites.', 3000, s => [Math.min(8, s.digs.length), 8]),
  A('debris', 'Scavenger', 'Find all five space debris pods.', 5000, s => [s.debris.length, 5]),
];

// ---- Bank tabs ----
export type BankTab = 'all' | 'gear' | 'mats' | 'food' | 'rare' | 'other';
export const BANK_TABS: [BankTab, string][] = [['all', 'All'], ['gear', 'Gear'], ['mats', 'Materials'], ['food', 'Food'], ['rare', 'Gems & rares'], ['other', 'Other']];
export function bankTab(id: ItemId): BankTab {
  const it = ITEMS[id]; if (!it) return 'other';
  if (it.rare || gemOf(id) || it.pet) return 'rare';
  if (it.slot) return 'gear';
  if (it.heal) return 'food';
  if (['ore', 'ingot', 'crystal', 'scrap', 'chip', 'core', 'cell', 'fibre', 'fabric', 'spool', 'weed', 'mushroom', 'pod', 'chitin', 'meteor', 'flower', 'meat'].includes(it.icon[0])) return 'mats';
  return 'other';
}

setTankRefs(Object.keys(QUESTS), ACHIEVEMENTS.length);
