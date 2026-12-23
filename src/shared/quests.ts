// Quests: the main story (linear, one world after another), side quests, and daily and weekly jobs.
// A quest is a list of steps. Progress is the current step and a counter; a step is done when its target is met.
import { baseHp, ENEMY, ITEMS, OBJ, CRAFT, STATION_SKILL, combatLevel, levelOf, type EnemyKind, type ItemId, type Job, type ObjType, type PlayerSave, type SkillId } from './data.ts';
import { COURSES, WORLDS, type WorldId } from './world.ts';
import { GLYPH_WORLD } from './glyphs.ts';
import { CAVES, type CaveId } from './caves.ts';

export type Step =
  | { k: 'talk'; npc: ObjType; say: string }
  | { k: 'give'; npc: ObjType; items: Record<ItemId, number>; say: string }
  | { k: 'visit'; world: WorldId; x: number; y: number; r: number; place: string }
  | { k: 'gather'; item: ItemId; n: number; hint?: string }
  | { k: 'make'; item: ItemId; n: number; hint?: string }
  | { k: 'kill'; enemy: EnemyKind; n: number; hint?: string }
  | { k: 'boss'; enemy: EnemyKind; hint: string }
  | { k: 'equip'; hint: string } | { k: 'eat'; hint: string } | { k: 'bank'; hint: string }
  | { k: 'lap'; course: string; n: number }
  | { k: 'glyph'; n: number; hint: string }
  | { k: 'glyphs'; world: WorldId }
  | { k: 'unseal'; cave: CaveId; hint: string }                // dig a cave's entrance open
  | { k: 'cave'; cave: CaveId; hint: string }                  // reach the cache at the end of a cave
  | { k: 'kit'; hint: string }                                // choose a starting kit
  | { k: 'set'; hint: string }                                // wear five armour pieces of one type
  | { k: 'auto'; hint: string }                               // switch on Auto mode
  | { k: 'forge'; op: 'upgrade' | 'drill' | 'set'; hint: string }
  | { k: 'list'; hint: string }                               // list something on the market board
  | { k: 'use'; obj: ObjType; hint: string }                  // open a station or board
  | { k: 'plant'; hint: string };                             // plant a seed
export interface QuestDef {
  name: string; chain: 'main' | 'side'; world: WorldId; giver: ObjType; requires: string[]; rec: string;
  intro: string; outro: string; summary: string;
  steps: Step[];
  /** Handed over when the quest is accepted. */
  gift?: ItemId[];
  reward: { credits: number; xp: [SkillId, number][]; items: ItemId[] };
  /** What finishing (or, for agility, accepting) the quest opens up. */
  unlock?: { agility?: boolean; gate?: WorldId; raise?: WorldId; address?: WorldId[] };
}

