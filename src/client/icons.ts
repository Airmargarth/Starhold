// Item icons, drawn once in code and reused in the cargo grid, windows and on the ground.
import { GEMS, ITEMS, gemOf, type ItemId } from '../shared/data.ts';

export interface Icon { c: HTMLCanvasElement; u: string }
const made: Record<ItemId, Icon> = {};
/** Icons are made the first time they are needed, so upgraded and socketed weapons get theirs too. */
export const ICON: Record<ItemId, Icon> = new Proxy(made, { get(t, k) { if (typeof k !== 'string') return undefined; return t[k] ??= makeIcon(ITEMS[k] ? k : 'scrap'); } });

// Pixel-art gear icons (public/icons/gear_<shape>.png), drawn pale and tinted
// with each item's colour, so every tier of a shape gets its own finish.
const GEAR_SHAPES = new Set(['helmet', 'plate', 'legs', 'gloves', 'boots', 'blade', 'greatsword', 'lance', 'maul', 'dagger', 'cutter', 'gun', 'rifle', 'flamer', 'scope', 'targe', 'shield', 'band', 'amulet', 'sigil', 'tank']);
const ITEM_SHAPES = new Set(['ore', 'crystal', 'scrap', 'chip', 'ration', 'gel', 'meteor', 'carrot', 'pet', 'seed', 'scroll', 'mushroom', 'pod', 'meat', 'bowl', 'pie', 'burnt', 'ingot', 'spool', 'fabric', 'chitin', 'cell', 'weed', 'coin', 'gem', 'core', 'relic', 'flower']);
const gearImgs = new Map<string, HTMLImageElement>();
const gearPending = new Map<string, (() => void)[]>();
// Full-colour item icons are not tinted; ingots and common ores have their own per-item art.
const NO_TINT = new Set(['bowl', 'pie', 'meat', 'mushroom', 'carrot', 'ration', 'gel', 'spool', 'fabric', 'chitin', 'scrap', 'chip', 'cell', 'coin', 'scroll', 'seed', 'weed', 'pod', 'relic', 'flower', 'crystal', 'gem']);
const ITEM_ART: Record<string, string> = {
  tank_quest: 'item_tank_quest', tank_collector: 'item_tank_collector', tank_max: 'item_tank_max', tank_legend: 'item_tank_legend', tank_comp: 'item_tank_comp', tank_attack: 'item_tank_attack', tank_strength: 'item_tank_strength', tank_defence: 'item_tank_defence', tank_ranged: 'item_tank_ranged', tank_hull: 'item_tank_hull', tank_mining: 'item_tank_mining', tank_salvage: 'item_tank_salvage', tank_forage: 'item_tank_forage', tank_agility: 'item_tank_agility', tank_refine: 'item_tank_refine', tank_fab: 'item_tank_fab', tank_tailor: 'item_tank_tailor', tank_cook: 'item_tank_cook', tank_bounty: 'item_tank_bounty', tank_hydro: 'item_tank_hydro',
   field_brush: 'item_field_brush', ferrite: 'item_ore_ferrite', cobalt: 'item_ore_cobalt', aurium: 'item_ore_aurium', crawler_meat: 'item_crawler_meat', crawler_steak: 'item_crawler_steak', brute_meat: 'item_brute_meat', brute_roast: 'item_brute_roast', emberroot: 'item_emberroot', roast_emberroot: 'item_roast_emberroot' };
