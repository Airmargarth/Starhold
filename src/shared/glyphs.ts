// The 26 Builder glyphs. Each world hides some of them in agility shrines; a spacegate address is seven glyphs.
// Shapes are simple stroke drawings in a unit box, built from a base figure and a mark, so every glyph is distinct.
import type { WorldId } from './world.ts';

export const GLYPH_NAMES = [
  'Aun', 'Bel', 'Cir', 'Dov', 'Eth', 'Fal', 'Gor', 'Hes', 'Ira',
  'Jun', 'Kel', 'Lun', 'Mor', 'Nyl', 'Oss', 'Pyr', 'Qua', 'Res',
  'Sol', 'Tes', 'Ul', 'Vey', 'Wen', 'Xi', 'Yr', 'Zan',
];
export const GLYPH_COUNT = GLYPH_NAMES.length;
/** Which world hides which glyphs: Kessra 0-8, Vesper 9-17, Zenith 18-25. */
export const GLYPH_WORLD: Record<WorldId, number[]> = {
  kessra: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  vesper: [9, 10, 11, 12, 13, 14, 15, 16, 17],
  zenith: [18, 19, 20, 21, 22, 23, 24, 25],
  umbra: [],
};
/** Spacegate addresses. Dialling home uses glyphs you learned on the world you came from. */
export const ADDRESS: Record<WorldId, number[]> = {
  kessra: [0, 4, 7, 2, 8, 1, 5],
  vesper: [3, 6, 1, 8, 0, 5, 2],
  zenith: [12, 9, 16, 11, 14, 17, 10],
  umbra: [25, 3, 19, 8, 14, 22, 0],
};
export const sameAddress = (a: number[], b: number[]) => a.length === b.length && a.every((g, i) => g === b[i]);

// ---- shapes ----
export type Stroke = { k: 'line'; a: [number, number]; b: [number, number] } | { k: 'arc'; c: [number, number]; r: number; a0: number; a1: number } | { k: 'dot'; c: [number, number]; r: number };
const L = (ax: number, ay: number, bx: number, by: number): Stroke => ({ k: 'line', a: [ax, ay], b: [bx, by] });
const A = (cx: number, cy: number, r: number, a0 = 0, a1 = Math.PI * 2): Stroke => ({ k: 'arc', c: [cx, cy], r, a0, a1 });
const D = (cx: number, cy: number, r = .06): Stroke => ({ k: 'dot', c: [cx, cy], r });
const BASES: Stroke[][] = [
  [A(.5, .5, .36)],                                                 // circle
  [L(.5, .12, .88, .82), L(.88, .82, .12, .82), L(.12, .82, .5, .12)], // triangle
  [L(.5, .1, .9, .5), L(.9, .5, .5, .9), L(.5, .9, .1, .5), L(.1, .5, .5, .1)], // diamond
  [A(.5, .6, .34, Math.PI, Math.PI * 2), L(.16, .6, .84, .6)],      // dome
  [L(.5, .1, .5, .9), L(.24, .3, .76, .3)],                         // staff
  [A(.5, .5, .36, Math.PI * .25, Math.PI * 1.75)],                  // open ring
  [L(.18, .2, .82, .2), L(.82, .2, .5, .86), L(.5, .86, .18, .2)],  // falling triangle
];
const MARKS: Stroke[][] = [
  [D(.5, .52)],
  [D(.5, .3), D(.5, .7)],
  [L(.32, .52, .68, .52)],
  [L(.35, .62, .5, .42), L(.5, .42, .65, .62)],
  [L(.38, .4, .62, .64), L(.62, .4, .38, .64)],
  [A(.5, .52, .1)],
  [L(.5, .36, .5, .68), D(.5, .26, .045)],
  [D(.36, .52, .05), D(.64, .52, .05), D(.5, .34, .05)],
];
function rot(s: Stroke, q: number): Stroke {
  const r = ([x, y]: [number, number]): [number, number] => { for (let k = 0; k < q; k++) [x, y] = [1 - y, x]; return [x, y]; };
  if (s.k === 'line') return { k: 'line', a: r(s.a), b: r(s.b) };
  if (s.k === 'dot') return { k: 'dot', c: r(s.c), r: s.r };
  return { k: 'arc', c: r(s.c), r: s.r, a0: s.a0 + q * Math.PI / 2, a1: s.a1 + q * Math.PI / 2 };
}
export const GLYPH_SHAPES: Stroke[][] = GLYPH_NAMES.map((_, i) => {
  const q = Math.floor(i / 7) % 4;
  return [...BASES[i % 7].map(s => rot(s, q)), ...MARKS[(i * 3) % 8]];
});
