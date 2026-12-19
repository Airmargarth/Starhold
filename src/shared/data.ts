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
export type EquipSlot = 'weapon' | ArmorSlot;
export const ARMOR_SLOTS: ArmorSlot[] = ['head', 'body', 'legs', 'hands', 'feet'];
export const EQUIP_SLOTS: EquipSlot[] = ['weapon', ...ARMOR_SLOTS];
export const SLOT_NAME: Record<EquipSlot, string> = { weapon: 'Weapon', head: 'Head', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet' };

export type IconShape = 'gun' | 'ore' | 'crystal' | 'scrap' | 'chip' | 'ration' | 'gel' | 'blade' | 'lance' | 'cutter' | 'maul' | 'plate' | 'helmet' | 'legs' | 'gloves' | 'boots'
  | 'coin' | 'mushroom' | 'pod' | 'meat' | 'bowl' | 'pie' | 'burnt' | 'ingot' | 'spool' | 'fabric' | 'chitin' | 'cell' | 'weed';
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
  burnt_food: { name: 'Burnt food', value: 0, icon: ['burnt', '#3a3036'], examine: 'Charcoal, mostly.' },
  // unique gear
  plasma_cutter: { name: 'Plasma cutter', value: 120, slot: 'weapon', acc: 12, pow: 6, spd: 3, req: ['attack', 5], icon: ['cutter', '#ff6b4a'], examine: 'A mining tool. Also a weapon, if you are brave.' },
  warden_edge: { name: "Warden's edge", value: 6000, slot: 'weapon', acc: 72, pow: 46, spd: 4, req: ['attack', 55], icon: ['blade', '#dff6ff'], examine: 'A blade of living ice from the Rift Warden.' },
  queen_carapace: { name: "Queen's carapace", value: 2400, slot: 'body', def: 64, req: ['defence', 35], icon: ['plate', '#b07ae0'], examine: 'Chitin from the Hollow Queen. Light as foam, hard as hull plate.' },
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
  ],
  fab: [{ out: 'medgel', need: { scrap: 2, circuit: 1 }, lvl: 10, xp: 32 }],
  loom: [
    { out: 'fiber_spool', need: { silkweed: 2 }, lvl: 1, xp: 14 },
    { out: 'mesh_liner', need: { fiber_spool: 2, scrap: 1 }, lvl: 12, xp: 38 },
  ],
  galley: [
    { out: 'glowcap_stew', need: { glowcap: 1 }, lvl: 1, xp: 22 },
    { out: 'crawler_steak', need: { crawler_meat: 1 }, lvl: 12, xp: 48 },
    { out: 'spore_pie', need: { spore_pod: 1, glowcap: 1 }, lvl: 25, xp: 85 },
    { out: 'roast_emberroot', need: { emberroot: 1 }, lvl: 32, xp: 100 },
    { out: 'frostberry_tart', need: { frostberry: 2, glowcap: 1 }, lvl: 45, xp: 150 },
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
export type ObjType = 'ferrite' | 'cobalt' | 'xenite' | 'titanium' | 'aurium' | 'iridium' | 'emberite' | 'cryonite' | 'wreck' | 'hulk'
  | 'glowcap' | 'sporepod' | 'silkweed' | 'emberroot' | 'frostberry'
  | 'locker' | 'fab' | 'refinery' | 'loom' | 'med' | 'galley' | 'pad' | 'trader' | 'vale' | 'marrow' | 'kade' | 'rho' | 'fen' | 'tal' | 'iska';
export type UiKind = 'bank' | 'med' | 'shop' | 'quest' | 'trade' | 'pads' | Station;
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
  titanium: { name: 'Titanium vein', act: 'Mine', skill: 'mining', lvl: 40, xp: 125, loot: [['titanium', 1]], dep: .7, resp: 26, examine: 'Pale metal threaded through black rock.' },
  wreck: { name: 'Drone wreck', act: 'Salvage', skill: 'salvage', lvl: 1, xp: 20, loot: [['scrap', .8], ['circuit', .2]], dep: .4, resp: 8, examine: 'What is left of a patrol drone.' },
  hulk: { name: 'Freighter hulk', act: 'Salvage', skill: 'salvage', lvl: 20, xp: 55, loot: [['scrap', .47], ['circuit', .35], ['medgel', .14], ['reactor_cell', .04]], dep: .3, resp: 18, examine: 'A cargo hauler that never made it home.' },
  glowcap: { name: 'Glowcap patch', act: 'Forage', skill: 'forage', lvl: 1, xp: 16, loot: [['glowcap', 1]], dep: .35, resp: 8, examine: 'Soft blue light, and a smell like rain.' },
  silkweed: { name: 'Silkweed tuft', act: 'Forage', skill: 'forage', lvl: 8, xp: 26, loot: [['silkweed', 1]], dep: .4, resp: 10, examine: 'Silvery strands ripple without any wind.' },
  sporepod: { name: 'Spore pod cluster', act: 'Forage', skill: 'forage', lvl: 18, xp: 44, loot: [['spore_pod', 1]], dep: .5, resp: 15, examine: 'The pods twitch when you get close.' },
  emberroot: { name: 'Emberroot plant', act: 'Forage', skill: 'forage', lvl: 30, xp: 70, loot: [['emberroot', 1]], dep: .45, resp: 14, examine: 'Red roots poking out of warm ash.' },
  frostberry: { name: 'Frostberry bush', act: 'Forage', skill: 'forage', lvl: 40, xp: 95, loot: [['frostberry', 1]], dep: .5, resp: 16, examine: 'Pale berries hanging in frozen clusters.' },
  locker: { name: 'Storage locker', act: 'Open', ui: 'bank', examine: 'Your personal storage. Nobody else has the code.' },
  fab: { name: 'Fabricator', act: 'Use', ui: 'fab', examine: 'Turns ingots into armour and weapons.' },
  refinery: { name: 'Refinery', act: 'Refine-at', ui: 'refinery', examine: 'Melts ore down into clean ingots.' },
  loom: { name: 'Fibre loom', act: 'Weave-at', ui: 'loom', examine: 'Spins silkweed and stitches suits.' },
  med: { name: 'Med pod', act: 'Heal', ui: 'med', examine: 'Patches you up, no questions asked.' },
  galley: { name: 'Galley stove', act: 'Cook-at', ui: 'galley', examine: 'Induction burners, scorched by a thousand meals.' },
  pad: { name: 'Transit pad', act: 'Travel', ui: 'pads', examine: 'Step on, pick a destination, hold your breath.' },
  trader: { name: 'Quartermaster Ibo', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Sells supplies. Buys almost anything.', where: 'in Haven Outpost' },
  vale: { name: 'Commander Vale', act: 'Talk-to', ui: 'quest', npc: '#5fd4c4', examine: 'Runs Haven Outpost. Always busy.', where: 'in Haven Outpost' },
  marrow: { name: 'Cook Marrow', act: 'Talk-to', ui: 'quest', npc: '#ff8f6b', examine: 'Feeds the whole outpost. Hates waste.', where: 'in Haven Outpost' },
  kade: { name: 'Armourer Kade', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#c06a3e', examine: 'Sells ingots and liners. Strong opinions about rivets.', where: 'in the Scrapyard Bazaar' },
  rho: { name: 'Gunsmith Rho', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff6b4a', examine: 'Sells guns, circuits and power cells.', where: 'in the Scrapyard Bazaar' },
  fen: { name: 'Botanist Fen', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#7dd87a', examine: 'Sells seeds, fibre and food. Talks to plants.', where: 'in the Scrapyard Bazaar' },
  tal: { name: 'Forgemaster Tal', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#ff8f3a', examine: 'Runs the Ember Flats camp. Eyebrows long gone.', where: 'at the Ember Flats camp' },
  iska: { name: 'Ranger Iska', act: 'Talk-to', ui: 'quest', alt: { act: 'Trade', ui: 'shop' }, npc: '#9ee8ff', examine: 'Keeps the Frost Rift camp running.', where: 'at the Frost Rift camp' },
};

// ---- Enemies ----
export type EnemyKind = 'drone' | 'rat' | 'crawler' | 'sentinel' | 'stalker' | 'golem' | 'hound' | 'wraith' | 'queen' | 'warden';
export interface EnemyDef {
  boss?: boolean; leash?: number;
  name: string; lvl: number; hp: number; att: number; def: number; max: number; spd: number; aggro: number; resp: number;
  drops: [ItemId, number, number, number][]; examine: string;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  drone: { name: 'Scrap drone', lvl: 2, hp: 5, att: 2, def: 1, max: 1, spd: 4, aggro: 0, resp: 15, drops: [['credits', 5, 15, 1], ['scrap', 1, 1, .5]], examine: 'A malfunctioning patrol unit.' },
  crawler: { name: 'Void crawler', lvl: 9, hp: 22, att: 8, def: 7, max: 4, spd: 4, aggro: 3, resp: 25, drops: [['credits', 15, 40, 1], ['crawler_meat', 1, 1, .7], ['chitin', 1, 1, .5], ['ration', 1, 1, .2], ['cobalt', 1, 1, .25]], examine: 'Too many legs. Far too many.' },
  stalker: { name: 'Spore stalker', lvl: 14, hp: 30, att: 13, def: 11, max: 5, spd: 4, aggro: 3, resp: 30, drops: [['credits', 25, 60, 1], ['chitin', 1, 2, .6], ['spore_pod', 1, 1, .4], ['silkweed', 1, 2, .4], ['glowcap', 1, 2, .5]], examine: 'It moves like it is being pulled on strings.' },
  sentinel: { name: 'Sentinel Mk II', lvl: 24, hp: 48, att: 22, def: 22, max: 8, spd: 5, aggro: 4, resp: 40, drops: [['credits', 60, 140, 1], ['circuit', 1, 2, .6], ['xenite', 1, 1, .3], ['reactor_cell', 1, 1, .08]], examine: 'An old war machine, still guarding something.' },
  golem: { name: 'Ridge golem', lvl: 34, hp: 75, att: 30, def: 34, max: 9, spd: 5, aggro: 3, resp: 40, drops: [['credits', 80, 160, 1], ['titanium', 1, 2, .6], ['scrap', 2, 3, .5], ['reactor_cell', 1, 1, .18]], examine: 'A slab of living rock with a titanium heart.' },
  rat: { name: 'Scrap rat', lvl: 4, hp: 9, att: 4, def: 3, max: 2, spd: 4, aggro: 0, resp: 15, drops: [['credits', 8, 20, 1], ['scrap', 1, 1, .4], ['aurium', 1, 1, .25]], examine: 'Chews cables for fun.' },
  hound: { name: 'Magma hound', lvl: 38, hp: 80, att: 34, def: 30, max: 10, spd: 4, aggro: 4, resp: 35, drops: [['credits', 90, 180, 1], ['emberite', 1, 1, .45], ['emberroot', 1, 2, .35], ['chitin', 1, 2, .4], ['reactor_cell', 1, 1, .05]], examine: 'Its breath is literally on fire.' },
  wraith: { name: 'Rime wraith', lvl: 50, hp: 110, att: 46, def: 44, max: 13, spd: 5, aggro: 4, resp: 40, drops: [['credits', 140, 260, 1], ['cryonite', 1, 1, .45], ['frostberry', 1, 2, .5], ['reactor_cell', 1, 1, .1]], examine: 'A shape of frost that hates warmth.' },
  warden: { name: 'The Rift Warden', boss: true, leash: 9, lvl: 62, hp: 1500, att: 56, def: 54, max: 18, spd: 5, aggro: 5, resp: 360, drops: [['credits', 1500, 3000, 1], ['cryonite', 4, 7, 1], ['reactor_cell', 1, 2, 1], ['frostberry_tart', 2, 4, 1], ['warden_edge', 1, 1, .3]], examine: 'An ancient guardian of ice and old machinery.' },
  queen: { name: 'The Hollow Queen', boss: true, leash: 9, lvl: 45, hp: 650, att: 42, def: 40, max: 14, spd: 5, aggro: 5, resp: 300, drops: [['credits', 400, 800, 1], ['xenite', 2, 4, 1], ['circuit', 3, 5, 1], ['chitin', 4, 6, 1], ['spore_pie', 2, 3, 1], ['reactor_cell', 1, 1, .5], ['queen_carapace', 1, 1, .25]], examine: 'The fungus remembers what it ate. All of it.' },
};

export interface ShopDef { title: string; greeting: string; stock: [ItemId, number][] }
export const SHOPS: Partial<Record<ObjType, ShopDef>> = {
  trader: { title: 'Quartermaster Ibo', greeting: 'Credits up front. I buy anything you haul in, at fair-ish prices.', stock: [['ration', 10], ['medgel', 60], ['plasma_cutter', 150], ['fiber_spool', 30], ['ferrite_ingot', 25]] },
  kade: { title: 'Armourer Kade', greeting: 'Ingots and liners. Make your own armour; I just sell the good bits.', stock: [['ferrite_ingot', 22], ['aurium_ingot', 60], ['cobalt_ingot', 110], ['iridium_ingot', 230], ['mesh_liner', 140], ['fiber_spool', 28]] },
  rho: { title: 'Gunsmith Rho', greeting: 'Point the shiny end away from me.', stock: [['ferrite_pistol', 110], ['aurium_revolver', 260], ['cobalt_carbine', 850], ['circuit', 65], ['reactor_cell', 1400]] },
  fen: { title: 'Botanist Fen', greeting: 'Everything here was grown with love. And fertiliser.', stock: [['glowcap', 12], ['silkweed', 16], ['spore_pod', 45], ['glowcap_stew', 28], ['crawler_steak', 65], ['spore_pie', 120]] },
  tal: { title: 'Forgemaster Tal', greeting: 'If it melts, I sell it. If it does not, I sell it for more.', stock: [['titan_ingot', 560], ['mesh_liner', 150], ['medgel', 55], ['roast_emberroot', 90], ['reactor_cell', 1300]] },
  iska: { title: 'Ranger Iska', greeting: 'Out here, food is armour. Buy plenty.', stock: [['frostberry_tart', 170], ['roast_emberroot', 85], ['medgel', 55], ['spore_pie', 110]] },
};

// ---- Quests ----
export interface QuestDef {
  name: string; giver: ObjType; requires?: string[];
  items?: Record<ItemId, number>;             // handed over at the end
  kills?: Partial<Record<EnemyKind, number>>; // counted while the quest is active
  reward: { credits: number; xp: [SkillId, number][]; items: ItemId[] };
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
export const MAX_LEVEL = 60;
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
export function maxHit(xp: Record<SkillId, number>, weapon: ItemId | null) {
  const w = weapon ? ITEMS[weapon] : null, L = levelOf(xp[w?.range ? 'ranged' : 'strength'] || 0);
  return 1 + Math.floor((L + 8 + (w?.pow ?? 0) * 2) / 7);
}
/** Accuracy roll: Attack for melee, Ranged for guns, plus the weapon's accuracy bonus. */
export function accuracy(xp: Record<SkillId, number>, weapon: ItemId | null) {
  const w = weapon ? ITEMS[weapon] : null;
  return (levelOf(xp[w?.range ? 'ranged' : 'attack'] || 0) + 8) * (64 + (w?.acc ?? 0));
}
export function reqText(id: ItemId) {
  const r = ITEMS[id]?.req; return r ? `Needs ${SKILL_NAME[r[0]]} ${r[1]} to ${r[0] === 'defence' ? 'wear' : 'wield'}` : '';
}
export function armourTotal(eq: Record<EquipSlot, ItemId | null>) {
  let d = 0; for (const s of ARMOR_SLOTS) { const id = eq[s]; if (id && ITEMS[id]) d += ITEMS[id].def || 0; } return d;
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
    eq: { weapon: null, head: null, body: null, legs: null, hands: null, feet: null },
    credits: 25, quests: {}, friends: [], pads: ['outpost'], style: 'attack', pos: [...START], hp: 10,
  };
}
