// Game content shared by the server and the client.
// Add new items, objects, enemies and recipes here; both sides read the same tables.

// 'hull' is the Health skill: the id stays 'hull' so older saves keep working.
export type SkillId = 'attack' | 'strength' | 'defence' | 'ranged' | 'hull' | 'mining' | 'salvage' | 'forage' | 'refine' | 'fab' | 'tailor' | 'cook';
export const SKILLS: [SkillId, string][] = [
  ['attack', 'Attack'], ['strength', 'Strength'], ['defence', 'Defence'], ['ranged', 'Ranged'], ['hull', 'Health'],
  ['mining', 'Mining'], ['salvage', 'Salvage'], ['forage', 'Foraging'],
  ['refine', 'Refining'], ['fab', 'Fabrication'], ['tailor', 'Tailoring'], ['cook', 'Cooking'],
];
export const SKILL_NAME = Object.fromEntries(SKILLS) as Record<SkillId, string>;

export type ArmorSlot = 'head' | 'body' | 'legs' | 'hands' | 'feet';
export type EquipSlot = 'weapon' | ArmorSlot | 'neck';
export const ARMOR_SLOTS: ArmorSlot[] = ['head', 'body', 'legs', 'hands', 'feet'];
// The order here is the order of the gear panel: three per row, feet alone in the middle at the bottom.
export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'head', 'neck', 'hands', 'body', 'legs', 'feet'];
export const SLOT_NAME: Record<EquipSlot, string> = { weapon: 'Weapon', head: 'Head', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', neck: 'Amulet' };

export type IconShape = 'gun' | 'ore' | 'crystal' | 'scrap' | 'chip' | 'ration' | 'gel' | 'blade' | 'lance' | 'cutter' | 'maul' | 'plate' | 'helmet' | 'legs' | 'gloves' | 'boots'
  | 'coin' | 'mushroom' | 'pod' | 'meat' | 'bowl' | 'pie' | 'burnt' | 'ingot' | 'spool' | 'fabric' | 'chitin' | 'cell' | 'weed'
  | 'gem' | 'relic' | 'amulet' | 'core' | 'flower';
export interface ItemDef {
  name: string;
  value: number;
  icon: [IconShape, string];
  examine: string;
  heal?: number;
  slot?: EquipSlot;
  acc?: number; pow?: number; spd?: number; def?: number;
  range?: number; // ranged weapons only: how many tiles away they can hit
  req?: [SkillId, number];
  rare?: boolean; // a rare find from gathering: shown in gold
}
export type ItemId = string;

const BASE_ITEMS: Record<string, ItemDef> = {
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
  hydra_heart: { name: 'Hydra heart', value: 1, icon: ['gel', '#7dffb0'], examine: 'Still beating. Lyss needs this for the Super Stargate.' },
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
  precursor_relic: { name: 'Precursor relic', value: 60000, rare: true, icon: ['relic', '#ffe08a'], examine: 'Older than the stargates. Almost nobody has ever found one.' },
  golden_stew: { name: 'Golden stew', value: 2400, heal: 40, icon: ['bowl', '#ffd25a'], examine: 'Restores 40 health. Fit for a commander.' },
  phoenix_curry: { name: 'Phoenix curry', value: 7500, heal: 60, icon: ['bowl', '#ff4a2a'], examine: 'Restores 60 health. Breathe out carefully.' },
  moonpetal_elixir: { name: 'Moonpetal elixir', value: 20000, heal: 99, icon: ['gel', '#e8e0ff'], examine: 'Restores 99 health. Tastes like a quiet night.' },
  // amulets, cut from rare finds at the fabricator
  opal_amulet: { name: 'Opal amulet', value: 3200, slot: 'neck', acc: 6, pow: 3, def: 4, req: ['defence', 15], icon: ['amulet', '#c89aff'], examine: 'Accuracy +6, power +3, armour +4.' },
  sunstone_amulet: { name: 'Sunstone amulet', value: 9500, slot: 'neck', acc: 14, pow: 7, def: 10, req: ['defence', 40], icon: ['amulet', '#ffb347'], examine: 'Accuracy +14, power +7, armour +10.' },
  emerald_amulet: { name: 'Emerald amulet', value: 24000, slot: 'neck', acc: 24, pow: 12, def: 18, req: ['defence', 60], icon: ['amulet', '#4fe08a'], examine: 'Accuracy +24, power +12, armour +18.' },
  prism_amulet: { name: 'Prism amulet', value: 42000, slot: 'neck', acc: 36, pow: 18, def: 28, req: ['defence', 80], icon: ['amulet', '#eaf6ff'], examine: 'Accuracy +36, power +18, armour +28.' },
  precursor_amulet: { name: 'Precursor amulet', value: 120000, slot: 'neck', acc: 50, pow: 26, def: 40, req: ['defence', 92], icon: ['amulet', '#ffe08a'], examine: 'Accuracy +50, power +26, armour +40. One of a kind, probably.' },
  credits: { name: 'Credits', value: 1, icon: ['coin', '#ffd25a'], examine: 'Outpost scrip.' },
};

// ---- Crafting ----
export type Station = 'fab' | 'refinery' | 'loom' | 'galley';
export const STATION_SKILL: Record<Station, SkillId> = { fab: 'fab', refinery: 'refine', loom: 'tailor', galley: 'cook' };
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
  ],
  fab: [
    { out: 'medgel', need: { scrap: 2, circuit: 1 }, lvl: 10, xp: 32 },
    { out: 'opal_amulet', need: { void_opal: 1, aurium_ingot: 2 }, lvl: 20, xp: 400 },
    { out: 'sunstone_amulet', need: { sunstone: 1, titan_ingot: 2, data_core: 1 }, lvl: 45, xp: 1200 },
    { out: 'emerald_amulet', need: { verdant_emerald: 1, viridium_ingot: 2, ai_core: 1 }, lvl: 65, xp: 2800 },
    { out: 'prism_amulet', need: { prism_diamond: 1, voidsteel_ingot: 2, ai_core: 1 }, lvl: 85, xp: 5000 },
    { out: 'precursor_amulet', need: { precursor_relic: 1, starcore_ingot: 2, prism_diamond: 1 }, lvl: 95, xp: 9000 },
  ],
  loom: [
    { out: 'fiber_spool', need: { silkweed: 2 }, lvl: 1, xp: 14 },
    { out: 'mesh_liner', need: { fiber_spool: 2, scrap: 1 }, lvl: 12, xp: 38 },
    { out: 'lumen_thread', need: { lumen_silk: 2 }, lvl: 60, xp: 95 },
  ],
  galley: [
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
  id: string; name: string; color: string; lvl: number; total: number; mat: ItemId; xpPer: number; station: 'fab' | 'loom';
  names: Record<ArmorSlot, string>; ids?: Partial<Record<ArmorSlot, ItemId>>; extra?: Partial<Record<ArmorSlot | 'weapon', Record<ItemId, number>>>;
  weapon?: { id: ItemId; name: string; icon: IconShape; acc: number; pow: number; spd: number; examine: string; extra?: Record<ItemId, number> };
  gun?: { id: ItemId; name: string; acc: number; pow: number; spd: number; range: number; examine: string; extra?: Record<ItemId, number> };
}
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
  if (t.weapon) {
    const w = t.weapon;
    BASE_ITEMS[w.id] = { name: w.name, value: Math.round(value * 2 * 1.8), slot: 'weapon', acc: w.acc, pow: w.pow, spd: w.spd, req: ['attack', t.lvl], icon: [w.icon, t.color], examine: w.examine };
    CRAFT[t.station].push({ out: w.id, need: { [t.mat]: 2, ...(w.extra || {}) }, lvl: t.lvl === 1 ? 1 : t.lvl + 1, xp: t.xpPer * 2 });
    pieces.push(w.id);
  }
  if (t.gun) {
    const g = t.gun;
    BASE_ITEMS[g.id] = { name: g.name, value: Math.round(value * 2 * 1.9), slot: 'weapon', acc: g.acc, pow: g.pow, spd: g.spd, range: g.range, req: ['ranged', t.lvl], icon: ['gun', t.color], examine: g.examine };
    CRAFT[t.station].push({ out: g.id, need: { [t.mat]: 2, ...(g.extra || {}) }, lvl: t.lvl + 2, xp: t.xpPer * 2 });
    pieces.push(g.id);
  }
  for (const s of ARMOR_SLOTS) {
    const p = PIECES[s], id = t.ids?.[s] ?? `${t.id}_${s}`, def = Math.max(1, Math.round(t.total * p.share));
    BASE_ITEMS[id] = { name: t.names[s], value: Math.round(value * p.mats * 1.6), slot: s, def, req: ['defence', t.lvl], icon: [p.icon, t.color], examine: `${t.name} armour. Defence +${def}.` };
    CRAFT[t.station].push({ out: id, need: { [t.mat]: p.mats, ...(t.extra?.[s] || {}) }, lvl: t.lvl + p.off, xp: t.xpPer * p.mats });
    pieces.push(id);
  }
  GEAR_SETS.push({ id: t.id, name: t.name, lvl: t.lvl, color: t.color, pieces });
}
for (const list of Object.values(CRAFT)) list.sort((a, b) => a.lvl - b.lvl);

