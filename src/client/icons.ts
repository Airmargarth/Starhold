// Item icons, drawn once in code and reused in the cargo grid, windows and on the ground.
import { ITEMS, type ItemId } from '../shared/data.ts';

export interface Icon { c: HTMLCanvasElement; u: string }
export const ICON = {} as Record<ItemId, Icon>;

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
  else if (sh === 'coin') { g.fillStyle = '#b8902a'; g.beginPath(); g.arc(1, 1, 10, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.strokeStyle = '#b8902a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.stroke(); }
  return { c, u: c.toDataURL() };
}
for (const id of Object.keys(ITEMS) as ItemId[]) ICON[id] = makeIcon(id);
