// Weapons and offhands in a pilot's hands: the same art as the item icons, tinted to the tier's colour.
import { ITEMS, type ItemId, type SkillId } from '../../shared/data.ts';
import { sprite } from '../sprites.ts';

/** size: drawn width of the 128px picture. gx, gy: where the hand grips it, in picture pixels. */
interface Hold { size: number; gx: number; gy: number; gun?: boolean }
const HOLD: Record<string, Hold> = {
  blade: { size: 38, gx: 41, gy: 91 }, greatsword: { size: 50, gx: 41, gy: 99 }, lance: { size: 54, gx: 55, gy: 78 },
  maul: { size: 44, gx: 41, gy: 100 }, dagger: { size: 27, gx: 27, gy: 102 }, cutter: { size: 28, gx: 28, gy: 106 },
  gun: { size: 34, gx: 14, gy: 80, gun: true }, rifle: { size: 46, gx: 34, gy: 70, gun: true }, flamer: { size: 42, gx: 34, gy: 68, gun: true },
  shield: { size: 25, gx: 64, gy: 64 }, targe: { size: 22, gx: 76, gy: 64 }, scope: { size: 17, gx: 84, gy: 80 },
};
const imgs = new Map<string, HTMLImageElement>(), art = new Map<string, HTMLCanvasElement>();
/** The tinted, dark-edged picture for a shape and colour, made once. Null until its image has loaded. */
function heldArt(shape: string, col: string): HTMLCanvasElement | null {
  const key = shape + col, had = art.get(key); if (had) return had;
  let img = imgs.get(shape);
  if (!img) { img = new Image(); img.src = `icons/gear_${shape}.png`; imgs.set(shape, img); }
  if (!img.complete || !img.naturalWidth) return null;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 128; return c; };
  const body = mk(), b = body.getContext('2d')!;
  b.drawImage(img, 0, 0, 128, 128); b.globalCompositeOperation = 'multiply'; b.fillStyle = col; b.fillRect(0, 0, 128, 128);
  b.globalCompositeOperation = 'destination-in'; b.drawImage(img, 0, 0, 128, 128);
  const dark = mk(), d = dark.getContext('2d')!;
  d.drawImage(img, 0, 0, 128, 128); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#0a0710'; d.fillRect(0, 0, 128, 128);
  const out = mk(), o = out.getContext('2d')!;
  for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) o.drawImage(dark, x, y);
  o.drawImage(body, 0, 0);
  art.set(key, out); return out;
}
/**
 * Draw an item gripped at (x, y), pointing the way face says. swing runs 1 to 0 over an attack:
 * blades chop down and return, guns kick back. Returns false if the picture isn't ready.
 */
export function drawHeld(ctx: CanvasRenderingContext2D, id: ItemId, x: number, y: number, face: number, swing = 0): boolean {
  const [shape, col] = ITEMS[id].icon, h = HOLD[shape]; if (!h) return false;
  const c = heldArt(shape, col); if (!c) return false;
  const k = h.size / 128, plain = shape === 'shield' || shape === 'targe' || shape === 'scope';
  ctx.save(); ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, 1);
  if (h.gun) { ctx.translate(-swing * 3, 0); ctx.rotate(-swing * .3); }
  else if (!plain) ctx.rotate(.1 + swing * 1.3);
  ctx.drawImage(c, -h.gx * k, -h.gy * k, h.size, h.size);
  ctx.restore(); return true;
}

/** Tools for skilling: which picture, its drawn width, where the hand grips it (as a share of the picture), its resting tilt, and how it moves. */
const TOOL: Partial<Record<SkillId, { img: string; size: number; gx: number; gy: number; tilt: number; swing: number; rate: number }>> = {
  mining: { img: 'tool_pick', size: 40, gx: .2, gy: .8, tilt: .35, swing: .55, rate: 9 },
  salvage: { img: 'tool_cutter', size: 34, gx: .17, gy: .72, tilt: .6, swing: .07, rate: 24 },
  forage: { img: 'tool_shears', size: 30, gx: .24, gy: .82, tilt: .75, swing: .16, rate: 6 },
  arch: { img: 'tool_brush', size: 32, gx: .12, gy: .86, tilt: 1.15, swing: .32, rate: 7 },
  hydro: { img: 'tool_wand', size: 34, gx: .16, gy: .66, tilt: .5, swing: .1, rate: 4 },
  fab: { img: 'tool_cutter', size: 32, gx: .17, gy: .72, tilt: .7, swing: .08, rate: 20 },
  refine: { img: 'tool_cutter', size: 32, gx: .17, gy: .72, tilt: .7, swing: .06, rate: 16 },
};
/** Draw the tool for a skill in hand. True if it was drawn, or if the skill needs no tool (cooking, tailoring); false until the picture loads. */
export function drawTool(ctx: CanvasRenderingContext2D, skill: SkillId, x: number, y: number, face: number, t: number): boolean {
  const T = TOOL[skill]; if (!T) return true;
  const img = sprite(T.img); if (!img) return false;
  const h = T.size * img.naturalHeight / img.naturalWidth;
  ctx.save(); ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, 1); ctx.rotate(T.tilt + Math.sin(t * T.rate) * T.swing);
  ctx.drawImage(img, -T.gx * T.size, -T.gy * h, T.size, h);
  ctx.restore(); return true;
}
