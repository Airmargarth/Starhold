// Item icons, drawn once in code and reused in the cargo grid, windows and on the ground.
import { ITEMS, type ItemId } from '../shared/data.ts';

export interface Icon { c: HTMLCanvasElement; u: string }
export const ICON: Record<ItemId, Icon> = {};

function makeIcon(id: ItemId): Icon {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!; g.scale(2, 2); g.translate(16, 16);
  const [sh, col] = ITEMS[id].icon;
  const poly = (p: number[][], f: string) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  g.lineJoin = 'round';
  if (sh === 'ore') { poly([[-11, 2], [-7, -8], [3, -11], [11, -4], [10, 7], [0, 11], [-9, 8]], '#3a3344'); poly([[-9, 1], [-5, -7], [3, -9], [9, -3], [8, 5], [0, 8], [-7, 6]], col); g.fillStyle = '#fff8'; g.fillRect(-4, -5, 3, 3); g.fillRect(3, 0, 2, 2); }
  else if (sh === 'crystal') { g.shadowColor = col; g.shadowBlur = 6; poly([[-9, 10], [-5, -6], [-1, 10]], col); poly([[-3, 10], [2, -13], [7, 10]], col); poly([[4, 10], [9, -2], [12, 10]], col); g.shadowBlur = 0; poly([[1, 8], [2, -9], [3, 8]], '#fff9'); }
  else if (sh === 'scrap') { poly([[-12, 4], [-4, -8], [2, -2], [-2, 9]], '#6c7180'); poly([[0, 6], [6, -10], [12, -4], [8, 10]], col); }
  else if (sh === 'chip') { g.fillStyle = '#d8b04a'; for (let k = -8; k <= 8; k += 4) { g.fillRect(k - 1, -12, 2, 4); g.fillRect(k - 1, 8, 2, 4); } g.fillStyle = col; g.fillRect(-11, -9, 22, 18); g.fillStyle = '#1d3a24'; g.fillRect(-5, -4, 10, 8); }
  else if (sh === 'ration') { g.fillStyle = col; g.beginPath(); g.roundRect(-11, -8, 22, 16, 3); g.fill(); g.fillStyle = '#fff6'; g.fillRect(-11, -2, 22, 4); }
  else if (sh === 'gel') { g.fillStyle = '#ccd'; g.fillRect(-4, -12, 8, 4); g.fillStyle = '#ffffff55'; g.beginPath(); g.roundRect(-6, -8, 12, 20, 3); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(-5, -2, 10, 13, 3); g.fill(); }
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
  if (ITEMS[id].rare) { g.fillStyle = '#ffe08a'; g.shadowColor = '#ffd25a'; g.shadowBlur = 6; poly([[11, -14], [12.5, -11], [15.5, -10], [12.5, -9], [11, -6], [9.5, -9], [6.5, -10], [9.5, -11]], '#ffe08a'); g.shadowBlur = 0; }
  return { c, u: c.toDataURL() };
}
for (const id of Object.keys(ITEMS)) ICON[id] = makeIcon(id);
