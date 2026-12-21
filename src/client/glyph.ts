// Drawing the Builder glyphs: on the world canvas (spacegate rings, shrines) and as small images for the UI.
import { GLYPH_SHAPES, GLYPH_COUNT } from '../shared/glyphs.ts';

/** Draw glyph g centred on (cx, cy), `size` pixels across. */
export function drawGlyph(ctx: CanvasRenderingContext2D, g: number, cx: number, cy: number, size: number, color: string, lw = Math.max(1, size / 12)) {
  const ox = cx - size / 2, oy = cy - size / 2;
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of GLYPH_SHAPES[g]) {
    ctx.beginPath();
    if (s.k === 'line') { ctx.moveTo(ox + s.a[0] * size, oy + s.a[1] * size); ctx.lineTo(ox + s.b[0] * size, oy + s.b[1] * size); ctx.stroke(); }
    else if (s.k === 'arc') { ctx.arc(ox + s.c[0] * size, oy + s.c[1] * size, s.r * size, s.a0, s.a1); ctx.stroke(); }
    else { ctx.arc(ox + s.c[0] * size, oy + s.c[1] * size, Math.max(lw * .7, s.r * size), 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
const cache = new Map<string, string>();
/** A data URL of the glyph, for <img> tags. */
export function glyphImg(g: number, color = '#5fd4c4', size = 40) {
  const key = `${g}|${color}|${size}`; let u = cache.get(key);
  if (!u) {
    const c = document.createElement('canvas'); c.width = c.height = size * 2; const x = c.getContext('2d')!;
    x.scale(2, 2); x.shadowColor = color; x.shadowBlur = 4; drawGlyph(x, g, size / 2, size / 2, size * .8, color, size / 14);
    u = c.toDataURL(); cache.set(key, u);
  }
  return u;
}
export { GLYPH_COUNT };
