// Game content shared by the server and the client.
// Add new items, objects, enemies and recipes here; both sides read the same tables.

import type { CaveSave } from './caves.ts';

// 'hull' is the Health skill: the id stays 'hull' so older saves keep working.
export type SkillId = 'attack' | 'strength' | 'defence' | 'ranged' | 'hull' | 'mining' | 'salvage' | 'forage' | 'agility' | 'refine' | 'fab' | 'tailor' | 'cook' | 'bounty' | 'hydro' | 'arch';
export const SKILLS: [SkillId, string][] = [
  ['attack', 'Attack'], ['strength', 'Strength'], ['defence', 'Defence'], ['ranged', 'Ranged'], ['hull', 'Health'],
  ['mining', 'Mining'], ['salvage', 'Salvage'], ['forage', 'Foraging'], ['agility', 'Agility'],
  ['refine', 'Refining'], ['fab', 'Fabrication'], ['tailor', 'Tailoring'], ['cook', 'Cooking'],
  ['bounty', 'Bounty'], ['hydro', 'Hydroponics'], ['arch', 'Archaeology'],
];
export const SKILL_NAME = Object.fromEntries(SKILLS) as Record<SkillId, string>;

export type ArmorSlot = 'head' | 'body' | 'legs' | 'hands' | 'feet';
export type EquipSlot = 'weapon' | ArmorSlot | 'neck' | 'off' | 'back' | 'wrist';
export const ARMOR_SLOTS: ArmorSlot[] = ['head', 'body', 'legs', 'hands', 'feet'];
// The order of the gear panel, laid out like a body: head and amulet on top, weapon-body-offhand in the middle.
export const EQUIP_SLOTS: EquipSlot[] = ['head', 'neck', 'back', 'weapon', 'body', 'off', 'hands', 'wrist', 'legs', 'feet'];
export const SLOT_NAME: Record<EquipSlot, string> = { weapon: 'Weapon', head: 'Head', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', neck: 'Amulet', off: 'Offhand', back: 'Back', wrist: 'Wrist' };

export type IconShape = 'gun' | 'ore' | 'crystal' | 'scrap' | 'chip' | 'ration' | 'gel' | 'blade' | 'lance' | 'cutter' | 'maul' | 'plate' | 'helmet' | 'legs' | 'gloves' | 'boots'
  | 'coin' | 'mushroom' | 'pod' | 'meat' | 'bowl' | 'pie' | 'burnt' | 'ingot' | 'spool' | 'fabric' | 'chitin' | 'cell' | 'weed'
  | 'gem' | 'relic' | 'amulet' | 'core' | 'flower' | 'shield' | 'targe' | 'scope' | 'greatsword' | 'fibre' | 'dagger' | 'rifle' | 'flamer' | 'meteor' | 'carrot' | 'pet' | 'seed' | 'sigil' | 'scroll' | 'tank' | 'band';
export interface ItemDef {
  name: string;
  value: number;
  icon: [IconShape, string];
  examine: string;
  heal?: number;
  slot?: EquipSlot;
  acc?: number; pow?: number; spd?: number; def?: number;
  range?: number; // ranged weapons only: how many tiles away they can hit
  twoHand?: boolean; // takes the offhand slot too
  weight?: 'heavy' | 'medium' | 'light'; // armour type, for set bonuses
  eva?: number; // evasion bonus in percent (targes)
  dagger?: boolean; // an offhand-only weapon
  splash?: boolean; // flamethrowers: also scorches enemies next to the target
  upg?: number; gems?: (ItemId | null)[]; base?: ItemId; // upgraded or socketed weapons (see the forge below)
  req?: [SkillId, number];
  rare?: boolean; // a rare find from gathering: shown in gold
  /** Extra effects (tanks and bracelets): luck %, combat xp %, damage %, evasion %, health back every 5 ticks. */
  luck?: number; xpPct?: number; dmgPct?: number; evaPct?: number; regen?: number;
  /** Boss and charm effects: % chance to strike twice, % of damage healed, % less red-tile damage, % more credits, % better gathering, xp % in one skill. */
  twice?: number; leech?: number; teleDr?: number; credPct?: number; gatherPct?: number; skillXp?: [SkillId, number];
  /** Skill tanks: what you must have done to wear it (see TANKS). */
  tank?: string;
  grade?: number;  // graded gear from the Heir of the First Forge: 1 Fine .. 4 Legendary
  noteOf?: ItemId; // a bank note: stands for a stack of this item and stacks in one cargo slot
  pet?: string;    // a pet: summon it to follow you around
}
export type ItemId = string;

const BASE_ITEMS: Record<string, ItemDef> = {
  // archaeology
  field_brush: { name: 'Field brush', value: 20, icon: ['cutter', '#c8a878'], examine: 'For digging at dig sites and sealed caves. Works from your cargo or your locker.' },
  fragment: { name: 'Relic fragment', value: 15, icon: ['ore', '#e0c890'], examine: 'A broken piece of something the Builders made. Collectors want these.' },
  relic_seal: { name: 'Cracked Builder seal', value: 600, icon: ['sigil', '#8ad8ff'], examine: 'It held the door of the Cracked Hollow shut for longer than your species has had doors.' },
  builder_idol: { name: 'Builder idol', value: 2500, rare: true, icon: ['relic', '#ffd25a'], examine: 'Small, golden and smiling. It has been waiting a long time to be found. Fabricators can set it in an amulet.' },
  relic_compass: { name: "Pip's lucky compass", value: 1200, icon: ['coin', '#ffd25a'], examine: 'It does not point north. It points at snacks.' },
  // raw materials
  ferrite: { name: 'Ferrite ore', value: 6, icon: ['ore', '#c06a3e'], examine: 'Iron-rich ore. Refine it into ingots.' },
  cobalt: { name: 'Cobalt ore', value: 22, icon: ['ore', '#5584dc'], examine: 'Dense, blue and worth a fair bit.' },
  xenite: { name: 'Xenite crystal', value: 65, icon: ['crystal', '#6ff0c8'], examine: 'Warm to the touch, even through gloves.' },
  titanium: { name: 'Titanium ore', value: 95, icon: ['ore', '#d8dde8'], examine: 'Pale, heavy and very hard to cut.' },
  aurium: { name: 'Aurium ore', value: 14, icon: ['ore', '#e8c25a'], examine: 'Soft golden ore from the Bazaar quarry.' },
  iridium: { name: 'Iridium ore', value: 48, icon: ['ore', '#b8a8ff'], examine: 'Violet and dense. Found on the Iridium Shelf.' },
  emberite: { name: 'Emberite shard', value: 140, icon: ['crystal', '#ff7a3a'], examine: 'Still warm from the lava. Do not lick.' },
  viridium: { name: 'Viridium ore', value: 280, icon: ['ore', '#4fe08a'], examine: 'Green ore that pulses faintly, like a heartbeat.' },
  solarite: { name: 'Solarite crystal', value: 400, icon: ['crystal', '#ffd25a'], examine: 'Holds sunlight. Warm in the hand.' },
  voidsteel: { name: 'Voidsteel ore', value: 620, icon: ['ore', '#8a7ab8'], examine: 'Darker than it should be. It swallows the light.' },
  starcore: { name: 'Starcore fragment', value: 900, icon: ['crystal', '#ff9ad8'], examine: 'A splinter of a dead star.' },
  lumen_silk: { name: 'Lumen silk', value: 120, icon: ['weed', '#a8fff0'], examine: 'Glowing threads from the Lumen Grove.' },
  glowfruit: { name: 'Glowfruit', value: 90, icon: ['pod', '#7dffb0'], examine: 'Sweet, bright and very messy.' },
  brute_meat: { name: 'Brute meat', value: 110, icon: ['meat', '#7a8a5a'], examine: 'Tough. Needs a lot of cooking.' },
  starbloom: { name: 'Starbloom', value: 200, icon: ['mushroom', '#ff9ad8'], examine: 'A flower that only opens in starlight.' },
  hydra_heart: { name: 'Hydra heart', value: 1, icon: ['gel', '#7dffb0'], examine: 'Still beating. Lyss needs this for the Super Spacegate.' },
  cryonite: { name: 'Cryonite shard', value: 210, icon: ['crystal', '#9ee8ff'], examine: 'So cold it smokes in the air.' },
  scrap: { name: 'Scrap metal', value: 4, icon: ['scrap', '#9aa0ad'], examine: 'Twisted plating. Someone can use it.' },
  circuit: { name: 'Circuit board', value: 28, icon: ['chip', '#4cc46a'], examine: 'Still works. Mostly.' },
  reactor_cell: { name: 'Reactor cell', value: 320, icon: ['cell', '#ffd25a'], examine: 'A sealed power core. Handle with care.' },
  silkweed: { name: 'Silkweed', value: 7, icon: ['weed', '#e8dcb0'], examine: 'Long silvery fibres. Spin it at the loom.' },
  chitin: { name: 'Chitin plate', value: 26, icon: ['chitin', '#8f5bb5'], examine: 'Tough shell plating from something with too many legs.' },
  // refined
  ferrite_ingot: { name: 'Ferrite ingot', value: 14, icon: ['ingot', '#c06a3e'], examine: 'A bar of refined ferrite.' },
  cobalt_ingot: { name: 'Cobalt ingot', value: 50, icon: ['ingot', '#5584dc'], examine: 'A bar of refined cobalt.' },
  xenite_core: { name: 'Xenite core', value: 140, icon: ['ingot', '#6ff0c8'], examine: 'Xenite pressed into a glowing core.' },
  titan_ingot: { name: 'Titanium ingot', value: 230, icon: ['ingot', '#d8dde8'], examine: 'A bar of titanium alloy.' },
  aurium_ingot: { name: 'Aurium ingot', value: 32, icon: ['ingot', '#e8c25a'], examine: 'A gleaming bar of refined aurium.' },
  iridium_ingot: { name: 'Iridium ingot', value: 105, icon: ['ingot', '#b8a8ff'], examine: 'A bar of refined iridium.' },
  emberite_ingot: { name: 'Emberite ingot', value: 320, icon: ['ingot', '#ff7a3a'], examine: 'Glows orange even after it cools.' },
  viridium_ingot: { name: 'Viridium ingot', value: 620, icon: ['ingot', '#4fe08a'], examine: 'A bar of refined viridium.' },
  solarite_core: { name: 'Solarite core', value: 880, icon: ['ingot', '#ffd25a'], examine: 'A core of bottled sunlight.' },
  voidsteel_ingot: { name: 'Voidsteel ingot', value: 1350, icon: ['ingot', '#8a7ab8'], examine: 'Heavy. Cold. Almost alive.' },
  aetherium_ore: { name: 'Aetherium ore', value: 1400, icon: ['ore', '#7ad8ff'], examine: 'It hums at a pitch you feel in your teeth. From Umbra.' },
  umbrite_ore: { name: 'Umbrite ore', value: 2200, icon: ['ore', '#6a4aa8'], examine: 'Darker than the dark around it.' },
  aetherium_ingot: { name: 'Aetherium ingot', value: 3200, icon: ['ingot', '#7ad8ff'], examine: 'Light as air, hard as a star.' },
  umbrite_ingot: { name: 'Umbrite ingot', value: 5000, icon: ['ingot', '#6a4aa8'], examine: 'Swallows the light that touches it.' },
  voidbloom: { name: 'Voidbloom', value: 260, icon: ['flower', '#b48aff'], examine: 'A flower that blooms in total darkness. Cook it.' },
  voidbloom_stew: { name: 'Voidbloom stew', value: 600, heal: 62, icon: ['bowl', '#b48aff'], examine: 'Restores 62 health. Tastes like midnight.' },
  overseer_core: { name: 'Overseer core', value: 40000, slot: 'neck', acc: 16, pow: 14, req: ['attack', 70], icon: ['amulet', '#ff6b4a'], examine: 'The heart of the Rogue Overseer, still warm. Accuracy +16, power +14.' },
  overseer_visor: { name: 'Overseer visor', value: 120000, slot: 'head', def: 48, acc: 14, req: ['defence', 95], icon: ['helmet', '#ffd25a'], examine: 'Sees everything. Armour +48, accuracy +14.' },
  omega_core: { name: 'Omega core', value: 350000, slot: 'neck', acc: 32, pow: 28, def: 8, req: ['attack', 130], icon: ['amulet', '#ff4aff'], examine: 'The last mind of the Derelict. Accuracy +32, power +28, armour +8.' },
  eclipse_crown: { name: 'Eclipse crown', value: 250000, slot: 'head', def: 70, acc: 20, req: ['defence', 140], icon: ['helmet', '#ffd25a'], examine: 'Worn by the Eclipse Empress. Armour +70, accuracy +20.' },
  starcore_ingot: { name: 'Starcore ingot', value: 1900, icon: ['ingot', '#ff9ad8'], examine: 'Forged from the heart of a star.' },
  lumen_thread: { name: 'Lumen thread', value: 280, icon: ['spool', '#a8fff0'], examine: 'Glowing thread for the finest suits.' },
  cryonite_core: { name: 'Cryonite core', value: 470, icon: ['ingot', '#9ee8ff'], examine: 'A frozen core that never thaws.' },
  fiber_spool: { name: 'Fibre spool', value: 18, icon: ['spool', '#e8dcb0'], examine: 'Silkweed spun into thread.' },
  mesh_liner: { name: 'Mesh liner', value: 60, icon: ['fabric', '#b8c8d8'], examine: 'Woven padding that goes under high-tier armour.' },
  // food
  ration: { name: 'Ration pack', value: 6, heal: 5, icon: ['ration', '#e0a040'], examine: 'Restores 5 health. Tastes like cardboard.' },
  medgel: { name: 'Medgel', value: 30, heal: 12, icon: ['gel', '#ff6b8a'], examine: 'Restores 12 health. Stings a bit.' },
  glowcap: { name: 'Glowcap', value: 5, icon: ['mushroom', '#5fd4c4'], examine: 'A glowing fungus. Edible once cooked.' },
  spore_pod: { name: 'Spore pod', value: 18, icon: ['pod', '#b07ae0'], examine: 'Rich, rubbery and faintly sweet.' },
  crawler_meat: { name: 'Crawler meat', value: 12, icon: ['meat', '#c9708a'], examine: 'Raw. Definitely cook this first.' },
  glowcap_stew: { name: 'Glowcap stew', value: 14, heal: 7, icon: ['bowl', '#5fd4c4'], examine: 'Restores 7 health. Glows a little going down.' },
  crawler_steak: { name: 'Crawler steak', value: 30, heal: 11, icon: ['meat', '#9a5a3a'], examine: 'Restores 11 health. Crunchy.' },
  spore_pie: { name: 'Spore pie', value: 55, heal: 18, icon: ['pie', '#b07ae0'], examine: 'Restores 18 health. The crew favourite.' },
  emberroot: { name: 'Emberroot', value: 16, icon: ['weed', '#ff8f3a'], examine: 'A spicy root from the Ember Flats. Roast it.' },
  frostberry: { name: 'Frostberry', value: 30, icon: ['pod', '#9ee8ff'], examine: 'Crunchy little berries that crackle with frost.' },
  roast_emberroot: { name: 'Roast emberroot', value: 40, heal: 15, icon: ['meat', '#ff8f3a'], examine: 'Restores 15 health. Clears the sinuses.' },
  frostberry_tart: { name: 'Frostberry tart', value: 80, heal: 24, icon: ['pie', '#9ee8ff'], examine: 'Restores 24 health. The best food on Kessra.' },
  glowfruit_salad: { name: 'Glowfruit salad', value: 160, heal: 30, icon: ['bowl', '#7dffb0'], examine: 'Restores 30 health. Your teeth glow for an hour.' },
  brute_roast: { name: 'Brute roast', value: 210, heal: 36, icon: ['meat', '#a8784a'], examine: 'Restores 36 health. Worth the chewing.' },
  starbloom_tea: { name: 'Starbloom tea', value: 330, heal: 44, icon: ['bowl', '#ff9ad8'], examine: 'Restores 44 health. Tastes like a sunrise.' },
  burnt_food: { name: 'Burnt food', value: 0, icon: ['burnt', '#3a3036'], examine: 'Charcoal, mostly.' },
  // unique gear
  plasma_cutter: { name: 'Plasma cutter', value: 120, slot: 'weapon', acc: 12, pow: 6, spd: 3, req: ['attack', 5], icon: ['cutter', '#ff6b4a'], examine: 'A mining tool. Also a weapon, if you are brave.' },
  sovereign_blade: { name: 'Sovereign blade', value: 40000, slot: 'weapon', acc: 124, pow: 80, spd: 4, req: ['attack', 95], icon: ['blade', '#ffffff'], examine: 'The Sovereign\'s own sword. It hums with starlight.' },
  sovereign_crown: { name: 'Sovereign crown', value: 40000, slot: 'head', def: 150, req: ['defence', 95], icon: ['helmet', '#ffe08a'], examine: 'The crown of a dead empire. Defence +150.' },
  warden_edge: { name: "Warden's edge", value: 6000, slot: 'weapon', acc: 72, pow: 46, spd: 4, req: ['attack', 55], icon: ['blade', '#dff6ff'], examine: 'A blade of living ice from the Rift Warden.' },
  echo_locket: { name: 'Echo locket', value: 500, slot: 'neck', acc: 6, pow: 4, def: 4, icon: ['amulet', '#c89aff'], examine: 'A shard of the Hollow Queen\'s memory, hung on a cord. It hums when red tiles are near.' },
  queen_carapace: { name: "Queen's carapace", value: 2400, slot: 'body', def: 64, req: ['defence', 35], icon: ['plate', '#b07ae0'], examine: 'Chitin from the Hollow Queen. Light as foam, hard as hull plate.' },
  // rare finds: each gathering action has a small chance of turning one up (see RARES below)
  void_opal: { name: 'Void opal', value: 2500, rare: true, icon: ['gem', '#c89aff'], examine: 'A rare gem with a little galaxy trapped inside. Cut it into an amulet.' },
  sunstone: { name: 'Sunstone', value: 6000, rare: true, icon: ['gem', '#ffb347'], examine: 'A rare gem as warm as a coal. Cut it into an amulet.' },
  verdant_emerald: { name: 'Verdant emerald', value: 12000, rare: true, icon: ['gem', '#4fe08a'], examine: 'A rare gem from deep under Vesper. Cut it into an amulet.' },
  prism_diamond: { name: 'Prism diamond', value: 25000, rare: true, icon: ['gem', '#eaf6ff'], examine: 'Splits light into colours nobody has names for. Very rare.' },
  data_core: { name: 'Lost data core', value: 2000, rare: true, icon: ['core', '#5fd4c4'], examine: 'A rare intact memory core. Fabricators can build it into amulets.' },
  ai_core: { name: 'Sleeping AI core', value: 9000, rare: true, icon: ['core', '#ff6b4a'], examine: 'Something in here is dreaming. Fabricators can build it into amulets.' },
  golden_glowcap: { name: 'Golden glowcap', value: 1500, rare: true, icon: ['mushroom', '#ffd25a'], examine: 'A rare golden mushroom. Cook it into something special.' },
  phoenix_pepper: { name: 'Phoenix pepper', value: 5000, rare: true, icon: ['weed', '#ff4a2a'], examine: 'A rare pepper that smoulders in your hand. Cook it.' },
  moonpetal: { name: 'Moonpetal', value: 14000, rare: true, icon: ['flower', '#e8e0ff'], examine: 'A rare flower that only blooms once a century. Cook it.' },
  precursor_relic: { name: 'Precursor relic', value: 60000, rare: true, icon: ['relic', '#ffe08a'], examine: 'Older than the spacegates. Almost nobody has ever found one.' },
  golden_stew: { name: 'Golden stew', value: 2400, heal: 40, icon: ['bowl', '#ffd25a'], examine: 'Restores 40 health. Fit for a commander.' },
  phoenix_curry: { name: 'Phoenix curry', value: 7500, heal: 60, icon: ['bowl', '#ff4a2a'], examine: 'Restores 60 health. Breathe out carefully.' },
  moonpetal_elixir: { name: 'Moonpetal elixir', value: 20000, heal: 99, icon: ['gel', '#e8e0ff'], examine: 'Restores 99 health. Tastes like a quiet night.' },
  // amulets, cut from rare finds at the fabricator
  delver_amulet: { name: "Delver's amulet", value: 3400, slot: 'neck', evaPct: 2, gatherPct: 5, def: 4, icon: ['amulet', '#e8c25a'], examine: 'A smiling idol hung in a ring of old stone. Gathering success +5%, evasion +2%, armour +4.' },
  opal_amulet: { name: 'Opal amulet', value: 3200, slot: 'neck', acc: 6, pow: 3, def: 4, req: ['defence', 15], icon: ['amulet', '#c89aff'], examine: 'Accuracy +6, power +3, armour +4.' },
  sunstone_amulet: { name: 'Sunstone amulet', value: 9500, slot: 'neck', acc: 14, pow: 7, def: 10, req: ['defence', 40], icon: ['amulet', '#ffb347'], examine: 'Accuracy +14, power +7, armour +10.' },
  emerald_amulet: { name: 'Emerald amulet', value: 24000, slot: 'neck', acc: 24, pow: 12, def: 18, req: ['defence', 60], icon: ['amulet', '#4fe08a'], examine: 'Accuracy +24, power +12, armour +18.' },
  prism_amulet: { name: 'Prism amulet', value: 42000, slot: 'neck', acc: 36, pow: 18, def: 28, req: ['defence', 80], icon: ['amulet', '#eaf6ff'], examine: 'Accuracy +36, power +18, armour +28.' },
  precursor_amulet: { name: 'Precursor amulet', value: 120000, slot: 'neck', acc: 50, pow: 26, def: 40, req: ['defence', 92], icon: ['amulet', '#ffe08a'], examine: 'Accuracy +50, power +26, armour +40. One of a kind, probably.' },
  // metal fibre: ingots drawn into thread at the mesh press, for medium armour
  ferrite_fibre: { name: 'Ferrite fibre', value: 40, icon: ['fibre', '#c06a3e'], examine: 'Ferrite drawn into thread. Weaves into medium armour.' },
  iridium_fibre: { name: 'Iridium fibre', value: 120, icon: ['fibre', '#b8a8ff'], examine: 'Violet metal thread. Weaves into medium armour.' },
  viridium_fibre: { name: 'Viridium fibre', value: 600, icon: ['fibre', '#4fe08a'], examine: 'Living green metal thread.' },
  starcore_fibre: { name: 'Starcore fibre', value: 1500, icon: ['fibre', '#ff9ad8'], examine: 'A thread of starfire.' },
  meteorite: { name: 'Meteorite chunk', value: 900, icon: ['meteor', '#ff9a5a'], examine: 'Still warm from the sky. The forge needs it for sockets and high upgrades. Everyone wants some.' },
  space_carrot: { name: 'Space carrot', value: 400, heal: 60, icon: ['carrot', '#ff8f3a'], examine: 'A gift from a space bunny. Restores 60 health. Crunchy.' },
  credits: { name: 'Credits', value: 1, icon: ['coin', '#ffd25a'], examine: 'Outpost scrip.' },
};

// ---- Crafting ----
export type Station = 'fab' | 'refinery' | 'loom' | 'mesh' | 'galley';
export const STATION_SKILL: Record<Station, SkillId> = { fab: 'fab', refinery: 'refine', loom: 'tailor', mesh: 'tailor', galley: 'cook' };
export interface Recipe { out: ItemId; need: Record<ItemId, number>; lvl: number; xp: number }
export const CRAFT: Record<Station, Recipe[]> = {
  refinery: [
    { out: 'ferrite_ingot', need: { ferrite: 1 }, lvl: 1, xp: 10 },
    { out: 'cobalt_ingot', need: { cobalt: 1 }, lvl: 15, xp: 28 },
    { out: 'xenite_core', need: { xenite: 1 }, lvl: 30, xp: 55 },
    { out: 'titan_ingot', need: { titanium: 1, scrap: 1 }, lvl: 40, xp: 78 },
    { out: 'aurium_ingot', need: { aurium: 1 }, lvl: 8, xp: 17 },
    { out: 'iridium_ingot', need: { iridium: 1 }, lvl: 25, xp: 44 },
    { out: 'emberite_ingot', need: { emberite: 1, scrap: 1 }, lvl: 45, xp: 96 },
    { out: 'cryonite_core', need: { cryonite: 1, circuit: 1 }, lvl: 55, xp: 125 },
    { out: 'viridium_ingot', need: { viridium: 1 }, lvl: 60, xp: 160 },
    { out: 'solarite_core', need: { solarite: 1, circuit: 1 }, lvl: 70, xp: 205 },
    { out: 'voidsteel_ingot', need: { voidsteel: 1, scrap: 2 }, lvl: 80, xp: 260 },
    { out: 'starcore_ingot', need: { starcore: 1, reactor_cell: 1 }, lvl: 90, xp: 330 },
    { out: 'aetherium_ingot', need: { aetherium_ore: 2 }, lvl: 92, xp: 420 },
    { out: 'umbrite_ingot', need: { umbrite_ore: 2, reactor_cell: 1 }, lvl: 97, xp: 560 },
  ],
  fab: [
    { out: 'field_brush', need: { ferrite_ingot: 1, silkweed: 1 }, lvl: 1, xp: 20 },
    { out: 'medgel', need: { scrap: 2, circuit: 1 }, lvl: 10, xp: 32 },
    { out: 'delver_amulet', need: { builder_idol: 1, fragment: 12 }, lvl: 15, xp: 300 },
    { out: 'opal_amulet', need: { void_opal: 1, aurium_ingot: 2 }, lvl: 20, xp: 400 },
    { out: 'sunstone_amulet', need: { sunstone: 1, titan_ingot: 2, data_core: 1 }, lvl: 45, xp: 1200 },
    { out: 'emerald_amulet', need: { verdant_emerald: 1, viridium_ingot: 2, ai_core: 1 }, lvl: 65, xp: 2800 },
    { out: 'prism_amulet', need: { prism_diamond: 1, voidsteel_ingot: 2, ai_core: 1 }, lvl: 85, xp: 5000 },
    { out: 'precursor_amulet', need: { precursor_relic: 1, starcore_ingot: 2, prism_diamond: 1 }, lvl: 95, xp: 9000 },
  ],
  // the mesh press draws ingots into metal fibre and weaves it into medium armour
  mesh: [
    { out: 'ferrite_fibre', need: { ferrite_ingot: 1, fiber_spool: 1 }, lvl: 15, xp: 40 },
    { out: 'iridium_fibre', need: { iridium_ingot: 1, fiber_spool: 1 }, lvl: 35, xp: 90 },
    { out: 'viridium_fibre', need: { viridium_ingot: 1, lumen_thread: 1 }, lvl: 62, xp: 200 },
    { out: 'starcore_fibre', need: { starcore_ingot: 1, lumen_thread: 1 }, lvl: 88, xp: 360 },
  ],
  loom: [
    { out: 'fiber_spool', need: { silkweed: 2 }, lvl: 1, xp: 14 },
    { out: 'mesh_liner', need: { fiber_spool: 2, scrap: 1 }, lvl: 12, xp: 38 },
    { out: 'lumen_thread', need: { lumen_silk: 2 }, lvl: 60, xp: 95 },
  ],
  galley: [
    { out: 'voidbloom_stew', need: { voidbloom: 1 }, lvl: 92, xp: 380 },
    { out: 'glowcap_stew', need: { glowcap: 1 }, lvl: 1, xp: 22 },
    { out: 'crawler_steak', need: { crawler_meat: 1 }, lvl: 12, xp: 48 },
    { out: 'spore_pie', need: { spore_pod: 1, glowcap: 1 }, lvl: 25, xp: 85 },
    { out: 'roast_emberroot', need: { emberroot: 1 }, lvl: 32, xp: 100 },
    { out: 'frostberry_tart', need: { frostberry: 2, glowcap: 1 }, lvl: 45, xp: 150 },
    { out: 'glowfruit_salad', need: { glowfruit: 2 }, lvl: 62, xp: 190 },
    { out: 'brute_roast', need: { brute_meat: 1 }, lvl: 72, xp: 240 },
    { out: 'starbloom_tea', need: { starbloom: 1, glowfruit: 1 }, lvl: 85, xp: 320 },
    { out: 'golden_stew', need: { golden_glowcap: 1, glowcap: 2 }, lvl: 25, xp: 600 },
    { out: 'phoenix_curry', need: { phoenix_pepper: 1, emberroot: 2 }, lvl: 50, xp: 1500 },
    { out: 'moonpetal_elixir', need: { moonpetal: 1, starbloom: 1 }, lvl: 80, xp: 3500 },
  ],
};
export const burnChance = (lvl: number, req: number) => Math.max(.03, .45 - (lvl - req) * .035);

// ---- Armour and weapon sets, generated per tier ----
// share: fraction of the set's total defence; mats: how many of the tier's material; off: level above the tier.
const PIECES: Record<ArmorSlot, { share: number; mats: number; off: number; icon: IconShape }> = {
  hands: { share: .075, mats: 1, off: 0, icon: 'gloves' },
  feet: { share: .075, mats: 1, off: 1, icon: 'boots' },
  head: { share: .2, mats: 2, off: 2, icon: 'helmet' },
  legs: { share: .25, mats: 2, off: 3, icon: 'legs' },
  body: { share: .4, mats: 3, off: 4, icon: 'plate' },
};
interface Tier {
  id: string; name: string; color: string; lvl: number; total: number; mat: ItemId; xpPer: number; station: 'fab' | 'loom' | 'mesh'; weight?: 'medium'; cl?: number;
  names: Record<ArmorSlot, string>; ids?: Partial<Record<ArmorSlot, ItemId>>; extra?: Partial<Record<ArmorSlot | 'weapon', Record<ItemId, number>>>;
  weapon?: { id: ItemId; name: string; icon: IconShape; acc: number; pow: number; spd: number; examine: string; extra?: Record<ItemId, number> };
  gun?: { id: ItemId; name: string; acc: number; pow: number; spd: number; range: number; examine: string; extra?: Record<ItemId, number> };
}
/** The Fabrication level a tier is made at: its equip level, except for the 100+ tiers, which crafting (capped at 99) has to reach sooner. */
const CL = (t: Tier) => t.cl ?? t.lvl;
const TIERS: Tier[] = [
  { id: 'fibre', name: 'Fibre', color: '#d8c8a0', lvl: 1, total: 14, mat: 'fiber_spool', xpPer: 12, station: 'loom',
    names: { head: 'Fibre hood', body: 'Fibre vest', legs: 'Fibre trousers', hands: 'Fibre gloves', feet: 'Fibre boots' } },
  { id: 'ferrite', name: 'Ferrite', color: '#c06a3e', lvl: 1, total: 25, mat: 'ferrite_ingot', xpPer: 14, station: 'fab',
    names: { head: 'Ferrite helmet', body: 'Ferrite plating', legs: 'Ferrite legplates', hands: 'Ferrite gauntlets', feet: 'Ferrite boots' }, ids: { body: 'ferrite_plate' },
    weapon: { id: 'ferrite_blade', name: 'Ferrite blade', icon: 'blade', acc: 6, pow: 4, spd: 4, examine: 'A heavy cleaver of rusty metal.' },
    gun: { id: 'ferrite_pistol', name: 'Scrap pistol', acc: 8, pow: 3, spd: 4, range: 5, examine: 'Bolted together from drone parts. Shoots straight, mostly.', extra: { circuit: 1 } } },
  { id: 'aurium', name: 'Aurium', color: '#e8c25a', lvl: 8, total: 42, mat: 'aurium_ingot', xpPer: 22, station: 'fab',
    names: { head: 'Aurium helmet', body: 'Aurium plating', legs: 'Aurium legplates', hands: 'Aurium gauntlets', feet: 'Aurium boots' },
    weapon: { id: 'aurium_sabre', name: 'Aurium sabre', icon: 'blade', acc: 13, pow: 8, spd: 4, examine: 'Light, bright and surprisingly sharp.' },
    gun: { id: 'aurium_revolver', name: 'Aurium revolver', acc: 15, pow: 6, spd: 4, range: 5, examine: 'Six charges and a lot of shine.', extra: { circuit: 1 } } },
  { id: 'cobalt', name: 'Cobalt', color: '#5584dc', lvl: 15, total: 65, mat: 'cobalt_ingot', xpPer: 34, station: 'fab',
    names: { head: 'Cobalt helmet', body: 'Cobalt plating', legs: 'Cobalt legplates', hands: 'Cobalt gauntlets', feet: 'Cobalt boots' }, ids: { body: 'cobalt_plate' },
    weapon: { id: 'cobalt_blade', name: 'Cobalt blade', icon: 'blade', acc: 20, pow: 12, spd: 4, examine: 'Balanced and sharp.', extra: { circuit: 1 } },
    gun: { id: 'cobalt_carbine', name: 'Cobalt carbine', acc: 22, pow: 10, spd: 4, range: 6, examine: 'A compact pulse carbine. Popular with scouts.', extra: { circuit: 2 } } },
  { id: 'chitin', name: 'Chitin', color: '#8f5bb5', lvl: 20, total: 80, mat: 'chitin', xpPer: 40, station: 'loom',
    names: { head: 'Chitin hood', body: 'Chitin vest', legs: 'Chitin greaves', hands: 'Chitin gloves', feet: 'Chitin boots' },
    extra: { head: { fiber_spool: 1 }, body: { fiber_spool: 2 }, legs: { fiber_spool: 1 }, hands: { fiber_spool: 1 }, feet: { fiber_spool: 1 } } },
  { id: 'iridium', name: 'Iridium', color: '#b8a8ff', lvl: 25, total: 95, mat: 'iridium_ingot', xpPer: 55, station: 'fab',
    names: { head: 'Iridium helmet', body: 'Iridium plating', legs: 'Iridium legplates', hands: 'Iridium gauntlets', feet: 'Iridium boots' },
    extra: { body: { mesh_liner: 1 } },
    weapon: { id: 'iridium_glaive', name: 'Iridium glaive', icon: 'lance', acc: 30, pow: 19, spd: 5, examine: 'A long violet blade on a pole.', extra: { circuit: 1 } },
    gun: { id: 'iridium_smg', name: 'Iridium needler', acc: 32, pow: 15, spd: 3, range: 6, examine: 'Fires a stream of violet needles.', extra: { circuit: 2 } } },
  { id: 'xenite', name: 'Xenite', color: '#6ff0c8', lvl: 30, total: 110, mat: 'xenite_core', xpPer: 70, station: 'fab',
    names: { head: 'Xenite visor', body: 'Xenite shell', legs: 'Xenite legplates', hands: 'Xenite gauntlets', feet: 'Xenite boots' }, ids: { body: 'xenite_shell' },
    extra: { body: { mesh_liner: 1 }, legs: { mesh_liner: 1 } },
    weapon: { id: 'xenite_lance', name: 'Xenite lance', icon: 'lance', acc: 38, pow: 24, spd: 5, examine: 'It sings when it hits.', extra: { circuit: 2 } },
    gun: { id: 'xenite_rifle', name: 'Xenite rifle', acc: 40, pow: 20, spd: 5, range: 7, examine: 'Fires shards of charged crystal.', extra: { circuit: 3 } } },
  { id: 'titan', name: 'Titanium', color: '#d8dde8', lvl: 40, total: 150, mat: 'titan_ingot', xpPer: 100, station: 'fab',
    names: { head: 'Titanium helm', body: 'Titanium plating', legs: 'Titanium legplates', hands: 'Titanium gauntlets', feet: 'Titanium boots' },
    extra: { body: { mesh_liner: 1, reactor_cell: 1 }, legs: { mesh_liner: 1 }, head: { mesh_liner: 1 } },
    weapon: { id: 'titan_maul', name: 'Titanium maul', icon: 'maul', acc: 50, pow: 33, spd: 5, examine: 'One swing and the argument is over.', extra: { reactor_cell: 1, circuit: 2 } },
    gun: { id: 'titan_railgun', name: 'Titanium railgun', acc: 54, pow: 28, spd: 6, range: 8, examine: 'Slow to charge. Nothing survives the second shot.', extra: { reactor_cell: 1, circuit: 3 } } },
  { id: 'emberite', name: 'Emberite', color: '#ff7a3a', lvl: 45, total: 185, mat: 'emberite_ingot', xpPer: 130, station: 'fab',
    names: { head: 'Emberite helm', body: 'Emberite plating', legs: 'Emberite legplates', hands: 'Emberite gauntlets', feet: 'Emberite boots' },
    extra: { body: { mesh_liner: 2, reactor_cell: 1 }, legs: { mesh_liner: 1 }, head: { mesh_liner: 1 } },
    weapon: { id: 'emberite_axe', name: 'Emberite cleaver', icon: 'maul', acc: 60, pow: 39, spd: 5, examine: 'It leaves a trail of sparks.', extra: { reactor_cell: 1, circuit: 2 } },
    gun: { id: 'emberite_cannon', name: 'Emberite flamer', acc: 62, pow: 33, spd: 5, range: 6, examine: 'Short range, terrible heat.', extra: { reactor_cell: 1, circuit: 3 } } },
  { id: 'cryonite', name: 'Cryonite', color: '#9ee8ff', lvl: 55, total: 225, mat: 'cryonite_core', xpPer: 170, station: 'fab',
    names: { head: 'Cryonite visor', body: 'Cryonite shell', legs: 'Cryonite legplates', hands: 'Cryonite gauntlets', feet: 'Cryonite boots' },
    extra: { body: { mesh_liner: 2, reactor_cell: 2 }, legs: { mesh_liner: 2, reactor_cell: 1 }, head: { mesh_liner: 1, reactor_cell: 1 } },
    weapon: { id: 'cryonite_lance', name: 'Cryonite lance', icon: 'lance', acc: 68, pow: 44, spd: 4, examine: 'Every hit freezes a little deeper.', extra: { reactor_cell: 2, circuit: 3 } },
    gun: { id: 'cryonite_rifle', name: 'Cryonite rifle', acc: 70, pow: 38, spd: 5, range: 8, examine: 'Its shots hang in the air like frost.', extra: { reactor_cell: 2, circuit: 4 } } },
  { id: 'viridium', name: 'Viridium', color: '#4fe08a', lvl: 60, total: 265, mat: 'viridium_ingot', xpPer: 210, station: 'fab',
    names: { head: 'Viridium helm', body: 'Viridium plating', legs: 'Viridium legplates', hands: 'Viridium gauntlets', feet: 'Viridium boots' },
    extra: { body: { mesh_liner: 2, reactor_cell: 1 }, legs: { mesh_liner: 1 } },
    weapon: { id: 'viridium_blade', name: 'Viridium blade', icon: 'blade', acc: 80, pow: 51, spd: 4, examine: 'Grows a fresh edge overnight.', extra: { reactor_cell: 1, circuit: 2 } },
    gun: { id: 'viridium_rifle', name: 'Viridium rifle', acc: 82, pow: 45, spd: 4, range: 7, examine: 'Spits green bolts that hiss on impact.', extra: { reactor_cell: 1, circuit: 3 } } },
  { id: 'lumen', name: 'Lumen', color: '#a8fff0', lvl: 65, total: 280, mat: 'lumen_thread', xpPer: 220, station: 'loom',
    names: { head: 'Lumen hood', body: 'Lumen robe', legs: 'Lumen leggings', hands: 'Lumen gloves', feet: 'Lumen boots' },
    extra: { body: { mesh_liner: 2 }, legs: { mesh_liner: 1 }, head: { chitin: 2 } } },
  { id: 'solarite', name: 'Solarite', color: '#ffd25a', lvl: 70, total: 305, mat: 'solarite_core', xpPer: 260, station: 'fab',
    names: { head: 'Solarite crown', body: 'Solarite plating', legs: 'Solarite legplates', hands: 'Solarite gauntlets', feet: 'Solarite boots' },
    extra: { body: { mesh_liner: 2, reactor_cell: 2 }, legs: { mesh_liner: 1, reactor_cell: 1 }, head: { reactor_cell: 1 } },
    weapon: { id: 'solarite_lance', name: 'Solarite lance', icon: 'lance', acc: 88, pow: 56, spd: 4, examine: 'Bright enough to blind.', extra: { reactor_cell: 2, circuit: 3 } },
    gun: { id: 'solarite_cannon', name: 'Solarite cannon', acc: 90, pow: 50, spd: 5, range: 8, examine: 'Fires a beam of captured sunlight.', extra: { reactor_cell: 2, circuit: 4 } } },
  { id: 'voidsteel', name: 'Voidsteel', color: '#8a7ab8', lvl: 80, total: 350, mat: 'voidsteel_ingot', xpPer: 320, station: 'fab',
    names: { head: 'Voidsteel helm', body: 'Voidsteel plating', legs: 'Voidsteel legplates', hands: 'Voidsteel gauntlets', feet: 'Voidsteel boots' },
    extra: { body: { lumen_thread: 2, reactor_cell: 2 }, legs: { lumen_thread: 1, reactor_cell: 1 }, head: { lumen_thread: 1 } },
    weapon: { id: 'voidsteel_maul', name: 'Voidsteel maul', icon: 'maul', acc: 96, pow: 62, spd: 5, examine: 'Things it hits are briefly not there.', extra: { reactor_cell: 2, circuit: 4 } },
    gun: { id: 'voidsteel_railgun', name: 'Voidsteel railgun', acc: 98, pow: 55, spd: 5, range: 9, examine: 'The slug arrives before the sound.', extra: { reactor_cell: 2, circuit: 5 } } },
  // medium armour: metal fibre woven at the mesh press (Tailoring 15 and up)
  { id: 'meshweave', name: 'Meshweave', color: '#b08a6a', lvl: 15, total: 58, mat: 'ferrite_fibre', xpPer: 36, station: 'mesh', weight: 'medium',
    names: { head: 'Meshweave cowl', body: 'Meshweave jerkin', legs: 'Meshweave chaps', hands: 'Meshweave wraps', feet: 'Meshweave boots' } },
  { id: 'alloyweave', name: 'Alloyweave', color: '#a898e8', lvl: 35, total: 125, mat: 'iridium_fibre', xpPer: 80, station: 'mesh', weight: 'medium',
    names: { head: 'Alloyweave cowl', body: 'Alloyweave jerkin', legs: 'Alloyweave chaps', hands: 'Alloyweave wraps', feet: 'Alloyweave boots' }, extra: { body: { mesh_liner: 1 } } },
  { id: 'verdweave', name: 'Verdweave', color: '#5fd49a', lvl: 62, total: 262, mat: 'viridium_fibre', xpPer: 200, station: 'mesh', weight: 'medium',
    names: { head: 'Verdweave cowl', body: 'Verdweave jerkin', legs: 'Verdweave chaps', hands: 'Verdweave wraps', feet: 'Verdweave boots' }, extra: { body: { mesh_liner: 2 } } },
  { id: 'starweave', name: 'Starweave', color: '#ffb8e0', lvl: 88, total: 372, mat: 'starcore_fibre', xpPer: 380, station: 'mesh', weight: 'medium',
    names: { head: 'Starweave cowl', body: 'Starweave jerkin', legs: 'Starweave chaps', hands: 'Starweave wraps', feet: 'Starweave boots' }, extra: { body: { lumen_thread: 2, reactor_cell: 1 } } },
  // Umbra (levels 100–150): made at Fabrication 92+ but worn from 105 and 125
  { id: 'aetherium', name: 'Aetherium', color: '#7ad8ff', lvl: 105, cl: 92, total: 450, mat: 'aetherium_ingot', xpPer: 460, station: 'fab',
    names: { head: 'Aetherium helm', body: 'Aetherium plating', legs: 'Aetherium legplates', hands: 'Aetherium gauntlets', feet: 'Aetherium boots' },
    extra: { body: { reactor_cell: 3 }, legs: { reactor_cell: 2 }, head: { reactor_cell: 1 } },
    weapon: { id: 'aetherium_halberd', name: 'Aetherium halberd', icon: 'lance', acc: 120, pow: 78, spd: 4, examine: 'Sings as it swings.', extra: { reactor_cell: 3, circuit: 5 } },
    gun: { id: 'aetherium_lance', name: 'Aetherium beamcaster', acc: 122, pow: 70, spd: 4, range: 9, examine: 'A beam of pure cold light.', extra: { reactor_cell: 3, circuit: 6 } } },
  { id: 'umbrite', name: 'Umbrite', color: '#6a4aa8', lvl: 125, cl: 97, total: 520, mat: 'umbrite_ingot', xpPer: 600, station: 'fab',
    names: { head: 'Umbrite visor', body: 'Umbrite carapace', legs: 'Umbrite legplates', hands: 'Umbrite gauntlets', feet: 'Umbrite boots' },
    extra: { body: { reactor_cell: 4, lumen_thread: 2 }, legs: { reactor_cell: 3 }, head: { reactor_cell: 2 } },
    weapon: { id: 'umbrite_reaver', name: 'Umbrite reaver', icon: 'blade', acc: 136, pow: 88, spd: 4, examine: 'Cuts shadows as easily as steel.', extra: { reactor_cell: 4, circuit: 6 } },
    gun: { id: 'umbrite_annihilator', name: 'Umbrite annihilator', acc: 138, pow: 79, spd: 4, range: 9, examine: 'Fires slivers of nothing.', extra: { reactor_cell: 4, circuit: 7 } } },
  { id: 'starcore', name: 'Starcore', color: '#ff9ad8', lvl: 90, total: 400, mat: 'starcore_ingot', xpPer: 400, station: 'fab',
    names: { head: 'Starcore visor', body: 'Starcore shell', legs: 'Starcore legplates', hands: 'Starcore gauntlets', feet: 'Starcore boots' },
    extra: { body: { lumen_thread: 3, reactor_cell: 3 }, legs: { lumen_thread: 2, reactor_cell: 2 }, head: { lumen_thread: 1, reactor_cell: 1 } },
    weapon: { id: 'starcore_sword', name: 'Starcore sword', icon: 'blade', acc: 106, pow: 69, spd: 4, examine: 'Burns white at the edge.', extra: { reactor_cell: 3, circuit: 5 } },
    gun: { id: 'starcore_lance', name: 'Starcore beam', acc: 108, pow: 61, spd: 4, range: 9, examine: 'A thin line of starfire.', extra: { reactor_cell: 3, circuit: 6 } } },
];
export const GEAR_SETS: { id: string; name: string; lvl: number; color: string; pieces: ItemId[] }[] = [];
for (const t of TIERS) {
  const pieces: ItemId[] = [];
  const value = BASE_ITEMS[t.mat].value;
  const weight = t.weight ?? (t.station === 'fab' ? 'heavy' : 'light');
  // a plain metal bracelet for every metal
  if (t.station === 'fab') {
    BASE_ITEMS[`${t.id}_band`] = { name: `${t.name} band`, value: Math.round(value * 1.6), slot: 'wrist', acc: Math.max(1, Math.round(t.total * .04)), pow: Math.max(1, Math.round(t.total * .03)), def: Math.max(1, Math.round(t.total * .03)), req: ['defence', t.lvl], icon: ['band', t.color], examine: `A ${t.name.toLowerCase()} bracelet. A little accuracy, power and armour.` };
    CRAFT.fab.push({ out: `${t.id}_band`, need: { [t.mat]: 1, ...(t.lvl >= 40 ? { circuit: 1 } : {}) }, lvl: Math.min(99, CL(t) + 2), xp: t.xpPer });
  }
  if (t.weapon) {
    const w = t.weapon;
    BASE_ITEMS[w.id] = { name: w.name, value: Math.round(value * 2 * 1.8), slot: 'weapon', acc: w.acc, pow: w.pow, spd: w.spd, req: ['attack', t.lvl], icon: [w.icon, t.color], examine: w.examine };
    CRAFT[t.station].push({ out: w.id, need: { [t.mat]: 2, ...(w.extra || {}) }, lvl: CL(t) === 1 ? 1 : Math.min(99, CL(t) + 1), xp: t.xpPer * 2 });
    pieces.push(w.id);
    // a two-handed greatsword: much harder hits, slower, and no shield
    const gid = `${t.id}_greatsword`, gname = `${t.name === 'Titanium' ? 'Titanium' : t.name} greatsword`;
    BASE_ITEMS[gid] = { name: gname, value: Math.round(value * 3 * 1.8), slot: 'weapon', twoHand: true, acc: Math.round(w.acc * 1.1), pow: Math.round(w.pow * 1.5), spd: 5, req: ['attack', t.lvl], icon: ['greatsword', t.color], examine: `Two-handed. Slow, but every swing also hits the enemies beside and in front of you. Power +${Math.round(w.pow * 1.5)}.` };
    CRAFT[t.station].push({ out: gid, need: { [t.mat]: 3, ...(w.extra || {}) }, lvl: Math.min(99, CL(t) + 3), xp: t.xpPer * 3 });
    // a dagger for the offhand: strikes alongside your main blade
    const did = `${t.id}_dagger`, dacc = Math.round(w.acc * .8), dpow = Math.round(w.pow * .6);
    BASE_ITEMS[did] = { name: `${t.name} dagger`, value: Math.round(value * 1.8), slot: 'off', dagger: true, acc: dacc, pow: dpow, spd: 4, req: ['attack', t.lvl], icon: ['dagger', t.color], examine: `Offhand weapon. Strikes alongside a one-handed melee weapon. Accuracy +${dacc}, power +${dpow}.` };
    CRAFT[t.station].push({ out: did, need: { [t.mat]: 1 }, lvl: Math.min(99, CL(t) + 1), xp: t.xpPer });
    pieces.push(did);
    // a shield for the offhand
    const sid = `${t.id}_shield`, sdef = Math.max(2, Math.round(t.total * .22));
    BASE_ITEMS[sid] = { name: `${t.name} shield`, value: Math.round(value * 2 * 1.6), slot: 'off', def: sdef, weight: 'heavy', req: ['defence', t.lvl], icon: ['shield', t.color], examine: `Offhand. Armour +${sdef}. Can't be used with a two-handed weapon.` };
    CRAFT[t.station].push({ out: sid, need: { [t.mat]: 2 }, lvl: Math.min(99, CL(t) + 2), xp: t.xpPer * 2 });
    pieces.push(gid, sid);
  }
  if (t.gun) {
    const g = t.gun;
    BASE_ITEMS[g.id] = { name: g.name, value: Math.round(value * 2 * 1.9), slot: 'weapon', acc: g.acc, pow: g.pow, spd: g.spd, range: g.range, req: ['ranged', t.lvl], icon: ['gun', t.color], examine: g.examine };
    CRAFT[t.station].push({ out: g.id, need: { [t.mat]: 2, ...(g.extra || {}) }, lvl: Math.min(99, CL(t) + 2), xp: t.xpPer * 2 });
    // two-handed guns: a longrifle for range and big hits, a flamethrower that scorches a crowd up close
    const rid = `${t.id}_longrifle`, racc = Math.round(g.acc * 1.2), rpow = Math.round(g.pow * 1.4);
    BASE_ITEMS[rid] = { name: `${t.name} longrifle`, value: Math.round(value * 3 * 1.9), slot: 'weapon', twoHand: true, acc: racc, pow: rpow, spd: 6, range: g.range + 3, req: ['ranged', t.lvl + 3], icon: ['rifle', t.color], examine: `Two-handed. Slow, long range (${g.range + 3} tiles), hits hard. Power +${rpow}.` };
    CRAFT[t.station].push({ out: rid, need: { [t.mat]: 3, ...(g.extra || {}) }, lvl: Math.min(99, CL(t) + 4), xp: t.xpPer * 3 });
    const fid = `${t.id}_flamethrower`, fpow = Math.round(g.pow * 1.15);
    BASE_ITEMS[fid] = { name: `${t.name} flamethrower`, value: Math.round(value * 3 * 1.9), slot: 'weapon', twoHand: true, splash: true, acc: Math.round(g.acc * 1.05), pow: fpow, spd: 4, range: 3, req: ['ranged', t.lvl + 5], icon: ['flamer', t.color], examine: `Two-handed. Short range (3 tiles); the flames also scorch everything next to your target. Power +${fpow}.` };
    CRAFT[t.station].push({ out: fid, need: { [t.mat]: 3, reactor_cell: t.lvl >= 25 ? 1 : 0, ...(g.extra || {}) }, lvl: Math.min(99, CL(t) + 6), xp: t.xpPer * 3 });
    pieces.push(rid, fid);
    // an offhand targeting sight for gunners
    const cid = `${t.id}_sight`, cacc = Math.round(g.acc * .3), cdef = Math.max(1, Math.round(t.total * .05));
    BASE_ITEMS[cid] = { name: `${t.name} sight`, value: Math.round(value * 1.9), slot: 'off', acc: cacc, def: cdef, req: ['ranged', t.lvl], icon: ['scope', t.color], examine: `Offhand targeting sight. Ranged accuracy +${cacc}, armour +${cdef}.` };
    CRAFT[t.station].push({ out: cid, need: { [t.mat]: 1, circuit: 1 }, lvl: Math.min(99, CL(t) + 2), xp: t.xpPer });
    pieces.push(g.id, cid);
  }
  if (weight === 'medium') {
    const tid = `${t.id}_targe`, tdef = Math.max(2, Math.round(t.total * .16));
    BASE_ITEMS[tid] = { name: `${t.name} targe`, value: Math.round(value * 2 * 1.6), slot: 'off', def: tdef, eva: 3, weight: 'medium', req: ['defence', t.lvl], icon: ['targe', t.color], examine: `Offhand. Armour +${tdef}, evasion +3%.` };
    CRAFT[t.station].push({ out: tid, need: { [t.mat]: 2 }, lvl: Math.min(99, CL(t) + 2), xp: t.xpPer * 2 });
    pieces.push(tid);
  }
  for (const s of ARMOR_SLOTS) {
    const p = PIECES[s], id = t.ids?.[s] ?? `${t.id}_${s}`, def = Math.max(1, Math.round(t.total * p.share));
    BASE_ITEMS[id] = { name: t.names[s], value: Math.round(value * p.mats * 1.6), slot: s, def, weight, req: ['defence', t.lvl], icon: [p.icon, t.color], examine: `${t.name} armour (${weight}). Defence +${def}.` };
    CRAFT[t.station].push({ out: id, need: { [t.mat]: p.mats, ...(t.extra?.[s] || {}) }, lvl: Math.min(99, CL(t) + p.off), xp: t.xpPer * p.mats });
    pieces.push(id);
  }
  GEAR_SETS.push({ id: t.id, name: t.name, lvl: t.lvl, color: t.color, pieces });
}
for (const list of Object.values(CRAFT)) list.sort((a, b) => a.lvl - b.lvl);

for (const list of Object.values(CRAFT)) for (const r of list) for (const k of Object.keys(r.need)) if (!r.need[k]) delete r.need[k];

// ---- Gems ----
// Socketed into weapons. Merge three of a tier into one of the next.
export type GemType = 'luck' | 'fury' | 'focus' | 'guard' | 'insight';
export const GEMS: Record<GemType, { name: string; color: string; stat: string; vals: number[] }> = {
  luck: { name: 'Fortune', color: '#7dffb0', stat: 'luck', vals: [2, 4, 6, 8, 12] },
  fury: { name: 'Fury', color: '#ff4a4a', stat: 'damage', vals: [2, 3, 5, 7, 10] },
  focus: { name: 'Focus', color: '#6ab8ff', stat: 'accuracy', vals: [3, 5, 8, 11, 15] },
  guard: { name: 'Bulwark', color: '#ffd25a', stat: 'damage reduction', vals: [1, 2, 3, 4, 6] },
  insight: { name: 'Insight', color: '#c89aff', stat: 'xp in every skill', vals: [2, 3, 5, 7, 10] }, // only ever found by luck while mining
};
export const GEM_TIERS = ['Chipped', 'Flawed', 'Clear', 'Flawless', 'Radiant'];
for (const [t, g] of Object.entries(GEMS) as [GemType, (typeof GEMS)[GemType]][]) g.vals.forEach((v, i) => {
  BASE_ITEMS[`gem_${t}_${i + 1}`] = { name: `${GEM_TIERS[i]} ${g.name} gem`, value: 300 * 3 ** i, icon: ['gem', g.color], examine: `Socket it into a weapon at the fabricator: +${v}% ${g.stat}.${i < 4 ? ' Merge three into one of the next tier.' : ''}` };
});
// ---- Skill tanks: worn on the back. Earned at level 99 in a skill (or by a great deed), then bought at the Hall of Tanks ----
export interface TankDef { id: ItemId; name: string; color: string; price: number; what: string; check: (s: PlayerSave) => boolean; perk: string }
const SKILL_TANK_PERK: Partial<Record<SkillId, [Partial<ItemDef>, string]>> = {
  attack: [{ acc: 10 }, 'Accuracy +10'], strength: [{ pow: 10 }, 'Power +10'], defence: [{ def: 14 }, 'Armour +14'], ranged: [{ acc: 8, pow: 4 }, 'Accuracy +8, power +4'],
  hull: [{ regen: 1 }, 'Heals 1 health every 5 ticks'], agility: [{ evaPct: 3 }, 'Evasion +3%'],
  mining: [{}, '10% chance of a second ore'], forage: [{}, '10% chance of a second harvest'], salvage: [{}, '10% chance of a second haul'],
  refine: [{}, '10% chance to keep your materials'], fab: [{}, '10% chance to keep your materials'], tailor: [{}, '10% chance to keep your materials'], cook: [{}, '10% chance to keep your ingredients'],
  bounty: [{}, '+3 points for every bounty'], hydro: [{}, '+1 crop from every harvest'], arch: [{}, '10% chance of a second find'],
};
const TANK_COLORS = ['#ff6b4a', '#ffb35a', '#6ab8ff', '#7dffb0', '#ff5a7a', '#8ad8ff', '#c06a3e', '#5fd4c4', '#9aa0ad', '#e8a050', '#ffd25a', '#e0c8ff', '#ff9a5a', '#ff4a6a', '#7dd87a', '#b48aff'];
export const TANKS: TankDef[] = [];
SKILLS.forEach(([k, n], i) => {
  const [stats, perk] = SKILL_TANK_PERK[k] ?? [{}, ''];
  TANKS.push({ id: `tank_${k}`, name: `${n} tank`, color: TANK_COLORS[i % TANK_COLORS.length], price: 99000, what: `Reach level 99 in ${n}.`, check: s => levelOf(s.xp[k], k) >= 99, perk: `Armour +6. ${perk}` });
  BASE_ITEMS[`tank_${k}`] = { name: `${n} tank`, value: 99000, slot: 'back', def: 6 + (stats.def ?? 0), acc: stats.acc, pow: stats.pow, regen: stats.regen, evaPct: stats.evaPct, tank: `tank_${k}`, icon: ['tank', TANK_COLORS[i % TANK_COLORS.length]], examine: `Worn only by pilots who mastered ${n}. Armour +6. ${perk}.` };
});
const SPECIAL_TANKS: [string, string, string, number, string, Partial<ItemDef>, (s: PlayerSave) => boolean][] = [
  ['tank_quest', 'Storyteller tank', '#e8dcb0', 250000, 'Complete every quest.', { def: 10, xpPct: 3 }, s => Object.keys(s.quests).length > 0 && STORY_QUESTS().every(q => s.quests[q]?.done)],
  ['tank_collector', "Collector's tank", '#ffd25a', 500000, 'Fill 40 collection log slots.', { def: 8, luck: 6 }, s => Object.values(s.clog).filter(v => v > 0).length >= 40],
  ['tank_max', 'Max tank', '#ffffff', 990000, 'Reach level 99 in every skill.', { def: 14, acc: 12, pow: 12, luck: 3, xpPct: 3 }, s => SKILLS.every(([k]) => levelOf(s.xp[k], k) >= 99)],
  ['tank_legend', 'Legend tank', '#ff5a7a', 1500000, 'Reach level 150 in Attack, Strength, Defence, Ranged and Health.', { def: 20, acc: 20, pow: 20 }, s => (['attack', 'strength', 'defence', 'ranged', 'hull'] as SkillId[]).every(k => levelOf(s.xp[k], k) >= 150)],
  ['tank_comp', 'Completionist tank', '#c89aff', 2500000, 'Earn every achievement.', { def: 18, acc: 15, pow: 15, luck: 5, xpPct: 5, regen: 1 }, s => s.ach.length >= ACH_COUNT()],
];
for (const [id, name, color, price, what, st, check] of SPECIAL_TANKS) {
  const perk = [st.acc ? `accuracy +${st.acc}` : '', st.pow ? `power +${st.pow}` : '', `armour +${st.def}`, st.luck ? `luck +${st.luck}%` : '', st.xpPct ? `combat xp +${st.xpPct}%` : '', st.regen ? 'slow healing' : ''].filter(Boolean).join(', ');
  TANKS.push({ id, name, color, price, what, check, perk: perk[0].toUpperCase() + perk.slice(1) + (id === 'tank_max' || id === 'tank_comp' ? '. Also every skill tank\'s bonus' : '') });
  BASE_ITEMS[id] = { name, value: price, slot: 'back', ...st, tank: id, icon: ['tank', color], examine: `${what} ${perk[0].toUpperCase() + perk.slice(1)}.` };
}
/** Filled in by quests.ts and extras.ts, which load after this file. */
let storyQuests: string[] = [], achCount = 999;
const STORY_QUESTS = () => storyQuests, ACH_COUNT = () => achCount;
export function setTankRefs(quests: string[], achievements: number) { storyQuests = quests; achCount = achievements; }
export const tankOk = (s: PlayerSave, id: ItemId) => { const t = TANKS.find(x => x.id === ITEMS[id]?.tank); return !t || t.check(s); };
/** Skill tank perks for skilling: your own tank, or a Max or Completionist tank. */
export const hasTank = (s: PlayerSave, k: SkillId) => s.eq.back === `tank_${k}` || s.eq.back === 'tank_max' || s.eq.back === 'tank_comp';

// ---- Bracelets: worn on the wrist ----
const BANDS: [ItemId, string, string, number, Partial<ItemDef>, Record<ItemId, number>, string][] = [
  ['band_fortune', 'Band of Fortune', '#7dffb0', 55, { luck: 6 }, { titan_ingot: 3, gem_luck_3: 1 }, 'Luck +6%'],
  ['band_insight', 'Band of Precision', '#8ad8ff', 60, { acc: 14 }, { emberite_ingot: 3, gem_focus_2: 1 }, 'Accuracy +14'],
  ['band_swift', 'Band of the Wind', '#e0f0ff', 70, { evaPct: 4 }, { viridium_ingot: 3, gem_focus_3: 1 }, 'Evasion +4%'],
  ['band_vigour', 'Band of Vigour', '#ff7a9a', 75, { regen: 1 }, { viridium_ingot: 3, gem_guard_3: 1 }, 'Heals 1 health every 5 ticks'],
  ['band_wrath', 'Band of Wrath', '#ff5a4a', 85, { dmgPct: 5 }, { voidsteel_ingot: 3, gem_fury_3: 1 }, 'Damage +5%'],
  ['band_eclipse', 'Eclipse band', '#ffd25a', 97, { dmgPct: 4, luck: 4, evaPct: 2 }, { umbrite_ingot: 3, gem_fury_4: 1, gem_luck_4: 1 }, 'Damage +4%, luck +4%, evasion +2%'],
];
for (const [id, name, color, lvl, st, need, perk] of BANDS) {
  BASE_ITEMS[id] = { name, value: Math.round(Object.entries(need).reduce((a, [i, n]) => a + (BASE_ITEMS[i]?.value ?? 2000) * n, 0) * 1.3), slot: 'wrist', ...st, icon: ['band', color], examine: `A bracelet set with a gem. ${perk}.` };
  CRAFT.fab.push({ out: id, need, lvl, xp: lvl * 12 });
}
// ---- Boss amulets and bracelets (the only gear with an xp boost), and rare charms from ordinary enemies ----
const fx = (it: Partial<ItemDef>) => [it.acc ? `accuracy +${it.acc}` : '', it.pow ? `power +${it.pow}` : '', it.def ? `armour +${it.def}` : '', it.twice ? `${it.twice}% chance to strike twice` : '', it.leech ? `heals ${it.leech}% of the damage you deal` : '', it.teleDr ? `${it.teleDr}% less damage from red tiles` : '',
  it.evaPct ? `evasion +${it.evaPct}%` : '', it.dmgPct ? `damage +${it.dmgPct}%` : '', it.luck ? `luck +${it.luck}%` : '', it.regen ? 'heals slowly' : '', it.credPct ? `+${it.credPct}% credits from kills` : '', it.gatherPct ? `+${it.gatherPct}% gathering success` : '',
  it.xpPct ? `+${it.xpPct}% xp in every skill` : '', it.skillXp ? `+${it.skillXp[1]}% ${SKILL_NAME[it.skillXp[0]]} xp` : ''].filter(Boolean).join(', ');
export const BOSS_GEAR: [ItemId, string, 'neck' | 'wrist', string, Partial<ItemDef>, string][] = [
  ['queen_locket', "Hollow Queen's locket", 'neck', '#c89aff', { acc: 18, pow: 10, def: 10, leech: 3, skillXp: ['forage', 4] }, 'Spun from the Queen\'s glowing thread.'],
  ['warden_eye', "Warden's eye", 'neck', '#9ee8ff', { acc: 22, pow: 12, def: 12, teleDr: 10, xpPct: 2 }, 'It still sees the red tiles coming.'],
  ['hydra_fang', 'Hydra fang necklace', 'neck', '#7dffb0', { acc: 30, pow: 18, def: 16, twice: 4 }, 'Three fangs, one for each head.'],
  ['sovereign_seal', "Sovereign's seal", 'neck', '#ffd25a', { acc: 40, pow: 24, def: 24, luck: 3, xpPct: 3 }, 'The seal of a fallen ruler.'],
  ['empress_tear', "Empress's tear", 'neck', '#ffe08a', { acc: 56, pow: 32, def: 36, twice: 6, leech: 3 }, 'A drop of the eaten sun.'],
  ['chitin_cuff', 'Chitin cuff', 'wrist', '#b07ae0', { def: 8, regen: 1, skillXp: ['forage', 5] }, 'Hollow Queen chitin, warm to the touch.'],
  ['rift_bangle', 'Rift bangle', 'wrist', '#8ad8ff', { evaPct: 3, skillXp: ['agility', 5] }, 'It flickers in and out of the world.'],
  ['hydra_coil', 'Hydra coil', 'wrist', '#5fd47a', { regen: 1, dmgPct: 2, skillXp: ['cook', 5] }, 'It tightens when you are hungry.'],
  ['sovereign_band', "Sovereign's band", 'wrist', '#ffd25a', { dmgPct: 4, xpPct: 3 }, 'Gold that remembers a crown.'],
  ['eclipse_cuff', 'Eclipse cuff', 'wrist', '#ffb35a', { dmgPct: 3, luck: 3, xpPct: 4 }, 'Black gold with a burning rim.'],
  ['titan_cuff', 'Behemoth cuff', 'wrist', '#c06a3e', { def: 12, skillXp: ['mining', 6] }, 'A ring of the Behemoth\'s molten hide.'],
  ['tide_band', 'Leviathan band', 'wrist', '#6ab8ff', { evaPct: 2, skillXp: ['salvage', 6] }, 'Cold as the deep dark.'],
  ['wyrm_bangle', 'Starwyrm bangle', 'wrist', '#ff9ad8', { dmgPct: 3, skillXp: ['fab', 6] }, 'Starfire, bent into a ring.'],
];
export const CHARMS: [ItemId, string, string, number, number, Partial<ItemDef>][] = [
  ['scavenger_charm', "Scavenger's charm", '#c8a050', 0, 30, { credPct: 15 }],
  ['prospector_charm', "Prospector's charm", '#e0a050', 30, 60, { gatherPct: 6 }],
  ['hunter_charm', "Hunter's charm", '#ff6b4a', 60, 95, { acc: 14, pow: 8, dmgPct: 2 }],
  ['void_charm', 'Void charm', '#b48aff', 95, 999, { evaPct: 3, teleDr: 6, acc: 10 }],
];
for (const [id, name, slot, color, st, ex] of BOSS_GEAR) BASE_ITEMS[id] = { name, value: 40000, slot, ...st, rare: true, icon: [slot === 'neck' ? 'amulet' : 'band', color], examine: `${ex} ${fx(st)[0].toUpperCase() + fx(st).slice(1)}. (A boss drop.)` };
for (const [id, name, color, , , st] of CHARMS) BASE_ITEMS[id] = { name, value: 15000, slot: 'neck', ...st, rare: true, icon: ['amulet', color], examine: `A lucky charm, very rarely carried by ordinary enemies. ${fx(st)[0].toUpperCase() + fx(st).slice(1)}.` };
// ---- Job scrolls: read one to claim a limited job, if a place is free ----
for (const [id, name, col, epic] of [['scroll_bulwark', 'Bulwark', '#c89aff', 'Vanguard'], ['scroll_lifeweaver', 'Lifeweaver', '#c89aff', 'Medic'], ['scroll_artificer', 'Artificer', '#c89aff', 'Engineer'], ['scroll_pathfinder', 'Pathfinder', '#c89aff', 'Scout'], ['scroll_deadeye', 'Deadeye', '#c89aff', 'Marksman'], ['scroll_voidwalker', 'Void Walker', '#ffb35a', ''], ['scroll_lightwarden', 'Warden of Light', '#ffb35a', '']] as const)
  BASE_ITEMS[id] = { name: `${name} scroll`, value: epic ? 250000 : 1000000, rare: true, icon: ['scroll', col], examine: epic ? `An Epic job scroll. A ${epic} who reads it becomes a ${name}, if one of the 3 places is free.` : `A Legendary job scroll. Read it to become a ${name}, if a place is free.` };
// ---- Pets: very rare companions ----
export const PETS: Record<string, { name: string; color: string; kind: 'bug' | 'orb' | 'bunny' | 'drone' | 'rock' | 'sprout' | 'blob' | 'wisp'; from: string; examine: string }> = {
  pet_queen: { name: 'Hollow Princess', color: '#c89aff', kind: 'bug', from: 'The Hollow Queen (1 in 40)', examine: 'A tiny Hollow Queen. She glows when she is happy.' },
  pet_warden: { name: 'Rift Pup', color: '#9ee8ff', kind: 'orb', from: 'The Rift Warden (1 in 40)', examine: 'A chip of the Rift Warden that decided to follow you.' },
  pet_hydra: { name: 'Hydrling', color: '#7dffb0', kind: 'blob', from: 'The Vesper Hydra (1 in 40)', examine: 'Three little heads, all hungry.' },
  pet_sovereign: { name: 'Little Sovereign', color: '#ffd25a', kind: 'wisp', from: 'The Zenith Sovereign (1 in 40)', examine: 'It thinks it rules you. It might be right.' },
  pet_bunny: { name: 'Space bunny', color: '#f4f0ff', kind: 'bunny', from: 'Catching a space bunny (1 in 8)', examine: 'It stopped running. It still wears its little helmet.' },
  pet_goldbot: { name: 'Pocket drone', color: '#ffd25a', kind: 'drone', from: 'Treasure drones (1 in 12)', examine: 'A tiny golden drone. Still very shiny.' },
  pet_pebble: { name: 'Pebble', color: '#ff9a5a', kind: 'rock', from: 'Mining meteors (1 in 150 chunks)', examine: 'A warm little meteorite with eyes.' },
  pet_golem: { name: 'Ore golem', color: '#c06a3e', kind: 'rock', from: 'Mining (1 in 4000 ores)', examine: 'Made of every ore you ever dug up.' },
  pet_sprout: { name: 'Glow sprout', color: '#5fd4c4', kind: 'sprout', from: 'Foraging (1 in 4000)', examine: 'A walking glowcap. It hums.' },
  pet_scrapper: { name: 'Scrapper', color: '#9aa0ad', kind: 'drone', from: 'Salvaging (1 in 4000)', examine: 'Built itself out of your salvage.' },
  pet_overseer: { name: 'Mini Overseer', color: '#ff6b4a', kind: 'orb', from: 'Clearing the Derelict (1 in 60)', examine: 'A tiny security eye. It watches your back.' },
  pet_empress: { name: 'Eclipse moth', color: '#ffd25a', kind: 'wisp', from: 'The Eclipse Empress (1 in 40)', examine: 'A little piece of the dark, with a gold rim.' },
  pet_glider: { name: 'Glider', color: '#8ad8ff', kind: 'wisp', from: 'Agility laps (1 in 250)', examine: 'A Veyl glider-moth. It never touches the ground.' },
};
for (const [id, pt] of Object.entries(PETS)) BASE_ITEMS[id] = { name: pt.name, value: 0, pet: id, icon: ['pet', pt.color], examine: `${pt.examine} (A pet: summon it to follow you.)` };
// ---- Hydroponics: plant seeds in your planters at any hydroponics bay; they grow in real time ----
export interface Crop { seed: ItemId; crop: ItemId; name: string; lvl: number; mins: number; xpPlant: number; xpEach: number; yield: [number, number]; color: string; from: ObjType | null }
export const CROPS: Crop[] = [
  { seed: 'seed_glowcap', crop: 'glowcap', name: 'Glowcap', lvl: 1, mins: 15, xpPlant: 10, xpEach: 8, yield: [6, 10], color: '#5fd4c4', from: 'glowcap' },
  { seed: 'seed_silkweed', crop: 'silkweed', name: 'Silkweed', lvl: 10, mins: 25, xpPlant: 18, xpEach: 14, yield: [6, 10], color: '#e8dcb0', from: 'silkweed' },
  { seed: 'seed_sporepod', crop: 'spore_pod', name: 'Spore pod', lvl: 20, mins: 35, xpPlant: 30, xpEach: 24, yield: [5, 9], color: '#b07ae0', from: 'sporepod' },
  { seed: 'seed_emberroot', crop: 'emberroot', name: 'Emberroot', lvl: 30, mins: 45, xpPlant: 45, xpEach: 38, yield: [5, 9], color: '#ff8f3a', from: 'emberroot' },
  { seed: 'seed_frostberry', crop: 'frostberry', name: 'Frostberry', lvl: 42, mins: 60, xpPlant: 65, xpEach: 52, yield: [5, 9], color: '#9ee8ff', from: 'frostberry' },
  { seed: 'seed_glowfruit', crop: 'glowfruit', name: 'Glowfruit', lvl: 58, mins: 90, xpPlant: 110, xpEach: 90, yield: [4, 8], color: '#7dffb0', from: 'glowfruit' },
  { seed: 'seed_starbloom', crop: 'starbloom', name: 'Starbloom', lvl: 75, mins: 180, xpPlant: 200, xpEach: 160, yield: [4, 7], color: '#ff9ad8', from: 'starbloom' },
  { seed: 'seed_moonpetal', crop: 'moonpetal', name: 'Moonpetal', lvl: 90, mins: 480, xpPlant: 1500, xpEach: 3000, yield: [1, 2], color: '#e8e0ff', from: null },
];
for (const c of CROPS) BASE_ITEMS[c.seed] = { name: `${c.name} seed`, value: Math.max(5, Math.round(BASE_ITEMS[c.crop].value * (c.crop === 'moonpetal' ? .5 : 1.5))), icon: ['seed', c.color], examine: `Plant it at a hydroponics bay (Hydroponics ${c.lvl}). Grows in ${c.mins >= 60 ? `${c.mins / 60} hour${c.mins > 60 ? 's' : ''}` : `${c.mins} minutes`}, even while you are offline.` };
/** Planters: four to start, a fifth at Hydroponics 30 and a sixth at 60. */
export const plotCount = (lvl: number) => 4 + (lvl >= 30 ? 1 : 0) + (lvl >= 60 ? 1 : 0);

// ---- Bounty: assignments from Bounty Master Kol, paid in bounty points ----
BASE_ITEMS.hunter_sigil = { name: "Hunter's sigil", value: 8000, slot: 'neck', acc: 12, pow: 10, req: ['bounty', 50], icon: ['sigil', '#ff6b4a'], examine: 'Bought with bounty points. Accuracy +12, power +10.' };
BASE_ITEMS.tracker_sigil = { name: "Tracker's sigil", value: 30000, slot: 'neck', acc: 22, pow: 18, def: 6, req: ['bounty', 85], icon: ['sigil', '#ffd25a'], examine: 'Bought with bounty points. Accuracy +22, power +18, armour +6.' };
export const BOUNTY_SHOP: { id: string; name: string; cost: number; desc: string; item?: ItemId; n?: number }[] = [
  { id: 'skip', name: 'Skip this assignment', cost: 30, desc: 'Drop your current bounty without losing your streak.' },
  { id: 'cells', name: '5 reactor cells', cost: 50, desc: 'Sent to your cargo, or your locker if it is full.', item: 'reactor_cell', n: 5 },
  { id: 'gem', name: 'Gem cache', cost: 80, desc: 'A random Clear gem.' },
  { id: 'seeds', name: 'Seed pouch', cost: 60, desc: 'A handful of seeds for your Hydroponics level.' },
  { id: 'hunter', name: "Hunter's sigil", cost: 400, desc: 'Amulet: accuracy +12, power +10. Needs Bounty 50.', item: 'hunter_sigil' },
  { id: 'tracker', name: "Tracker's sigil", cost: 1200, desc: 'Amulet: accuracy +22, power +18, armour +6. Needs Bounty 85.', item: 'tracker_sigil' },
];

// ---- World bosses: huge enemies that land on a world every few hours, for everyone ----
BASE_ITEMS.behemoth_plate = { name: 'Behemoth plate', value: 60000, slot: 'body', def: 78, weight: 'heavy', req: ['defence', 60], icon: ['plate', '#c06a3e'], examine: 'Cut from the Starborn Behemoth. Armour +78.' };
BASE_ITEMS.leviathan_fang = { name: 'Leviathan fang', value: 150000, slot: 'off', dagger: true, acc: 80, pow: 52, spd: 4, req: ['attack', 90], icon: ['dagger', '#6ab8ff'], examine: 'A tooth from the Void Leviathan. Offhand: accuracy +80, power +52.' };
BASE_ITEMS.starwyrm_cannon = { name: 'Starwyrm cannon', value: 400000, slot: 'weapon', twoHand: true, acc: 150, pow: 105, spd: 5, range: 9, req: ['ranged', 120], icon: ['rifle', '#ff9ad8'], examine: 'Grown from a Starwyrm spine. Two-handed. Range 9, accuracy +150, power +105.' };
export const WORLD_BOSS: Partial<Record<'kessra' | 'vesper' | 'zenith' | 'umbra', { kind: EnemyKind; unique: ItemId; credits: number; gem: number; mat: ItemId; mats: [number, number] }>> = {
  kessra: { kind: 'behemoth', unique: 'behemoth_plate', credits: 3000, gem: 2, mat: 'titan_ingot', mats: [10, 20] },
  vesper: { kind: 'leviathan', unique: 'leviathan_fang', credits: 8000, gem: 3, mat: 'viridium_ingot', mats: [8, 16] },
  zenith: { kind: 'starwyrm', unique: 'starwyrm_cannon', credits: 20000, gem: 4, mat: 'voidsteel_ingot', mats: [6, 12] },
};
export const gemOf = (id: ItemId) => { const m = /^gem_(luck|fury|focus|guard|insight)_([1-5])$/.exec(id); return m ? { type: m[1] as GemType, tier: Number(m[2]), val: GEMS[m[1] as GemType].vals[Number(m[2]) - 1] } : null; };

// ---- Upgraded and socketed weapons ----
// A weapon's upgrades and sockets live in its item id: "titan_maul@3#gem_fury_2,_" is a Titanium maul +3 with two
// sockets, one holding a Flawed Fury gem. Every place that looks items up gets the upgraded numbers automatically.
export const MAX_UPGRADE = 10, MAX_SOCKETS = 3;
export const isForgeable = (base: ItemId) => { const it = BASE_ITEMS[base]; return !!it && !!it.pow && (it.slot === 'weapon' || !!it.dagger); };
export function parseItem(id: ItemId): { base: ItemId; upg: number; gems: (ItemId | null)[] } | null {
  const m = /^([a-z0-9_]+(?:~[1-4](?::[a-z0-9_]{1,16})?)?)(?:@(\d{1,2}))?(?:#([a-z0-9_,]*))?$/.exec(id); if (!m || !isForgeable(stripGrade(m[1]))) return null;
  const upg = m[2] ? Number(m[2]) : 0, gems = m[3] === undefined ? [] : m[3].split(',').map(g => g === '_' ? null : g);
  if (upg > MAX_UPGRADE || gems.length > MAX_SOCKETS || gems.some(g => g !== null && !gemOf(g))) return null;
  return { base: m[1], upg, gems };
}
/** Graded gear (made by the Heir of the First Forge): "titan_maul~3" is an Epic Titanium maul; a Legendary carries its maker: "titan_maul~4:nova". */
export const stripGrade = (id: ItemId) => id.replace(/~[1-4](?::[a-z0-9_]{1,16})?/, '');
const GRADES = ['', 'Fine', 'Superior', 'Epic', 'Legendary'], GMULT = [1, 1.1, 1.2, 1.32, 1.5];
export const gradedId = (base: ItemId, g: number, maker?: string) => g ? `${base}~${g}${g === 4 && maker ? ':' + maker.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 16) : ''}` : base;
export const variantId = (base: ItemId, upg: number, gems: (ItemId | null)[]) => base + (upg ? `@${upg}` : '') + (gems.length ? '#' + gems.map(g => g ?? '_').join(',') : '');
const variants = new Map<string, ItemDef | null>();
function variant(id: string): ItemDef | undefined {
  if (variants.has(id)) return variants.get(id) ?? undefined;
  if (variants.size > 20000) variants.clear(); // ids come from clients too: never let the cache grow without limit
  if (id.startsWith('n:')) {
    // a bank note: one slot that stands for a whole stack of the item
    const b = id.slice(2), bd = Object.prototype.hasOwnProperty.call(BASE_ITEMS, b) ? BASE_ITEMS[b] : variant(b);
    const d: ItemDef | null = bd && !bd.pet && !bd.noteOf && b !== 'credits' ? { name: `${bd.name} (noted)`, value: bd.value, icon: bd.icon, rare: bd.rare, noteOf: b, examine: `A locker note for ${bd.name.toLowerCase()}. Notes stack in one cargo slot, so you can sell or trade lots at once. Deposit it to turn it back into items.` } : null;
    variants.set(id, d); return d ?? undefined;
  }
  const gm = /^([a-z0-9_]+)~([1-4])(?::([a-z0-9_]{1,16}))?$/.exec(id);
  if (gm) {
    const b = Object.prototype.hasOwnProperty.call(BASE_ITEMS, gm[1]) ? BASE_ITEMS[gm[1]] : null, g = Number(gm[2]), k = GMULT[g], maker = gm[3] ? gm[3].replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : '';
    const d: ItemDef | null = b && b.slot && (g === 4 || !gm[3]) ? { ...b, grade: g, name: g === 4 && maker ? `${maker}'s ${b.name}` : `${GRADES[g]} ${b.name}`, acc: b.acc ? Math.round(b.acc * k) : b.acc, pow: b.pow ? Math.round(b.pow * k) : b.pow, def: b.def ? Math.round(b.def * k) : b.def,
      value: Math.round(b.value * (1 + g * .6)), examine: `${b.examine} ${GRADES[g]} grade (+${Math.round((k - 1) * 100)}% stats)${maker ? `, forged by ${maker}, Heir of the First Forge` : ', forged by the Heir of the First Forge'}.` } : null;
    variants.set(id, d); return d ?? undefined;
  }
  const v = parseItem(id); let d: ItemDef | null = null;
  if (v && (v.upg || v.gems.length)) {
    const b = Object.prototype.hasOwnProperty.call(BASE_ITEMS, v.base) ? BASE_ITEMS[v.base] : variant(v.base)!, k = 1 + v.upg * .04, ka = 1 + v.upg * .03;
    const gemText = v.gems.length ? ` Sockets: ${v.gems.map(g => g ? `${BASE_ITEMS[g].name} (+${gemOf(g)!.val}% ${GEMS[gemOf(g)!.type].stat})` : 'empty').join(', ')}.` : '';
    d = { ...b, base: v.base, upg: v.upg, gems: v.gems, name: `${b.name}${v.upg ? ` +${v.upg}` : ''}`, pow: Math.round((b.pow ?? 0) * k), acc: Math.round((b.acc ?? 0) * ka),
      value: Math.round(b.value * (1 + v.upg * .35) + v.gems.reduce((a, g) => a + (g ? BASE_ITEMS[g].value : 150), 0)), examine: `${b.examine}${v.upg ? ` Upgraded +${v.upg}.` : ''}${gemText}` };
  }
  variants.set(id, d); return d ?? undefined;
}
export const ITEMS: Record<ItemId, ItemDef> = new Proxy(BASE_ITEMS, {
  get(t, k) { if (typeof k !== 'string' || Object.prototype.hasOwnProperty.call(t, k)) return Reflect.get(t, k); return variant(k); },
});
export const isNote = (id: ItemId | null | undefined) => !!id && id.startsWith('n:');
/** Items that share one cargo slot, with the count in invQ: locker notes and seeds. */
export const stacks = (id: ItemId | null | undefined) => !!id && (isNote(id) || id.startsWith('seed_'));
/** The item a note stands for (or the item itself). */
export const unnote = (id: ItemId) => id.startsWith('n:') ? id.slice(2) : id;
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && (Object.prototype.hasOwnProperty.call(BASE_ITEMS, id) || !!variant(id));
/** The base weapon an item was made from, for icons and recipes. */
export const baseOf = (id: ItemId) => ITEMS[id]?.base ?? id;
/** The material a weapon's own recipe uses most, for upgrade costs. */
export function forgeMat(base: ItemId): ItemId {
  for (const list of Object.values(CRAFT)) { const r = list.find(x => x.out === base); if (r) return Object.entries(r.need).sort((a, b) => b[1] - a[1])[0][0]; }
  return 'reactor_cell';
}
/** What the next upgrade costs. */
export function upgradeCost(id: ItemId) {
  const it = ITEMS[id], v = parseItem(id)!, n = v.upg, base = ITEMS[v.base];
  const need: Record<ItemId, number> = { [forgeMat(stripGrade(v.base))]: 1 + Math.floor(n / 2) };
  if (n >= 5) need.meteorite = n - 4;
  return { credits: Math.round(base.value * .6 * (n + 1) + 50), need, next: n + 1, item: it };
}
export const socketCost = (id: ItemId) => { const k = parseItem(id)!.gems.length; return { credits: 400 * (k + 1) ** 2, need: { meteorite: k + 1 } as Record<ItemId, number> }; };
export const mergeCost = (tier: number) => 200 * tier * tier;
/** Sockets add up across the weapon and an offhand weapon. */
export function gemBonus(eq: Record<string, ItemId | null>) {
  const b: Record<GemType, number> = { luck: 0, fury: 0, focus: 0, guard: 0, insight: 0 };
  for (const s of ['weapon', 'off']) { const id = eq[s]; const g = id ? ITEMS[id]?.gems : null; if (g) for (const x of g) if (x) { const o = gemOf(x)!; b[o.type] += o.val; } }
  return b;
}

// ---- World objects ----
export type ObjType = 'ferrite' | 'cobalt' | 'xenite' | 'titanium' | 'aurium' | 'iridium' | 'emberite' | 'cryonite' | 'viridium' | 'solarite' | 'voidsteel' | 'starcore' | 'wreck' | 'hulk'
  | 'cruiser' | 'ark'
  | 'glowcap' | 'sporepod' | 'silkweed' | 'emberroot' | 'frostberry' | 'lumen' | 'glowfruit' | 'starbloom'
  | 'locker' | 'fab' | 'refinery' | 'loom' | 'mesh' | 'med' | 'galley' | 'pad' | 'stargate' | 'supergate'
  | 'trader' | 'vale' | 'marrow' | 'kade' | 'rho' | 'fen' | 'tal' | 'iska' | 'oro' | 'lyss' | 'quill' | 'nyx'
  | 'vexa' | 'vexa_v' | 'vexa_z' | 'market' | 'hydro' | 'kol' | 'kol_v' | 'kol_z' | 'kol_u' | 'sol' | 'brin' | 'void_tear' | 'light_altar' | 'vael_forge' | 'tanks' | 'aetherium' | 'umbrite' | 'voidbloom' | 'relic' | 'derelict' | 'pip' | 'ilun' | 'sareth' | 'oma' | 'board' | 'debris' | 'lair' | 'dig_mound' | 'dig_rubble' | 'cave' | 'tablet' | 'cave_vault' | 'cave_bonus' | 'exit' | 'shrine' | 'ag_log' | 'ag_gap' | 'ag_rope' | 'ag_wall' | 'ag_pipe';
export type UiKind = 'tanks' | 'market' | 'hydro' | 'bounty' | 'bank' | 'med' | 'shop' | 'quest' | 'trade' | 'pads' | 'gate' | 'jobs' | Station;
export interface ObjDef {
  name: string; act: string; examine: string;
  skill?: SkillId; lvl?: number; xp?: number; loot?: [ItemId, number][]; dep?: number; resp?: number;
  ui?: UiKind; npc?: string;
  alt?: { act: string; ui: UiKind }; // a second option, such as Trade on a quest giver who also sells things
  where?: string;                    // for the quest log
}
export const OBJ: Record<ObjType, ObjDef> = {
  ferrite: { name: 'Ferrite asteroid', act: 'Mine', skill: 'mining', lvl: 1, xp: 18, loot: [['ferrite', 1]], dep: .45, resp: 7, examine: 'A rust-red lump of iron-rich rock.' },
  cobalt: { name: 'Cobalt asteroid', act: 'Mine', skill: 'mining', lvl: 15, xp: 42, loot: [['cobalt', 1]], dep: .55, resp: 12, examine: 'Blue veins glint in the dust.' },
  xenite: { name: 'Xenite formation', act: 'Mine', skill: 'mining', lvl: 30, xp: 90, loot: [['xenite', 1]], dep: .7, resp: 22, examine: 'It hums faintly. Probably fine.' },
  aurium: { name: 'Aurium seam', act: 'Mine', skill: 'mining', lvl: 8, xp: 28, loot: [['aurium', 1]], dep: .45, resp: 8, examine: 'Gold-coloured streaks in soft rock.' },
  iridium: { name: 'Iridium outcrop', act: 'Mine', skill: 'mining', lvl: 25, xp: 66, loot: [['iridium', 1]], dep: .6, resp: 15, examine: 'Violet crystals pushing out of the rock.' },
  emberite: { name: 'Emberite vent', act: 'Mine', skill: 'mining', lvl: 45, xp: 150, loot: [['emberite', 1]], dep: .7, resp: 28, examine: 'Glowing shards crusted around a hot vent.' },
  cryonite: { name: 'Cryonite spire', act: 'Mine', skill: 'mining', lvl: 55, xp: 190, loot: [['cryonite', 1]], dep: .75, resp: 32, examine: 'A spire of blue ice harder than steel.' },
  viridium: { name: 'Viridium node', act: 'Mine', skill: 'mining', lvl: 60, xp: 220, loot: [['viridium', 1]], dep: .7, resp: 30, examine: 'Green ore laced through the jungle floor.' },
  solarite: { name: 'Solarite cluster', act: 'Mine', skill: 'mining', lvl: 70, xp: 270, loot: [['solarite', 1]], dep: .75, resp: 34, examine: 'Golden crystals that store sunlight.' },
  voidsteel: { name: 'Voidsteel seam', act: 'Mine', skill: 'mining', lvl: 80, xp: 340, loot: [['voidsteel', 1]], dep: .75, resp: 38, examine: 'A seam of metal darker than the sky.' },
  starcore: { name: 'Starcore cluster', act: 'Mine', skill: 'mining', lvl: 90, xp: 420, loot: [['starcore', 1]], dep: .8, resp: 44, examine: 'Shards of a fallen star.' },
  titanium: { name: 'Titanium vein', act: 'Mine', skill: 'mining', lvl: 40, xp: 125, loot: [['titanium', 1]], dep: .7, resp: 26, examine: 'Pale metal threaded through black rock.' },
  wreck: { name: 'Drone wreck', act: 'Salvage', skill: 'salvage', lvl: 1, xp: 20, loot: [['scrap', .8], ['circuit', .2]], dep: .4, resp: 8, examine: 'What is left of a patrol drone.' },
  hulk: { name: 'Freighter hulk', act: 'Salvage', skill: 'salvage', lvl: 20, xp: 55, loot: [['scrap', .47], ['circuit', .35], ['medgel', .14], ['reactor_cell', .04]], dep: .3, resp: 18, examine: 'A cargo hauler that never made it home.' },
  cruiser: { name: 'Derelict cruiser', act: 'Salvage', skill: 'salvage', lvl: 60, xp: 175, loot: [['scrap', .25], ['circuit', .4], ['reactor_cell', .2], ['medgel', .15]], dep: .4, resp: 20, examine: 'A warship that crashed long before the outpost was built.' },
  ark: { name: 'Fallen ark', act: 'Salvage', skill: 'salvage', lvl: 80, xp: 300, loot: [['circuit', .45], ['reactor_cell', .35], ['scrap', .2]], dep: .45, resp: 26, examine: 'A colony ship of glass and gold. Nobody knows who built it.' },
  glowcap: { name: 'Glowcap patch', act: 'Forage', skill: 'forage', lvl: 1, xp: 16, loot: [['glowcap', 1]], dep: .35, resp: 8, examine: 'Soft blue light, and a smell like rain.' },
  silkweed: { name: 'Silkweed tuft', act: 'Forage', skill: 'forage', lvl: 8, xp: 26, loot: [['silkweed', 1]], dep: .4, resp: 10, examine: 'Silvery strands ripple without any wind.' },
  sporepod: { name: 'Spore pod cluster', act: 'Forage', skill: 'forage', lvl: 18, xp: 44, loot: [['spore_pod', 1]], dep: .5, resp: 15, examine: 'The pods twitch when you get close.' },
  emberroot: { name: 'Emberroot plant', act: 'Forage', skill: 'forage', lvl: 30, xp: 70, loot: [['emberroot', 1]], dep: .45, resp: 14, examine: 'Red roots poking out of warm ash.' },
  frostberry: { name: 'Frostberry bush', act: 'Forage', skill: 'forage', lvl: 40, xp: 95, loot: [['frostberry', 1]], dep: .5, resp: 16, examine: 'Pale berries hanging in frozen clusters.' },
  lumen: { name: 'Lumen silk tree', act: 'Forage', skill: 'forage', lvl: 60, xp: 160, loot: [['lumen_silk', 1]], dep: .5, resp: 18, examine: 'Glowing threads hang from every branch.' },
  glowfruit: { name: 'Glowfruit bush', act: 'Forage', skill: 'forage', lvl: 62, xp: 170, loot: [['glowfruit', 1]], dep: .5, resp: 18, examine: 'Fruit that lights up the jungle at night.' },
  starbloom: { name: 'Starbloom', act: 'Forage', skill: 'forage', lvl: 82, xp: 290, loot: [['starbloom', 1]], dep: .6, resp: 24, examine: 'A crystal flower that only opens in starlight.' },
  locker: { name: 'Storage locker', act: 'Open', ui: 'bank', examine: 'Your personal storage. Nobody else has the code.' },
  fab: { name: 'Fabricator', act: 'Use', ui: 'fab', examine: 'Turns ingots into armour and weapons.' },
  refinery: { name: 'Refinery', act: 'Refine-at', ui: 'refinery', examine: 'Melts ore down into clean ingots.' },
  loom: { name: 'Fibre loom', act: 'Weave-at', ui: 'loom', examine: 'Spins silkweed and stitches suits.' },
  mesh: { name: 'Mesh press', act: 'Weave-at', ui: 'mesh', examine: 'Draws ingots into metal fibre and weaves medium armour.' },
  med: { name: 'Med pod', act: 'Heal', ui: 'med', examine: 'Patches you up, no questions asked.' },
  galley: { name: 'Galley stove', act: 'Cook-at', ui: 'galley', examine: 'Induction burners, scorched by a thousand meals.' },
  pad: { name: 'Transit pad', act: 'Travel', ui: 'pads', examine: 'Step on, pick a destination, hold your breath.' },
  stargate: { name: 'Spacegate', act: 'Use', ui: 'gate', examine: 'A ring of old alien metal, taller than a building.' },
  supergate: { name: 'Super Spacegate', act: 'Use', ui: 'gate', examine: 'A gate big enough to reach the edge of known space.' },
  trader: { name: 'Quartermaster Ibo', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Sells supplies. Buys almost anything.', where: 'in Haven Outpost' },
  vale: { name: 'Commander Vale', act: 'Talk-to', ui: 'quest', npc: '#5fd4c4', examine: 'Runs Haven Outpost. Always busy.', where: 'in Haven Outpost' },
  marrow: { name: 'Cook Marrow', act: 'Talk-to', ui: 'quest', npc: '#ff8f6b', examine: 'Feeds the whole outpost. Hates waste.', where: 'in Haven Outpost' },
  kade: { name: 'Armourer Kade', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#c06a3e', examine: 'Sells ingots and liners. Strong opinions about rivets.', where: 'in the Scrapyard Bazaar' },
  rho: { name: 'Gunsmith Rho', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff6b4a', examine: 'Sells guns, circuits and power cells.', where: 'in the Scrapyard Bazaar' },
  fen: { name: 'Botanist Fen', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#7dd87a', examine: 'Sells seeds, fibre and food. Talks to plants.', where: 'in the Scrapyard Bazaar' },
  tal: { name: 'Forgemaster Tal', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff8f3a', examine: 'Runs the Ember Flats camp. Eyebrows long gone.', where: 'at the Ember Flats camp' },
  market: { name: 'Market board', act: 'Browse', ui: 'market', examine: 'Buy from and sell to other pilots, even while they are offline.' },
  hydro: { name: 'Hydroponics bay', act: 'Tend', ui: 'hydro', examine: 'Your planters. Seeds grow here in real time, even while you are away.' },
  kol: { name: 'Bounty Master Kol', act: 'Talk-to', ui: 'bounty', npc: '#ff6b4a', examine: 'Hands out bounties and pays in points. Has a lot of scars.', where: 'in Haven Outpost' },
  kol_v: { name: 'Bounty Master Kol', act: 'Talk-to', ui: 'bounty', npc: '#ff6b4a', examine: 'Kol travels wherever the bounties are.', where: 'at Verdant Landing on Vesper' },
  kol_u: { name: 'Bounty Master Kol', act: 'Talk-to', ui: 'bounty', npc: '#ff6b4a', examine: 'Kol, keeping close to the lamps.', where: 'at Last Light on Umbra' },
  sol: { name: 'Keeper Sol', act: 'Talk-to', ui: 'quest', npc: '#8ad8ff', examine: 'The last Veyl keeper on Umbra. Her light is very faint.', where: 'at Last Light on Umbra' },
  brin: { name: 'Quartermaster Brin', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Runs the only shop on Umbra. Charges like it.', where: 'at Last Light on Umbra' },
  aetherium: { name: 'Aetherium rock', act: 'Mine', skill: 'mining', lvl: 92, xp: 340, loot: [['aetherium_ore', 1]], dep: .5, resp: 24, examine: 'Blue light leaks from the cracks.' },
  umbrite: { name: 'Umbrite rock', act: 'Mine', skill: 'mining', lvl: 97, xp: 430, loot: [['umbrite_ore', 1]], dep: .55, resp: 28, examine: 'A rock that is hard to look at.' },
  voidbloom: { name: 'Voidbloom', act: 'Forage', skill: 'forage', lvl: 92, xp: 330, loot: [['voidbloom', 1]], dep: .55, resp: 24, examine: 'It opens wider the darker it gets.' },
  relic: { name: 'Builder relic', act: 'Salvage', skill: 'salvage', lvl: 92, xp: 340, loot: [['circuit', 3], ['reactor_cell', 1], ['aetherium_ore', 1]], dep: .5, resp: 26, examine: 'Machinery older than the Veyl.' },
  tanks: { name: 'Hall of Tanks', act: 'Browse', ui: 'tanks', examine: 'A rack of glowing tanks, one for every mastery. Each is worn only by those who earned it.' },
  void_tear: { name: 'Tear in the world', act: 'Reach-into', examine: 'The air is torn here. Something on the other side is watching.' },
  light_altar: { name: 'Old altar', act: 'Touch', examine: 'A cold stone altar with an empty lamp on it. Older than the Veyl.' },
  vael_forge: { name: 'Cold forge', act: 'Touch', examine: 'An anvil of black glass on a dead forge. Nobody has worked here for ten thousand years.' },
  derelict: { name: 'Derelict hatch', act: 'Enter', examine: 'A hatch into a dead ship. Something inside still moves. (A group dungeon.)' },
  kol_z: { name: 'Bounty Master Kol', act: 'Talk-to', ui: 'bounty', npc: '#ff6b4a', examine: 'Even Kol looks nervous up here.', where: 'at Zenith Spire' },
  vexa: { name: 'Collector Vexa', act: 'Trade', ui: 'shop', npc: '#d8b04a', examine: 'A travelling dealer in fine gear. Her prices are criminal.', where: 'in Haven Outpost' },
  vexa_v: { name: 'Collector Vexa', act: 'Trade', ui: 'shop', npc: '#d8b04a', examine: 'Vexa again. She gets everywhere, and so do her prices.', where: 'at Verdant Landing on Vesper' },
  vexa_z: { name: 'Collector Vexa', act: 'Trade', ui: 'shop', npc: '#d8b04a', examine: 'Vexa, with her finest stock. Bring a lot of credits.', where: 'at Zenith Spire' },
  oro: { name: 'Quartermaster Oro', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#4fe08a', examine: 'Runs Verdant Landing. Smells of jungle.', where: 'at Verdant Landing on Vesper' },
  lyss: { name: 'Scientist Lyss', act: 'Talk-to', ui: 'quest', npc: '#a8fff0', examine: 'Studies the gates. Rarely sleeps.', where: 'at Verdant Landing on Vesper' },
  quill: { name: 'Archivist Quill', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff9ad8', examine: 'Keeps the records of Zenith. Very old.', where: 'at Zenith Spire' },
  nyx: { name: 'Warden Nyx', act: 'Talk-to', ui: 'quest', npc: '#8a7ab8', examine: 'Guards the Spire. Does not smile.', where: 'at Zenith Spire' },
  pip: { name: 'Ensign Pip', act: 'Talk-to', ui: 'quest', npc: '#ffd25a', examine: 'Just out of training, and very keen to train you.', where: 'in Haven Outpost' },
  ilun: { name: 'Pathfinder Ilun', act: 'Talk-to', ui: 'quest', npc: '#8ad8ff', examine: 'A Veyl: tall, quiet, faintly glowing. The Veyl have walked these moons for a very long time.', where: 'at Lantern Hollow, south-east of the wreck field' },
  sareth: { name: 'Elder Sareth', act: 'Talk-to', ui: 'quest', npc: '#b8a0ff', examine: 'The oldest Veyl you have met. Her light is slow and patient.', where: 'at Verdant Landing on Vesper' },
  oma: { name: 'Seer Oma', act: 'Talk-to', ui: 'quest', npc: '#ffb8e0', examine: 'A Veyl seer who reads the glyphs the way you read a map.', where: 'at Zenith Spire' },
  board: { name: 'Job board', act: 'Read', ui: 'jobs', examine: 'Daily and weekly jobs for anyone who wants credits.' },
  debris: { name: 'Space debris', act: 'Search', examine: 'A tumbled cargo pod from some lost ship. There may be supplies inside.' },
  lair: { name: 'Lair', act: 'Enter', examine: 'Something big lives in there. You will face it in its own arena.' },
  dig_mound: { name: 'Suspicious mound', act: 'Dig', skill: 'arch', lvl: 1, xp: 18, loot: [['fragment', .7], ['scrap', .15], ['ferrite', .15]], dep: .3, resp: 25, examine: 'The dust lies wrong here. Someone buried something.' },
  dig_rubble: { name: 'Builder rubble', act: 'Dig', skill: 'arch', lvl: 8, xp: 34, loot: [['fragment', .75], ['aurium', .15], ['circuit', .1]], dep: .3, resp: 30, examine: 'Cut stone, fallen in. The corners are too straight for nature.' },
  cave: { name: 'Sealed cave', act: 'Explore', examine: 'A crack in the rock, packed with old stone.' },
  tablet: { name: 'Lore tablet', act: 'Read', examine: 'Builder writing, cut deep so it would last.' },
  cave_vault: { name: 'Builder cache', act: 'Open', examine: 'A sealed Builder chest. The glyphs on the lid match the tablet.' },
  cave_bonus: { name: 'Ledge cache', act: 'Open', examine: 'Somebody really did not want this to be easy to reach.' },
  exit: { name: 'Way out', act: 'Leave', examine: 'The path back out of the arena.' },
  shrine: { name: 'Glyph shrine', act: 'Study', skill: 'agility', examine: 'A Builder shrine. Pressure plates ring it; light them in the right order to learn its glyph.' },
  ag_log: { name: 'Balance beam', act: 'Balance', skill: 'agility', examine: 'A narrow beam across the drop.' },
  ag_gap: { name: 'Gap', act: 'Leap', skill: 'agility', examine: 'A jump. You can probably make it.' },
  ag_rope: { name: 'Swing line', act: 'Swing', skill: 'agility', examine: 'A Veyl light-line strung over the gap.' },
  ag_wall: { name: 'Climbing wall', act: 'Climb', skill: 'agility', examine: 'Handholds all the way up and over.' },
  ag_pipe: { name: 'Crawl pipe', act: 'Crawl', skill: 'agility', examine: 'A tight squeeze through an old Builder conduit.' },
  iska: { name: 'Ranger Iska', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#9ee8ff', examine: 'Keeps the Frost Rift camp running.', where: 'at the Frost Rift camp' },
};

// ---- Enemies ----
export type EnemyKind = 'drone' | 'rat' | 'crawler' | 'sentinel' | 'stalker' | 'golem' | 'hound' | 'wraith' | 'queen' | 'queen_echo' | 'warden'
  | 'stinger' | 'brute' | 'shade' | 'hydra' | 'seraph' | 'devourer' | 'sovereign' | 'guardian' | 'colossus' | 'goldbot' | 'behemoth' | 'leviathan' | 'starwyrm' | 'voidling' | 'nightstalker' | 'eclipse_knight' | 'abyss_titan' | 'empress' | 'overseer' | 'overseer_mk2' | 'overseer_omega';
/** circle: around every player. nova: around the boss. ring: everywhere except close to the boss. cross: lines through the boss. */
export type TelePattern = 'circle' | 'nova' | 'ring' | 'cross';
export interface EnemyDef {
  boss?: boolean; leash?: number;
  /** World bosses: everyone who helps gets their own loot. */
  world?: boolean;
  /** Bosses: telegraphed area attacks. Red tiles show where they land; get off them before they do. */
  tele?: { every: number; warn: number; r: number; dmg: [number, number]; pats: TelePattern[]; msg: string };
  /** Bosses that only appear in the story (the spacegate guardians) have no lair. */
  story?: boolean;
  name: string; lvl: number; hp: number; att: number; def: number; max: number; spd: number; aggro: number; resp: number;
  drops: [ItemId, number, number, number][]; examine: string;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  drone: { name: 'Scrap drone', lvl: 2, hp: 5, att: 2, def: 1, max: 1, spd: 4, aggro: 0, resp: 15, drops: [['credits', 5, 15, 1], ['scrap', 1, 1, .5]], examine: 'A malfunctioning patrol unit.' },
  crawler: { name: 'Void crawler', lvl: 9, hp: 22, att: 8, def: 7, max: 4, spd: 4, aggro: 3, resp: 25, drops: [['credits', 15, 40, 1], ['crawler_meat', 1, 1, .7], ['chitin', 1, 1, .5], ['ration', 1, 1, .2], ['cobalt', 1, 1, .25]], examine: 'Too many legs. Far too many.' },
  stalker: { name: 'Spore stalker', lvl: 14, hp: 30, att: 13, def: 11, max: 5, spd: 4, aggro: 3, resp: 30, drops: [['credits', 25, 60, 1], ['chitin', 1, 2, .6], ['spore_pod', 1, 1, .4], ['silkweed', 1, 2, .4], ['glowcap', 1, 2, .5]], examine: 'It moves like it is being pulled on strings.' },
  sentinel: { name: 'Sentinel Mk II', lvl: 24, hp: 48, att: 22, def: 22, max: 8, spd: 5, aggro: 4, resp: 40, drops: [['credits', 60, 140, 1], ['circuit', 1, 2, .6], ['xenite', 1, 1, .3], ['reactor_cell', 1, 1, .08]], examine: 'An old war machine, still guarding something.' },
  golem: { name: 'Ridge golem', lvl: 34, hp: 75, att: 30, def: 34, max: 9, spd: 5, aggro: 3, resp: 40, drops: [['credits', 80, 160, 1], ['titanium', 1, 2, .6], ['scrap', 2, 3, .5], ['reactor_cell', 1, 1, .18]], examine: 'A slab of living rock with a titanium heart.' },
  stinger: { name: 'Vesper stinger', lvl: 62, hp: 140, att: 58, def: 56, max: 16, spd: 4, aggro: 4, resp: 35, drops: [['credits', 200, 380, 1], ['viridium', 1, 1, .45], ['glowfruit', 1, 2, .4], ['reactor_cell', 1, 1, .06]], examine: 'A wasp the size of a dog. With a dog\'s attitude.' },
  brute: { name: 'Moss brute', lvl: 70, hp: 190, att: 66, def: 64, max: 19, spd: 5, aggro: 3, resp: 40, drops: [['credits', 260, 480, 1], ['brute_meat', 1, 1, .7], ['lumen_silk', 1, 2, .5], ['solarite', 1, 1, .2]], examine: 'Mostly moss. Partly fists.' },
  shade: { name: 'Jungle shade', lvl: 76, hp: 210, att: 72, def: 70, max: 21, spd: 4, aggro: 4, resp: 40, drops: [['credits', 320, 560, 1], ['solarite', 1, 1, .45], ['reactor_cell', 1, 1, .1]], examine: 'A darkness with eyes, drifting between the trees.' },
  hydra: { name: 'The Vesper Hydra', boss: true, leash: 30, tele: { every: 7, warn: 3, r: 6, dmg: [26, 40], pats: ['circle', 'ring', 'circle', 'cross'], msg: 'The Hydra rears back. Acid is coming!' }, lvl: 88, hp: 3600, att: 84, def: 82, max: 28, spd: 5, aggro: 30, resp: 999999, drops: [['hydra_fang', 1, 1, 0.04], ['hydra_coil', 1, 1, 0.025], ['credits', 6000, 10000, 1], ['hydra_heart', 1, 1, 1], ['solarite', 4, 6, 1], ['reactor_cell', 2, 3, 1], ['glowfruit_salad', 3, 5, 1]], examine: 'Five heads, one temper.' },
  seraph: { name: 'Glass seraph', lvl: 84, hp: 260, att: 80, def: 80, max: 24, spd: 4, aggro: 4, resp: 40, drops: [['credits', 450, 800, 1], ['voidsteel', 1, 1, .45], ['starbloom', 1, 1, .4], ['reactor_cell', 1, 1, .1]], examine: 'Wings of glass. A song like breaking windows.' },
  devourer: { name: 'Void devourer', lvl: 92, hp: 320, att: 88, def: 88, max: 27, spd: 5, aggro: 4, resp: 45, drops: [['credits', 600, 1100, 1], ['starcore', 1, 1, .4], ['reactor_cell', 1, 1, .15]], examine: 'A mouth in the shape of a hole in space.' },
  sovereign: { name: 'The Zenith Sovereign', boss: true, leash: 30, tele: { every: 7, warn: 3, r: 9, dmg: [42, 60], pats: ['circle', 'nova', 'ring', 'circle', 'cross'], msg: 'The Sovereign raises its blade. Starfire is falling!' }, lvl: 110, hp: 8000, att: 102, def: 100, max: 34, spd: 5, aggro: 30, resp: 999999, drops: [['sovereign_seal', 1, 1, 0.04], ['sovereign_band', 1, 1, 0.025], ['credits', 20000, 40000, 1], ['starcore', 6, 10, 1], ['reactor_cell', 3, 5, 1], ['starbloom_tea', 3, 5, 1], ['sovereign_crown', 1, 1, .3], ['sovereign_blade', 1, 1, .3]], examine: 'The last ruler of a shattered empire.' },
  guardian: { name: 'The Ring Guardian', boss: true, story: true, leash: 30, tele: { every: 7, warn: 3, r: 4, dmg: [20, 30], pats: ['circle', 'cross', 'nova', 'circle'], msg: 'Glyphs blaze on the Guardian. Get clear!' }, lvl: 66, hp: 2000, att: 60, def: 58, max: 19, spd: 5, aggro: 30, resp: 999999, drops: [['credits', 4000, 6000, 1], ['reactor_cell', 2, 3, 1], ['titan_ingot', 3, 5, 1]], examine: 'A Builder machine left to guard the ring. It has waited a very long time.' },
  colossus: { name: 'The Gate Colossus', boss: true, story: true, leash: 30, tele: { every: 7, warn: 3, r: 8, dmg: [34, 48], pats: ['circle', 'ring', 'nova', 'circle', 'cross'], msg: 'The Colossus channels the gate. Move!' }, lvl: 96, hp: 5200, att: 90, def: 88, max: 29, spd: 5, aggro: 30, resp: 999999, drops: [['credits', 12000, 18000, 1], ['reactor_cell', 3, 5, 1], ['viridium_ingot', 4, 6, 1]], examine: 'The Super Spacegate\'s last guardian, built from the gate itself.' },
  behemoth: { name: 'The Starborn Behemoth', boss: true, world: true, leash: 40, tele: { every: 7, warn: 3, r: 4, dmg: [20, 32], pats: ['circle', 'ring', 'cross', 'circle'], msg: 'The Behemoth stamps. The ground cracks red!' }, lvl: 75, hp: 7000, att: 66, def: 62, max: 22, spd: 5, aggro: 6, resp: 999999, drops: [], examine: 'It fell out of the sky, and it is not happy about it.' },
  leviathan: { name: 'The Void Leviathan', boss: true, world: true, leash: 40, tele: { every: 7, warn: 3, r: 6, dmg: [30, 44], pats: ['circle', 'nova', 'ring', 'cross'], msg: 'The Leviathan coils. Void rain is coming!' }, lvl: 105, hp: 16000, att: 96, def: 92, max: 32, spd: 5, aggro: 6, resp: 999999, drops: [], examine: 'A serpent of the deep dark, coiled around a broken moon.' },
  starwyrm: { name: 'The Starwyrm', boss: true, world: true, leash: 40, tele: { every: 6, warn: 3, r: 8, dmg: [40, 58], pats: ['nova', 'circle', 'ring', 'cross', 'circle'], msg: 'The Starwyrm draws breath. Starfire incoming!' }, lvl: 135, hp: 30000, att: 125, def: 120, max: 42, spd: 5, aggro: 6, resp: 999999, drops: [], examine: 'An old god of the void, burning with stolen stars.' },
  voidling: { name: 'Voidling', lvl: 102, hp: 380, att: 96, def: 96, max: 29, spd: 4, aggro: 4, resp: 30, drops: [['credits', 120, 260, 1], ['aetherium_ore', 1, 2, .35], ['voidbloom', 1, 1, .3], ['reactor_cell', 1, 1, .1]], examine: 'A scrap of living darkness with too many eyes.' },
  nightstalker: { name: 'Nightstalker', lvl: 115, hp: 500, att: 108, def: 106, max: 33, spd: 4, aggro: 5, resp: 32, drops: [['credits', 180, 360, 1], ['aetherium_ore', 1, 3, .45], ['umbrite_ore', 1, 1, .12], ['voidbloom_stew', 1, 1, .15]], examine: 'You only see it when it wants you to.' },
  eclipse_knight: { name: 'Eclipse knight', lvl: 126, hp: 680, att: 120, def: 124, max: 37, spd: 5, aggro: 4, resp: 36, drops: [['credits', 260, 520, 1], ['umbrite_ore', 1, 2, .35], ['aetherium_ingot', 1, 1, .15], ['reactor_cell', 1, 2, .25]], examine: 'Sworn to the Empress, a thousand years ago and forever.' },
  abyss_titan: { name: 'Abyss titan', lvl: 140, hp: 950, att: 134, def: 136, max: 42, spd: 6, aggro: 3, resp: 45, drops: [['credits', 400, 800, 1], ['umbrite_ore', 2, 3, .5], ['umbrite_ingot', 1, 1, .12], ['circuit', 3, 6, .4]], examine: 'A mountain that decided to walk.' },
  empress: { name: 'The Eclipse Empress', boss: true, leash: 30, tele: { every: 6, warn: 3, r: 9, dmg: [48, 66], pats: ['nova', 'circle', 'ring', 'cross', 'circle', 'nova'], msg: 'The Empress raises her hand and the light dies. Move!' }, lvl: 150, hp: 18000, att: 145, def: 142, max: 52, spd: 5, aggro: 30, resp: 999999, drops: [['empress_tear', 1, 1, 0.04], ['eclipse_cuff', 1, 1, 0.025], ['credits', 8000, 15000, 1], ['umbrite_ingot', 4, 8, 1], ['aetherium_ingot', 5, 10, 1], ['reactor_cell', 4, 8, 1], ['eclipse_crown', 1, 1, .08]], examine: 'She ate the sun of this world. Yours is next.' },
  overseer: { name: 'The Rogue Overseer', boss: true, leash: 40, tele: { every: 7, warn: 3, r: 4, dmg: [16, 26], pats: ['circle', 'cross', 'ring'], msg: 'The Overseer spins up its arc cannons!' }, lvl: 75, hp: 3200, att: 68, def: 64, max: 22, spd: 5, aggro: 8, resp: 999999, drops: [], examine: 'The derelict ship\'s security AI. It does not like visitors.' },
  overseer_mk2: { name: 'Overseer Mk II', boss: true, leash: 40, tele: { every: 7, warn: 3, r: 6, dmg: [28, 40], pats: ['circle', 'nova', 'ring', 'cross'], msg: 'Overseer Mk II charges its arc cannons!' }, lvl: 105, hp: 5500, att: 98, def: 96, max: 32, spd: 5, aggro: 8, resp: 999999, drops: [], examine: 'Rebuilt, upgraded, angrier.' },
  overseer_omega: { name: 'Overseer Omega', boss: true, leash: 40, tele: { every: 6, warn: 3, r: 8, dmg: [42, 58], pats: ['nova', 'circle', 'ring', 'cross', 'circle'], msg: 'Overseer Omega overloads. Everything goes red!' }, lvl: 140, hp: 10000, att: 132, def: 130, max: 46, spd: 5, aggro: 8, resp: 999999, drops: [], examine: 'The last mind of the derelict. It has been waiting for you.' },
  goldbot: { name: 'Treasure drone', lvl: 1, hp: 60, att: 1, def: 5, max: 1, spd: 6, aggro: 0, resp: 999999, drops: [], examine: 'A golden drone stuffed with loot. It really does not want to be caught.' },
  rat: { name: 'Scrap rat', lvl: 4, hp: 9, att: 4, def: 3, max: 2, spd: 4, aggro: 0, resp: 15, drops: [['credits', 8, 20, 1], ['scrap', 1, 1, .4], ['aurium', 1, 1, .25]], examine: 'Chews cables for fun.' },
  hound: { name: 'Magma hound', lvl: 38, hp: 80, att: 34, def: 30, max: 10, spd: 4, aggro: 4, resp: 35, drops: [['credits', 90, 180, 1], ['emberite', 1, 1, .45], ['emberroot', 1, 2, .35], ['chitin', 1, 2, .4], ['reactor_cell', 1, 1, .05]], examine: 'Its breath is literally on fire.' },
  wraith: { name: 'Rime wraith', lvl: 50, hp: 110, att: 46, def: 44, max: 13, spd: 5, aggro: 4, resp: 40, drops: [['credits', 140, 260, 1], ['cryonite', 1, 1, .45], ['frostberry', 1, 2, .5], ['reactor_cell', 1, 1, .1]], examine: 'A shape of frost that hates warmth.' },
  warden: { name: 'The Rift Warden', boss: true, leash: 30, tele: { every: 8, warn: 3, r: 3, dmg: [18, 28], pats: ['circle', 'cross', 'nova'], msg: 'The Rift Warden lifts its fists. Frost is coming!' }, lvl: 62, hp: 1500, att: 56, def: 54, max: 18, spd: 5, aggro: 30, resp: 999999, drops: [['warden_eye', 1, 1, 0.04], ['rift_bangle', 1, 1, 0.025], ['credits', 1500, 3000, 1], ['cryonite', 4, 7, 1], ['reactor_cell', 1, 2, 1], ['frostberry_tart', 2, 4, 1], ['warden_edge', 1, 1, .3]], examine: 'An ancient guardian of ice and old machinery.' },
  // a training boss for the opening campaign: slow warnings, soft hits, and a signature drop every time
  queen_echo: { name: 'Echo of the Queen', boss: true, story: true, leash: 30, tele: { every: 10, warn: 5, r: 1, dmg: [2, 4], pats: ['circle', 'cross'], msg: 'The echo swells. Red tiles: step off them!' }, lvl: 18, hp: 160, att: 12, def: 10, max: 4, spd: 5, aggro: 30, resp: 999999, drops: [['echo_locket', 1, 1, 1], ['credits', 150, 300, 1], ['chitin', 2, 3, 1], ['glowcap_stew', 2, 2, 1]], examine: 'A memory of the Hollow Queen, thin as smoke. It still remembers how to fight.' },
  queen: { name: 'The Hollow Queen', boss: true, leash: 30, tele: { every: 8, warn: 3, r: 2, dmg: [12, 20], pats: ['circle', 'cross'], msg: 'The Hollow Queen swells. Spores are coming!' }, lvl: 45, hp: 650, att: 42, def: 40, max: 14, spd: 5, aggro: 30, resp: 999999, drops: [['queen_locket', 1, 1, 0.04], ['chitin_cuff', 1, 1, 0.025], ['credits', 400, 800, 1], ['xenite', 2, 4, 1], ['circuit', 3, 5, 1], ['chitin', 4, 6, 1], ['spore_pie', 2, 3, 1], ['reactor_cell', 1, 1, .5], ['queen_carapace', 1, 1, .25]], examine: 'The fungus remembers what it ate. All of it.' },
};

/** Collector Vexa's prices: four times what the gear is worth, so it is never worth buying to resell. */
function specialty(ids: ItemId[]): [ItemId, number][] { return ids.map(id => { if (!isItem(id)) throw new Error(`bad specialty item ${id}`); return [id, Math.round(ITEMS[id].value * 4 / 50) * 50]; }); }
export interface ShopDef { title: string; greeting: string; stock: [ItemId, number][] }
export const SHOPS: Partial<Record<ObjType, ShopDef>> = {
  trader: { title: 'Quartermaster Ibo', greeting: 'Credits up front. I buy anything you haul in, at fair-ish prices.', stock: [['ration', 10], ['medgel', 60], ['plasma_cutter', 150], ['fiber_spool', 30], ['ferrite_ingot', 25]] },
  kade: { title: 'Armourer Kade', greeting: 'Ingots and liners. Make your own armour; I just sell the good bits.', stock: [['ferrite_ingot', 22], ['aurium_ingot', 60], ['cobalt_ingot', 110], ['iridium_ingot', 230], ['mesh_liner', 140], ['fiber_spool', 28]] },
  rho: { title: 'Gunsmith Rho', greeting: 'Point the shiny end away from me.', stock: [['ferrite_pistol', 110], ['aurium_revolver', 260], ['cobalt_carbine', 850], ['circuit', 65], ['reactor_cell', 1400]] },
  fen: { title: 'Botanist Fen', greeting: 'Everything here was grown with love. And fertiliser.', stock: [['seed_glowcap', 30], ['seed_silkweed', 45], ['seed_sporepod', 120], ['glowcap', 12], ['silkweed', 16], ['spore_pod', 45], ['glowcap_stew', 28], ['crawler_steak', 65], ['spore_pie', 120]] },
  tal: { title: 'Forgemaster Tal', greeting: 'If it melts, I sell it. If it does not, I sell it for more.', stock: [['titan_ingot', 560], ['mesh_liner', 150], ['medgel', 55], ['roast_emberroot', 90], ['reactor_cell', 1300]] },
  oro: { title: 'Quartermaster Oro', greeting: 'Welcome to Vesper. Everything here wants to eat you, so buy food.', stock: [['viridium_ingot', 1100], ['lumen_thread', 520], ['mesh_liner', 160], ['reactor_cell', 1250], ['glowfruit_salad', 280], ['frostberry_tart', 170]] },
  quill: { title: 'Archivist Quill', greeting: 'The archives trade in knowledge. And, regrettably, credits.', stock: [['voidsteel_ingot', 2600], ['lumen_thread', 540], ['reactor_cell', 1200], ['starbloom_tea', 520], ['brute_roast', 340]] },
  vexa: { title: 'Collector Vexa', greeting: 'Forged, socketed, ready to fight. Quality costs, darling.', stock: specialty([
    variantId('cobalt_blade', 3, ['gem_fury_2']), variantId('iridium_smg', 3, ['gem_focus_2']), variantId('titan_maul', 2, ['gem_fury_2', null]), variantId('titan_longrifle', 2, ['gem_focus_2', null]),
    'alloyweave_body', 'alloyweave_targe', 'gem_luck_2', 'gem_fury_2']) },
  vexa_v: { title: 'Collector Vexa', greeting: 'Jungle-tested. Every piece. The price is also jungle-tested.', stock: specialty([
    variantId('cryonite_greatsword', 4, ['gem_fury_3', null]), variantId('viridium_rifle', 4, ['gem_focus_3', null]), variantId('solarite_flamethrower', 3, ['gem_fury_3']), variantId('viridium_dagger', 3, ['gem_fury_2']),
    'verdweave_body', 'verdweave_targe', 'solarite_shield', 'gem_luck_3', 'gem_focus_3']) },
  vexa_z: { title: 'Collector Vexa', greeting: 'My finest. You will not see the like again. Not at these prices, anyway.', stock: specialty([
    variantId('voidsteel_maul', 5, ['gem_fury_4', 'gem_focus_3']), variantId('voidsteel_greatsword', 5, ['gem_fury_4', null]), variantId('starcore_longrifle', 4, ['gem_focus_4', null]), variantId('voidsteel_railgun', 5, ['gem_focus_3', 'gem_fury_3']),
    'starweave_body', 'starcore_shield', 'starcore_body', 'gem_luck_4', 'gem_guard_4']) },
  brin: { title: 'Quartermaster Brin', greeting: 'Light costs extra out here. Everything costs extra out here.', stock: [['voidbloom_stew', 900], ['starbloom_tea', 560], ['reactor_cell', 1300], ['medgel', 60], ['lumen_thread', 560]] },
  iska: { title: 'Ranger Iska', greeting: 'Out here, food is armour. Buy plenty.', stock: [['frostberry_tart', 170], ['roast_emberroot', 85], ['medgel', 55], ['spore_pie', 110]] },
};

// ---- XP and levels ----
// Combat skills go to 150; everything else stops at 99.
export const COMBAT_SKILLS: SkillId[] = ['attack', 'strength', 'defence', 'ranged', 'hull'];
export const maxLevel = (s: SkillId) => COMBAT_SKILLS.includes(s) ? 150 : 99;
export const MAX_LEVEL = 150;
export const xpFor = (L: number) => Math.floor(25 * Math.pow(L - 1, 2.1));
/** The level for an amount of xp. Pass the skill so non-combat skills stop at 99. */
export function levelOf(xp: number, s?: SkillId) { const cap = s ? maxLevel(s) : MAX_LEVEL; let L = 1; while (L < cap && xp >= xpFor(L + 1)) L++; return L; }
/** Defence and Health count for everyone; then the better of melee (Attack + Strength) or Ranged. */
export function combatLevel(xp: Record<SkillId, number>) {
  const L = (s: SkillId) => levelOf(xp[s] || 0, s);
  const base = (L('defence') + L('hull')) * .25, melee = (L('attack') + L('strength')) * .325, ranged = L('ranged') * 1.5 * .325;
  return Math.max(3, Math.floor(base + Math.max(melee, ranged)));
}
export type Style = 'attack' | 'strength' | 'defence';
export const isRanged = (id: ItemId | null) => !!(id && ITEMS[id]?.range);

// ---- Agility ----
/** Tiles per tick. Two to begin with; Agility adds a little every level, up to five times that at 99. */
export function moveSpeed(agilityLvl: number, unlocked: boolean) { return unlocked ? 2 * (1 + 4 * (Math.min(99, agilityLvl) - 1) / 98) : 2; }
/** Agility's share of evasion, in percent: 0.15% a level. */
export const agilityEvasion = (agilityLvl: number, unlocked: boolean) => unlocked ? Math.min(99, agilityLvl) * .15 : 0;

// ---- Armour types ----
// Heavy (fabricated metal) shrugs off damage and adds melee power. Light (woven cloth) dodges and helps gunners
// aim. Medium (woven metal fibre) does a little of both. Wearing all five pieces of one type adds a set bonus.
export interface SetBonus { heavy: number; medium: number; light: number; dr: number; eva: number; meleePow: number; pow: number; rangedAcc: number; acc: number; set: string | null }
export function armourSet(eq: Record<EquipSlot, ItemId | null>): SetBonus {
  const b: SetBonus = { heavy: 0, medium: 0, light: 0, dr: 0, eva: 0, meleePow: 0, pow: 0, rangedAcc: 0, acc: 0, set: null };
  for (const sl of ARMOR_SLOTS) { const w = eq[sl] ? ITEMS[eq[sl]!]?.weight : undefined; if (w) b[w]++; }
  b.dr += b.heavy * 1.5 + b.medium * .75; b.meleePow += b.heavy;
  b.eva += b.medium * 1 + b.light * 2; b.pow += b.medium * .5; b.acc += b.medium; b.rangedAcc += b.light * 2;
  if (b.heavy === 5) { b.dr += 5; b.set = 'Heavy set: +5% damage reduction'; }
  if (b.medium === 5) { b.dr += 3; b.eva += 3; b.set = 'Medium set: +3% damage reduction, +3% evasion'; }
  if (b.light === 5) { b.eva += 5; b.set = 'Light set: +5% evasion'; }
  return b;
}
/** How much Strength (or Ranged) multiplies a hit: nothing extra at level 1, 1.8x at 59, 2.3x at 99, 3x at 150. */
export const powerScale = (lvl: number) => 1 + (Math.max(1, lvl) - 1) / 75;
/** Hits land between a quarter of your max and your max, so a strong pilot never taps for 1. */
export const minHit = (max: number) => Math.max(1, Math.floor(max * .25));
export const rollHit = (max: number) => { const lo = minHit(max), hi = Math.max(lo, Math.floor(max)); return lo + Math.floor(Math.random() * (hi - lo + 1)); };
/** Everything that decides how a pilot fights, from their levels and gear. */
export function combatStats(xp: Record<SkillId, number>, eq: Record<EquipSlot, ItemId | null>, agility = 0, agilityOn = false, bonus?: { acc: number; pow: number; def: number; dr: number; eva: number; dmgPct: number; rangedPct: number }) {
  const w = eq.weapon ? ITEMS[eq.weapon] : null, off = eq.off ? ITEMS[eq.off] : null, neck = eq.neck ? ITEMS[eq.neck] : null;
  // tanks and bracelets add to everything
  const ex = [eq.back, eq.wrist, eq.neck].map(i => i ? ITEMS[i] : null).filter((x): x is ItemDef => !!x);
  const xs = (k: 'acc' | 'pow' | 'luck' | 'xpPct' | 'dmgPct' | 'evaPct' | 'regen' | 'twice' | 'leech' | 'teleDr' | 'credPct' | 'gatherPct') => ex.reduce((a, it) => a + (k === 'acc' || k === 'pow' ? (it === neck ? 0 : it[k] ?? 0) : it[k] ?? 0), 0);
  const ranged = !!w?.range, set = armourSet(eq);
  const L = levelOf(xp[ranged ? 'ranged' : 'strength'] || 0, ranged ? 'ranged' : 'strength'), La = levelOf(xp[ranged ? 'ranged' : 'attack'] || 0, ranged ? 'ranged' : 'attack');
  // a weapon in the offhand strikes on its own instead of adding its numbers to the main hand
  const offWeapon = !!off && isOffWeapon(eq.off!), offGear = offWeapon ? null : off;
  const pow = (w?.pow ?? 0) + (neck?.pow ?? 0) + (offGear?.pow ?? 0) + set.pow + (ranged ? 0 : set.meleePow) + (bonus?.pow ?? 0) + xs('pow');
  const acc = (w?.acc ?? 0) + (neck?.acc ?? 0) + (offGear?.acc ?? 0) + set.acc + (ranged ? set.rangedAcc : 0) + (bonus?.acc ?? 0) + xs('acc');
  // dual wielding: the offhand weapon strikes too, weaker, as long as it matches the main hand (blade with blade, gun with gun)
  let offhand: { maxHit: number; accuracy: number; active: boolean; range: number } | null = null;
  if (offWeapon) {
    const active = !!w && !w.twoHand && !!off!.range === ranged, mult = off!.dagger ? .55 : .4;
    const opow = (off!.pow ?? 0) + (neck?.pow ?? 0) + set.pow + (ranged ? 0 : set.meleePow);
    offhand = { active, range: off!.range || 1, maxHit: Math.max(1, Math.floor((1 + Math.floor((L + 8 + opow * 2) / 7)) * powerScale(L) * mult)), accuracy: (La + 8) * (64 + (off!.acc ?? 0) + set.acc + (ranged ? set.rangedAcc : 0)) };
  }
  let armour = bonus?.def ?? 0; for (const s of [...ARMOR_SLOTS, 'neck', 'off', 'back', 'wrist'] as EquipSlot[]) { const id = eq[s]; if (id && ITEMS[id]) armour += ITEMS[id].def || 0; }
  const eva = Math.min(55, set.eva + (off?.eva ?? 0) + agilityEvasion(agility, agilityOn) + (bonus?.eva ?? 0) + xs('evaPct'));
  const gem = gemBonus(eq);
  if (offhand) { offhand.maxHit = Math.max(1, Math.floor(offhand.maxHit * (1 + gem.fury / 100))); offhand.accuracy = Math.round(offhand.accuracy * (1 + gem.focus / 100)); }
  return {
    // dual wielding swings a little slower; two-handers hit a tenth harder (and cleave)
    ranged, range: w?.range || 1, spd: (w?.spd ?? 4) + (offhand?.active ? 1 : 0), set,
    maxHit: Math.floor((1 + Math.floor((L + 8 + pow * 2) / 7)) * powerScale(L) * (w?.twoHand ? 1.1 : 1) * (1 + gem.fury / 100) * (1 + ((bonus?.dmgPct ?? 0) + xs('dmgPct') + (ranged ? bonus?.rangedPct ?? 0 : 0)) / 100)),
    accuracy: Math.round((La + 8) * (64 + acc) * (1 + gem.focus / 100)),
    armour, evasion: eva, dr: Math.min(45, set.dr + gem.guard + (bonus?.dr ?? 0)), offhand, splash: !!w?.splash,
    luck: gem.luck + xs('luck'), xpBonus: gem.insight + xs('xpPct'), regen: xs('regen'),
    twice: xs('twice'), leech: xs('leech'), teleDr: xs('teleDr'), credPct: xs('credPct'), gatherPct: xs('gatherPct'),
    skillXp: ex.reduce((m, it) => { if (it.skillXp) m[it.skillXp[0]] = (m[it.skillXp[0]] ?? 0) + it.skillXp[1]; return m; }, {} as Partial<Record<SkillId, number>>),
  };
}
/** Weapons that can go in the offhand: any one-handed weapon (dual wielding), and daggers. */
export function isOffWeapon(id: ItemId) { const it = ITEMS[id]; return !!it && ((it.slot === 'weapon' && !it.twoHand && !!it.pow) || !!it.dagger); }
export function reqText(id: ItemId) {
  const r = ITEMS[id]?.req; return r ? `Needs ${SKILL_NAME[r[0]]} ${r[1]} to ${r[0] === 'defence' ? 'wear' : 'wield'}` : '';
}
export function armourTotal(eq: Record<EquipSlot, ItemId | null>) { return combatStats({} as Record<SkillId, number>, eq).armour; }
/** Extra combat xp for fighting tougher things. */
/**
 * Bosses from the Hollow Queen on have more health to match how hard pilots hit at that level. Their xp per point of
 * damage drops by the same amount, so a boss is still worth what it was.
 */
export const bossHpMul = (k: EnemyKind) => ENEMY[k].boss && ENEMY[k].lvl >= 40 ? powerScale(ENEMY[k].lvl) : 1;
const BASE_HP = Object.fromEntries((Object.keys(ENEMY) as EnemyKind[]).map(k => [k, ENEMY[k].hp])) as Record<EnemyKind, number>;
for (const k of Object.keys(ENEMY) as EnemyKind[]) if (bossHpMul(k) > 1) ENEMY[k].hp = Math.round(BASE_HP[k] * bossHpMul(k) / 50) * 50;
/** Health before that scaling: what xp rewards are based on. */
export const baseHp = (k: EnemyKind) => BASE_HP[k];
export const enemyXpMul = (k: EnemyKind) => (1 + ENEMY[k].lvl / 150) / bossHpMul(k);

// ---- Rare finds ----
// Each successful gather has a small chance of a rare find, picked by the skill and how high-level the node is.
// The chance grows a little with your level above the node, up to half again. The Precursor relic can turn up
// from any gathering, anywhere, but it is far rarer still.
export const RARE_CHANCE = 1 / 800, RELIC_CHANCE = 1 / 9000;
export const RARES: { skill: SkillId; upTo: number; item: ItemId; where: string }[] = [
  { skill: 'mining', upTo: 24, item: 'void_opal', where: 'Mining low-level rocks' },
  { skill: 'mining', upTo: 59, item: 'sunstone', where: 'Mining rocks of level 25 to 59' },
  { skill: 'mining', upTo: 79, item: 'verdant_emerald', where: 'Mining on Vesper (level 60 to 79 rocks)' },
  { skill: 'mining', upTo: 99, item: 'prism_diamond', where: 'Mining level 80+ rocks on Zenith' },
  { skill: 'salvage', upTo: 19, item: 'data_core', where: 'Salvaging drone wrecks' },
  { skill: 'salvage', upTo: 99, item: 'ai_core', where: 'Salvaging hulks, cruisers and arks' },
  { skill: 'forage', upTo: 29, item: 'golden_glowcap', where: 'Foraging low-level plants' },
  { skill: 'forage', upTo: 59, item: 'phoenix_pepper', where: 'Foraging plants of level 30 to 59' },
  { skill: 'arch', upTo: 99, item: 'builder_idol', where: 'Digging at dig sites' },
  { skill: 'forage', upTo: 99, item: 'moonpetal', where: 'Foraging on Vesper and Zenith' },
];
/** Roll for a rare find after a successful gather. r1 and r2 are random numbers in [0,1). */
export function rollRare(skill: SkillId, nodeLvl: number, lvl: number, r1: number, r2: number): ItemId | null {
  const boost = 1 + Math.min(.5, Math.max(0, lvl - nodeLvl) / 60);
  if (r1 < RELIC_CHANCE * boost) return 'precursor_relic';
  if (r2 < RARE_CHANCE * boost) return RARES.find(r => r.skill === skill && nodeLvl <= r.upTo)?.item ?? null;
  return null;
}

// ---- Character looks ----
export const SKIN = ['#f2d0b0', '#e0b090', '#c08a64', '#9a6a48', '#6e4a32', '#a8d8c8'];
export const SUIT = ['#e8e4f0', '#ffd2a8', '#c8e8ff', '#e6c8ff', '#d4f5c8', '#ffc8d6', '#5a6a8a', '#3a3a4a', '#c06a3e', '#2e7a6a'];
export const ACCENT = ['#5fd4c4', '#ffd25a', '#ff6b8a', '#9cc0ff', '#c89aff', '#7dffb0', '#ff8f3a', '#ffffff'];
export const HEADS = ['Dome helmet', 'Crested visor', 'Antenna cap', 'Open helmet'];
export const BODIES = ['Flight suit', 'Heavy frame', 'Sleek suit', 'Long coat'];
export const PACKS = ['No pack', 'Backpack', 'Glow tank', 'Cape'];
export interface Look { skin: number; suit: number; accent: number; head: number; body: number; scarf: number; pack: number; made: boolean }
export const defaultLook = (): Look => ({ skin: 0, suit: 0, accent: 0, head: 0, body: 0, scarf: 2, pack: 1, made: false });
export function cleanLook(l: Partial<Look> | undefined): Look {
  const n = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < max ? v as number : 0;
  return { skin: n(l?.skin, SKIN.length), suit: n(l?.suit, SUIT.length), accent: n(l?.accent, ACCENT.length), head: n(l?.head, HEADS.length), body: n(l?.body, BODIES.length), scarf: l?.scarf === undefined ? 2 : n(l.scarf, ACCENT.length), pack: l?.pack === undefined ? 1 : n(l.pack, PACKS.length), made: !!l?.made };
}

// ---- Player save format ----
export interface QuestState { step: number; n: number; done?: boolean }
export interface Job { kind: 'gather' | 'kill' | 'make' | 'lap' | 'boss'; target: string; n: number; have: number; skill: SkillId; credits: number; xp: number; done: boolean }
export interface PlayerSave {
  xp: Record<SkillId, number>;
  inv: (ItemId | null)[];
  bank: Record<ItemId, number>;
  eq: Record<EquipSlot, ItemId | null>;
  credits: number;
  quests: Record<string, QuestState>;
  friends: string[];
  friendReqs: string[];
  pads: string[];
  world: 'kessra' | 'vesper' | 'zenith' | 'umbra';
  gates: string[];     // worlds whose route you have opened
  raised: string[];    // gates you have raised: 'kessra' (the ring) and 'vesper' (the Super Spacegate)
  addresses: string[]; // spacegate addresses you know
  glyphs: number[];
  agility: boolean;    // taught by the Veyl
  debris: number[];
  jobs: { day: string; daily: Job[]; week: string; weekly: Job[] };
  look: Look;
  style: Style;
  pos: [number, number];
  hp: number;
  storyV: number;
  invQ: number[];      // stack sizes for noted items in cargo (other items are always 1)
  loadouts: ({ name: string; eq: Record<EquipSlot, ItemId | null> } | null)[];
  clog: Record<ItemId, number>; // collection log: notable items you have obtained
  kc: Record<string, number>;    // boss kill counts
  ach: string[];                 // achievements earned
  stats: Record<string, number>; // event counters and bests
  pet: ItemId | null;            // the pet following you
  bounty: { kind: EnemyKind; left: number; total: number } | null;
  bpts: number; bstreak: number;
  plots: ({ seed: ItemId; at: number } | null)[]; // hydroponics planters: what is growing, and when it was planted (ms)
  job: string | null; jxp: number;       // occupation and its xp (see jobs.ts)
  heir: { acc: number; pow: number; def: number; g: number[] }; // the Heir's growth, and how many items of each grade they forged
  seen: number;                           // last time this pilot played (ms): limited jobs go back to the pool after 30 days away
  eatAt: number;                          // auto mode eats below this % of health (0 = never)
  caves: Record<string, CaveSave>;        // what you have done at each sealed cave
  tablets: string[];                      // lore tablets read, by cave
  digs: string[];                         // dig sites found, as world:x:y
  locked: ItemId[];                       // items that selling and dropping will never touch
}
export const STORY_VERSION = 3;
export const INV_SIZE = 28;
export const START: [number, number] = [14, 30];
export function freshSave(): PlayerSave {
  return {
    xp: { attack: 0, strength: 0, defence: 0, ranged: 0, hull: xpFor(10), mining: 0, salvage: 0, forage: 0, agility: 0, refine: 0, fab: 0, tailor: 0, cook: 0, bounty: 0, hydro: 0, arch: 0 },
    inv: ['ration', 'ration', 'ration', ...Array(INV_SIZE - 3).fill(null)], bank: {},
    eq: { weapon: null, head: null, body: null, legs: null, hands: null, feet: null, neck: null, off: null, back: null, wrist: null },
    credits: 25, quests: {}, friends: [], friendReqs: [], pads: ['outpost'], world: 'kessra', gates: [], raised: [], addresses: [], glyphs: [], agility: false, debris: [],
    jobs: { day: '', daily: [], week: '', weekly: [] }, look: defaultLook(), style: 'attack', pos: [...START], hp: 10, storyV: STORY_VERSION,
    invQ: Array(INV_SIZE).fill(0), loadouts: [null, null, null, null], clog: {}, kc: {}, ach: [], stats: {}, pet: null,
    bounty: null, bpts: 0, bstreak: 0, plots: [null, null, null, null, null, null],
    job: null, jxp: 0, heir: { acc: 0, pow: 0, def: 0, g: [0, 0, 0, 0, 0] }, seen: 0, eatAt: 40, locked: [], caves: {}, tablets: [], digs: [],
  };
}
