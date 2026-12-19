// Game content shared by the server and the client.
// Add new items, objects, enemies and recipes here; both sides read the same tables.

export type SkillId = 'attack' | 'defence' | 'hull' | 'mining' | 'salvage' | 'fab' | 'forage' | 'cook';
export const SKILLS: [SkillId, string][] = [
  ['attack', 'Attack'], ['defence', 'Defence'], ['hull', 'Hull'],
  ['mining', 'Mining'], ['salvage', 'Salvage'], ['fab', 'Fabrication'],
  ['forage', 'Foraging'], ['cook', 'Cooking'],
];
export const SKILL_NAME = Object.fromEntries(SKILLS) as Record<SkillId, string>;

export type IconShape = 'ore' | 'crystal' | 'scrap' | 'chip' | 'ration' | 'gel' | 'blade' | 'lance' | 'cutter' | 'plate' | 'coin' | 'mushroom' | 'pod' | 'meat' | 'bowl' | 'pie' | 'burnt';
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
  queen_carapace: { name: "Queen's carapace", value: 2400, slot: 'armor', def: 56, req: ['defence', 35], icon: ['plate', '#b07ae0'], examine: 'Chitin from the Hollow Queen. Light as foam, hard as hull plate.' },
  glowcap: { name: 'Glowcap', value: 5, icon: ['mushroom', '#5fd4c4'], examine: 'A glowing fungus. Edible once cooked.' },
  spore_pod: { name: 'Spore pod', value: 18, icon: ['pod', '#b07ae0'], examine: 'Rich, rubbery and faintly sweet.' },
  crawler_meat: { name: 'Crawler meat', value: 12, icon: ['meat', '#c9708a'], examine: 'Raw. Definitely cook this first.' },
  glowcap_stew: { name: 'Glowcap stew', value: 14, heal: 7, icon: ['bowl', '#5fd4c4'], examine: 'Restores 7 hull. Glows a little going down.' },
  crawler_steak: { name: 'Crawler steak', value: 30, heal: 11, icon: ['meat', '#9a5a3a'], examine: 'Restores 11 hull. Crunchy.' },
  spore_pie: { name: 'Spore pie', value: 55, heal: 18, icon: ['pie', '#b07ae0'], examine: 'Restores 18 hull. The crew favourite.' },
  burnt_food: { name: 'Burnt food', value: 0, icon: ['burnt', '#3a3036'], examine: 'Charcoal, mostly.' },
  credits: { name: 'Credits', value: 1, icon: ['coin', '#ffd25a'], examine: 'Outpost scrip.' },
} satisfies Record<string, ItemDef>;
export type ItemId = keyof typeof ITEMS;
export const item = (id: ItemId): ItemDef => ITEMS[id];
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, id);

export type ObjType = 'ferrite' | 'cobalt' | 'xenite' | 'wreck' | 'hulk' | 'glowcap' | 'sporepod' | 'locker' | 'fab' | 'med' | 'galley' | 'trader' | 'vale' | 'marrow';
export type UiKind = 'bank' | 'fab' | 'med' | 'shop' | 'quest' | 'galley' | 'trade';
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
  glowcap: { name: 'Glowcap patch', act: 'Forage', skill: 'forage', lvl: 1, xp: 16, loot: [['glowcap', 1]], dep: .35, resp: 8, examine: 'Soft blue light, and a smell like rain.' },
  sporepod: { name: 'Spore pod cluster', act: 'Forage', skill: 'forage', lvl: 18, xp: 44, loot: [['spore_pod', 1]], dep: .5, resp: 15, examine: 'The pods twitch when you get close.' },
  locker: { name: 'Storage locker', act: 'Open', ui: 'bank', examine: 'Your personal storage. Nobody else has the code.' },
  fab: { name: 'Fabricator', act: 'Use', ui: 'fab', examine: 'Turns raw material into useful things.' },
  med: { name: 'Med pod', act: 'Heal', ui: 'med', examine: 'Patches you up, no questions asked.' },
  galley: { name: 'Galley stove', act: 'Cook-at', ui: 'galley', examine: 'Induction burners, scorched by a thousand meals.' },
  trader: { name: 'Quartermaster Ibo', act: 'Trade', ui: 'shop', npc: '#e0a040', examine: 'Sells supplies. Buys almost anything.' },
  vale: { name: 'Commander Vale', act: 'Talk-to', ui: 'quest', npc: '#5fd4c4', examine: 'Runs Haven Outpost. Always busy.' },
  marrow: { name: 'Cook Marrow', act: 'Talk-to', ui: 'quest', npc: '#ff8f6b', examine: 'Feeds the whole outpost. Hates waste.' },
};

