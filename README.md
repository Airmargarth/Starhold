# Starhold

A sci-fi, tick-based multiplayer RPG that runs in the browser. It's built for a small group of friends: mine asteroids, salvage wrecks, forage and cook, fabricate gear, trade with each other, and take down the Hollow Queen together.

## What's in the game

- **Twelve skills:** Attack, Strength, Defence, Ranged, Health, Mining, Salvage, Foraging, Refining, Fabrication, Tailoring and Cooking.
- **Combat:** Attack decides how often you hit, Strength how hard. Guns use Ranged for both, shoot from up to 5–8 tiles away, and are blocked by walls. Three styles (Accurate, Aggressive, Defensive) choose which skill trains. Weapons need Attack or Ranged to wield; armour needs Defence.
- **Crafting chains:** ore → ingots at the refinery → weapons and armour at the fabricator; silkweed → fibre spools → mesh liners and suits at the loom; chitin from crawlers and stalkers for tougher suits.
- **Six gear slots** (weapon, head, body, legs, hands, feet) and ten sets: Fibre (1), Ferrite (1), Aurium (8), Cobalt (15), Chitin (20), Iridium (25), Xenite (30), Titanium (40), Emberite (45) and Cryonite (55), each with a melee weapon and a gun, plus the Queen's carapace and Warden's edge.
- **Vendors:** Quartermaster Ibo, Armourer Kade, Gunsmith Rho, Botanist Fen, Forgemaster Tal and Ranger Iska, each with their own stock.
- **Zones:** Haven Outpost, the ferrite and cobalt fields, the drone wreck field, the crawler craters, the Fungal Caverns (north-west, spore stalkers), the sentinel-guarded xenite field (far north-east), Titan Ridge (east, ridge golems and titanium), the Hollow Queen's lair (south-west), the Scrapyard Bazaar (south: three vendors and an aurium quarry), the Iridium Shelf, the Ember Flats (lava, emberite, magma hounds) and the Frost Rift (ice, cryonite, rime wraiths and the Rift Warden). Transit pads link the outpost, the Bazaar and the two camps.
- **Eleven quests**, including two group bosses: the Hollow Queen and the Rift Warden.
- **Playing together:** chat, whispers (`/w name: message`, `/r message`), a friends list with online status, and two-step player trading for items and credits.

## Worlds

Starhold has three worlds, all hosted by one server. Chat, whispers and the friends list work across all of them.

| World | Levels | How to get there |
|---|---|---|
| Kessra | 1–60 | Where every pilot starts. |
| Vesper | 60–80 | Finish Commander Vale's last quest, **The Stargate**, then use the stargate north-west of the Outpost. |
| Zenith | 80–99 | Finish Lyss's last quest on Vesper, **The Super Stargate**, then use the supergate at the far east of Vesper. |

Each world has its own transit pads, vendor, locker and crafting stations. Vesper's boss is the Hydra; Zenith's is the Sovereign. Skills now go up to level 99.

## Rare finds

Every successful gather has a small chance of a rare find: about 1 in 800, a little more often when you are well above the node's level. Everyone online hears about it.

| Skill | Rare finds | Used for |
|---|---|---|
| Mining | Void opal, Sunstone, Verdant emerald, Prism diamond (by rock level) | Amulets at the fabricator |
| Salvage | Lost data core (drone wrecks), Sleeping AI core (hulks, cruisers, arks) | Amulets at the fabricator |
| Foraging | Golden glowcap, Phoenix pepper, Moonpetal (by plant level) | The best food in the game |
| Any | Precursor relic (about 1 in 9,000) | The Precursor amulet |

Amulets go in the new Amulet slot and add accuracy, power and armour. Sell all leaves rare finds in your cargo.

## What you need