const M = 'main' as const, S = 'side' as const;
export const QUESTS: Record<string, QuestDef> = {
  // ================= Kessra =================
  // ----- First Night on Kessra: the opening campaign, about three hours, carried by the main story -----
  first_night: {
    name: 'First Night', chain: M, world: 'kessra', giver: 'pip', requires: [], rec: 'Chapter 1 of First Night on Kessra',
    intro: "You made it down in one piece! I'm Ensign Pip. Commander Vale says every new pilot gets a kit, so pick one, and then let's see you use it. Scrap drones keep drifting in from the wreck field south of the outpost.",
    outro: "See? You're a natural. Keep those drones off the outpost and you'll get on with Vale just fine.",
    summary: 'You chose your kit and fought your first drones.',
    steps: [
      { k: 'kit', hint: 'Choose a kit: blade and dagger, pistol and sight, or blade and shield.' },
      { k: 'kill', enemy: 'drone', n: 3, hint: 'Scrap drones float in the wreck field just south of the outpost. Click one to attack it.' },
      { k: 'eat', hint: 'Click a ration in your cargo, or press E, to heal up.' },
      { k: 'talk', npc: 'pip', say: "Three drones down and still standing. Your health comes back by itself, or right away at the med pod. Now, about that suit of yours..." },
    ],
    reward: { credits: 150, xp: [['attack', 500], ['strength', 500], ['defence', 500], ['ranged', 500], ['hull', 300], ['fab', 500]], items: ['ration', 'ration'] },
  },
  hammer: {
    name: 'Hammer and Ore', chain: M, world: 'kessra', giver: 'pip', requires: ['first_night'], rec: 'Chapter 2: a full suit of armour',
    intro: "That flight suit won't stop a stapler. Let's make you a proper suit: ferrite ore from the rocks east of the outpost, melted at the refinery, hammered at the fabricator. Five pieces makes a set, and a full set does something special.",
    outro: "Look at you. Heavy plate, a cooked meal and Auto mode. You'll do. Commander Vale wants to see you: something about a signal.",
    summary: 'You made and wore a full set of ferrite armour.',
    steps: [
      { k: 'gather', item: 'ferrite', n: 9, hint: 'Rust-red ferrite rocks sit just east of the outpost. Click one; keep clicking as each runs dry.' },
      { k: 'make', item: 'ferrite_ingot', n: 9, hint: 'Click the refinery in the outpost and melt your ore into ingots.' },
      { k: 'make', item: 'ferrite_head', n: 1, hint: 'At the fabricator: a ferrite helmet (2 ingots).' },
      { k: 'make', item: 'ferrite_plate', n: 1, hint: 'At the fabricator: a ferrite chestplate (3 ingots).' },
      { k: 'make', item: 'ferrite_legs', n: 1, hint: 'At the fabricator: ferrite greaves (2 ingots).' },
      { k: 'make', item: 'ferrite_hands', n: 1, hint: 'At the fabricator: ferrite gauntlets (1 ingot).' },
      { k: 'make', item: 'ferrite_feet', n: 1, hint: 'At the fabricator: ferrite boots (1 ingot).' },
      { k: 'set', hint: 'Wear all five pieces: click each one in your cargo. A full set of one armour type gives a set bonus.' },
      { k: 'auto', hint: 'Turn on Auto mode (press A, or the Auto button): it keeps gathering or fighting the same thing for you.' },
      { k: 'gather', item: 'glowcap', n: 2, hint: 'Glowcaps glow just north of the outpost. Auto mode will pick them for you.' },
      { k: 'make', item: 'glowcap_stew', n: 1, hint: 'Cook a glowcap at the galley stove. If it burns, try another.' },
      { k: 'bank', hint: 'Open a storage locker in the outpost and put something in it, so you have room to carry more.' },
      { k: 'talk', npc: 'pip', say: "Heavy plate, a hot meal, and room in your pack. That's how pilots last out here." },
    ],
    reward: { credits: 300, xp: [['fab', 1200], ['mining', 800], ['refine', 600], ['defence', 2500], ['cook', 300]], items: [] },
  },
  signal: {
    name: 'A Strange Signal', chain: M, world: 'kessra', giver: 'vale', requires: ['hammer'], rec: 'Chapter 3',
    intro: "Pilot. Our sensors keep catching a signal south-east of the wreck field. Not a beacon, not a ship. Light, in patterns. Go and look, and don't shoot anything that doesn't shoot first.",
    outro: "Ilun has more to show you. Go with them.",
    summary: 'You met the Veyl.',
    steps: [
      { k: 'visit', world: 'kessra', x: 38, y: 60, r: 4, place: 'Find the source of the signal at Lantern Hollow' },
      { k: 'talk', npc: 'ilun', say: "You can see me. Good. I am Ilun, a pathfinder of the Veyl. We have watched your people fall out of the sky onto this moon. You are not the first to be stranded here, and you are not alone. This moon was made by the Builders, long ago. I have sent word to your commander: the Veyl will help." },
    ],
    reward: { credits: 400, xp: [['attack', 1500], ['strength', 1500], ['ranged', 1500], ['hull', 1000]], items: [] },
  },
  veyl_way: {
    name: 'The Veyl Way', chain: M, world: 'kessra', giver: 'ilun', requires: ['signal'], rec: 'Chapter 4',
    intro: "Your people walk as if the ground might bite. The Veyl move like light. Let me teach you. Run my training course: the beams, the gaps, the lines. Every lap will make you faster, and harder to hit.",
    outro: 'Feel that? The light around you is your Agility. It will grow as you do.',
    summary: 'The Veyl taught you Agility.',
    steps: [
      { k: 'lap', course: 'k_run', n: 1 },
      { k: 'talk', npc: 'ilun', say: 'You see it now. The faster you move, the faster you travel, and the harder you are to hit. Keep training.' },
    ],
    reward: { credits: 200, xp: [['agility', 1500]], items: [] },
    unlock: { agility: true },
  },
  first_glyph: {
    name: 'The First Glyph', chain: M, world: 'kessra', giver: 'ilun', requires: ['veyl_way'], rec: 'Chapter 5',
    intro: "The Builders wrote in glyphs, and hid them in shrines across this moon. Each shrine is a test of speed. There is one just east of the Hollow. Watch the plates light up, then step on them in the same order before time runs out.",
    outro: "Aun, the first glyph. And something else: as you stepped on the plates, the rock under them sang. The Veyl hear where metal hides; now you will too. Your commander needs cobalt. You know where it is now.",
    summary: 'You learned your first glyph, and the Veyl taught you to read the rock.',
    steps: [
      { k: 'glyph', n: 1, hint: 'Study the glyph shrine east of Lantern Hollow, then step on its plates in order.' },
      { k: 'talk', npc: 'ilun', say: 'Aun. The first glyph. Remember its shape; you will need it.' },
    ],
    // the Veyl's gift: enough Mining, Refining and Fabrication to work cobalt straight away, no grind wall
    reward: { credits: 800, xp: [['mining', 6500], ['refine', 6500], ['fab', 9000], ['attack', 2500], ['strength', 2500], ['defence', 4500], ['ranged', 2500], ['hull', 1500]], items: ['glowcap_stew', 'glowcap_stew'] },
  },
  cracked_hollow: {
    name: 'The Cracked Hollow', chain: M, world: 'kessra', giver: 'ilun', requires: ['first_glyph'], rec: 'Chapter 6: Archaeology',
    intro: "Before you go back to your commander, take this brush. The Builders did not only write on shrines. They buried things, and they sealed the doors. Dig where the dust lies wrong, and you will learn to see it. There is a sealed crack just west of my camp. I can feel the air moving behind it.",
    outro: 'You read it. A door for whoever looks. There are more of these under every world the Builders touched, and each asks for the same two things: hands that dig, and feet that do not slip.',
    summary: 'You learned Archaeology, and opened the first of the Deep Places.',
    steps: [
      { k: 'gather', item: 'fragment', n: 3, hint: 'Suspicious mounds lie south of Lantern Hollow. Click one to dig. The first find at every new site is worth far more xp than the rest.' },
      { k: 'unseal', cave: 'hollow', hint: 'The sealed crack is just west of Lantern Hollow. Keep digging until it opens (Archaeology 5).' },
      { k: 'cave', cave: 'hollow', hint: 'Squeeze inside (Agility 5), cross to the far chamber, read the tablet, then open the cache. If you slip, just try again.' },
      { k: 'talk', npc: 'ilun', say: 'I heard the stone breathe out. What did the tablet say?' },
    ],
    gift: ['field_brush'],
    reward: { credits: 500, xp: [['agility', 700]], items: ['glowcap_stew'] },
  },
  cobalt: {
    name: 'Blue in the Rock', chain: M, world: 'kessra', giver: 'vale', requires: ['cracked_hollow'], rec: 'Chapter 7',
    intro: "Ilun says you can find cobalt by ear now. I don't understand it and I don't need to. The rocks are north-east of the outpost. Bring some back as a helmet on your head; that's the kind of delivery I like.",
    outro: "Cobalt, and you found something else up there. Everyone on the moon heard about it. Hang on to that kind of luck.",
    summary: 'You mined cobalt, struck it lucky, and made your first cobalt armour.',
    steps: [
      { k: 'gather', item: 'cobalt', n: 3, hint: 'Blue cobalt rocks sit north-east of the outpost. Keep an eye out: the rock sings when something rare is inside.' },
      { k: 'make', item: 'cobalt_ingot', n: 2, hint: 'Melt two cobalt ore at the refinery.' },
      { k: 'make', item: 'cobalt_head', n: 1, hint: 'At the fabricator: a cobalt helmet (2 ingots).' },
      { k: 'equip', hint: 'Put on your cobalt helmet.' },
      { k: 'talk', npc: 'vale', say: "Good metal, and a better find. Now let's make that weapon of yours bite." },
    ],
    reward: { credits: 600, xp: [['defence', 3000], ['mining', 500]], items: ['ferrite_ingot', 'meteorite', 'gem_fury_1'] },
  },
  sharpened: {
    name: 'Edge and Socket', chain: M, world: 'kessra', giver: 'vale', requires: ['cobalt'], rec: 'Chapter 8',
    intro: "Weapons can be made better without being made new. At the fabricator, upgrade yours once, drill it a socket with that meteorite, and set the gem I gave you. Fury gems hit harder. Then go and find Ilun: the Veyl have been asking for you.",
    outro: 'Now it bites.',
    summary: 'You upgraded your weapon and set your first gem.',
    steps: [
      { k: 'forge', op: 'upgrade', hint: "At the fabricator, open Upgrade & sockets and upgrade your weapon to +1 (it must be in your cargo, not in your hand)." },
      { k: 'forge', op: 'drill', hint: 'Drill a socket into the same weapon (400 credits and a meteorite).' },
      { k: 'forge', op: 'set', hint: 'Set the Fury gem into the new socket.' },
    ],
    reward: { credits: 500, xp: [['attack', 3000], ['strength', 3000], ['ranged', 3000], ['fab', 1000]], items: [] },
  },
  echo: {
    name: 'Echo of the Hollow', chain: M, world: 'kessra', giver: 'ilun', requires: ['sharpened'], rec: 'Chapter 9: your first boss (solo is fine)',
    intro: "There is a queen in the south-west hollow, a fungus that ate a Builder tablet long ago. You are not ready for her. But her lair is full of echoes: memories of her, slower and weaker. Fight an echo first. When she swells, red tiles will show where her spores will land. Step off them. That is all there is to it, and it is everything.",
    outro: 'You stepped off the red. Good. Now you know her dance.',
    summary: "You beat an echo of the Hollow Queen and learned to read a boss's warnings.",
    steps: [
      { k: 'boss', enemy: 'queen_echo', hint: "Enter the Hollow Queen's lair, south-west of the outpost. While this chapter is open, it holds her echo. If you are knocked out, you keep everything; just go back in." },
      { k: 'talk', npc: 'ilun', say: 'You stepped off the red. Good. Before you face the real queen, see what your people have built here. A pilot needs more than a sword.' },
    ],
    reward: { credits: 1500, xp: [['attack', 5000], ['strength', 5000], ['defence', 5000], ['ranged', 5000], ['hull', 3000]], items: ['seed_glowcap', 'seed_glowcap'] },
  },
  world_opens: {
    name: 'The Outpost Wakes', chain: M, world: 'kessra', giver: 'vale', requires: ['echo'], rec: 'Chapter 10: everything the outpost offers',
    intro: "You've earned the tour. Sell something on the market board: other pilots can buy it while you sleep. Read the job board, plant a seed, and walk the Hall of Tanks so you know what masters wear. Then go and stand by the old ring south-east of here. Ilun asked me to send you there.",
    outro: 'Things you start now keep going while you are gone: crops grow, listings sell, jobs wait for you.',
    summary: 'You saw everything Haven Outpost has to offer.',
    steps: [
      { k: 'list', hint: 'Click the market board in the outpost, then click an item in your cargo to list it at your own price.' },
      { k: 'use', obj: 'board', hint: 'Read the job board in the outpost: three daily jobs and weekly ones, picked for your levels.' },
      { k: 'plant', hint: 'Tend the hydroponics bay in the outpost and plant a glowcap seed. It grows in real time, even while you are away.' },
      { k: 'use', obj: 'tanks', hint: 'Visit the Hall of Tanks in the outpost. Reach 99 in a skill and its tank is yours.' },
      { k: 'visit', world: 'kessra', x: 35, y: 40, r: 3, place: 'Go to the buried ring south-east of the outpost' },
    ],
    reward: { credits: 2000, xp: [['attack', 6000], ['strength', 6000], ['defence', 6000], ['ranged', 6000], ['hull', 4000]], items: [] },
  },
  hollow: {
    name: 'Queen of the Hollow', chain: M, world: 'kessra', giver: 'ilun', requires: ['world_opens'], rec: 'Chapter 11, the finale: bring friends if you have them',
    intro: "The ring is old, and it is not a ruin. The Queen swallowed the tablet that tells us how to wake it. She is real this time, but she is still weak from the long dark: her spores come slowly, and she hits softly. Bring friends if you have them. When she falls, meet me at the ring.",
    outro: "Sareth. Vesper. The ring heard you before we woke it. Whatever is happening on the other side, they are out of time, and so are we.",
    summary: 'You defeated the Hollow Queen, and through the ring a voice called for help.',
    steps: [
      { k: 'boss', enemy: 'queen', hint: "Enter the Hollow Queen's lair, south-west of the outpost. Groups go in together; the fight is scaled to your group." },
      { k: 'visit', world: 'kessra', x: 35, y: 40, r: 3, place: 'Take the tablet to the buried ring' },
      { k: 'talk', npc: 'ilun', say: "Hold the tablet to the ring. ... There. Do you see? Green sky. Trees made of light. That is Vesper. And listen: someone is calling. 'If anyone hears this... the jungle is burning. They came through the old gates. Ilun, if you live, bring the Builders' key. Hurry.' That was Sareth, an elder of my people. The ring needs a key, and the key is held at the bottom of the Rift, by something that has never let go." },
    ],
    reward: { credits: 3000, xp: [['attack', 8000], ['strength', 8000], ['defence', 8000], ['ranged', 8000], ['hull', 6000]], items: ['spore_pie', 'spore_pie'] },
  },
  flats: {
    name: 'Into the Flats', chain: M, world: 'kessra', giver: 'tal', requires: ['hollow'], rec: 'Combat 40+',
    intro: "Ilun's lot told me what you're after. The ring will need emberite to wake, and the Flats are crawling with magma hounds. Six hounds, four emberite shards.",
    outro: 'That will melt nicely.',
    summary: 'You brought emberite from the Ember Flats.',
    steps: [
      { k: 'kill', enemy: 'hound', n: 6, hint: 'Magma hounds roam the Ember Flats, far to the east.' },
      { k: 'give', npc: 'tal', items: { emberite: 4 }, say: 'Four shards. That will melt nicely.' },
    ],
    reward: { credits: 3000, xp: [['attack', 6000], ['strength', 6000], ['defence', 6000], ['ranged', 6000]], items: [] },
  },
  warden: {
    name: 'The Rift Warden', chain: M, world: 'kessra', giver: 'iska', requires: ['flats'], rec: 'Combat 55+, bring a group',
    intro: "The Warden at the bottom of the Rift isn't an animal. The Veyl say it was built to hold the ring's seal key, and it has never let go. Somebody has to take it.",
    outro: "So that's what it was guarding. Take the key to Ilun.",
    summary: 'You took the seal key from the Rift Warden.',
    steps: [
      { k: 'boss', enemy: 'warden', hint: "Enter the Rift Warden's lair at the far end of the Frost Rift and defeat it." },
      { k: 'talk', npc: 'iska', say: "So that's what it was guarding. A key. Take it to Ilun." },
    ],
    reward: { credits: 8000, xp: [['attack', 10000], ['strength', 10000], ['defence', 10000], ['ranged', 10000]], items: [] },
  },
  glyphs_kessra: {
    name: 'Glyphs of Kessra', chain: M, world: 'kessra', giver: 'ilun', requires: ['warden'], rec: 'Agility 40',
    intro: 'The key opens the seal, but a spacegate needs an address: seven glyphs that name the world on the other side. Learn all nine glyphs of Kessra, and I will read you the address of Vesper.',
    outro: 'Dov, Gor, Bel, Ira, Aun, Fal, Cir. The address of Vesper.',
    summary: 'You learned all nine glyphs of Kessra and the address of Vesper.',
    steps: [
      { k: 'glyphs', world: 'kessra' },
      { k: 'talk', npc: 'ilun', say: 'Nine glyphs. Now listen: Dov, Gor, Bel, Ira, Aun, Fal, Cir. That is the address of Vesper, a jungle moon. My people are waiting there.' },
    ],
    reward: { credits: 5000, xp: [['agility', 20000]], items: [] },
    unlock: { address: ['vesper', 'kessra'] },
  },
  buried_ring: {
    name: 'The Buried Ring', chain: M, world: 'kessra', giver: 'vale', requires: ['glyphs_kessra'], rec: 'Combat 60+, Agility 40, bring a group',
    intro: "So the old ring is a spacegate, and we have its address. My engineers can build the power couplings, but they need parts: six titanium ingots, four emberite ingots, three cryonite cores and three reactor cells. Then you lift that ring out of the rubble. Ilun says something will try to stop you.",
    outro: 'The ring stands on its pedestal again, and it is humming. Dial Vesper when you are ready, pilot.',
    summary: 'You raised the spacegate and defeated its Guardian.',
    steps: [
      { k: 'give', npc: 'vale', items: { titan_ingot: 6, emberite_ingot: 4, cryonite_core: 3, reactor_cell: 3 }, say: 'The couplings are fitted. Now go and lift that ring.' },
      { k: 'boss', enemy: 'guardian', hint: 'Lift the ring at the pedestal south-east of the outpost. Its Guardian will wake.' },
      { k: 'talk', npc: 'vale', say: 'It stands on its pedestal again, and it is humming.' },
    ],
    reward: { credits: 15000, xp: [['attack', 25000], ['strength', 25000], ['defence', 25000], ['ranged', 25000], ['hull', 15000]], items: [] },
    unlock: { gate: 'vesper', raise: 'kessra' },
  },
  // ================= Vesper =================
  landing: {
    name: 'Hostile Landing', chain: M, world: 'vesper', giver: 'oro', requires: ['buried_ring'], rec: 'Combat 62+',
    intro: "You came through the gate? Brave or lucky. Either way, the stingers are tearing up our perimeter. Eight of them.",
    outro: 'Welcome to Vesper. Lyss wants you, and so does the Veyl elder.',
    summary: 'You secured Verdant Landing.',
    steps: [{ k: 'kill', enemy: 'stinger', n: 8, hint: 'Stingers hunt in the Viridium Jungle east of the landing.' }, { k: 'talk', npc: 'oro', say: 'Welcome to Vesper.' }],
    reward: { credits: 6000, xp: [['attack', 12000], ['strength', 12000], ['defence', 12000], ['ranged', 12000]], items: [] },
  },
  elder: {
    name: 'The Elder of Vesper', chain: M, world: 'vesper', giver: 'lyss', requires: ['landing'], rec: 'Agility 50',
    intro: "There's a Veyl elder here called Sareth. She says she won't talk to anyone who can't keep up with her. Go and keep up.",
    outro: 'Sareth approves of you. That almost never happens.',
    summary: 'Elder Sareth tested your speed.',
    steps: [
      { k: 'talk', npc: 'sareth', say: 'Ilun sent word of you. Show me. Run the Canopy, and come back.' },
      { k: 'lap', course: 'v_canopy', n: 1 },
      { k: 'talk', npc: 'sareth', say: 'Good. The Builders hid nine glyphs on Vesper. When you have them all, the Super Spacegate can be woken.' },
    ],
    reward: { credits: 5000, xp: [['agility', 30000]], items: [] },
  },
  canopy: {
    name: 'Under the Canopy', chain: M, world: 'vesper', giver: 'oro', requires: ['elder'], rec: 'Tailoring 60, Cooking 62',
    intro: "The landing needs shelter and food. Six lumen threads and four glowfruit salads.",
    outro: "We'll have roofs by morning.",
    summary: 'You supplied Verdant Landing.',
    steps: [{ k: 'give', npc: 'oro', items: { lumen_thread: 6, glowfruit_salad: 4 }, say: "We'll have roofs by morning." }],
    reward: { credits: 8000, xp: [['tailor', 15000], ['cook', 15000]], items: [] },
  },
  glyphs_vesper: {
    name: 'Glyphs of Vesper', chain: M, world: 'vesper', giver: 'sareth', requires: ['canopy'], rec: 'Agility 70',
    intro: 'Nine glyphs, hidden in the jungle and the swamps. The shrines here are faster than on Kessra. Find them all.',
    outro: 'Mor, Jun, Qua, Lun, Oss, Res, Kel. The address of Zenith.',
    summary: 'You learned all nine glyphs of Vesper and the address of Zenith.',
    steps: [
      { k: 'glyphs', world: 'vesper' },
      { k: 'talk', npc: 'sareth', say: 'Mor, Jun, Qua, Lun, Oss, Res, Kel. That is Zenith, the shattered world. Only the Super Spacegate can reach it.' },
    ],
    reward: { credits: 10000, xp: [['agility', 60000]], items: [] },
    unlock: { address: ['zenith'] },
  },
  hydra: {
    name: 'The Vesper Hydra', chain: M, world: 'vesper', giver: 'lyss', requires: ['glyphs_vesper'], rec: 'Combat 85+, bring a group',
    intro: "The Super Spacegate draws its power from the swamp, and the Hydra sits on the conduit. Its heart is the last coupling we need.",
    outro: 'A Hydra heart. Still beating. Lovely.',
    summary: 'You defeated the Vesper Hydra.',
    steps: [{ k: 'boss', enemy: 'hydra', hint: "Enter the Hydra's lair in the eastern swamp and defeat it." }, { k: 'talk', npc: 'lyss', say: 'Still beating. Lovely.' }],
    reward: { credits: 15000, xp: [['attack', 40000], ['strength', 40000], ['defence', 40000], ['ranged', 40000]], items: [] },
  },
  supergate: {
    name: 'The Super Spacegate', chain: M, world: 'vesper', giver: 'lyss', requires: ['hydra'], rec: 'Combat 90+, Agility 70, bring a group',
    intro: "The Super Spacegate at the eastern edge of the map is buried just like your ring was. I need eight solarite cores, ten viridium ingots and six reactor cells for the couplings. Then raise it. It has a guardian too, and it's bigger.",
    outro: 'The Super Spacegate stands. Zenith is one dial away.',
    summary: 'You raised the Super Spacegate and defeated the Gate Colossus.',
    steps: [
      { k: 'give', npc: 'lyss', items: { solarite_core: 8, viridium_ingot: 10, reactor_cell: 6 }, say: 'Couplings ready. Go and raise it.' },
      { k: 'boss', enemy: 'colossus', hint: 'Raise the Super Spacegate at the far east of Vesper. The Gate Colossus will wake.' },
      { k: 'talk', npc: 'lyss', say: 'It stands. Zenith is one dial away.' },
    ],
    reward: { credits: 40000, xp: [['attack', 60000], ['strength', 60000], ['defence', 60000], ['ranged', 60000], ['hull', 40000]], items: [] },
    unlock: { gate: 'zenith', raise: 'vesper' },
  },
  // ================= Zenith =================
  glass: {
    name: 'Broken Glass', chain: M, world: 'zenith', giver: 'quill', requires: ['supergate'], rec: 'Combat 90+',
    intro: 'Seraphs have been breaking into the Spire. Ten of them, please, before they reach the archive.',
    outro: 'The archive is safe. Seer Oma has been asking for you.',
    summary: 'You drove the seraphs back from the Spire.',
    steps: [{ k: 'kill', enemy: 'seraph', n: 10, hint: 'Seraphs drift over the Voidsteel Fields east of the Spire.' }, { k: 'talk', npc: 'quill', say: 'The archive is safe.' }],
    reward: { credits: 25000, xp: [['attack', 70000], ['strength', 70000], ['defence', 70000], ['ranged', 70000]], items: [] },
  },
  seer: {
    name: 'The Last Seer', chain: M, world: 'zenith', giver: 'oma', requires: ['glass'], rec: 'Agility 75',
    intro: 'So you are the one who woke two gates. The Sovereign sits on the last of the Builders\' thrones, behind a seal of eight glyphs. First, run the Prism with me.',
    outro: 'You are fast enough. Now find the glyphs.',
    summary: 'Seer Oma tested you on the Prism Run.',
    steps: [{ k: 'lap', course: 'z_prism', n: 1 }, { k: 'talk', npc: 'oma', say: 'You are fast enough. Now find the eight glyphs of Zenith.' }],
    reward: { credits: 20000, xp: [['agility', 90000]], items: [] },
  },
  archive: {
    name: 'The Archive', chain: M, world: 'zenith', giver: 'quill', requires: ['seer'], rec: 'Cooking 85, Refining 80',
    intro: 'The archive keepers need food and metal. Six starbloom teas and six voidsteel ingots.',
    outro: 'The Builders wrote about you, you know. Or someone like you.',
    summary: 'You supplied the archive.',
    steps: [{ k: 'give', npc: 'quill', items: { starbloom_tea: 6, voidsteel_ingot: 6 }, say: 'The Builders wrote about someone like you.' }],
    reward: { credits: 30000, xp: [['cook', 60000], ['refine', 60000]], items: [] },
  },
  glyphs_zenith: {
    name: 'Glyphs of Zenith', chain: M, world: 'zenith', giver: 'oma', requires: ['archive'], rec: 'Agility 95',
    intro: 'Eight glyphs. The fastest shrines the Builders ever made. With all eight, the Sovereign\'s seal will open.',
    outro: 'The seal is open. Warden Nyx will go with you to the throne.',
    summary: 'You learned all eight glyphs of Zenith.',
    steps: [{ k: 'glyphs', world: 'zenith' }, { k: 'talk', npc: 'oma', say: 'Every glyph the Builders left. The seal on the throne will open for you now.' }],
    reward: { credits: 40000, xp: [['agility', 150000]], items: [] },
  },
  sovereign: {
    name: 'The Zenith Sovereign', chain: M, world: 'zenith', giver: 'nyx', requires: ['glyphs_zenith'], rec: 'Combat 110+, Agility 95, bring a group',
    intro: "The Sovereign was the last of the Builders' rulers. It has kept us stranded on these worlds since before your people arrived. End it.",
    outro: "It's done. The gates are ours now, and so are the stars. Thank you, pilot.",
    summary: 'You defeated the Zenith Sovereign. The story is complete.',
    steps: [{ k: 'boss', enemy: 'sovereign', hint: "Enter the Sovereign's throne room in the far south-east of Zenith." }, { k: 'talk', npc: 'nyx', say: "It's done." }],
    reward: { credits: 100000, xp: [['attack', 100000], ['strength', 100000], ['defence', 100000], ['ranged', 100000], ['hull', 60000]], items: ['sovereign_crown'] },
  },
  // ================= Umbra =================
  far_gate: {
    name: 'The Far Gate', chain: M, world: 'zenith', giver: 'oma', requires: ['sovereign'], rec: 'Combat 100+',
    intro: "The Sovereign's throne held one more address. Umbra: the world whose sun was eaten. Our last keeper there, Sol, went silent long ago. To reach it, the Zenith gate needs a stronger heart. Ten starcore ingots, ten voidsteel ingots and eight reactor cells.",
    outro: "The address is yours. Dial Umbra from the Zenith spacegate, and find Keeper Sol at Last Light.",
    summary: 'You powered up the Zenith gate and learned the address of Umbra.',
    steps: [
      { k: 'give', npc: 'oma', items: { starcore_ingot: 10, voidsteel_ingot: 10, reactor_cell: 8 }, say: 'The gate will reach Umbra now. Be careful there.' },
      { k: 'talk', npc: 'oma', say: 'Umbra: Zan, Dov, Tes, Ira, Oss, Wen, Aun. Find Keeper Sol.' },
    ],
    reward: { credits: 50000, xp: [['attack', 80000], ['strength', 80000], ['defence', 80000], ['ranged', 80000], ['hull', 50000]], items: [] },
    unlock: { address: ['umbra'], gate: 'umbra' },
  },
  last_light: {
    name: 'Last Light', chain: M, world: 'umbra', giver: 'sol', requires: ['far_gate'], rec: 'Combat 105+',
    intro: "You came. After all this time. The voidlings press against our lamps every night. Thin them out, and bring me voidbloom so I can make more light.",
    outro: 'The lamps burn brighter. Thank you, pilot. Now for the hard part.',
    summary: 'You pushed back the voidlings around Last Light.',
    steps: [
      { k: 'kill', enemy: 'voidling', n: 25, hint: 'Voidlings swarm the hollows east of Last Light.' },
      { k: 'give', npc: 'sol', items: { voidbloom: 10 }, say: 'Voidbloom oil. It burns blue for days.' },
    ],
    reward: { credits: 60000, xp: [['attack', 120000], ['strength', 120000], ['defence', 120000], ['ranged', 120000], ['forage', 60000]], items: [] },
  },
  eclipse: {
    name: 'The Eclipse Empress', chain: M, world: 'umbra', giver: 'sol', requires: ['last_light'], rec: 'Combat 135+, bring a group',
    intro: "She ate the sun. Her knights guard the citadel, and she sits on her throne in the south-east, waiting. Break her guard, then end her.",
    outro: "Light. Real light, for the first time in a thousand years. You did it, pilot.",
    summary: 'You defeated the Eclipse Empress and brought light back to Umbra.',
    steps: [
      { k: 'kill', enemy: 'eclipse_knight', n: 15, hint: 'Eclipse knights hold the ruined citadel in the middle of Umbra.' },
      { k: 'boss', enemy: 'empress', hint: "Enter the Empress's throne in the far south-east of Umbra." },
      { k: 'talk', npc: 'sol', say: 'Light!' },
    ],
    reward: { credits: 250000, xp: [['attack', 250000], ['strength', 250000], ['defence', 250000], ['ranged', 250000], ['hull', 150000]], items: [] },
  },
  // ================= side quests =================
  crew: {
    name: 'Hungry Crew', chain: S, world: 'kessra', giver: 'marrow', requires: ['first_night'], rec: 'Cooking 12',
    intro: "The crew are starving. Five glowcap stews and two crawler steaks, if you'd be so kind.", outro: 'Lovely. They might even say thank you.', summary: 'You fed the crew.',
    steps: [{ k: 'give', npc: 'marrow', items: { glowcap_stew: 5, crawler_steak: 2 }, say: 'Lovely.' }],
    reward: { credits: 400, xp: [['cook', 2500]], items: [] },
  },
  suits: {
    name: 'Suit Up', chain: S, world: 'kessra', giver: 'marrow', requires: ['crew'], rec: 'Tailoring 15',
    intro: 'Half the crew wear rags. A fibre vest, fibre trousers and two mesh liners would help.', outro: 'You can sew! Who knew.', summary: 'You made suits for the crew.',
    steps: [{ k: 'give', npc: 'marrow', items: { fibre_body: 1, fibre_legs: 1, mesh_liner: 2 }, say: 'You can sew!' }],
    reward: { credits: 600, xp: [['tailor', 4000]], items: [] },
  },
  business: {
    name: 'Bazaar Business', chain: S, world: 'kessra', giver: 'kade', requires: ['first_night'], rec: 'Refining 8',
    intro: 'Five aurium ingots and I will make it worth your while.', outro: 'Pleasure doing business.', summary: 'You supplied Armourer Kade.',
    steps: [{ k: 'give', npc: 'kade', items: { aurium_ingot: 5 }, say: 'Pleasure doing business.' }],
    reward: { credits: 700, xp: [['refine', 2500], ['mining', 1500]], items: [] },
  },
  pests: {
    name: 'Pest Control', chain: S, world: 'kessra', giver: 'fen', requires: ['first_night'], rec: 'Combat 5',
    intro: 'Rats in the quarry, eating my silkweed. Six rats, and bring me four silkweed.', outro: 'My plants thank you.', summary: 'You cleared the rats from the quarry.',
    steps: [{ k: 'kill', enemy: 'rat', n: 6 }, { k: 'give', npc: 'fen', items: { silkweed: 4 }, say: 'My plants thank you.' }],
    reward: { credits: 500, xp: [['forage', 2000], ['attack', 1500]], items: [] },
  },
  gunsmith: {
    name: "Gunsmith's Trial", chain: S, world: 'kessra', giver: 'rho', requires: ['first_night'], rec: 'Ranged 20',
    intro: 'Prove you can shoot. Four Sentinel Mk IIs. Up north-east.', outro: 'Not bad. Keep the change.', summary: 'You passed the gunsmith\'s trial.',
    steps: [{ k: 'kill', enemy: 'sentinel', n: 4 }, { k: 'talk', npc: 'rho', say: 'Not bad.' }],
    reward: { credits: 2000, xp: [['ranged', 8000]], items: ['cobalt_carbine'] },
  },
  cold: {
    name: 'Cold Storage', chain: S, world: 'kessra', giver: 'iska', requires: ['first_night'], rec: 'Mining 55, Cooking 45',
    intro: 'Three cryonite shards and three frostberry tarts to stock the camp.', outro: 'We might survive the winter.', summary: 'You stocked the Frost Rift camp.',
    steps: [{ k: 'give', npc: 'iska', items: { cryonite: 3, frostberry_tart: 3 }, say: 'We might survive the winter.' }],
    reward: { credits: 4000, xp: [['mining', 8000], ['cook', 8000]], items: [] },
  },
  solar: {
    name: 'Stored Sunlight', chain: S, world: 'vesper', giver: 'oro', requires: ['landing'], rec: 'Refining 70',
    intro: 'Five solarite cores for the landing lights.', outro: 'Let there be light.', summary: 'You lit Verdant Landing.',
    steps: [{ k: 'give', npc: 'oro', items: { solarite_core: 5 }, say: 'Let there be light.' }],
    reward: { credits: 9000, xp: [['refine', 20000], ['mining', 15000]], items: [] },
  },
};