export const ITEMS: Record<ItemId, ItemDef> = BASE_ITEMS;
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, id);

// ---- World objects ----
export type ObjType = 'ferrite' | 'cobalt' | 'xenite' | 'titanium' | 'aurium' | 'iridium' | 'emberite' | 'cryonite' | 'viridium' | 'solarite' | 'voidsteel' | 'starcore' | 'wreck' | 'hulk'
  | 'cruiser' | 'ark'
  | 'glowcap' | 'sporepod' | 'silkweed' | 'emberroot' | 'frostberry' | 'lumen' | 'glowfruit' | 'starbloom'
  | 'locker' | 'fab' | 'refinery' | 'loom' | 'med' | 'galley' | 'pad' | 'stargate' | 'supergate'
  | 'trader' | 'vale' | 'marrow' | 'kade' | 'rho' | 'fen' | 'tal' | 'iska' | 'oro' | 'lyss' | 'quill' | 'nyx';
export type UiKind = 'bank' | 'med' | 'shop' | 'quest' | 'trade' | 'pads' | 'gate' | Station;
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
  med: { name: 'Med pod', act: 'Heal', ui: 'med', examine: 'Patches you up, no questions asked.' },
  galley: { name: 'Galley stove', act: 'Cook-at', ui: 'galley', examine: 'Induction burners, scorched by a thousand meals.' },
  pad: { name: 'Transit pad', act: 'Travel', ui: 'pads', examine: 'Step on, pick a destination, hold your breath.' },
  stargate: { name: 'Stargate', act: 'Use', ui: 'gate', examine: 'A ring of old alien metal, taller than a building.' },
  supergate: { name: 'Super Stargate', act: 'Use', ui: 'gate', examine: 'A gate big enough to reach the edge of known space.' },
  trader: { name: 'Quartermaster Ibo', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Sells supplies. Buys almost anything.', where: 'in Haven Outpost' },
  vale: { name: 'Commander Vale', act: 'Talk-to', ui: 'quest', npc: '#5fd4c4', examine: 'Runs Haven Outpost. Always busy.', where: 'in Haven Outpost' },
  marrow: { name: 'Cook Marrow', act: 'Talk-to', ui: 'quest', npc: '#ff8f6b', examine: 'Feeds the whole outpost. Hates waste.', where: 'in Haven Outpost' },
  kade: { name: 'Armourer Kade', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#c06a3e', examine: 'Sells ingots and liners. Strong opinions about rivets.', where: 'in the Scrapyard Bazaar' },
  rho: { name: 'Gunsmith Rho', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff6b4a', examine: 'Sells guns, circuits and power cells.', where: 'in the Scrapyard Bazaar' },
  fen: { name: 'Botanist Fen', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#7dd87a', examine: 'Sells seeds, fibre and food. Talks to plants.', where: 'in the Scrapyard Bazaar' },
  tal: { name: 'Forgemaster Tal', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff8f3a', examine: 'Runs the Ember Flats camp. Eyebrows long gone.', where: 'at the Ember Flats camp' },
  oro: { name: 'Quartermaster Oro', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#4fe08a', examine: 'Runs Verdant Landing. Smells of jungle.', where: 'at Verdant Landing on Vesper' },
  lyss: { name: 'Scientist Lyss', act: 'Talk-to', ui: 'quest', npc: '#a8fff0', examine: 'Studies the gates. Rarely sleeps.', where: 'at Verdant Landing on Vesper' },
  quill: { name: 'Archivist Quill', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff9ad8', examine: 'Keeps the records of Zenith. Very old.', where: 'at Zenith Spire' },
  nyx: { name: 'Warden Nyx', act: 'Talk-to', ui: 'quest', npc: '#8a7ab8', examine: 'Guards the Spire. Does not smile.', where: 'at Zenith Spire' },
  iska: { name: 'Ranger Iska', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#9ee8ff', examine: 'Keeps the Frost Rift camp running.', where: 'at the Frost Rift camp' },
};

// ---- Enemies ----
export type EnemyKind = 'drone' | 'rat' | 'crawler' | 'sentinel' | 'stalker' | 'golem' | 'hound' | 'wraith' | 'queen' | 'warden'
  | 'stinger' | 'brute' | 'shade' | 'hydra' | 'seraph' | 'devourer' | 'sovereign';
export interface EnemyDef {
  boss?: boolean; leash?: number;
  /** Bosses: every third attack hits everyone within 2 tiles for min..max. */
  aoe?: [number, number, string]; wake?: string;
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
  hydra: { name: 'The Vesper Hydra', boss: true, leash: 9, aoe: [6, 22, 'The Hydra spits a wave of acid across the swamp!'], wake: 'The Vesper Hydra rises from the swamp...', lvl: 88, hp: 3600, att: 84, def: 82, max: 28, spd: 5, aggro: 5, resp: 420, drops: [['credits', 6000, 10000, 1], ['hydra_heart', 1, 1, 1], ['solarite', 4, 6, 1], ['reactor_cell', 2, 3, 1], ['glowfruit_salad', 3, 5, 1]], examine: 'Five heads, one temper.' },
  seraph: { name: 'Glass seraph', lvl: 84, hp: 260, att: 80, def: 80, max: 24, spd: 4, aggro: 4, resp: 40, drops: [['credits', 450, 800, 1], ['voidsteel', 1, 1, .45], ['starbloom', 1, 1, .4], ['reactor_cell', 1, 1, .1]], examine: 'Wings of glass. A song like breaking windows.' },
  devourer: { name: 'Void devourer', lvl: 92, hp: 320, att: 88, def: 88, max: 27, spd: 5, aggro: 4, resp: 45, drops: [['credits', 600, 1100, 1], ['starcore', 1, 1, .4], ['reactor_cell', 1, 1, .15]], examine: 'A mouth in the shape of a hole in space.' },
  sovereign: { name: 'The Zenith Sovereign', boss: true, leash: 9, aoe: [8, 28, 'The Sovereign raises its blade. Starfire rains down!'], wake: 'The Zenith Sovereign takes its throne once more...', lvl: 110, hp: 8000, att: 102, def: 100, max: 34, spd: 5, aggro: 5, resp: 600, drops: [['credits', 20000, 40000, 1], ['starcore', 6, 10, 1], ['reactor_cell', 3, 5, 1], ['starbloom_tea', 3, 5, 1], ['sovereign_crown', 1, 1, .3], ['sovereign_blade', 1, 1, .3]], examine: 'The last ruler of a shattered empire.' },
  rat: { name: 'Scrap rat', lvl: 4, hp: 9, att: 4, def: 3, max: 2, spd: 4, aggro: 0, resp: 15, drops: [['credits', 8, 20, 1], ['scrap', 1, 1, .4], ['aurium', 1, 1, .25]], examine: 'Chews cables for fun.' },
  hound: { name: 'Magma hound', lvl: 38, hp: 80, att: 34, def: 30, max: 10, spd: 4, aggro: 4, resp: 35, drops: [['credits', 90, 180, 1], ['emberite', 1, 1, .45], ['emberroot', 1, 2, .35], ['chitin', 1, 2, .4], ['reactor_cell', 1, 1, .05]], examine: 'Its breath is literally on fire.' },
  wraith: { name: 'Rime wraith', lvl: 50, hp: 110, att: 46, def: 44, max: 13, spd: 5, aggro: 4, resp: 40, drops: [['credits', 140, 260, 1], ['cryonite', 1, 1, .45], ['frostberry', 1, 2, .5], ['reactor_cell', 1, 1, .1]], examine: 'A shape of frost that hates warmth.' },
  warden: { name: 'The Rift Warden', boss: true, leash: 9, aoe: [4, 16, 'The Rift Warden slams the ground. A wave of frost rolls out!'], wake: 'The Rift Warden wakes at the far end of the Frost Rift...', lvl: 62, hp: 1500, att: 56, def: 54, max: 18, spd: 5, aggro: 5, resp: 360, drops: [['credits', 1500, 3000, 1], ['cryonite', 4, 7, 1], ['reactor_cell', 1, 2, 1], ['frostberry_tart', 2, 4, 1], ['warden_edge', 1, 1, .3]], examine: 'An ancient guardian of ice and old machinery.' },
  queen: { name: 'The Hollow Queen', boss: true, leash: 9, aoe: [2, 10, 'The Hollow Queen bursts, showering everyone in spores!'], wake: 'The Hollow Queen stirs in the south-west hollows...', lvl: 45, hp: 650, att: 42, def: 40, max: 14, spd: 5, aggro: 5, resp: 300, drops: [['credits', 400, 800, 1], ['xenite', 2, 4, 1], ['circuit', 3, 5, 1], ['chitin', 4, 6, 1], ['spore_pie', 2, 3, 1], ['reactor_cell', 1, 1, .5], ['queen_carapace', 1, 1, .25]], examine: 'The fungus remembers what it ate. All of it.' },
};

export interface ShopDef { title: string; greeting: string; stock: [ItemId, number][] }
export const SHOPS: Partial<Record<ObjType, ShopDef>> = {
  trader: { title: 'Quartermaster Ibo', greeting: 'Credits up front. I buy anything you haul in, at fair-ish prices.', stock: [['ration', 10], ['medgel', 60], ['plasma_cutter', 150], ['fiber_spool', 30], ['ferrite_ingot', 25]] },
  kade: { title: 'Armourer Kade', greeting: 'Ingots and liners. Make your own armour; I just sell the good bits.', stock: [['ferrite_ingot', 22], ['aurium_ingot', 60], ['cobalt_ingot', 110], ['iridium_ingot', 230], ['mesh_liner', 140], ['fiber_spool', 28]] },
  rho: { title: 'Gunsmith Rho', greeting: 'Point the shiny end away from me.', stock: [['ferrite_pistol', 110], ['aurium_revolver', 260], ['cobalt_carbine', 850], ['circuit', 65], ['reactor_cell', 1400]] },
  fen: { title: 'Botanist Fen', greeting: 'Everything here was grown with love. And fertiliser.', stock: [['glowcap', 12], ['silkweed', 16], ['spore_pod', 45], ['glowcap_stew', 28], ['crawler_steak', 65], ['spore_pie', 120]] },
  tal: { title: 'Forgemaster Tal', greeting: 'If it melts, I sell it. If it does not, I sell it for more.', stock: [['titan_ingot', 560], ['mesh_liner', 150], ['medgel', 55], ['roast_emberroot', 90], ['reactor_cell', 1300]] },
  oro: { title: 'Quartermaster Oro', greeting: 'Welcome to Vesper. Everything here wants to eat you, so buy food.', stock: [['viridium_ingot', 1100], ['lumen_thread', 520], ['mesh_liner', 160], ['reactor_cell', 1250], ['glowfruit_salad', 280], ['frostberry_tart', 170]] },
  quill: { title: 'Archivist Quill', greeting: 'The archives trade in knowledge. And, regrettably, credits.', stock: [['voidsteel_ingot', 2600], ['lumen_thread', 540], ['reactor_cell', 1200], ['starbloom_tea', 520], ['brute_roast', 340]] },
  iska: { title: 'Ranger Iska', greeting: 'Out here, food is armour. Buy plenty.', stock: [['frostberry_tart', 170], ['roast_emberroot', 85], ['medgel', 55], ['spore_pie', 110]] },
};

// ---- Quests ----
export interface QuestDef {
  name: string; giver: ObjType; requires?: string[];
  items?: Record<ItemId, number>;             // handed over at the end
  kills?: Partial<Record<EnemyKind, number>>; // counted while the quest is active
  reward: { credits: number; xp: [SkillId, number][]; items: ItemId[] };
  unlocks?: 'vesper' | 'zenith';             // finishing it opens a stargate route
  intro: string; nag: string; thanks: string; summary: string;
}
export const QUESTS: Record<string, QuestDef> = {
  lanes: {
    name: 'Clearing the Lanes', giver: 'vale', items: { ferrite: 5 }, kills: { drone: 3 },
    reward: { credits: 250, xp: [['attack', 500]], items: ['plasma_cutter'] },
    intro: "New recruit? Good. The mining lanes are choked with rogue drones, and the fabricators are starved for ore. Bring me five ferrite ore from the field east of here, and scrap three of those drones in the southern wreck field. Bring friends if you like.",
    nag: 'Five ferrite ore, three drones. Refine a few extra ore at the refinery if you want to fabricate a blade first.',
    thanks: 'Ore and a clean wreck field. Nice work. Take this cutter, you have earned it.',
    summary: 'Vale paid you and handed over a plasma cutter.',
  },
  crew: {
    name: 'Hungry Crew', giver: 'marrow', items: { glowcap_stew: 5, crawler_steak: 2 },
    reward: { credits: 300, xp: [['cook', 800], ['forage', 400]], items: ['spore_pie', 'spore_pie'] },
    intro: "The supply drop is late and the crew is eating ration bars again. I can't leave the galley. Pick glowcaps from the patches north of the outpost, cook me five glowcap stews, and bring two crawler steaks. Crawlers live in the craters to the south-east. Use my stove.",
    nag: 'Five glowcap stews and two crawler steaks. Burnt ones do not count.',
    thanks: 'Now that smells like a real meal. Here, take a couple of my spore pies for the road.',
    summary: 'Marrow fed the crew and gave you two spore pies.',
  },
  suits: {
    name: 'Suit Up', giver: 'marrow', requires: ['crew'], items: { fibre_body: 1, fibre_legs: 1, mesh_liner: 2 },
    reward: { credits: 450, xp: [['tailor', 1200], ['forage', 600]], items: ['fibre_head', 'fibre_hands', 'fibre_feet'] },
    intro: "The new recruits keep showing up in coveralls. Pick silkweed near the glowcap patches, spin it at the loom, and bring me a fibre vest, fibre trousers and two mesh liners. I'll see the rest of the set gets made.",
    nag: 'A fibre vest, fibre trousers and two mesh liners. Silkweed grows near the glowcaps; the loom is by the north door.',
    thanks: 'Lovely stitching. Here, finish your own set while you are at it.',
    summary: 'Marrow kitted out the recruits and gave you the rest of a fibre set.',
  },
  business: {
    name: 'Bazaar Business', giver: 'kade', items: { aurium_ingot: 5 },
    reward: { credits: 600, xp: [['mining', 1200], ['refine', 1200]], items: ['aurium_head'] },
    intro: "Aurium's selling faster than I can stock it. There's a quarry just south of here, mind the rats. Mine some, refine five ingots at any refinery and bring them to me. I'll throw in a helmet.",
    nag: 'Five aurium ingots. The quarry is south of the Bazaar; the nearest refinery is back at Haven Outpost.',
    thanks: 'Lovely shine on these. Here, your helmet, as promised.',
    summary: 'Kade bought your aurium and gave you an aurium helmet.',
  },
  pests: {
    name: 'Pest Control', giver: 'fen', kills: { rat: 6 }, items: { silkweed: 4 },
    reward: { credits: 350, xp: [['forage', 900], ['attack', 500], ['strength', 500]], items: ['glowcap_stew', 'glowcap_stew', 'glowcap_stew'] },
    intro: "The scrap rats from the quarry keep eating my seedlings. Chase off six of them. And while you're out, pick me four silkweed; there's some just east of the Bazaar.",
    nag: 'Six scrap rats and four silkweed, please. The rats live in the quarry south of here.',
    thanks: 'My seedlings thank you. Have some stew.',
    summary: 'Fen\'s garden is safe, and you got three stews.',
  },
  gunsmith: {
    name: "Gunsmith's Trial", giver: 'rho', kills: { sentinel: 4 },
    reward: { credits: 800, xp: [['ranged', 3000]], items: ['cobalt_carbine'] },
    intro: 'Want a real gun? Prove you can use one. Take down four Sentinels, either in the far north-east xenite field or on the Iridium Shelf. Ranged is the smart way; they hit hard up close.',
    nag: 'Four Sentinels. Shoot them from range if you have any sense.',
    thanks: 'Not bad. Take this carbine, it suits you.',
    summary: 'Rho gave you a cobalt carbine.',
  },
  flats: {
    name: 'Into the Flats', giver: 'tal', requires: ['lanes'], kills: { hound: 6 }, items: { emberite: 4 },
    reward: { credits: 2500, xp: [['mining', 5000], ['strength', 3000], ['defence', 3000]], items: ['reactor_cell', 'emberite_head'] },
    intro: 'The magma hounds have taken over the emberite vents. Put down six of them and bring me four emberite shards so I can get the forges hot again. Stay away from the lava. Obviously.',
    nag: 'Six magma hounds and four emberite shards. The vents are in the middle of the Flats.',
    thanks: 'Now we can forge properly. Take a helm and a cell for your trouble.',
    summary: 'You cleared the vents and Tal forged you an emberite helm.',
  },
  cold: {
    name: 'Cold Storage', giver: 'iska', items: { cryonite: 3, frostberry_tart: 3 },
    reward: { credits: 4000, xp: [['cook', 6000], ['forage', 4000], ['mining', 3000]], items: ['frostberry_tart', 'frostberry_tart', 'frostberry_tart'] },
    intro: 'Supplies for the winter. Three cryonite shards from the spires, and three frostberry tarts. The berries grow near the camp; any galley will do for baking. The Bazaar has one.',
    nag: 'Three cryonite shards and three frostberry tarts. Watch out for the wraiths around the spires.',
    thanks: 'The camp will make it through the cold now. Here, have some tarts back. I made extra.',
    summary: 'You stocked the Frost Rift camp for winter.',
  },
  warden: {
    name: 'The Rift Warden', giver: 'iska', requires: ['cold'], kills: { warden: 1 },
    reward: { credits: 8000, xp: [['attack', 6000], ['strength', 6000], ['defence', 6000], ['ranged', 6000]], items: ['warden_edge'] },
    intro: 'Something old guards the deepest part of the rift, to the south-east. It freezes everything near it. It will take your best crew, your best food, and probably a few tries.',
    nag: 'The Rift Warden waits at the far end of the rift. Bring a crew, and do not stand close together.',
    thanks: 'The rift is quiet for the first time in years. This blade was frozen into its chest. It is yours.',
    summary: 'You and your crew shattered the Rift Warden.',
  },
  // ---------- Vesper ----------
  vlanding: {
    name: 'Hostile Landing', giver: 'oro', kills: { stinger: 8 },
    reward: { credits: 6000, xp: [['attack', 8000], ['strength', 8000], ['ranged', 8000]], items: ['viridium_ingot', 'viridium_ingot', 'viridium_ingot'] },
    intro: 'Welcome to Vesper. The stingers in the jungle east of here keep swarming the landing. Thin them out: eight should get the message across.',
    nag: 'Eight stingers. The jungle starts just east of the landing.',
    thanks: 'Quiet at last. Take some viridium; you will want armour that can keep up.',
    summary: 'You cleared the stingers from Verdant Landing.',
  },
  canopy: {
    name: 'Under the Canopy', giver: 'oro', items: { lumen_thread: 6, glowfruit_salad: 4 },
    reward: { credits: 9000, xp: [['tailor', 15000], ['cook', 12000], ['forage', 10000]], items: ['lumen_head'] },
    intro: 'The crew needs proper suits and proper food. Lumen silk grows in the grove to the south; the brutes there will not like you picking it. Spin six lumen threads, and make four glowfruit salads.',
    nag: 'Six lumen threads and four glowfruit salads. The grove is south of the landing.',
    thanks: 'Beautiful work. Here, a hood woven from the same thread.',
    summary: 'You kitted out the Vesper crew and got a lumen hood.',
  },
  solar: {
    name: 'Stored Sunlight', giver: 'lyss', items: { solarite_core: 5 },
    reward: { credits: 12000, xp: [['refine', 20000], ['mining', 20000]], items: ['reactor_cell', 'reactor_cell'] },
    intro: 'The Super Stargate will need enormous power. Solarite stores sunlight; refined into cores, it might be enough. Mine it in the highlands north-east of here, watch for the shades, and bring me five cores.',
    nag: 'Five solarite cores. The highlands are north-east, past the jungle.',
    thanks: 'They are humming. Perfect. Take these cells; I have plenty now.',
    summary: 'You powered Lyss\'s experiments with solarite.',
  },
  hydra: {
    name: 'The Vesper Hydra', giver: 'lyss', requires: ['solar'], kills: { hydra: 1 },
    reward: { credits: 20000, xp: [['attack', 15000], ['strength', 15000], ['defence', 15000], ['ranged', 15000], ['hull', 8000]], items: ['solarite_body'] },
    intro: 'The gate needs a living heart to stabilise it. The only one big enough belongs to the Hydra in the south-east swamp. Take your best crew and plenty of food.',
    nag: 'The Hydra lives in the swamp to the south-east. Its acid hits everyone nearby, so spread out.',
    thanks: 'The heart is still beating. Incredible. Take this armour, you earned it.',
    summary: 'You and your crew brought down the Vesper Hydra.',
  },
  superstargate: {
    name: 'The Super Stargate', giver: 'lyss', requires: ['hydra', 'canopy'], unlocks: 'zenith',
    items: { solarite_core: 8, viridium_ingot: 10, lumen_thread: 10, reactor_cell: 6, hydra_heart: 1 },
    reward: { credits: 30000, xp: [['fab', 40000], ['refine', 30000], ['tailor', 30000]], items: [] },
    intro: 'This is it. The Super Stargate on the far eastern plateau can reach Zenith, the edge of known space. To wake it I need eight solarite cores, ten viridium ingots, ten lumen threads, six reactor cells and the Hydra\'s heart.',
    nag: 'Eight solarite cores, ten viridium ingots, ten lumen threads, six reactor cells and the Hydra\'s heart.',
    thanks: 'The Super Stargate is awake. Zenith is waiting. Be careful out there.',
    summary: 'You powered the Super Stargate. Zenith is open.',
  },
  // ---------- Zenith ----------
  shards: {
    name: 'Broken Glass', giver: 'quill', kills: { seraph: 10 },
    reward: { credits: 25000, xp: [['attack', 20000], ['strength', 20000], ['ranged', 20000]], items: ['voidsteel_ingot', 'voidsteel_ingot', 'voidsteel_ingot'] },
    intro: 'The glass seraphs in the voidsteel fields east of the Spire attack anyone who mines there. Break ten of them and the archive will reward you.',
    nag: 'Ten glass seraphs, in the voidsteel fields east of the Spire.',
    thanks: 'The archive notes your service. Take some voidsteel.',
    summary: 'You shattered ten glass seraphs.',
  },
  archive: {
    name: 'The Archive', giver: 'quill', items: { starbloom_tea: 6, voidsteel_ingot: 6 },
    reward: { credits: 35000, xp: [['cook', 30000], ['refine', 30000], ['forage', 30000]], items: ['reactor_cell', 'reactor_cell', 'reactor_cell'] },
    intro: 'The archive keepers need supplies: six starbloom teas, and six voidsteel ingots for new shelving. Starbloom only grows in a few places. Look near the fields and the rim.',
    nag: 'Six starbloom teas and six voidsteel ingots.',
    thanks: 'The archive will stand another thousand years. Thank you.',
    summary: 'You resupplied the Zenith archive.',
  },
  sovereign: {
    name: 'The Zenith Sovereign', giver: 'nyx', requires: ['shards'], kills: { sovereign: 1 },
    reward: { credits: 100000, xp: [['attack', 50000], ['strength', 50000], ['defence', 50000], ['ranged', 50000], ['hull', 30000]], items: ['sovereign_crown'] },
    intro: 'The Sovereign sits on a throne of plasma at the far end of Zenith. It has outlived its empire by ten thousand years. It will not outlive you. Bring everyone.',
    nag: 'The Sovereign\'s throne is in the far south-east, ringed with plasma. Spread out when it raises its blade.',
    thanks: 'It is over. Wear the crown, pilot. You have earned the stars.',
    summary: 'You defeated the Zenith Sovereign. The stars are yours.',
  },
  queen: {
    name: 'The Hollow Queen', giver: 'vale', requires: ['lanes'], kills: { queen: 1 },
    reward: { credits: 1500, xp: [['attack', 2000], ['strength', 2000], ['ranged', 2000], ['defence', 3000], ['hull', 1500]], items: ['xenite_shell'] },
    intro: 'Scouts found something nesting in the south-west hollows. The spore stalkers in the north caverns are just its runners. It is big, it hits everyone near it, and nobody comes back alone. Gather a crew, bring food, and put it down.',
    nag: 'The Hollow Queen is still out there, south-west of the outpost. Bring a crew and plenty of food.',
    thanks: 'You actually did it. The whole outpost owes you. Take this shell, it is the best we have.',
    summary: 'You and your crew destroyed the Hollow Queen.',
  },
  ridge: {
    name: 'Titan Ridge', giver: 'vale', requires: ['queen'], kills: { golem: 5 }, items: { titan_ingot: 3 },
    reward: { credits: 3000, xp: [['mining', 4000], ['refine', 4000], ['strength', 2000]], items: ['reactor_cell', 'reactor_cell'] },
    intro: 'With the Queen gone, the survey teams pushed east and found titanium on the ridge past the craters. The golems up there do not like visitors. Break five of them and bring me three titanium ingots so the fabricators can start on real armour.',
    nag: 'Five ridge golems and three titanium ingots. The ridge is east of the crawler craters.',
    thanks: 'Titanium. Finally. Take these reactor cells; you will need them for the top-tier gear.',
    summary: 'You opened Titan Ridge and earned two reactor cells.',
  },
  stargate: {
    name: 'The Stargate', giver: 'vale', requires: ['ridge', 'warden', 'flats'], unlocks: 'vesper',
    items: { titan_ingot: 8, emberite_ingot: 5, cryonite_core: 4, reactor_cell: 4, mesh_liner: 6 },
    reward: { credits: 10000, xp: [['fab', 20000], ['refine', 20000], ['mining', 10000]], items: [] },
    intro: 'You have seen the ring on the plateau south-east of the outpost. It is a stargate, and it is dead. Our engineers think it can be woken. We need eight titanium ingots, five emberite ingots, four cryonite cores, four reactor cells and six mesh liners. If it works, it leads to Vesper.',
    nag: 'Eight titanium ingots, five emberite ingots, four cryonite cores, four reactor cells and six mesh liners.',
    thanks: 'Listen to that hum. The gate is alive. Vesper is waiting on the other side. Use the gate whenever you are ready.',
    summary: 'You powered the Stargate. Vesper is open.',
  },
};
export interface QuestState { stage: number; kills: Partial<Record<EnemyKind, number>> }
/** The quest a giver offers right now: the first one not finished whose requirements are met. */
export function questFor(giver: ObjType, quests: Record<string, QuestState>): string | null {
  for (const [id, q] of Object.entries(QUESTS)) {
    if (q.giver !== giver || (quests[id]?.stage ?? 0) >= 2) continue;
    if ((q.requires || []).every(r => (quests[r]?.stage ?? 0) >= 2)) return id;
  }
  const done = Object.entries(QUESTS).filter(([id, q]) => q.giver === giver && (quests[id]?.stage ?? 0) >= 2);
  return done.length ? done[done.length - 1][0] : null;
}

// ---- XP ----
export const MAX_LEVEL = 99;
export const xpFor = (L: number) => Math.floor(25 * Math.pow(L - 1, 2.1));
export function levelOf(xp: number) { let L = 1; while (L < MAX_LEVEL && xp >= xpFor(L + 1)) L++; return L; }
/** Defence and Health count for everyone; then the better of melee (Attack + Strength) or Ranged. */
export function combatLevel(xp: Record<SkillId, number>) {
  const L = (s: SkillId) => levelOf(xp[s] || 0);
  const base = (L('defence') + L('hull')) * .25, melee = (L('attack') + L('strength')) * .325, ranged = L('ranged') * 1.5 * .325;
  return Math.max(3, Math.floor(base + Math.max(melee, ranged)));
}
export type Style = 'attack' | 'strength' | 'defence';
export const isRanged = (id: ItemId | null) => !!(id && ITEMS[id]?.range);
/** The most a hit can do: Strength drives melee, Ranged drives guns; the weapon's power adds on top. */
export function maxHit(xp: Record<SkillId, number>, weapon: ItemId | null, neck: ItemId | null = null) {
  const w = weapon ? ITEMS[weapon] : null, L = levelOf(xp[w?.range ? 'ranged' : 'strength'] || 0);
  return 1 + Math.floor((L + 8 + ((w?.pow ?? 0) + (neck ? ITEMS[neck]?.pow ?? 0 : 0)) * 2) / 7);
}
/** Accuracy roll: Attack for melee, Ranged for guns, plus the weapon's accuracy bonus. */
export function accuracy(xp: Record<SkillId, number>, weapon: ItemId | null, neck: ItemId | null = null) {
  const w = weapon ? ITEMS[weapon] : null;
  return (levelOf(xp[w?.range ? 'ranged' : 'attack'] || 0) + 8) * (64 + (w?.acc ?? 0) + (neck ? ITEMS[neck]?.acc ?? 0 : 0));
}
export function reqText(id: ItemId) {
  const r = ITEMS[id]?.req; return r ? `Needs ${SKILL_NAME[r[0]]} ${r[1]} to ${r[0] === 'defence' ? 'wear' : 'wield'}` : '';
}
export function armourTotal(eq: Record<EquipSlot, ItemId | null>) {
  let d = 0; for (const s of [...ARMOR_SLOTS, 'neck'] as EquipSlot[]) { const id = eq[s]; if (id && ITEMS[id]) d += ITEMS[id].def || 0; } return d;
}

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
  { skill: 'forage', upTo: 99, item: 'moonpetal', where: 'Foraging on Vesper and Zenith' },
];
/** Roll for a rare find after a successful gather. r1 and r2 are random numbers in [0,1). */
export function rollRare(skill: SkillId, nodeLvl: number, lvl: number, r1: number, r2: number): ItemId | null {
  const boost = 1 + Math.min(.5, Math.max(0, lvl - nodeLvl) / 60);
  if (r1 < RELIC_CHANCE * boost) return 'precursor_relic';
  if (r2 < RARE_CHANCE * boost) return RARES.find(r => r.skill === skill && nodeLvl <= r.upTo)?.item ?? null;
  return null;
}

// ---- Player save format ----
export interface PlayerSave {
  xp: Record<SkillId, number>;
  inv: (ItemId | null)[];
  bank: Record<ItemId, number>;
  eq: Record<EquipSlot, ItemId | null>;
  credits: number;
  quests: Record<string, QuestState>;
  friends: string[];
  pads: string[];
  world: 'kessra' | 'vesper' | 'zenith';
  gates: string[];
  style: Style;
  pos: [number, number];
  hp: number;
}
export const INV_SIZE = 28;
export const START: [number, number] = [14, 30];
export function freshSave(): PlayerSave {
  return {
    xp: { attack: 0, strength: 0, defence: 0, ranged: 0, hull: xpFor(10), mining: 0, salvage: 0, forage: 0, refine: 0, fab: 0, tailor: 0, cook: 0 },
    inv: ['ration', 'ration', 'ration', ...Array(INV_SIZE - 3).fill(null)], bank: {},
    eq: { weapon: null, head: null, body: null, legs: null, hands: null, feet: null, neck: null },
    credits: 25, quests: {}, friends: [], pads: ['outpost'], world: 'kessra', gates: [], style: 'attack', pos: [...START], hp: 10,
  };
}