- [Node.js](https://nodejs.org) 20.19 or newer (the LTS version is fine)
- This repository, cloned or downloaded

## Play on your own computer

```bash
npm install
npm run build
npm start
```

Then open **http://localhost:2567** and click **Create pilot**.

## Play with friends

The server is one program. Everyone who opens its address in a browser joins the same world.

**Same Wi-Fi or home network:** run `npm start` and find your computer's local IP address (for example `192.168.1.20`). Friends on the same network open `http://192.168.1.20:2567`.

**Over the internet with Railway (recommended):**

1. Sign in at [railway.com](https://railway.com) with GitHub and pick a plan that can run an always-on service.
2. **New Project → Deploy from GitHub repo →** pick this repository. Railway finds `railway.json` and the `Dockerfile` and builds it.
3. Open the service → **Settings → Networking → Generate Domain**. That address is your game.
4. Add a volume so accounts survive updates: right-click the service (or use the command palette) → **Attach volume**, mount path **`/data`**.
5. Send the address to your friends. Every push to `main` redeploys automatically.

**Other hosts:**

- **A cloud host that runs Node or Docker apps.** Point it at this repository. Set the build command to `npm install && npm run build` and the start command to `npm start`, or let it use the included `Dockerfile`. Give it a **persistent disk mounted at `/data`** and set `DATA_DIR=/data`. Otherwise accounts are wiped on every redeploy.
- **Your own computer plus a tunnel.** Run `npm start`, then expose port 2567 with a tunnelling tool. Your computer has to stay on while people play.

Accounts and progress are saved in `data/accounts.json` (or in `DATA_DIR`). Back that file up.

## Developing

Run these in two terminals:

```bash
npm run dev:server   # game server on :2567, restarts when you edit server code
npm run dev:client   # Vite on :5173 with hot reload; open this one
```

Other commands:

```bash
npm run typecheck              # TypeScript check across client, server and shared code
npx tsx scripts/bot-test.ts    # with the server running: a bot plays through the starter quest
npx tsx scripts/social-test.ts # with the server running: two bots test friends, whispers, foraging, cooking and trading
npx tsx scripts/craft-test.ts  # with the server running: refining, fabricating, equipping, old-save migration
npx tsx scripts/boss-sim.ts    # offline: a three-pilot crew fights the Hollow Queen
npx tsx scripts/ranged-sim.ts  # offline: Strength, guns, line of sight, save migration
npx tsx scripts/expansion-sim.ts
npx tsx scripts/worlds-sim.ts
npx tsx scripts/rares-sim.ts # offline: vendors, transit pads, new quests, the Rift Warden
```

## How it's built

```
src/shared/   data.ts      items, objects, enemies, recipes, shop, XP curve, save format
              world.ts     map generation (fixed seed, same on server and client) and pathfinding
              protocol.ts  every message between browser and server
src/server/   main.ts      HTTP + WebSocket server, login, flood protection, autosave
              game.ts      the simulation: 600 ms ticks, movement, skilling, combat, AI, loot
              store.ts     accounts (scrypt-hashed passwords) and saves in a JSON file
src/client/   main.ts      login, networking, input, side panel and windows
              render.ts    isometric canvas drawing of the world, characters and minimap
              icons.ts     item icons
              fx.ts        particles, lighting and the day/night cycle
              audio.ts     synthesized sound effects and ambient music (Web Audio, no files)
```

The server has the final say on everything. The browser only sends what the player clicked ("walk to 30,28", "mine rock 12", "eat slot 3"). The server checks each request, runs the game one tick every 600 ms, and sends every player the new state. Players can't cheat by editing their client.

## Adding content

Most new content is data in `src/shared/data.ts`:

- **New item:** add it to `ITEMS`. Set `heal` for food. For gear, set `slot` plus `acc`/`pow`/`spd` (weapons) or `def` (armour), and `req`.
- **New recipe:** add an entry to `CRAFT` under its station (`fab`, `refinery`, `loom`, `galley`): `{ out, need, lvl, xp }`.
- **New armour set:** add a tier to `TIERS` in `data.ts`. All five pieces (and a weapon, if you give one) and their recipes are generated.
- **New quest:** add an entry to `QUESTS` with the giver, required items and kills, and rewards. The quest log, dialogue and kill tracking all pick it up automatically.
- **New rock or salvage spot:** add it to `OBJ`, then place it with `cluster(...)` in `world.ts`.
- **New enemy:** add it to `ENEMY`, place it with `spawn(...)` in `world.ts`, and add its drawing in `render.ts` (`drawEnemy`).
- **New skill:** add it to `SKILLS` and the `SkillId` type. Old saves pick up new skills automatically.

## Roadmap

- [x] Multiplayer world, accounts, saving, chat
- [x] Player-to-player trading
- [x] Friends list and private messages
- [x] Foraging and Cooking
- [x] Fungal Caverns, the Hollow Queen and two new quests
- [x] Refining, Tailoring, full armour sets, Titan Ridge
- [x] Instant-feeling movement (client-side prediction)
- [x] Strength and Ranged, guns, Health
- [x] Stay logged in, auto-reconnect after deploys, sell all, withdraw 1/5/10/all, quick eat, zoom, keyboard shortcuts
- [ ] More skills: piloting, research
- [x] Map expansion: Bazaar, Iridium Shelf, Ember Flats, Frost Rift, vendors, transit pads, four new minerals, Rift Warden
- [ ] More zones, quests and bosses
- [x] 2.5D isometric view: raised walls, cliff edges, see-through walls, depth sorting
- [x] Camera rotation, four-direction animated characters, lighting with a day/night cycle, particles, synthesized sound effects and ambient music
- [ ] Hand-drawn sprite art