export type EnemyKind = 'drone' | 'crawler' | 'sentinel' | 'stalker' | 'queen';
export interface EnemyDef {
  boss?: boolean; leash?: number;
  name: string; lvl: number; hp: number; att: number; def: number; max: number; spd: number; aggro: number; resp: number;
  drops: [ItemId, number, number, number][]; examine: string;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  drone: { name: 'Scrap drone', lvl: 2, hp: 5, att: 2, def: 1, max: 1, spd: 4, aggro: 0, resp: 15, drops: [['credits', 5, 15, 1], ['scrap', 1, 1, .5]], examine: 'A malfunctioning patrol unit.' },
  crawler: { name: 'Void crawler', lvl: 9, hp: 22, att: 8, def: 7, max: 4, spd: 4, aggro: 3, resp: 25, drops: [['credits', 15, 40, 1], ['crawler_meat', 1, 1, .7], ['ration', 1, 1, .2], ['cobalt', 1, 1, .25]], examine: 'Too many legs. Far too many.' },
  stalker: { name: 'Spore stalker', lvl: 14, hp: 30, att: 13, def: 11, max: 5, spd: 4, aggro: 3, resp: 30, drops: [['credits', 25, 60, 1], ['spore_pod', 1, 1, .4], ['glowcap', 1, 2, .5]], examine: 'It moves like it is being pulled on strings.' },
  queen: { name: 'The Hollow Queen', boss: true, leash: 9, lvl: 45, hp: 650, att: 42, def: 40, max: 14, spd: 5, aggro: 5, resp: 300, drops: [['credits', 400, 800, 1], ['xenite', 2, 4, 1], ['circuit', 3, 5, 1], ['spore_pie', 2, 3, 1], ['queen_carapace', 1, 1, .25]], examine: 'The fungus remembers what it ate. All of it.' },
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

// Cooking at the galley: [cooked item, ingredients, level, xp]. Burnt food comes out on a failed roll.
export const COOKING: Recipe[] = [
  ['glowcap_stew', { glowcap: 1 }, 1, 22],
  ['crawler_steak', { crawler_meat: 1 }, 12, 48],
  ['spore_pie', { spore_pod: 1, glowcap: 1 }, 25, 85],
];
export const burnChance = (lvl: number, req: number) => Math.max(.03, .45 - (lvl - req) * .035);

// ---- Quests ----
export interface QuestDef {
  name: string; giver: ObjType; requires?: string[];
  items?: Partial<Record<ItemId, number>>;   // handed over at the end
  kills?: Partial<Record<EnemyKind, number>>; // counted while the quest is active
  reward: { credits: number; xp: [SkillId, number][]; items: ItemId[] };
  intro: string; nag: string; thanks: string; summary: string;
}
export const QUESTS: Record<string, QuestDef> = {
  lanes: {
    name: 'Clearing the Lanes', giver: 'vale', items: { ferrite: 5 }, kills: { drone: 3 },
    reward: { credits: 250, xp: [['attack', 500]], items: ['plasma_cutter'] },
    intro: "New recruit? Good. The mining lanes are choked with rogue drones, and the fabricators are starved for ore. Bring me five ferrite ore from the field east of here, and scrap three of those drones in the southern wreck field. Bring friends if you like.",
    nag: 'Five ferrite ore, three drones. Try the fabricator if you want a blade first.',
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
  queen: {
    name: 'The Hollow Queen', giver: 'vale', requires: ['lanes'], kills: { queen: 1 },
    reward: { credits: 1500, xp: [['attack', 3000], ['defence', 3000], ['hull', 1500]], items: ['xenite_shell'] },
    intro: 'Scouts found something nesting in the south-west hollows. The spore stalkers in the north caverns are just its runners. It is big, it hits everyone near it, and nobody comes back alone. Gather a crew, bring food, and put it down.',
    nag: 'The Hollow Queen is still out there, south-west of the outpost. Bring a crew and plenty of food.',
    thanks: 'You actually did it. The whole outpost owes you. Take this shell, it is the best we have.',
    summary: 'You and your crew destroyed the Hollow Queen.',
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
  quests: Record<string, QuestState>;
  friends: string[];
  style: 'attack' | 'defence';
  pos: [number, number];
  hp: number;
}
export const INV_SIZE = 28;
export const START: [number, number] = [14, 30];
export function freshSave(): PlayerSave {
  return {
    xp: { attack: 0, defence: 0, hull: xpFor(10), mining: 0, salvage: 0, fab: 0, forage: 0, cook: 0 },
    inv: ['ration', 'ration', 'ration', ...Array(INV_SIZE - 3).fill(null)], bank: {}, eq: { weapon: null, armor: null },
    credits: 25, quests: {}, friends: [], style: 'attack', pos: [...START], hp: 10,
  };
}
