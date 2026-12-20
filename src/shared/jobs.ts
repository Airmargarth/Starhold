// Occupations. Every pilot picks a common job at combat 60. Rarer jobs are limited server-wide:
// Epic (3 holders each), Legendary (1 or 2), and one Unique job that only a single pilot can hold.
import { levelOf, type ItemId, type PlayerSave } from './data.ts';

export type JobId = 'vanguard' | 'medic' | 'engineer' | 'scout' | 'marksman'
  | 'bulwark' | 'lifeweaver' | 'artificer' | 'pathfinder' | 'deadeye'
  | 'voidwalker' | 'lightwarden' | 'heir';
export type Rarity = 'common' | 'epic' | 'legendary' | 'unique';
export const RARITY_COLOR: Record<Rarity, string> = { common: '#cfc8e8', epic: '#c89aff', legendary: '#ffb35a', unique: '#ff5a7a' };
export const RARITY_NAME: Record<Rarity, string> = { common: 'Common', epic: 'Epic', legendary: 'Legendary', unique: 'Unique' };
export type AbilityId = 'taunt' | 'triage' | 'turret' | 'dash' | 'mark' | 'phase' | 'aegis' | 'shatter' | 'armory';
export interface Ability { id: AbilityId; name: string; cd: number; desc: string }
export interface JobDef { name: string; rarity: Rarity; cap: number; base?: JobId; desc: string; passive: string[]; abilities: Ability[]; how?: string }

const A: Record<AbilityId, Ability> = {
  taunt: { id: 'taunt', name: 'Taunt', cd: 25, desc: 'Enemies nearby turn on you, and you take a lot less damage for 8 ticks.' },
  triage: { id: 'triage', name: 'Triage', cd: 20, desc: 'Heal yourself and group mates nearby.' },
  turret: { id: 'turret', name: 'Deploy turret', cd: 50, desc: 'Put down a turret that shoots nearby enemies for 25 ticks.' },
  dash: { id: 'dash', name: 'Dash', cd: 20, desc: 'Move at double speed for 6 ticks.' },
  mark: { id: 'mark', name: 'Mark target', cd: 30, desc: 'Your target takes more damage from everyone for 15 ticks.' },
  phase: { id: 'phase', name: 'Phase', cd: 25, desc: 'Slip half out of the world: red tiles cannot touch you, and you dodge more, for 5 ticks.' },
  aegis: { id: 'aegis', name: 'Aegis of Light', cd: 45, desc: 'You and group mates nearby take 60% less damage for 6 ticks.' },
  shatter: { id: 'shatter', name: 'Shatter', cd: 15, desc: 'Your next hit always lands and does 60% more damage.' },
  armory: { id: 'armory', name: 'Armory', cd: 60, desc: 'Weapons you forged rise up and strike your target every tick for 10 ticks. Unlocks after forging 3 Legendary items.' },
};