/** Who you speak to for a step, if anyone. */
export const stepNpc = (s: Step): ObjType | null => s.k === 'talk' || s.k === 'give' ? s.npc : null;
/** The amount a step needs before it is done. */
export const stepNeed = (s: Step) => 'n' in s ? s.n : 1;
/** What to do, in a few words, for the quest log. */
export function stepText(s: Step, save: PlayerSave): string {
  switch (s.k) {
    case 'talk': return `Talk to ${OBJ[s.npc].name} ${OBJ[s.npc].where ?? ''}`.trim();
    case 'give': return `Bring ${Object.entries(s.items).map(([i, n]) => `${n} ${ITEMS[i].name.toLowerCase()}`).join(', ')} to ${OBJ[s.npc].name}`;
    case 'visit': return s.place;
    case 'gather': return `Gather ${s.n} ${ITEMS[s.item].name.toLowerCase()}`;
    case 'make': return `Make ${s.n} ${ITEMS[s.item].name.toLowerCase()}`;
    case 'kill': return `Defeat ${s.n} × ${ENEMY[s.enemy].name.toLowerCase()}`;
    case 'boss': return `Defeat ${ENEMY[s.enemy].name}`;
    case 'equip': case 'eat': case 'bank': return s.hint;
    case 'kit': return 'Choose your starting kit';
    case 'set': return 'Wear a full set of armour';
    case 'auto': return 'Turn on Auto mode';
    case 'forge': return s.op === 'upgrade' ? 'Upgrade your weapon at the fabricator' : s.op === 'drill' ? 'Drill a socket into your weapon' : 'Set a gem in your weapon';
    case 'list': return 'List an item on the market board';
    case 'use': return `Visit the ${OBJ[s.obj].name.toLowerCase()}`;
    case 'plant': return 'Plant a seed at the hydroponics bay';
    case 'lap': return `Run ${s.n} lap${s.n === 1 ? '' : 's'} of the ${COURSES[s.course].name}`;
    case 'unseal': return `Unseal ${CAVES[s.cave].name}`;
    case 'cave': return `Reach the cache in ${CAVES[s.cave].name}`;
    case 'glyph': return `Learn ${s.n} glyph${s.n === 1 ? '' : 's'}`;
    case 'glyphs': { const all = GLYPH_WORLD[s.world], have = all.filter(g => save.glyphs.includes(g)).length; return `Learn all ${all.length} glyphs of ${WORLDS[s.world].name} (${have}/${all.length})`; }
  }
}
export const stepHint = (s: Step) => 'hint' in s && s.hint && !['equip', 'eat', 'bank'].includes(s.k) ? s.hint : s.k === 'lap' ? `The course starts by ${COURSES[s.course].near}.` : '';
export function questDone(save: PlayerSave, id: string) { return !!save.quests[id]?.done; }
export function questOpen(save: PlayerSave, id: string) { return QUESTS[id].requires.every(r => questDone(save, r)); }
/** The quest this giver offers now: the first not-done quest they give whose requirements are met. */
export function questFor(giver: ObjType, save: PlayerSave): string | null {
  for (const [id, q] of Object.entries(QUESTS)) if (q.giver === giver && !questDone(save, id) && questOpen(save, id)) return id;
  return null;
}
/** The last quest this giver gave that you finished, for their thank-you line. */
export function lastDoneFor(giver: ObjType, save: PlayerSave): string | null {
  let last: string | null = null;
  for (const [id, q] of Object.entries(QUESTS)) if (q.giver === giver && questDone(save, id)) last = id;
  return last;
}