function gearImg(shape: string, onReady: () => void, file?: string): HTMLImageElement | null {
  const key = file ?? shape;
  let img = gearImgs.get(key);
  if (!img) {
    img = new Image(); img.src = `icons/${file ?? `${ITEM_SHAPES.has(shape) ? 'item' : 'gear'}_${shape}`}.png`;
    img.onload = () => { for (const f of gearPending.get(key) ?? []) f(); gearPending.delete(key); };
    img.onerror = () => gearPending.delete(key);
    gearImgs.set(key, img);
  }
  if (img.complete && img.naturalWidth > 0) return img;
  gearPending.set(key, [...(gearPending.get(key) ?? []), onReady]);
  return null;
}
/** The picture of a tank worn on the back, or null until it loads (or if that tank has no art of its own). */
export function tankArt(id: ItemId): HTMLImageElement | null { const f = ITEM_ART[id]; return f?.startsWith('item_tank_') ? gearImg('tank', () => { /* loaded */ }, f) : null; }
/** Warm the icon cache at startup, so cargo never flashes the drawn fallback while the pictures load. */
export function preloadIcons() {
  const seen = new Set<string>();
  for (const [id, it] of Object.entries(ITEMS)) {
    const sh = it.icon[0]; if (!GEAR_SHAPES.has(sh) && !ITEM_SHAPES.has(sh)) continue;
    const file = sh === 'ingot' ? `ingot_${id}` : ITEM_ART[id], key = file ?? sh;
    if (seen.has(key)) continue;
    seen.add(key); gearImg(sh, () => { /* loaded */ }, file);
  }
}
/** Draw a pale gear sprite tinted to the item's colour (multiply keeps the shading). */
function drawGear(g: CanvasRenderingContext2D, img: HTMLImageElement, col: string, tint = true) {
  const t = document.createElement('canvas'); t.width = t.height = 64;
  const tg = t.getContext('2d')!;
  tg.drawImage(img, 2, 2, 60, 60);
  if (tint) {
    tg.globalCompositeOperation = 'multiply'; tg.fillStyle = col; tg.fillRect(0, 0, 64, 64);
    tg.globalCompositeOperation = 'destination-in'; tg.drawImage(img, 2, 2, 60, 60);
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(t, 0, 0); g.restore();
}

function makeIcon(id: ItemId): Icon {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!; g.scale(2, 2); g.translate(16, 16);
  if (ITEMS[id].noteOf) {
    // a locker note: a slip of paper with a small picture of the item
    g.save(); g.rotate(-.08); g.fillStyle = '#e8dcb8'; g.fillRect(-12, -13, 24, 26); g.fillStyle = '#c8b890'; g.fillRect(-12, 9, 24, 4); g.strokeStyle = '#8a7a58'; g.lineWidth = 1; g.strokeRect(-12, -13, 24, 26); g.restore();
    g.drawImage(ICON[ITEMS[id].noteOf!].c, -10, -11, 20, 20);
    return { c, u: c.toDataURL() };
  }
  const [sh, col] = ITEMS[id].icon;
  let gearIcon: Icon | null = null;
  if (GEAR_SHAPES.has(sh) || ITEM_SHAPES.has(sh)) {
    gearIcon = { c, u: '' };
    const artFile = sh === 'ingot' ? `ingot_${id}` : ITEM_ART[id];
    const paint = () => {
      const img = gearImgs.get(artFile ?? sh); if (!img?.naturalWidth) return;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 64, 64); g.restore();
      drawGear(g, img, col, !artFile && !NO_TINT.has(sh));
      const it = ITEMS[id];
      if (it.gems?.length) it.gems.forEach((gm, i) => { const o = gm ? gemOf(gm) : null; g.fillStyle = '#1a1420'; g.beginPath(); g.arc(-12 + i * 6, 12, 2.8, 0, 7); g.fill(); g.fillStyle = o ? GEMS[o.type].color : '#5a5468'; g.beginPath(); g.arc(-12 + i * 6, 12, 2, 0, 7); g.fill(); });
      if (it.upg) { g.font = '700 9px "Chakra Petch",sans-serif'; g.textAlign = 'right'; g.fillStyle = '#000'; g.fillText(`+${it.upg}`, 16, -8); g.fillStyle = '#ffd25a'; g.fillText(`+${it.upg}`, 15, -9); }
      if (it.grade) { const gc = ['', '#7dffb0', '#6ab8ff', '#c89aff', '#ffb35a'][it.grade]; g.strokeStyle = gc; g.lineWidth = 2; g.shadowColor = gc; g.shadowBlur = 6; g.strokeRect(-15, -15, 30, 30); g.shadowBlur = 0; }
      gearIcon!.u = c.toDataURL();
    };
    if (gearImg(sh, paint, artFile)) { paint(); return gearIcon; }
    // fall through to the procedural icon until the sprite arrives, then repaint
  }
  const poly = (p: number[][], f: string) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  g.lineJoin = 'round';
  if (sh === 'ore') { poly([[-11, 2], [-7, -8], [3, -11], [11, -4], [10, 7], [0, 11], [-9, 8]], '#3a3344'); poly([[-9, 1], [-5, -7], [3, -9], [9, -3], [8, 5], [0, 8], [-7, 6]], col); g.fillStyle = '#fff8'; g.fillRect(-4, -5, 3, 3); g.fillRect(3, 0, 2, 2); }
  else if (sh === 'crystal') { g.shadowColor = col; g.shadowBlur = 6; poly([[-9, 10], [-5, -6], [-1, 10]], col); poly([[-3, 10], [2, -13], [7, 10]], col); poly([[4, 10], [9, -2], [12, 10]], col); g.shadowBlur = 0; poly([[1, 8], [2, -9], [3, 8]], '#fff9'); }
  else if (sh === 'scrap') { poly([[-12, 4], [-4, -8], [2, -2], [-2, 9]], '#6c7180'); poly([[0, 6], [6, -10], [12, -4], [8, 10]], col); }
  else if (sh === 'chip') { g.fillStyle = '#d8b04a'; for (let k = -8; k <= 8; k += 4) { g.fillRect(k - 1, -12, 2, 4); g.fillRect(k - 1, 8, 2, 4); } g.fillStyle = col; g.fillRect(-11, -9, 22, 18); g.fillStyle = '#1d3a24'; g.fillRect(-5, -4, 10, 8); }
  else if (sh === 'ration') { g.fillStyle = col; g.beginPath(); g.roundRect(-11, -8, 22, 16, 3); g.fill(); g.fillStyle = '#fff6'; g.fillRect(-11, -2, 22, 4); }
  else if (sh === 'gel') { g.fillStyle = '#ccd'; g.fillRect(-4, -12, 8, 4); g.fillStyle = '#ffffff55'; g.beginPath(); g.roundRect(-6, -8, 12, 20, 3); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(-5, -2, 10, 13, 3); g.fill(); }
  else if (sh === 'rifle') { g.save(); g.rotate(-.5); g.fillStyle = '#2a2833'; g.fillRect(-14, -2, 28, 4); g.fillStyle = col; g.fillRect(-14, -3, 18, 5); g.fillRect(-15, 1, 6, 6); g.fillStyle = '#5a5e6b'; g.fillRect(-2, -6, 8, 3); g.fillStyle = '#fff6'; g.fillRect(-12, -3, 14, 1); g.restore(); }
  else if (sh === 'flamer') { g.save(); g.rotate(-.4); g.fillStyle = '#3a3640'; g.beginPath(); g.roundRect(-13, -4, 9, 10, 3); g.fill(); g.fillStyle = col; g.fillRect(-5, -3, 15, 5); g.fillStyle = '#2a2833'; g.fillRect(10, -4, 3, 7); g.shadowColor = '#ff7a3a'; g.shadowBlur = 8; g.fillStyle = '#ffb35a'; g.beginPath(); g.moveTo(13, -3); g.quadraticCurveTo(19, -1, 15, 2); g.quadraticCurveTo(17, 0, 13, -3); g.fill(); g.restore(); }
  else if (sh === 'meteor') { g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = '#5a4a48'; g.beginPath(); g.moveTo(-10, 2); g.lineTo(-6, -9); g.lineTo(5, -10); g.lineTo(11, -2); g.lineTo(7, 9); g.lineTo(-6, 9); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = col; for (const [x, y] of [[-3, -3], [3, 2], [-1, 5], [5, -5]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } }
  else if (sh === 'carrot') { g.fillStyle = col; g.beginPath(); g.moveTo(-3, -6); g.lineTo(4, -6); g.lineTo(0, 13); g.closePath(); g.fill(); g.fillStyle = '#7dd87a'; for (const a of [-.5, 0, .5]) { g.save(); g.translate(0, -7); g.rotate(a); g.fillRect(-1, -8, 2, 8); g.restore(); } }
  else if (sh === 'greatsword') { g.save(); g.rotate(-.78); g.fillStyle = '#3a3344'; g.fillRect(-2, 8, 4, 8); g.fillRect(-8, 6, 16, 3); g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(0, 16, 2.2, 0, 7); g.fill(); poly([[-4.5, 6], [-4.5, -12], [0, -16], [4.5, -12], [4.5, 6]], col); g.fillStyle = '#0005'; g.fillRect(-.6, -12, 1.2, 17); g.fillStyle = '#fff7'; g.fillRect(-3.5, -11, 1.5, 16); g.restore(); }
  else if (sh === 'shield') { poly([[-11, -11], [11, -11], [10, 3], [0, 13], [-10, 3]], '#3a3344'); poly([[-9, -9], [9, -9], [8, 2], [0, 11], [-8, 2]], col); poly([[-2, -9], [2, -9], [2, 9], [0, 11], [-2, 9]], '#fff3'); poly([[-9, -3], [9, -3], [9, 0], [-9, 0]], '#0003'); g.fillStyle = '#fff8'; g.beginPath(); g.arc(0, -1, 2.5, 0, 7); g.fill(); }
  else if (sh === 'targe') { g.fillStyle = '#3a3344'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.strokeStyle = '#0004'; g.lineWidth = 1; for (const r of [4, 7]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(an) * 4, Math.sin(an) * 4); g.lineTo(Math.cos(an) * 10, Math.sin(an) * 10); g.stroke(); } g.fillStyle = '#fff9'; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill(); }
  else if (sh === 'scope') { g.save(); g.rotate(-.35); g.fillStyle = '#3a3640'; g.fillRect(-4, 4, 3, 7); g.fillRect(3, 4, 3, 7); g.fillStyle = col; g.beginPath(); g.roundRect(-13, -4, 26, 9, 3); g.fill(); g.fillStyle = '#2a2833'; g.fillRect(-14, -6, 5, 13); g.fillRect(9, -5, 5, 11); g.fillStyle = '#fff5'; g.fillRect(-8, -3, 16, 1.5); g.shadowColor = '#ff4a4a'; g.shadowBlur = 6; g.fillStyle = '#ff6b6b'; g.beginPath(); g.arc(13, 0, 1.8, 0, 7); g.fill(); g.restore(); }
  else if (sh === 'pet') { g.fillStyle = '#2a2440'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; g.beginPath(); g.ellipse(0, 3, 7, 6, 0, 0, 7); g.fill(); for (const [x, y] of [[-6, -5], [-2, -8], [2, -8], [6, -5]]) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); } g.shadowBlur = 0; }
  else if (sh === 'seed') { g.fillStyle = '#8a6a48'; g.beginPath(); g.moveTo(-8, -2); g.quadraticCurveTo(-10, 12, 0, 12); g.quadraticCurveTo(10, 12, 8, -2); g.closePath(); g.fill(); g.fillStyle = '#6a4e34'; g.fillRect(-6, -5, 12, 4); g.fillStyle = col; for (const [x, y] of [[-3, 4], [2, 6], [0, 1], [4, 2]]) { g.beginPath(); g.ellipse(x, y, 1.8, 2.6, .4, 0, 7); g.fill(); } g.strokeStyle = '#7dd87a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -5); g.quadraticCurveTo(2, -12, 7, -12); g.stroke(); }
  else if (sh === 'sigil') { g.strokeStyle = '#c8a050'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, -4, 10, Math.PI * .15, Math.PI * .85, true); g.stroke(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = '#3a2a24'; g.beginPath(); g.moveTo(0, -1); g.lineTo(8, 6); g.lineTo(0, 13); g.lineTo(-8, 6); g.closePath(); g.fill(); g.fillStyle = col; g.beginPath(); g.moveTo(0, 2); g.lineTo(5, 6); g.lineTo(0, 10); g.lineTo(-5, 6); g.closePath(); g.fill(); g.shadowBlur = 0; }
  else if (sh === 'scroll') { g.fillStyle = '#e8dcb8'; g.fillRect(-9, -11, 18, 22); g.fillStyle = '#c8b890'; g.beginPath(); g.ellipse(0, -11, 10, 3, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 11, 10, 3, 0, 0, 7); g.fill(); g.shadowColor = col; g.shadowBlur = 8; g.strokeStyle = col; g.lineWidth = 1.5; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-6, -6 + k * 4); g.lineTo(6, -6 + k * 4); g.stroke(); } g.fillStyle = col; g.beginPath(); g.arc(0, 8, 3, 0, 7); g.fill(); g.shadowBlur = 0; }
  else if (sh === 'tank') { g.fillStyle = '#2a2638'; g.beginPath(); g.roundRect(-8, -12, 16, 25, 5); g.fill(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.beginPath(); g.roundRect(-6, -9, 12, 19, 4); g.fill(); g.shadowBlur = 0; g.fillStyle = '#ffffff77'; g.fillRect(-4, -7, 2, 15); g.fillStyle = '#5a5470'; g.fillRect(-5, -14, 10, 4); g.fillRect(-2, -16, 4, 3); }
  else if (sh === 'band') { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 1, 11, 7, 0, 0, 7); g.stroke(); g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, 11, 7, 0, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 8, 3, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 8, 2, 0, 7); g.fill(); g.shadowBlur = 0; }
  else if (sh === 'dagger') { g.save(); g.rotate(-.78); g.fillStyle = '#3a3344'; g.fillRect(-1.5, 3, 3, 7); g.fillRect(-5, 2, 10, 2.5); poly([[-2.5, 2], [-2, -8], [0, -11], [2, -8], [2.5, 2]], col); g.fillStyle = '#fff7'; g.fillRect(-.5, -8, 1, 9); g.restore(); }
  else if (sh === 'blade') { g.save(); g.rotate(-.78); g.fillStyle = '#3a3344'; g.fillRect(-2, 6, 4, 8); g.fillRect(-6, 5, 12, 3); poly([[-3, 5], [-3, -12], [0, -15], [3, -12], [3, 5]], col); g.fillStyle = '#fff7'; g.fillRect(-1, -11, 1.5, 15); g.restore(); }
  else if (sh === 'lance') { g.save(); g.rotate(-.78); g.fillStyle = '#4a4458'; g.fillRect(-1.5, -6, 3, 20); g.shadowColor = col; g.shadowBlur = 6; poly([[-4, -6], [0, -16], [4, -6]], col); g.restore(); }
  else if (sh === 'cutter') { g.fillStyle = '#6c7180'; g.fillRect(-10, -5, 16, 8); g.fillRect(-8, 2, 5, 9); g.fillStyle = '#4a4e5a'; g.fillRect(6, -3, 4, 4); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; g.fillRect(10, -2, 3, 2); }
  else if (sh === 'plate') { poly([[-11, -9], [-4, -11], [0, -8], [4, -11], [11, -9], [9, 6], [0, 12], [-9, 6]], col); poly([[-3, -6], [3, -6], [2, 7], [0, 9], [-2, 7]], '#fff4'); }
  else if (sh === 'mushroom') { g.fillStyle = '#d9e8ef'; g.fillRect(-2, -2, 4, 12); g.shadowColor = col; g.shadowBlur = 6; g.fillStyle = col; g.beginPath(); g.ellipse(0, -2, 11, 8, 0, Math.PI, 0); g.fill(); g.shadowBlur = 0; g.fillStyle = '#fff8'; g.fillRect(-5, -6, 2, 2); g.fillRect(3, -5, 2, 2); }
  else if (sh === 'pod') { g.fillStyle = col; g.beginPath(); g.ellipse(0, 1, 8, 11, 0, 0, 7); g.fill(); g.fillStyle = '#6a3d8c'; g.beginPath(); g.ellipse(2, 3, 4, 7, 0, 0, 7); g.fill(); g.fillStyle = '#fff8'; g.beginPath(); g.arc(-3, -4, 2, 0, 7); g.fill(); }
  else if (sh === 'meat') { g.fillStyle = '#e8e0d0'; g.fillRect(6, -10, 3, 9); g.fillStyle = col; g.beginPath(); g.ellipse(-2, 2, 11, 8, -.5, 0, 7); g.fill(); g.fillStyle = '#fff3'; g.beginPath(); g.ellipse(-4, 0, 5, 3, -.5, 0, 7); g.fill(); }
  else if (sh === 'bowl') { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 6; g.beginPath(); g.ellipse(0, -1, 10, 4, 0, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#8a8f9c'; g.beginPath(); g.moveTo(-12, -1); g.quadraticCurveTo(0, 18, 12, -1); g.fill(); g.fillStyle = '#ffffff55'; g.fillRect(-4, -10, 2, 5); g.fillRect(3, -12, 2, 6); }
  else if (sh === 'pie') { g.fillStyle = '#c89a5a'; g.beginPath(); g.ellipse(0, 3, 12, 7, 0, 0, 7); g.fill(); g.fillStyle = '#e0b878'; g.beginPath(); g.ellipse(0, 0, 11, 6, 0, 0, 7); g.fill(); g.fillStyle = col; for (const x of [-5, 0, 5]) g.fillRect(x - 1, -2, 2, 3); }
  else if (sh === 'burnt') { g.fillStyle = col; g.beginPath(); g.ellipse(0, 2, 10, 7, .3, 0, 7); g.fill(); g.fillStyle = '#5a5058'; g.fillRect(-4, -1, 2, 2); g.fillRect(3, 2, 2, 2); g.fillStyle = '#ffffff33'; g.fillRect(-2, -12, 2, 6); }
  else if (sh === 'maul') { g.save(); g.rotate(-.78); g.fillStyle = '#4a4458'; g.fillRect(-1.5, -4, 3, 18); g.fillStyle = col; g.fillRect(-8, -14, 16, 10); g.fillStyle = '#fff6'; g.fillRect(-8, -14, 16, 2); g.restore(); }
  else if (sh === 'helmet') { g.fillStyle = col; g.beginPath(); g.arc(0, 2, 11, Math.PI, 0); g.lineTo(11, 8); g.lineTo(-11, 8); g.fill(); g.fillStyle = '#1d2a36'; g.fillRect(-7, 0, 14, 4); g.fillStyle = '#fff5'; g.fillRect(-6, -6, 4, 2); }
  else if (sh === 'legs') { poly([[-9, -11], [9, -11], [9, -4], [7, 12], [2, 12], [0, -2], [-2, 12], [-7, 12], [-9, -4]], col); g.fillStyle = '#0003'; g.fillRect(-9, -6, 18, 2); }
  else if (sh === 'gloves') { g.fillStyle = col; g.beginPath(); g.roundRect(-8, -4, 14, 14, 3); g.fill(); for (let k = 0; k < 4; k++) { g.beginPath(); g.roundRect(-8 + k * 3.6, -12, 3, 9, 1.5); g.fill(); } g.beginPath(); g.roundRect(5, -2, 6, 3, 1.5); g.fill(); }
  else if (sh === 'boots') { poly([[-9, -11], [-1, -11], [-1, 4], [10, 6], [10, 11], [-9, 11]], col); g.fillStyle = '#0004'; g.fillRect(-9, 8, 19, 3); }
  else if (sh === 'ingot') { poly([[-12, 4], [-7, -5], [12, -5], [7, 4]], col); poly([[-12, 4], [7, 4], [7, 9], [-12, 9]], '#0005'); poly([[-12, 4], [7, 4], [7, 9], [-12, 9]], col + '99'); g.fillStyle = '#fff6'; g.fillRect(-6, -4, 12, 2); }
  else if (sh === 'spool') { g.fillStyle = '#6b4f3a'; g.fillRect(-9, -11, 18, 3); g.fillRect(-9, 8, 18, 3); g.fillStyle = col; g.fillRect(-7, -8, 14, 16); g.strokeStyle = '#0002'; for (let k = -6; k < 8; k += 3) { g.beginPath(); g.moveTo(-7, k); g.lineTo(7, k + 1); g.stroke(); } }
  else if (sh === 'fabric') { poly([[-11, -9], [11, -11], [10, 10], [-10, 11]], col); g.strokeStyle = '#0002'; for (let k = -8; k < 10; k += 3) { g.beginPath(); g.moveTo(-10, k); g.lineTo(10, k - 1); g.stroke(); } }
  else if (sh === 'chitin') { poly([[-11, 4], [-6, -9], [6, -9], [11, 4], [0, 10]], col); poly([[-5, -6], [5, -6], [7, 2], [0, 6], [-7, 2]], '#ffffff33'); }
  else if (sh === 'cell') { g.fillStyle = '#4a4e5a'; g.fillRect(-6, -12, 12, 4); g.fillRect(-6, 8, 12, 4); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; g.fillRect(-5, -8, 10, 16); g.shadowBlur = 0; g.fillStyle = '#fff8'; g.fillRect(-3, -6, 2, 12); }
  else if (sh === 'weed') { g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(-6 + k * 2.4, 11); g.quadraticCurveTo(-4 + k * 3, 0, -8 + k * 4, -11 + (k % 2) * 3); g.stroke(); } }
  else if (sh === 'gun') { g.fillStyle = '#4a4e5a'; g.fillRect(-11, -4, 18, 7); g.fillRect(-8, 2, 5, 9); g.fillStyle = col; g.fillRect(-11, -6, 22, 5); g.fillRect(9, -5, 4, 3); g.fillStyle = '#fff6'; g.fillRect(-9, -5, 14, 1.5); }
  else if (sh === 'coin') { g.fillStyle = '#b8902a'; g.beginPath(); g.arc(1, 1, 10, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.strokeStyle = '#b8902a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.stroke(); }
  else if (sh === 'gem') { g.shadowColor = col; g.shadowBlur = 8; poly([[-10, -3], [-5, -10], [5, -10], [10, -3], [0, 11]], col); g.shadowBlur = 0; poly([[-10, -3], [10, -3], [0, 11]], '#0003'); poly([[-5, -10], [0, -3], [5, -10]], '#fff6'); poly([[-3, -3], [0, 8], [3, -3]], '#fff3'); }
  else if (sh === 'core') { g.fillStyle = '#4a4e5a'; g.beginPath(); g.roundRect(-11, -11, 22, 22, 5); g.fill(); g.fillStyle = '#2a2c33'; g.beginPath(); g.roundRect(-8, -8, 16, 16, 3); g.fill(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = col; g.lineWidth = 1; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 11, -5); g.lineTo(k * 6, -5); g.moveTo(k * 11, 5); g.lineTo(k * 6, 5); g.stroke(); } }
  else if (sh === 'relic') { g.shadowColor = col; g.shadowBlur = 12; g.fillStyle = '#8a6a2a'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#8a6a2a'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 - Math.PI / 2; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 8, Math.sin(a) * 8); } g.stroke(); g.beginPath(); g.arc(0, 0, 4, 0, 7); g.stroke(); }
  else if (sh === 'amulet') { g.strokeStyle = '#d8b04a'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, -4, 10, Math.PI * .15, Math.PI * .85, true); g.stroke(); g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(0, 6, 7, 0, 7); g.fill(); g.shadowColor = col; g.shadowBlur = 8; poly([[-4, 6], [0, 1], [4, 6], [0, 11]], col); g.shadowBlur = 0; poly([[-2, 5], [0, 2], [1, 5]], '#fff8'); }
  else if (sh === 'flower') { g.strokeStyle = '#5a8a6a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, 0); g.stroke(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.ellipse(Math.cos(a) * 5, -3 + Math.sin(a) * 5, 4, 2.5, a, 0, 7); g.fill(); } g.shadowBlur = 0; g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(0, -3, 2.5, 0, 7); g.fill(); }
  // upgrades show as +n, sockets as dots (filled with the gem's colour)
  const it = ITEMS[id];
  if (it.gems?.length) it.gems.forEach((gm, i) => { const o = gm ? gemOf(gm) : null; g.fillStyle = '#1a1420'; g.beginPath(); g.arc(-12 + i * 6, 12, 2.8, 0, 7); g.fill(); g.fillStyle = o ? GEMS[o.type].color : '#5a5468'; g.beginPath(); g.arc(-12 + i * 6, 12, 2, 0, 7); g.fill(); });
  if (it.upg) { g.font = '700 9px "Chakra Petch",sans-serif'; g.textAlign = 'right'; g.fillStyle = '#000'; g.fillText(`+${it.upg}`, 16, -8); g.fillStyle = '#ffd25a'; g.fillText(`+${it.upg}`, 15, -9); }
  if (it.grade) { const gc = ['', '#7dffb0', '#6ab8ff', '#c89aff', '#ffb35a'][it.grade]; g.strokeStyle = gc; g.lineWidth = 2; g.shadowColor = gc; g.shadowBlur = 6; g.strokeRect(-15, -15, 30, 30); g.shadowBlur = 0; }
  if (ITEMS[id].rare) { g.fillStyle = '#ffe08a'; g.shadowColor = '#ffd25a'; g.shadowBlur = 6; poly([[11, -14], [12.5, -11], [15.5, -10], [12.5, -9], [11, -6], [9.5, -9], [6.5, -10], [9.5, -11]], '#ffe08a'); g.shadowBlur = 0; }
  if (gearIcon) { gearIcon.u = c.toDataURL(); return gearIcon; }
  return { c, u: c.toDataURL() };
}