export const JOBS: Record<JobId, JobDef> = {
  // ---- common: anyone, from combat 60 ----
  vanguard: { name: 'Vanguard', rarity: 'common', cap: 0, desc: 'The front line. Draws the fight onto themselves so others can work.', passive: ['Damage reduction +3% to +8% and armour +10 to +40, by job level'], abilities: [A.taunt] },
  medic: { name: 'Medic', rarity: 'common', cap: 0, desc: 'Keeps the group standing.', passive: ['Stabilise: once every minute, a group mate nearby (or you) who would be knocked out is saved at 1 health', 'Food heals 20% more'], abilities: [A.triage] },
  engineer: { name: 'Engineer', rarity: 'common', cap: 0, desc: 'Turrets and shields: help that does not depend on your own gear.', passive: ['Shield field: you and group mates nearby take 10% to 20% less damage from red tiles'], abilities: [A.turret] },
  scout: { name: 'Scout', rarity: 'common', cap: 0, desc: 'Reads the fight before it happens.', passive: ['Evasion +2% to +6%', 'Early warning: in a fight with a Scout, red tiles appear a tick sooner'], abilities: [A.dash] },
  marksman: { name: 'Marksman', rarity: 'common', cap: 0, desc: 'Shoots harder, and makes everyone else hit harder too.', passive: ['Ranged damage +5% to +12%'], abilities: [A.mark] },
  // ---- epic: 3 holders each, from scrolls ----
  bulwark: { name: 'Bulwark', rarity: 'epic', cap: 3, base: 'vanguard', desc: 'A wall that walks.', passive: ['Damage reduction +5% to +13% and armour +20 to +70', 'Taunt pulls from further away and blocks even more'], abilities: [A.taunt], how: 'Read a Bulwark scroll while you are a Vanguard. Scrolls drop very rarely from bosses.' },
  lifeweaver: { name: 'Lifeweaver', rarity: 'epic', cap: 3, base: 'medic', desc: 'Death has to wait its turn.', passive: ['Stabilise every 30 seconds', 'Food heals 35% more', 'Triage heals twice as much, further away'], abilities: [A.triage], how: 'Read a Lifeweaver scroll while you are a Medic. Scrolls drop very rarely from bosses.' },
  artificer: { name: 'Artificer', rarity: 'epic', cap: 3, base: 'engineer', desc: 'Two turrets, better shields.', passive: ['Shield field: 20% to 35% less damage from red tiles', 'Deploys two turrets that hit harder'], abilities: [A.turret], how: 'Read an Artificer scroll while you are an Engineer. Scrolls drop very rarely from bosses.' },
  pathfinder: { name: 'Pathfinder', rarity: 'epic', cap: 3, base: 'scout', desc: 'Sees the red tiles before the boss does.', passive: ['Evasion +4% to +10%', 'Red tiles appear two ticks sooner'], abilities: [A.dash], how: 'Read a Pathfinder scroll while you are a Scout. Scrolls drop very rarely from bosses.' },
  deadeye: { name: 'Deadeye', rarity: 'epic', cap: 3, base: 'marksman', desc: 'Never misses what matters.', passive: ['Ranged damage +10% to +20%', 'Marked targets take +25% damage'], abilities: [A.mark], how: 'Read a Deadeye scroll while you are a Marksman. Scrolls drop very rarely from bosses.' },
  // ---- legendary ----
  voidwalker: { name: 'Void Walker', rarity: 'legendary', cap: 2, desc: 'Walks between the light and the dark.', passive: ['Damage +10%, evasion +5%', 'On Umbra: damage +30% instead'], abilities: [A.phase], how: 'Hidden. Something on Umbra remembers those who brought the Empress down and run faster than the dark. Or read a Void Walker scroll.' },
  lightwarden: { name: 'Warden of Light', rarity: 'legendary', cap: 1, desc: 'The last lamp, carried in a pilot.', passive: ['You and group mates nearby: damage reduction +5%', 'You slowly heal group mates nearby'], abilities: [A.aegis], how: 'Hidden. Keeper Sol\'s lamps were lit with something older than the Veyl. Or read a Warden of Light scroll.' },
  // ---- unique: one pilot only ----
  heir: { name: 'Heir of the First Forge', rarity: 'unique', cap: 1, desc: 'Vael, the Builders\' greatest smith, left one heir. Only one.', passive: ['Graded crafting: gear you make can come out Fine, Superior, Epic or Legendary, with better stats. Only your work can', 'Every Superior or better item you forge makes you permanently stronger', 'You can wield gear you graded 10 levels early'], abilities: [A.shatter, A.armory], how: 'Hidden. A smith who has made a +7 weapon, at Fabrication 95, may hear Vael\'s forge calling from somewhere on Zenith.' },
};
export const COMMON_JOBS: JobId[] = ['vanguard', 'medic', 'engineer', 'scout', 'marksman'];
export const JOB_PICK_LEVEL = 60, JOB_SWITCH_COST = 25000;
export const jobLevel = (s: PlayerSave) => levelOf(s.jxp ?? 0, 'forage'); // a 99 skill curve
/** The common job a limited job grows from (its own id for commons). */
export const familyOf = (j: JobId): JobId => JOBS[j].base ?? (JOBS[j].rarity === 'common' ? j : j);
export const SCROLLS: Record<string, JobId> = { scroll_bulwark: 'bulwark', scroll_lifeweaver: 'lifeweaver', scroll_artificer: 'artificer', scroll_pathfinder: 'pathfinder', scroll_deadeye: 'deadeye', scroll_voidwalker: 'voidwalker', scroll_lightwarden: 'lightwarden' };