// ================= daily and weekly jobs =================
const NODE_WORLD: Record<string, WorldId> = {
  ferrite: 'kessra', aurium: 'kessra', cobalt: 'kessra', iridium: 'kessra', xenite: 'kessra', titanium: 'kessra', emberite: 'kessra', cryonite: 'kessra',
  wreck: 'kessra', hulk: 'kessra', glowcap: 'kessra', silkweed: 'kessra', sporepod: 'kessra', emberroot: 'kessra', frostberry: 'kessra',
  viridium: 'vesper', solarite: 'vesper', lumen: 'vesper', glowfruit: 'vesper', cruiser: 'vesper', voidsteel: 'zenith', starcore: 'zenith', starbloom: 'zenith', ark: 'zenith',
  aetherium: 'umbra', umbrite: 'umbra', voidbloom: 'umbra', relic: 'umbra',
};
const ENEMY_WORLD: Partial<Record<EnemyKind, WorldId>> = {
  drone: 'kessra', rat: 'kessra', crawler: 'kessra', stalker: 'kessra', sentinel: 'kessra', golem: 'kessra', hound: 'kessra', wraith: 'kessra',
  stinger: 'vesper', brute: 'vesper', shade: 'vesper', seraph: 'zenith', devourer: 'zenith',
  voidling: 'umbra', nightstalker: 'umbra', eclipse_knight: 'umbra', abyss_titan: 'umbra',
};
const BOSS_WORLD: Partial<Record<EnemyKind, WorldId>> = { queen: 'kessra', warden: 'kessra', hydra: 'vesper', sovereign: 'zenith', empress: 'umbra' };
export const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export const weekKey = (t = Date.now()) => 'w' + Math.floor((t / 86400000 + 3) / 7);
function rng(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
const pickOf = <T>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
/** Jobs scaled to the pilot: the best few things they can already do, in the worlds they can reach. */
export function makeJobs(save: PlayerSave, name: string, key: string, weekly: boolean): Job[] {
  const r = rng(name.toLowerCase() + key), worlds: WorldId[] = ['kessra', ...save.gates.filter((g): g is WorldId => g === 'vesper' || g === 'zenith' || g === 'umbra')];
  const L = (s: SkillId) => levelOf(save.xp[s] || 0, s), mult = weekly ? 5 : 1, jobs: Job[] = [];
  const nodes = Object.entries(OBJ).filter(([t, d]) => d.skill && d.skill !== 'agility' && NODE_WORLD[t] && worlds.includes(NODE_WORLD[t]) && L(d.skill) >= d.lvl!).sort((a, b) => b[1].lvl! - a[1].lvl!).slice(0, 4);
  if (nodes.length) {
    const [t, d] = pickOf(r, nodes), item = d.loot![0][0], n = 25 * mult;
    jobs.push({ kind: 'gather', target: t, n, have: 0, skill: d.skill!, credits: Math.round(ITEMS[item].value * n * 1.2 + 100 * mult), xp: Math.round(d.xp! * n * .6), done: false });
  }
  const cb = combatLevel(save.xp);
  const foes = (Object.entries(ENEMY_WORLD) as [EnemyKind, WorldId][]).filter(([k, w]) => worlds.includes(w) && ENEMY[k].lvl <= cb + 3).sort((a, b) => ENEMY[b[0]].lvl - ENEMY[a[0]].lvl).slice(0, 4);
  const bosses = (Object.entries(BOSS_WORLD) as [EnemyKind, WorldId][]).filter(([k, w]) => worlds.includes(w) && ENEMY[k].lvl <= cb + 15);
  if (weekly && bosses.length) {
    const [k] = bosses[bosses.length - 1], n = 2;
    jobs.push({ kind: 'boss', target: k, n, have: 0, skill: 'hull', credits: ENEMY[k].lvl * 400, xp: baseHp(k) * 6, done: false });
  } else if (foes.length) {
    const [k] = pickOf(r, foes), n = 15 * mult;
    jobs.push({ kind: 'kill', target: k, n, have: 0, skill: 'attack', credits: Math.round((ENEMY[k].lvl * 12 + 20) * n), xp: Math.round(baseHp(k) * n * 1.2), done: false });
  }
  const recipes = (Object.entries(CRAFT) as [keyof typeof CRAFT, (typeof CRAFT)[keyof typeof CRAFT]][]).flatMap(([st, list]) => list.filter(x => L(STATION_SKILL[st]) >= x.lvl).map(x => ({ st, x }))).sort((a, b) => b.x.lvl - a.x.lvl).slice(0, 6);
  const courses = Object.entries(COURSES).filter(([, c]) => save.agility && L('agility') >= c.lvl && (worlds.includes(c.world)));
  if (courses.length && (r() < .4 || !recipes.length)) {
    const [id, c] = courses[courses.length - 1], n = 5 * mult;
    jobs.push({ kind: 'lap', target: id, n, have: 0, skill: 'agility', credits: Math.round(c.lvl * 40 * n + 200), xp: Math.round(c.lap * n * .8), done: false });
  } else if (recipes.length) {
    const { st, x } = pickOf(r, recipes), n = 15 * mult;
    jobs.push({ kind: 'make', target: x.out, n, have: 0, skill: STATION_SKILL[st], credits: Math.round(ITEMS[x.out].value * n * .8 + 100 * mult), xp: Math.round(x.xp * n * .6), done: false });
  }
  return jobs;
}
export function jobText(j: Job) {
  switch (j.kind) {
    case 'gather': return `${OBJ[j.target as ObjType].act} ${j.n} × ${ITEMS[OBJ[j.target as ObjType].loot![0][0]].name.toLowerCase()}`;
    case 'kill': return `Defeat ${j.n} × ${ENEMY[j.target as EnemyKind].name.toLowerCase()}`;
    case 'boss': return `Defeat ${ENEMY[j.target as EnemyKind].name} ${j.n} times`;
    case 'make': return `Make ${j.n} × ${ITEMS[j.target].name.toLowerCase()}`;
    case 'lap': return `Run ${j.n} laps of the ${COURSES[j.target].name}`;
  }
}
