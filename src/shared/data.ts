// Game content shared by the server and the client.
// Add new items, objects, enemies and recipes here; both sides read the same tables.

export type SkillId = 'attack' | 'defence' | 'hull' | 'mining' | 'salvage' | 'fab';
export const SKILLS: [SkillId, string][] = [
  ['attack', 'Attack'], ['defence', 'Defence'], ['hull', 'Hull'],
  ['mining', 'Mining'], ['salvage', 'Salvage'], ['fab', 'Fabrication'],
];
export const SKILL_NAME = Object.fromEntries(SKILLS) as Record<SkillId, string>;

export type IconShape = 'ore' | 'crystal' | 'scrap' | 'chip' | 'ration' | 'gel' | 'blade' | 'lance' | 'cutter' | 'plate' | 'coin';
export interface ItemDef {
  name: string;
  value: number;
  icon: [IconShape, string];
  examine: string;
  heal?: number;
  slot?: 'weapon' | 'armor';
  acc?: number; pow?: number; spd?: number; def?: number;
  req?: [SkillId, number];
}

export const ITEMS = {
  ferrite: { name: 'Ferrite ore', value: 6, icon: ['ore', '#c06a3e'], examine: 'Iron-rich ore. Good for basic gear.' },
  cobalt: { name: 'Cobalt ore', value: 22, icon: ['ore', '#5584dc'], examine: 'Dense, blue and worth a fair bit.' },
  xenite: { name: 'Xenite crystal', value: 65, icon: ['crystal', '#6ff0c8'], examine: 'Warm to the touch, even through gloves.' },
  scrap: { name: 'Scrap metal', value: 4, icon: ['scrap', '#9aa0ad'], examine: 'Twisted plating. Someone can use it.' },
  circuit: { name: 'Circuit board', value: 28, icon: ['chip', '#4cc46a'], examine: 'Still works. Mostly.' },
  ration: { name: 'Ration pack', value: 6, heal: 5, icon: ['ration', '#e0a040'], examine: 'Restores 5 hull. Tastes like cardboard.' },
  medgel: { name: 'Medgel', value: 30, heal: 12, icon: ['gel', '#ff6b8a'], examine: 'Restores 12 hull. Stings a bit.' },
  ferrite_blade: { name: 'Ferrite blade', value: 40, slot: 'weapon', acc: 6, pow: 4, spd: 4, req: ['attack', 1], icon: ['blade', '#c06a3e'], examine: 'A heavy cleaver of rusty metal.' },
  plasma_cutter: { name: 'Plasma cutter', value: 120, slot: 'weapon', acc: 12, pow: 6, spd: 3, req: ['attack', 5], icon: ['cutter', '#ff6b4a'], examine: 'A mining tool. Also a weapon, if you are brave.' },
  cobalt_blade: { name: 'Cobalt blade', value: 170, slot: 'weapon', acc: 20, pow: 12, spd: 4, req: ['attack', 15], icon: ['blade', '#5584dc'], examine: 'Balanced and sharp.' },
  xenite_lance: { name: 'Xenite lance', value: 540, slot: 'weapon', acc: 38, pow: 24, spd: 5, req: ['attack', 30], icon: ['lance', '#6ff0c8'], examine: 'It sings when it hits.' },
  ferrite_plate: { name: 'Ferrite plating', value: 50, slot: 'armor', def: 10, req: ['defence', 1], icon: ['plate', '#c06a3e'], examine: 'Bolt-on suit armour. Heavy.' },
  cobalt_plate: { name: 'Cobalt plating', value: 210, slot: 'armor', def: 26, req: ['defence', 15], icon: ['plate', '#5584dc'], examine: 'Light, tough suit armour.' },
  xenite_shell: { name: 'Xenite shell', value: 640, slot: 'armor', def: 44, req: ['defence', 30], icon: ['plate', '#6ff0c8'], examine: 'Glows faintly. Stops nearly anything.' },
  credits: { name: 'Credits', value: 1, icon: ['coin', '#ffd25a'], examine: 'Outpost scrip.' },
} satisfies Record<string, ItemDef>;
export type ItemId = keyof typeof ITEMS;
export const item = (id: ItemId): ItemDef => ITEMS[id];
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, id);