/** Stat bonuses a job gives (the Heir's come from everything they have forged). */
export interface StatBonus { acc: number; pow: number; def: number; dr: number; eva: number; dmgPct: number; rangedPct: number }
export function jobBonus(s: PlayerSave, world?: string): StatBonus {
  const b: StatBonus = { acc: 0, pow: 0, def: 0, dr: 0, eva: 0, dmgPct: 0, rangedPct: 0 };
  const j = s.job as JobId | null; if (!j) return b;
  const f = Math.min(1, jobLevel(s) / 99);
  if (j === 'vanguard') { b.dr = 3 + 5 * f; b.def = Math.round(10 + 30 * f); }
  if (j === 'bulwark') { b.dr = 5 + 8 * f; b.def = Math.round(20 + 50 * f); }
  if (j === 'scout') b.eva = 2 + 4 * f;
  if (j === 'pathfinder') b.eva = 4 + 6 * f;
  if (j === 'marksman') b.rangedPct = 5 + 7 * f;
  if (j === 'deadeye') b.rangedPct = 10 + 10 * f;
  if (j === 'voidwalker') { b.dmgPct = world === 'umbra' ? 30 : 10; b.eva = 5; }
  if (j === 'lightwarden') b.dr = 5;
  if (j === 'heir') { b.acc = s.heir.acc; b.pow = s.heir.pow; b.def = s.heir.def; }
  return b;
}
/** Abilities a pilot can use right now. */
export function abilitiesOf(s: PlayerSave): Ability[] {
  if (!s.job) return [];
  return JOBS[s.job as JobId].abilities.filter(a => a.id !== 'armory' || (s.heir.g[4] ?? 0) >= 3);
}

// ---- Graded gear: only the Heir of the First Forge makes it ----
export const GRADE_NAME = ['', 'Fine', 'Superior', 'Epic', 'Legendary'];
export const GRADE_COLOR = ['', '#7dffb0', '#6ab8ff', '#c89aff', '#ffb35a'];
export const GRADE_MULT = [1, 1.1, 1.2, 1.32, 1.5];
/** The Heir's growth per grade forged, and the most each stat can grow. */
export const HEIR_GROWTH = [0, 0, 1, 2, 5], HEIR_CAP = 120;
export const gradeOf = (id: ItemId) => { const m = /~([1-4])/.exec(id); return m ? Number(m[1]) : 0; };
/** Hidden places for the hidden jobs. They are not on the map: you have to find them. */
export const SECRETS: Record<'void_tear' | 'light_altar' | 'vael_forge', { job: JobId; world: 'umbra' | 'zenith'; need: Record<ItemId, number>; trigger: (s: PlayerSave, lv: (k: 'agility' | 'fab') => number) => boolean; whisper: string; locked: string }> = {
  void_tear: { job: 'voidwalker', world: 'umbra', need: { umbrite_ingot: 5, meteorite: 1 }, trigger: (s, lv) => (s.kc.empress ?? 0) > 0 && lv('agility') >= 90,
    whisper: 'The dark whispers your name. Somewhere north of the Eclipse Citadel on Umbra, a tear in the world is waiting for you.', locked: 'A tear in the world. It does not know you. (Defeat the Eclipse Empress and reach Agility 90.)' },
  light_altar: { job: 'lightwarden', world: 'umbra', need: { voidbloom: 20, gem_guard_3: 1 }, trigger: s => !!s.quests.last_light?.done && jobLevel(s) >= 60,
    whisper: 'Keeper Sol\'s lamps flicker toward the Gloomwood. An old altar there is waiting for a light-bearer.', locked: 'A cold altar with an empty lamp. (Finish Last Light and reach job level 60.)' },
  vael_forge: { job: 'heir', world: 'zenith', need: { umbrite_ingot: 5, aetherium_ingot: 5, meteorite: 3 }, trigger: (s, lv) => lv('fab') >= 95 && (s.stats.bestUpg ?? 0) >= 7,
    whisper: 'Your hammer rings with a second note, very far away. On Zenith, in the oldest ruins, a forge that has been cold for ten thousand years is warming up.', locked: 'An ancient, cold forge. It ignores you. (Reach Fabrication 95 and upgrade a weapon to +7.)' },
};