export type ObjType = 'ferrite' | 'cobalt' | 'xenite' | 'wreck' | 'hulk' | 'locker' | 'fab' | 'med' | 'trader' | 'vale';
export type UiKind = 'bank' | 'fab' | 'med' | 'shop' | 'quest';
export interface ObjDef {
  name: string; act: string; examine: string;
  skill?: SkillId; lvl?: number; xp?: number; loot?: [ItemId, number][]; dep?: number; resp?: number;
  ui?: UiKind; npc?: string;
}
export const OBJ: Record<ObjType, ObjDef> = {
  ferrite: { name: 'Ferrite asteroid', act: 'Mine', skill: 'mining', lvl: 1, xp: 18, loot: [['ferrite', 1]], dep: .45, resp: 7, examine: 'A rust-red lump of iron-rich rock.' },
  cobalt: { name: 'Cobalt asteroid', act: 'Mine', skill: 'mining', lvl: 15, xp: 42, loot: [['cobalt', 1]], dep: .55, resp: 12, examine: 'Blue veins glint in the dust.' },
  xenite: { name: 'Xenite formation', act: 'Mine', skill: 'mining', lvl: 30, xp: 90, loot: [['xenite', 1]], dep: .7, resp: 22, examine: 'It hums faintly. Probably fine.' },
  wreck: { name: 'Drone wreck', act: 'Salvage', skill: 'salvage', lvl: 1, xp: 20, loot: [['scrap', .8], ['circuit', .2]], dep: .4, resp: 8, examine: 'What is left of a patrol drone.' },
  hulk: { name: 'Freighter hulk', act: 'Salvage', skill: 'salvage', lvl: 20, xp: 55, loot: [['scrap', .5], ['circuit', .35], ['medgel', .15]], dep: .3, resp: 18, examine: 'A cargo hauler that never made it home.' },
  locker: { name: 'Storage locker', act: 'Open', ui: 'bank', examine: 'Your personal storage. Nobody else has the code.' },
  fab: { name: 'Fabricator', act: 'Use', ui: 'fab', examine: 'Turns raw material into useful things.' },
  med: { name: 'Med pod', act: 'Heal', ui: 'med', examine: 'Patches you up, no questions asked.' },
  trader: { name: 'Quartermaster Ibo', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Sells supplies. Buys almost anything.' },
  vale: { name: 'Commander Vale', act: 'Talk-to', ui: 'quest', npc: '#5fd4c4', examine: 'Runs Haven Outpost. Always busy.' },
};

export type EnemyKind = 'drone' | 'crawler' | 'sentinel';
export interface EnemyDef {
  name: string; lvl: number; hp: number; att: number; def: number; max: number; spd: number; aggro: number; resp: number;
  drops: [ItemId, number, number, number][]; examine: string;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  drone: { name: 'Scrap drone', lvl: 2, hp: 5, att: 2, def: 1, max: 1, spd: 4, aggro: 0, resp: 15, drops: [['credits', 5, 15, 1], ['scrap', 1, 1, .5]], examine: 'A malfunctioning patrol unit.' },
  crawler: { name: 'Void crawler', lvl: 9, hp: 22, att: 8, def: 7, max: 4, spd: 4, aggro: 3, resp: 25, drops: [['credits', 15, 40, 1], ['ration', 1, 1, .3], ['cobalt', 1, 1, .25]], examine: 'Too many legs. Far too many.' },
  sentinel: { name: 'Sentinel Mk II', lvl: 24, hp: 48, att: 22, def: 22, max: 8, spd: 5, aggro: 4, resp: 40, drops: [['credits', 60, 140, 1], ['circuit', 1, 2, .6], ['xenite', 1, 1, .3]], examine: 'An old war machine, still guarding something.' },
};

export type Recipe = [ItemId, Partial<Record<ItemId, number>>, number, number];
export const RECIPES: Recipe[] = [
  ['ferrite_blade', { ferrite: 2 }, 1, 25],
  ['ferrite_plate', { ferrite: 3 }, 4, 40],
  ['medgel', { scrap: 2, circuit: 1 }, 10, 32],
  ['cobalt_blade', { cobalt: 2, circuit: 1 }, 15, 80],
  ['cobalt_plate', { cobalt: 3, scrap: 2 }, 20, 115],
  ['xenite_lance', { xenite: 2, circuit: 2 }, 30, 220],
  ['xenite_shell', { xenite: 3, circuit: 2, cobalt: 1 }, 35, 300],
];
export const SHOP: [ItemId, number][] = [['ration', 10], ['medgel', 60], ['plasma_cutter', 150], ['ferrite_plate', 80]];

// ---- XP ----
export const MAX_LEVEL = 50;
export const xpFor = (L: number) => Math.floor(25 * Math.pow(L - 1, 2.1));
export function levelOf(xp: number) { let L = 1; while (L < MAX_LEVEL && xp >= xpFor(L + 1)) L++; return L; }
export function combatLevel(xp: Record<SkillId, number>) {
  return Math.max(3, Math.floor(levelOf(xp.attack) * .4 + levelOf(xp.defence) * .35 + levelOf(xp.hull) * .3));
}

// ---- Player save format ----
export interface PlayerSave {
  xp: Record<SkillId, number>;
  inv: (ItemId | null)[];
  bank: Partial<Record<ItemId, number>>;
  eq: { weapon: ItemId | null; armor: ItemId | null };
  credits: number;
  quest: { stage: number; kills: number };
  style: 'attack' | 'defence';
  pos: [number, number];
  hp: number;
}
export const INV_SIZE = 28;
export const START: [number, number] = [14, 30];
export function freshSave(): PlayerSave {
  return {
    xp: { attack: 0, defence: 0, hull: xpFor(10), mining: 0, salvage: 0, fab: 0 },
    inv: ['ration', 'ration', 'ration', ...Array(INV_SIZE - 3).fill(null)], bank: {}, eq: { weapon: null, armor: null },
    credits: 25, quest: { stage: 0, kills: 0 }, style: 'attack', pos: [...START], hp: 10,
  };
}
