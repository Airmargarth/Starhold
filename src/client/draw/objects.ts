// Drawing the things placed in the world: stations, nodes, NPCs, gates, shrines, lairs, turrets and event props.
import { OBJ, type EnemyKind } from '../../shared/data.ts';
import { drawGlyph } from '../glyph.ts';
import { drawSprite, sprite } from '../sprites.ts';
import { GLYPH_COUNT } from '../../shared/glyphs.ts';
import { hash, type WorldObj } from '../../shared/world.ts';
import { T, S, ctx, blob, shadow, drawHuman, scr, WALLH, TW, TH, diamond, rot, type Scene } from '../render.ts';

export function drawObj(o: WorldObj, sx: number, sy: number, t: number) {
  const cx = sx + T / 2, cy = sy + T / 2, d = OBJ[o.type], dep = S.dep.has(o.id);
  if (o.type === 'ferrite' || o.type === 'cobalt' || o.type === 'titanium' || o.type === 'aurium' || o.type === 'iridium' || o.type === 'viridium' || o.type === 'voidsteel') {
    if (dep) { ctx.fillStyle = '#5c5466'; blob(cx - 6, cy + 6, 6, o.x + o.y, 6); ctx.fill(); blob(cx + 7, cy + 4, 4, o.x * 3, 6); ctx.fill(); return; }
    shadow(cx, cy + 10, 15);
    const c = o.type === 'ferrite' ? ['#7a4a38', '#a85d3a', '#e09a6a'] : o.type === 'cobalt' ? ['#334a78', '#4a6fc2', '#9cc0ff'] : o.type === 'aurium' ? ['#6a5530', '#9a7c3a', '#ffe08a'] : o.type === 'iridium' ? ['#3a3258', '#5c4f8c', '#d8ccff'] : o.type === 'viridium' ? ['#1e4a34', '#2e7a52', '#7dffb0'] : o.type === 'voidsteel' ? ['#15121e', '#2a2438', '#b8a8ff'] : ['#2e2a36', '#4a4656', '#eef2ff'];
    ctx.fillStyle = c[0]; blob(cx, cy, 16, o.x * 7 + o.y); ctx.fill(); ctx.fillStyle = c[1]; blob(cx - 2, cy - 3, 11, o.y * 5 + o.x); ctx.fill();
    ctx.fillStyle = c[2]; for (let k = 0; k < 4; k++) ctx.fillRect(cx - 8 + hash(o.x, k) * 14, cy - 8 + hash(k, o.y) * 12, 3, 3);
    return;
  }
  if (o.type === 'xenite' || o.type === 'emberite' || o.type === 'cryonite' || o.type === 'solarite' || o.type === 'starcore' || o.type === 'aetherium' || o.type === 'umbrite') {
    const [base, hi, glow] = o.type === 'aetherium' ? ['#3a8ab8', '#e8fbff', '#7ad8ff'] : o.type === 'umbrite' ? ['#2a1a48', '#b8a0ff', '#6a4aa8'] : o.type === 'xenite' ? ['#3fbfa0', '#b8ffe9', '#6ff0c8'] : o.type === 'emberite' ? ['#c8401a', '#ffd25a', '#ff7a3a'] : o.type === 'solarite' ? ['#c8941a', '#fff4c8', '#ffd25a'] : o.type === 'starcore' ? ['#c84a9a', '#ffffff', '#ff9ad8'] : ['#6ab8d8', '#f2fdff', '#9ee8ff'];
    if (dep) { ctx.fillStyle = o.type === 'emberite' ? '#4a2a22' : o.type === 'cryonite' ? '#4a6070' : '#3a5c56'; blob(cx, cy + 6, 7, o.x, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3 + o.x);
    for (const [ox, h, w] of (o.type === 'cryonite' ? [[-6, 30, 5], [3, 40, 6], [10, 24, 5]] : [[-7, 22, 7], [3, 30, 8], [10, 18, 6]])) {
      ctx.fillStyle = base; ctx.beginPath(); ctx.moveTo(cx + ox - w, cy + 10); ctx.lineTo(cx + ox, cy + 10 - h); ctx.lineTo(cx + ox + w, cy + 10); ctx.fill();
      ctx.fillStyle = hi; ctx.beginPath(); ctx.moveTo(cx + ox - 2, cy + 8); ctx.lineTo(cx + ox, cy + 12 - h); ctx.lineTo(cx + ox + 1, cy + 8); ctx.fill();
    }
    ctx.restore(); return;
  }
  if (o.type === 'wreck' || o.type === 'hulk' || o.type === 'cruiser' || o.type === 'ark' || o.type === 'relic') {
    const k = o.type === 'hulk' ? 1.5 : o.type === 'wreck' ? 1 : o.type === 'relic' ? 1.2 : 1.7;
    const [body, top, fin, blink] = o.type === 'relic' ? ['#3a3648', '#5a5470', '#6a6488', '#7ad8ff'] : o.type === 'cruiser' ? ['#3e4a46', '#56665e', '#6a7a70', '#7dffb0'] : o.type === 'ark' ? ['#8a7a5a', '#c8b88a', '#e8dcb0', '#ff9ad8'] : ['#5a5e6b', '#7d8292', '#8a8f9c', '#ff6b4a'];
    if (dep) { ctx.fillStyle = '#3d3f48'; ctx.fillRect(cx - 8 * k, cy + 2, 16 * k, 6); return; }
    shadow(cx, cy + 10, 16 * k); ctx.save(); ctx.translate(cx, cy); ctx.rotate((hash(o.x, o.y) - .5) * .8);
    ctx.fillStyle = body; ctx.fillRect(-15 * k, -7 * k, 30 * k, 14 * k); ctx.fillStyle = top; ctx.fillRect(-15 * k, -7 * k, 30 * k, 4 * k);
    ctx.fillStyle = '#2a2c33'; ctx.fillRect(-6 * k, -2 * k, 8 * k, 7 * k);
    ctx.fillStyle = fin; ctx.beginPath(); ctx.moveTo(10 * k, -7 * k); ctx.lineTo(19 * k, -14 * k); ctx.lineTo(16 * k, -5 * k); ctx.fill();
    if (o.type === 'cruiser') { ctx.fillStyle = '#2e7a52aa'; ctx.beginPath(); ctx.ellipse(-8 * k, -6 * k, 8 * k, 3 * k, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(4 * k, -12 * k, 3 * k, 6 * k); }
    if (o.type === 'ark') { ctx.fillStyle = '#c89aff66'; ctx.fillRect(-12 * k, -5 * k, 6 * k, 3 * k); ctx.fillRect(4 * k, -5 * k, 6 * k, 3 * k); }
    if (Math.sin(t * 4 + o.x) > .3) { ctx.fillStyle = blink; ctx.shadowColor = blink; ctx.shadowBlur = 8; ctx.fillRect(-12 * k, -4 * k, 3, 3); }
    ctx.restore(); return;
  }
  if (o.type === 'dig_mound' || o.type === 'dig_rubble') {
    const rub = o.type === 'dig_rubble';
    ctx.fillStyle = '#1c1624'; ctx.beginPath(); ctx.ellipse(cx, cy + 7, 16, 7, 0, 0, 7); ctx.fill(); // the pit
    if (dep) { ctx.fillStyle = '#4a4054'; for (let k = 0; k < 5; k++) { blob(cx - 14 + k * 7, cy + 10 + (k % 2) * 3, 3, k + o.x, 6); ctx.fill(); } return; }
    for (const [ox, oy, r, c] of [[0, 3, 13, '#5c4a4e'], [-5, 0, 8, '#77605c'], [6, -1, 7, '#8a7066']] as [number, number, number, string][]) { ctx.fillStyle = c; blob(cx + ox, cy + oy, r, o.x * 3 + r, 8); ctx.fill(); }
    if (rub) for (const [ox, oy, a] of [[-8, -4, -.4], [3, -8, .3], [9, 2, -.15]]) { ctx.save(); ctx.translate(cx + ox, cy + oy); ctx.rotate(a); ctx.fillStyle = '#4e4860'; ctx.fillRect(-6, -4, 12, 9); ctx.fillStyle = '#8a82a0'; ctx.fillRect(-6, -4, 12, 3); ctx.restore(); }
    // a marker flag, and a corner of something catching the light
    ctx.strokeStyle = '#c8b88a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx + 11, cy + 6); ctx.lineTo(cx + 11, cy - 15); ctx.stroke(); ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.moveTo(cx + 11, cy - 15); ctx.lineTo(cx + 19, cy - 12 + Math.sin(t * 3 + o.x)); ctx.lineTo(cx + 11, cy - 8); ctx.fill();
    ctx.save(); ctx.globalAlpha = .5 + .5 * Math.sin(t * 2.5 + o.y); ctx.fillStyle = '#bff4ff'; ctx.fillRect(cx - 4, cy - 3, 3, 3); ctx.restore(); return;
  }
  if (o.type === 'cave') {
    const open = S.caves.has(o.cave!); shadow(cx, cy + 11, 21);
    ctx.fillStyle = '#332c3e'; blob(cx, cy - 4, 22, o.x * 7 + 1, 9); ctx.fill(); ctx.fillStyle = '#4a4158'; blob(cx - 4, cy - 10, 15, o.y * 5 + 2, 8); ctx.fill(); ctx.fillStyle = '#64597a'; blob(cx - 7, cy - 16, 7, o.x + 3, 7); ctx.fill();
    ctx.fillStyle = '#07050c'; ctx.beginPath(); ctx.moveTo(cx - 6, cy + 11); ctx.lineTo(cx - 8, cy - 2); ctx.lineTo(cx - 1, cy - 17); ctx.lineTo(cx + 6, cy - 4); ctx.lineTo(cx + 9, cy + 11); ctx.fill();
    if (open) { ctx.save(); ctx.globalAlpha = .55 + .25 * Math.sin(t * 2); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = 12; ctx.strokeStyle = '#8ad8ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 6, cy + 11); ctx.lineTo(cx - 8, cy - 2); ctx.lineTo(cx - 1, cy - 17); ctx.lineTo(cx + 6, cy - 4); ctx.lineTo(cx + 9, cy + 11); ctx.stroke(); ctx.restore(); }
    else for (const [ox, oy, r] of [[-3, 7, 6], [4, 6, 6], [0, -1, 6], [-1, -9, 4]]) { ctx.fillStyle = '#6a5f6e'; blob(cx + ox, cy + oy, r, r * 3 + ox, 6); ctx.fill(); ctx.fillStyle = '#8d8090'; ctx.fillRect(cx + ox - 2, cy + oy - 3, 3, 2); }
    return;
  }
  if (o.type === 'tablet') {
    shadow(cx, cy + 11, 12); ctx.fillStyle = '#2e2a3e'; ctx.beginPath(); ctx.roundRect(cx - 12, cy - 24, 24, 35, [9, 9, 2, 2]); ctx.fill(); ctx.fillStyle = '#575072'; ctx.beginPath(); ctx.roundRect(cx - 10, cy - 22, 20, 31, [7, 7, 1, 1]); ctx.fill();
    const c = `rgba(138,216,255,${.65 + .3 * Math.sin(t * 2)})`; for (let k = 0; k < 6; k++) drawGlyph(ctx, (k * 5 + 3) % GLYPH_COUNT, cx - 5 + (k % 2) * 10, cy - 14 + (k >> 1) * 9, 7, c, 1);
    return;
  }
  if (o.type === 'cave_vault' || o.type === 'cave_bonus') {
    const big = o.type === 'cave_vault', w = big ? 15 : 10; shadow(cx, cy + 10, w + 3);
    ctx.fillStyle = '#3a3044'; ctx.fillRect(cx - w, cy - 6, w * 2, 16); ctx.fillStyle = big ? '#6a5a86' : '#7a6248'; ctx.fillRect(cx - w, cy - 6, w * 2, 10); ctx.fillStyle = big ? '#8a78a8' : '#a08058'; ctx.beginPath(); ctx.roundRect(cx - w, cy - 13, w * 2, 8, [5, 5, 0, 0]); ctx.fill();
    ctx.fillStyle = '#e8c25a'; ctx.fillRect(cx - w, cy - 6, w * 2, 1.8); ctx.fillRect(cx - w + 3, cy - 13, 2, 23); ctx.fillRect(cx + w - 5, cy - 13, 2, 23);
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(cx, cy - 4, 2.6 + .5 * Math.sin(t * 3), 0, 7); ctx.fill(); ctx.restore(); return;
  }
  if (o.type === 'glowcap') {
    if (dep) { ctx.fillStyle = '#3a4a50'; for (let k = 0; k < 3; k++) ctx.fillRect(cx - 8 + k * 7, cy + 6, 3, 4); return; }
    shadow(cx, cy + 10, 13); ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 8 + 3 * Math.sin(t * 2 + o.x);
    for (const [ox, oy, r] of [[-7, 2, 6], [5, -2, 8], [9, 7, 4], [-2, 8, 4]]) { ctx.fillStyle = '#d9e8ef'; ctx.fillRect(cx + ox - 1.5, cy + oy, 3, 8); ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r * .6, 0, Math.PI, 0); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'sporepod') {
    if (dep) { ctx.fillStyle = '#4a3a58'; blob(cx, cy + 6, 7, o.y, 6); ctx.fill(); return; }
    shadow(cx, cy + 11, 14); const b = Math.sin(t * 3 + o.x) * 1.5;
    for (const [ox, oy, r] of [[-7, 3, 7], [6, 1, 8], [0, -6, 6]]) { ctx.fillStyle = '#6a3d8c'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy + b, r, r * 1.2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#d6a8ff'; ctx.beginPath(); ctx.arc(cx + ox - 2, cy + oy - 3 + b, 2, 0, 7); ctx.fill(); }
    return;
  }
  if (o.type === 'silkweed') {
    if (dep) { ctx.fillStyle = '#5a5448'; ctx.fillRect(cx - 6, cy + 6, 12, 3); return; }
    shadow(cx, cy + 11, 11); ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) { const bx = cx - 9 + k * 3, sw = Math.sin(t * 2 + k + o.x) * 4; ctx.beginPath(); ctx.moveTo(bx, cy + 10); ctx.quadraticCurveTo(bx + sw * .5, cy - 2, bx + sw, cy - 12 - (k % 3) * 3); ctx.stroke(); }
    ctx.fillStyle = '#fff6'; ctx.beginPath(); ctx.arc(cx + Math.sin(t * 2) * 4, cy - 13, 2, 0, 7); ctx.fill(); return;
  }
  if (o.type === 'lumen') {
    if (dep) { ctx.fillStyle = '#2a4a40'; ctx.fillRect(cx - 3, cy - 4, 6, 14); return; }
    shadow(cx, cy + 12, 14); ctx.fillStyle = '#2a4a40'; ctx.fillRect(cx - 3, cy - 14, 6, 26);
    ctx.fillStyle = '#1e5a48'; blob(cx, cy - 20, 15, o.x * 5, 9); ctx.fill();
    ctx.save(); ctx.shadowColor = '#a8fff0'; ctx.shadowBlur = 8; ctx.strokeStyle = '#a8fff0'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) { const bx = cx - 12 + k * 5, sw = Math.sin(t * 1.5 + k + o.y) * 2; ctx.beginPath(); ctx.moveTo(bx, cy - 16); ctx.lineTo(bx + sw, cy - 2 - (k % 3) * 3); ctx.stroke(); }
    ctx.restore(); return;
  }
  if (o.type === 'glowfruit') {
    if (dep) { ctx.fillStyle = '#1e4a34'; blob(cx, cy + 4, 9, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 13); ctx.fillStyle = '#1e4a34'; blob(cx, cy, 14, o.x * 3, 9); ctx.fill(); ctx.fillStyle = '#2e7a52'; blob(cx - 2, cy - 4, 10, o.y * 5, 8); ctx.fill();
    ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 10; ctx.fillStyle = '#c8ffd8';
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(cx - 9 + hash(o.x, k) * 18, cy - 9 + hash(k, o.y) * 14, 3, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'starbloom') {
    if (dep) { ctx.fillStyle = '#3a3048'; ctx.fillRect(cx - 1, cy - 2, 2, 12); return; }
    shadow(cx, cy + 11, 9); ctx.strokeStyle = '#6a5a8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy - 8); ctx.stroke();
    ctx.save(); ctx.translate(cx, cy - 10); ctx.rotate(t * .3); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 12;
    for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.fillStyle = k % 2 ? '#ff9ad8' : '#ffe0f4'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(3, -9); ctx.lineTo(0, -12); ctx.lineTo(-3, -9); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 7); ctx.fill(); ctx.restore(); return;
  }
  if (o.type === 'emberroot') {
    if (dep) { ctx.fillStyle = '#3a2a24'; ctx.fillRect(cx - 6, cy + 6, 12, 3); return; }
    shadow(cx, cy + 11, 11); ctx.fillStyle = '#4a2a22'; blob(cx, cy + 8, 9, o.x, 7); ctx.fill();
    ctx.strokeStyle = '#ff8f3a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) { const bx = cx - 8 + k * 4, sw = Math.sin(t * 2 + k) * 2; ctx.beginPath(); ctx.moveTo(bx, cy + 8); ctx.quadraticCurveTo(bx + sw, cy - 2, bx + sw * 2, cy - 8 - (k % 2) * 4); ctx.stroke(); }
    return;
  }
  if (o.type === 'voidbloom') {
    if (dep) { ctx.fillStyle = '#2a1e3a'; blob(cx, cy + 6, 7, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 11); ctx.strokeStyle = '#3a2a5a'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(cx - 4 + k * 4, cy + 10); ctx.lineTo(cx - 6 + k * 6, cy - 4 - k % 2 * 4); ctx.stroke(); }
    ctx.save(); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 10 + 4 * Math.sin(t * 2 + o.x); ctx.fillStyle = '#b48aff';
    for (let k = 0; k < 3; k++) { const fx = cx - 6 + k * 6, fy = cy - 6 - k % 2 * 4; for (let pp = 0; pp < 5; pp++) { const a = pp / 5 * Math.PI * 2 + t * .5; ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 3, fy + Math.sin(a) * 2, 2.5, 1.5, a, 0, 7); ctx.fill(); } }
    ctx.restore(); return;
  }
  if (o.type === 'tanks') {
    // a rack of glowing tanks
    shadow(cx, cy + 12, 18); ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 18, cy - 26, 36, 4); ctx.fillRect(cx - 18, cy + 4, 36, 6); ctx.fillRect(cx - 18, cy - 26, 3, 36); ctx.fillRect(cx + 15, cy - 26, 3, 36);
    const cols = ['#ff6b4a', '#ffd25a', '#7dffb0', '#6ab8ff', '#c89aff'];
    cols.forEach((c, k) => { const x = cx - 13 + k * 6; ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 6 + 3 * Math.sin(t * 2 + k); ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, cy - 20, 4, 22, 2); ctx.fill(); ctx.restore(); });
    return;
  }
  if (o.type === 'void_tear') {
    ctx.save(); ctx.translate(cx, cy - 14); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 16; ctx.fillStyle = '#05030a';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(6 + Math.sin(t * 2) * 2, 0, 0, 16); ctx.quadraticCurveTo(-6 - Math.sin(t * 2) * 2, 0, 0, -16); ctx.fill();
    ctx.strokeStyle = '#b48aff'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); return;
  }
  if (o.type === 'light_altar') {
    shadow(cx, cy + 10, 12); ctx.fillStyle = '#4a4458'; ctx.fillRect(cx - 9, cy - 4, 18, 14); ctx.fillStyle = '#5a5470'; ctx.fillRect(cx - 11, cy - 7, 22, 4);
    ctx.fillStyle = '#2a2638'; ctx.fillRect(cx - 3, cy - 14, 6, 7); ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 6 + 4 * Math.sin(t); ctx.fillStyle = '#ffe08a55'; ctx.beginPath(); ctx.arc(cx, cy - 15, 3, 0, 7); ctx.fill(); ctx.restore(); return;
  }
  if (o.type === 'vael_forge') {
    shadow(cx, cy + 10, 15); ctx.fillStyle = '#2a2638'; ctx.fillRect(cx - 14, cy - 2, 28, 12); ctx.fillStyle = '#1a1622'; ctx.fillRect(cx - 9, cy - 10, 18, 8); ctx.fillRect(cx - 12, cy - 12, 24, 3);
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 4 + 3 * Math.sin(t * .7); ctx.fillStyle = '#ff7a3a44'; ctx.fillRect(cx - 10, cy + 2, 20, 4); ctx.restore(); return;
  }
  if (o.type === 'derelict') {
    // a round hatch set in a slab of hull plating, red light leaking round the rim
    shadow(cx, cy + 10, 18); ctx.fillStyle = '#3a3e48'; ctx.beginPath(); ctx.ellipse(cx, cy + 4, 18, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#545b69'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 13, 6.5, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 2); ctx.strokeStyle = '#ff6b4a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 13, 6.5, 0, 0, 7); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 9, cy + 2); ctx.lineTo(cx + 9, cy + 2); ctx.moveTo(cx, cy - 3); ctx.lineTo(cx, cy + 7); ctx.stroke();
    ctx.fillStyle = '#ffd25a'; for (const sx of [-15, 15]) ctx.fillRect(cx + sx - 1, cy + 3, 2, 2); return;
  }
  if (o.type === 'frostberry') {
    if (dep) { ctx.fillStyle = '#4a6070'; blob(cx, cy + 6, 8, o.y, 7); ctx.fill(); return; }
    shadow(cx, cy + 11, 13); ctx.fillStyle = '#3a6878'; blob(cx, cy + 1, 13, o.x * 3, 9); ctx.fill(); ctx.fillStyle = '#5a8a9a'; blob(cx - 2, cy - 3, 9, o.y * 5, 8); ctx.fill();
    ctx.save(); ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 6; ctx.fillStyle = '#dff6ff';
    for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(cx - 9 + hash(o.x, k) * 18, cy - 8 + hash(k, o.y) * 14, 2.2, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (o.type === 'pad') {
    ctx.fillStyle = '#26323a'; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 17, 8, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 14; ctx.strokeStyle = '#5fd4c4'; ctx.lineWidth = 2;
    const pr = .6 + .4 * Math.sin(t * 2.5); ctx.beginPath(); ctx.ellipse(cx, cy + 6, 14, 6.5, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = pr * .5; ctx.beginPath(); ctx.ellipse(cx, cy + 6 - pr * 14, 10 * pr, 4.5 * pr, 0, 0, 7); ctx.stroke(); ctx.restore();
    return;
  }
  if (o.type === 'refinery') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3a3640'; ctx.beginPath(); ctx.moveTo(cx - 15, cy + 12); ctx.lineTo(cx - 11, cy - 16); ctx.lineTo(cx + 11, cy - 16); ctx.lineTo(cx + 15, cy + 12); ctx.fill();
    ctx.fillStyle = '#26222c'; ctx.fillRect(cx - 4, cy - 26, 8, 12);
    const p = .5 + .5 * Math.sin(t * 2.5); ctx.save(); ctx.shadowColor = '#ff8f3a'; ctx.shadowBlur = 14 * p; ctx.fillStyle = `rgb(255,${140 + 60 * p | 0},60)`; ctx.beginPath(); ctx.ellipse(cx, cy - 2, 8, 6, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ffffff22'; ctx.beginPath(); ctx.arc(cx + Math.sin(t) * 2, cy - 30 - (t * 10 % 8), 3, 0, 7); ctx.fill(); return;
  }
  if (o.type === 'loom') {
    shadow(cx, cy + 12, 15); ctx.fillStyle = '#6b4f3a'; ctx.fillRect(cx - 14, cy - 16, 3, 28); ctx.fillRect(cx + 11, cy - 16, 3, 28); ctx.fillRect(cx - 14, cy - 16, 28, 3); ctx.fillRect(cx - 14, cy + 4, 28, 3);
    ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 1; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(cx - 10 + k * 3.4, cy - 13); ctx.lineTo(cx - 10 + k * 3.4, cy + 4); ctx.stroke(); }
    const sh = Math.sin(t * 3) * 8; ctx.fillStyle = '#ff6b4a'; ctx.fillRect(cx + sh - 3, cy - 6, 6, 3); return;
  }
  if (o.type === 'mesh') {
    // the mesh press: two rollers drawing glowing metal thread onto a frame
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 15, cy - 4, 30, 16); ctx.fillStyle = '#545b69'; ctx.fillRect(cx - 15, cy - 4, 30, 4);
    ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 14, cy - 22, 4, 20); ctx.fillRect(cx + 10, cy - 22, 4, 20); ctx.fillRect(cx - 14, cy - 23, 28, 3);
    const r = t * 4; for (const ry of [-17, -9]) { ctx.fillStyle = '#8a92a3'; ctx.fillRect(cx - 10, ry + cy - 2, 20, 4); ctx.fillStyle = '#5a6070'; for (let k = 0; k < 4; k++) ctx.fillRect(cx - 9 + ((k * 5 + r * 3) % 18), ry + cy - 2, 1.5, 4); }
    ctx.save(); ctx.shadowColor = '#ffb35a'; ctx.shadowBlur = 8; ctx.strokeStyle = '#ffcf8a'; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(cx - 8 + k * 4, cy - 15); ctx.lineTo(cx - 8 + k * 4, cy - 2); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#b08a6a'; ctx.fillRect(cx - 9, cy + 1, 18, 6); ctx.strokeStyle = '#0004'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(cx - 9 + k * 3, cy + 1); ctx.lineTo(cx - 6 + k * 3, cy + 7); ctx.stroke(); }
    return;
  }
  if (o.type === 'galley') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#4a4552'; ctx.fillRect(cx - 16, cy - 14, 32, 26); ctx.fillStyle = '#5e5868'; ctx.fillRect(cx - 16, cy - 14, 32, 6);
    ctx.save(); ctx.shadowColor = '#ff8f3a'; ctx.shadowBlur = 10; for (const ox of [-8, 8]) { const f = 3 + 2 * Math.sin(t * 9 + ox); ctx.fillStyle = '#ff8f3a'; ctx.beginPath(); ctx.ellipse(cx + ox, cy - 13, 5, f, 0, Math.PI, 0); ctx.fill(); } ctx.restore();
    ctx.fillStyle = '#2a2730'; ctx.fillRect(cx - 12, cy - 2, 24, 10); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx - 10, cy + 2, 3, 2); return;
  }
  if (o.type === 'locker') { shadow(cx, cy + 12, 14); ctx.fillStyle = '#34444e'; ctx.fillRect(cx - 13, cy - 20, 26, 32); ctx.fillStyle = '#4a5f6b'; ctx.fillRect(cx - 13, cy - 20, 26, 5); ctx.fillStyle = '#5fd4c4'; ctx.fillRect(cx - 9, cy - 10, 18, 2); ctx.fillRect(cx - 9, cy - 2, 18, 2); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + 6, cy + 4, 3, 3); return; }
  if (o.type === 'fab') {
    shadow(cx, cy + 12, 16); ctx.fillStyle = '#3c3a48'; ctx.fillRect(cx - 16, cy - 18, 32, 30); ctx.fillStyle = '#55526a'; ctx.fillRect(cx - 16, cy - 18, 32, 5);
    const p = .5 + .5 * Math.sin(t * 3); ctx.save(); ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 10 * p; ctx.fillStyle = `rgb(255,${120 + 60 * p | 0},70)`; ctx.fillRect(cx - 10, cy - 8, 20, 10); ctx.restore();
    ctx.fillStyle = '#2a2833'; ctx.fillRect(cx - 12, cy + 4, 24, 4); return;
  }
  if (o.type === 'med') { shadow(cx, cy + 12, 16); ctx.fillStyle = '#3a4852'; ctx.beginPath(); ctx.roundRect(cx - 16, cy - 12, 32, 24, 12); ctx.fill(); ctx.fillStyle = '#5fd4c466'; ctx.beginPath(); ctx.roundRect(cx - 12, cy - 8, 24, 14, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(cx - 1.5, cy - 6, 3, 10); ctx.fillRect(cx - 5, cy - 2.5, 10, 3); return; }
  if (o.type === 'shrine') return drawShrine(o, cx, cy, t);
  if (o.type === 'debris') return drawDebris(o, cx, cy, t);
  if (o.type === 'lair') return drawLair(o, cx, cy, t);
  if (o.type === 'exit') { ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 16; ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy - 6, 12, 18, 0, Math.PI, 0); ctx.stroke(); ctx.globalAlpha = .25 + .15 * Math.sin(t * 3); ctx.fillStyle = '#7dffb0'; ctx.fill(); ctx.restore(); return; }
  if (o.type === 'market') {
    // a holo-terminal with scrolling prices
    shadow(cx, cy + 12, 15); ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 4, cy - 6, 8, 18); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 10, cy + 8, 20, 4);
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 12; ctx.fillStyle = '#1a1a24'; ctx.fillRect(cx - 16, cy - 30, 32, 24); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 16, cy - 30, 32, 24); ctx.restore();
    ctx.fillStyle = '#ffd25a'; ctx.font = '700 6px monospace'; ctx.textAlign = 'left';
    for (let k = 0; k < 4; k++) { const y = cy - 24 + ((k * 6 + t * 6) % 22); ctx.globalAlpha = .9; ctx.fillStyle = k % 2 ? '#7dffb0' : '#ffd25a'; ctx.fillRect(cx - 13, y, 12 + (k * 7) % 9, 2); ctx.fillRect(cx + 4, y, 6, 2); }
    ctx.globalAlpha = 1; return;
  }
  if (o.type === 'hydro') {
    // a row of glowing planters under grow lamps
    shadow(cx, cy + 12, 17); ctx.fillStyle = '#3e4450'; ctx.fillRect(cx - 17, cy - 2, 34, 12); ctx.fillStyle = '#545b69'; ctx.fillRect(cx - 17, cy - 2, 34, 3);
    for (let k = 0; k < 3; k++) { const x = cx - 12 + k * 12, h = 6 + ((k * 5 + Math.floor(t)) % 3); ctx.fillStyle = '#2a1e14'; ctx.fillRect(x - 4, cy - 4, 8, 3);
      ctx.strokeStyle = '#5fd47a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, cy - 4); ctx.lineTo(x + Math.sin(t + k) * 1.5, cy - 4 - h); ctx.stroke();
      ctx.fillStyle = ['#5fd4c4', '#ff9ad8', '#ffd25a'][k]; ctx.beginPath(); ctx.arc(x + Math.sin(t + k) * 1.5, cy - 5 - h, 2.5, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#2a2e36'; ctx.fillRect(cx - 16, cy - 26, 2, 24); ctx.fillRect(cx + 14, cy - 26, 2, 24); ctx.fillRect(cx - 16, cy - 27, 32, 3);
    ctx.save(); ctx.shadowColor = '#c89aff'; ctx.shadowBlur = 10; ctx.fillStyle = '#e0c8ff'; ctx.fillRect(cx - 12, cy - 24, 24, 2); ctx.restore(); return;
  }
  if (o.type === 'board') {
    shadow(cx, cy + 12, 14); ctx.fillStyle = '#4a3a2a'; ctx.fillRect(cx - 12, cy - 4, 3, 16); ctx.fillRect(cx + 9, cy - 4, 3, 16);
    ctx.fillStyle = '#6b4f3a'; ctx.fillRect(cx - 15, cy - 24, 30, 22); ctx.fillStyle = '#e8dcb0'; ctx.fillRect(cx - 12, cy - 21, 10, 8); ctx.fillRect(cx + 1, cy - 20, 10, 7); ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx - 8, cy - 11, 12, 7);
    ctx.fillStyle = '#c8202a'; ctx.beginPath(); ctx.arc(cx - 7, cy - 21, 1.5, 0, 7); ctx.arc(cx + 6, cy - 20, 1.5, 0, 7); ctx.fill(); return;
  }
  if (VEYL.has(o.type)) return drawVeyl(cx, cy, d.npc!, t + o.x);
  if (o.type.startsWith('vexa')) {
    // Collector Vexa: a long violet coat and a glowing case of wares
    shadow(cx + 12, cy + 12, 8); ctx.fillStyle = '#3a2a4a'; ctx.fillRect(cx + 6, cy - 2, 14, 12); ctx.fillStyle = '#d8b04a'; ctx.fillRect(cx + 6, cy - 2, 14, 2); ctx.fillRect(cx + 12, cy + 2, 2, 3);
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 10 + 4 * Math.sin(t * 3); ctx.fillStyle = '#ffe08a'; ctx.fillRect(cx + 9, cy - 4, 8, 2); ctx.restore();
    drawHuman(cx, cy, '#6a3a8a', '#ffd25a', 1, 0, null); return;
  }
  if (d.npc) drawHuman(cx, cy, d.npc, '#6b4f3a', 1, 0, null);
}
export const VEYL = new Set(['ilun', 'sareth', 'oma', 'sol']);
/** The Veyl: tall, slender, faintly glowing, with three eyes and a light that drifts around them. */
export function drawVeyl(cx: number, cy: number, col: string, t: number) {
  const fl = Math.sin(t * 1.6) * 2; shadow(cx, cy + 12, 10);
  ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 14;
  const g = ctx.createLinearGradient(0, cy - 30 + fl, 0, cy + 12); g.addColorStop(0, col); g.addColorStop(1, '#1a1a2e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 9, cy + 12); ctx.quadraticCurveTo(cx - 6, cy - 10 + fl, cx - 3, cy - 22 + fl); ctx.lineTo(cx + 3, cy - 22 + fl); ctx.quadraticCurveTo(cx + 6, cy - 10 + fl, cx + 9, cy + 12); ctx.fill();
  ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.ellipse(cx, cy - 31 + fl, 6, 9, 0, 0, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = col; for (const [ex, ey] of [[-2.5, -32], [2.5, -32], [0, -36]]) { ctx.beginPath(); ctx.arc(cx + ex, cy + ey + fl, 1.3, 0, 7); ctx.fill(); }
  ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 4, cy - 14 + fl); ctx.quadraticCurveTo(cx - 14, cy - 6 + fl, cx - 11, cy + 2 + fl); ctx.moveTo(cx + 4, cy - 14 + fl); ctx.quadraticCurveTo(cx + 14, cy - 6 + fl, cx + 11, cy + 2 + fl); ctx.stroke();
  ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fillStyle = '#fff';
  for (let k = 0; k < 3; k++) { const a = t * 1.2 + k * 2.1; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 14, cy - 20 + Math.sin(a * 1.3) * 8, 1.6, 0, 7); ctx.fill(); }
  ctx.restore();
}
export function drawShrine(o: WorldObj, cx: number, cy: number, t: number) {
  const known = S.glyphs.has(o.glyph!); shadow(cx, cy + 12, 14);
  ctx.fillStyle = '#3a3448'; ctx.beginPath(); ctx.moveTo(cx - 13, cy + 10); ctx.lineTo(cx - 9, cy - 30); ctx.lineTo(cx + 9, cy - 30); ctx.lineTo(cx + 13, cy + 10); ctx.fill();
  ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.moveTo(cx - 9, cy - 30); ctx.lineTo(cx, cy - 36); ctx.lineTo(cx + 9, cy - 30); ctx.fill();
  ctx.fillStyle = '#2a2436'; ctx.fillRect(cx - 15, cy + 6, 30, 6);
  const glow = known ? .8 + .2 * Math.sin(t * 2) : .35 + .15 * Math.sin(t * 1.3 + o.x);
  ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = known ? 14 : 6; ctx.globalAlpha = glow;
  drawGlyph(ctx, o.glyph!, cx, cy - 12, 15, known ? '#c8f0ff' : '#6a8ab8', 1.8); ctx.restore();
}
export function drawDebris(o: WorldObj, cx: number, cy: number, t: number) {
  const open = S.debris.has(o.debris!); shadow(cx, cy + 10, 16);
  ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(-.35 + hash(o.x, o.y) * .3);
  ctx.fillStyle = '#5a5e6b'; ctx.beginPath(); ctx.roundRect(-15, -7, 30, 14, 6); ctx.fill();
  ctx.fillStyle = '#7d8292'; ctx.fillRect(-13, -7, 26, 3); ctx.fillStyle = '#c06a3e'; ctx.fillRect(-4, -7, 3, 14);
  if (open) { ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.ellipse(4, -3, 9, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7d8292'; ctx.save(); ctx.translate(6, -8); ctx.rotate(-.8); ctx.fillRect(-9, -2, 18, 3); ctx.restore(); }
  else if (Math.sin(t * 3 + o.x) > 0) { ctx.fillStyle = '#ffd25a'; ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillRect(9, -3, 3, 3); }
  ctx.restore();
}
export const LAIR: Partial<Record<EnemyKind, [string, string]>> = { queen: ['#3a2448', '#c89aff'], warden: ['#4a6070', '#9ee8ff'], hydra: ['#1e3a2e', '#7dffb0'], sovereign: ['#3a2a5a', '#ffe08a'] };
export function drawLair(o: WorldObj, cx: number, cy: number, t: number) {
  const [rock, glow] = LAIR[o.boss!] ?? ['#333', '#fff']; shadow(cx, cy + 12, 22);
  ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(cx - 22, cy + 12); ctx.quadraticCurveTo(cx - 24, cy - 26, cx, cy - 32); ctx.quadraticCurveTo(cx + 24, cy - 26, cx + 22, cy + 12); ctx.fill();
  ctx.save(); const p = .6 + .4 * Math.sin(t * 2); ctx.shadowColor = glow; ctx.shadowBlur = 18 * p;
  const g = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 4, 16); g.addColorStop(0, glow); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 12, cy + 12); ctx.quadraticCurveTo(cx - 13, cy - 16, cx, cy - 18); ctx.quadraticCurveTo(cx + 13, cy - 16, cx + 12, cy + 12); ctx.fill(); ctx.restore();
  if (o.boss === 'sovereign') for (let k = 0; k < 8; k++) { const a = Math.PI + k / 7 * Math.PI; drawGlyph(ctx, 18 + k, cx + Math.cos(a) * 19, cy - 8 + Math.sin(a) * 22, 6, S.glyphs.has(18 + k) ? '#ffe08a' : '#6a5a3a', 1); }
}
/** Agility obstacles span the gap to the next platform, so they are drawn at true size in screen space. */
export function drawObstacle(o: WorldObj, cx: number, cy: number, t: number) {
  const [ax, ay] = scr(o.from![0], o.from![1]), [bx, by] = scr(o.to![0], o.to![1]);
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  if (o.type === 'ag_log') {
    ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax, ay + 2); ctx.lineTo(bx, by + 2); ctx.stroke();
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#a88a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay - 2); ctx.lineTo(bx, by - 2); ctx.stroke();
  } else if (o.type === 'ag_rope') {
    for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.fillStyle = '#4a4458'; ctx.fillRect(px - 2, py - 40, 4, 40); }
    ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = 10; ctx.strokeStyle = '#8ad8ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax, ay - 38); ctx.quadraticCurveTo(mx, my - 22 + Math.sin(t * 2) * 2, bx, by - 38); ctx.stroke(); ctx.restore();
  } else if (o.type === 'ag_gap') {
    ctx.save(); ctx.shadowColor = '#8ad8ff'; ctx.shadowBlur = 8; ctx.strokeStyle = '#8ad8ff88'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -t * 12;
    ctx.beginPath(); ctx.moveTo(ax, ay - 4); ctx.quadraticCurveTo(mx, my - 40, bx, by - 4); ctx.stroke(); ctx.restore();
    for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.fillStyle = '#4a4458'; ctx.fillRect(px - 2, py - 16, 4, 16); ctx.fillStyle = '#8ad8ff'; ctx.beginPath(); ctx.arc(px, py - 18, 3, 0, 7); ctx.fill(); }
  } else if (o.type === 'ag_wall') {
    const top = cy - WALLH * 1.2;
    ctx.fillStyle = '#3e3a48'; ctx.beginPath(); ctx.moveTo(cx - TW / 2, cy); ctx.lineTo(cx, cy + TH / 2); ctx.lineTo(cx, top + TH / 2); ctx.lineTo(cx - TW / 2, top); ctx.fill();
    ctx.fillStyle = '#4a4658'; ctx.beginPath(); ctx.moveTo(cx, cy + TH / 2); ctx.lineTo(cx + TW / 2, cy); ctx.lineTo(cx + TW / 2, top); ctx.lineTo(cx, top + TH / 2); ctx.fill();
    ctx.fillStyle = '#5a5668'; diamond(cx, top, TW / 2, TH / 2); ctx.fill();
    ctx.fillStyle = '#ffd25a'; for (let k = 0; k < 8; k++) ctx.fillRect(cx - 26 + hash(o.x, k) * 52, top + 6 + hash(k, o.y) * (WALLH * 1.1), 4, 3);
  } else if (o.type === 'ag_pipe') {
    ctx.strokeStyle = '#2a2833'; ctx.lineWidth = 18; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(ax, ay - 6); ctx.lineTo(bx, by - 6); ctx.stroke();
    ctx.strokeStyle = '#5a5e6b'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(ax, ay - 6); ctx.lineTo(bx, by - 6); ctx.stroke();
    ctx.strokeStyle = '#8a8f9c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, ay - 11); ctx.lineTo(bx, by - 11); ctx.stroke();
    ctx.fillStyle = '#111'; for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.ellipse(px, py - 6, 4, 7, 0, 0, 7); ctx.fill(); }
  }
}
/** The spacegate: a stepped pedestal with a ring standing on it, or, before the story raises it, the ring half-buried in rubble. */
export function drawGate(o: WorldObj, cx: number, cy: number, t: number, now: number) {
  const sup = o.type === 'supergate', k = sup ? 1.9 : 1.45, raised = sup ? S.superUp : (S.ringUp || S.world.id !== 'kessra');
  const accent = sup ? '#ff9ad8' : '#6ab8ff', R = 46 * k;
  // the pedestal: three stone steps rising toward the ring
  for (let i = 0; i < 3; i++) {
    const w = (TW * 1.1 - i * 14) * k, h = (TH * 1.1 - i * 7) * k, y = cy - i * 8 * k + 6;
    ctx.fillStyle = i % 2 ? '#3a3648' : '#443f54'; ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx, y + h / 2); ctx.lineTo(cx + w / 2, y); ctx.lineTo(cx + w / 2, y + 8 * k); ctx.lineTo(cx, y + h / 2 + 8 * k); ctx.lineTo(cx - w / 2, y + 8 * k); ctx.fill();
    ctx.fillStyle = i % 2 ? '#4e4862' : '#565070'; diamond(cx, y, w / 2, h / 2); ctx.fill();
  }
  const top = cy - 22 * k;
  if (!raised) {
    // fallen: the ring lies tilted in the rubble, half sunk, with stones piled in front of the steps
    ctx.save(); ctx.translate(cx + 4, top - 2); ctx.rotate(-.18); ctx.scale(1, .5);
    ctx.strokeStyle = '#2e2e3a'; ctx.lineWidth = 15 * k; ctx.beginPath(); ctx.arc(0, 0, R * .85, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#5a5a70'; ctx.lineWidth = 11 * k; ctx.beginPath(); ctx.arc(0, 0, R * .85, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = .55; for (let g = 0; g < GLYPH_COUNT; g += 2) { const a = g / GLYPH_COUNT * Math.PI * 2; drawGlyph(ctx, g, Math.cos(a) * R * .85, Math.sin(a) * R * .85, 7 * k, '#9a9ab8', 1); }
    ctx.restore();
    for (let r = 0; r < 22; r++) { ctx.fillStyle = r % 3 ? '#5a5466' : r % 2 ? '#4a4458' : '#3e3a48'; blob(cx - 34 * k + hash(o.x, r) * 60 * k, cy + 6 + hash(r, o.y) * 22 - (r % 4) * 5, (5 + hash(r, r) * 7) * k * .8, r + o.x, 6); ctx.fill(); }
        return;
  }
  const dl = S.dials.get(o.id), el = dl ? now - dl.t0 : 1e9, step = 600;
  // ring rotation: during a dial, turn to bring each glyph of the address up to the top chevron in turn
  let rot = t * .05, locked = 0;
  if (dl && el < 7 * step + 300) {
    const k7 = Math.min(6, Math.floor(el / step)), f = Math.min(1, (el - k7 * step) / (step * .65));
    const ang = (g: number) => -Math.PI / 2 - g / GLYPH_COUNT * Math.PI * 2;
    const from = k7 === 0 ? ang(dl.glyphs[0]) + Math.PI : ang(dl.glyphs[k7 - 1]), to = ang(dl.glyphs[k7]);
    rot = from + (to - from) * (f * f * (3 - 2 * f)); locked = k7 + (f >= 1 ? 1 : 0);
  } else if (dl && el < 11 * step + 1500) { rot = -Math.PI / 2 - dl.glyphs[6] / GLYPH_COUNT * Math.PI * 2; locked = 7; }
  const open = !!dl && dl.ok && el >= 7 * step + 300 && el < 11 * step + 1500;
  const failed = !!dl && !dl.ok && el >= 7 * step && el < 7 * step + 1500;
  const ry = top - R + 4;
  // supports on the pedestal
  ctx.fillStyle = '#2e2a3a'; ctx.fillRect(cx - R * .55, top - 12, 8 * k, 16); ctx.fillRect(cx + R * .55 - 8 * k, top - 12, 8 * k, 16);
  ctx.save(); ctx.translate(cx, ry);
  if (open) {
    const kw = Math.min(1, (el - 7 * step - 300) / 500), g = ctx.createRadialGradient(0, 0, 2, 0, 0, R - 8);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.35, sup ? '#ffc8ec' : '#a8e0ff'); g.addColorStop(.8, sup ? '#ff9ad8cc' : '#3a8affcc'); g.addColorStop(1, sup ? '#ff9ad855' : '#2a6aff55');
    ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 30; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, (R - 7) * (kw < 1 ? .6 + kw * .5 : 1), 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 1.5; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, (R - 9) * ((t * .5 + i / 4) % 1), 0, 7); ctx.stroke(); }
  } else { ctx.fillStyle = '#0a0c14aa'; ctx.beginPath(); ctx.arc(0, 0, R - 7, 0, 7); ctx.fill(); }
  // the ring, with the glyph band turning inside it
  ctx.strokeStyle = '#4e4e62'; ctx.lineWidth = 12 * k; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#2e2e3e'; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, 7); ctx.stroke();
  for (let g = 0; g < GLYPH_COUNT; g++) {
    const a = rot + g / GLYPH_COUNT * Math.PI * 2, lit = !!dl && dl.glyphs.slice(0, locked).includes(g);
    drawGlyph(ctx, g, Math.cos(a) * (R - 1), Math.sin(a) * (R - 1), 6 * k, lit ? '#ffffff' : '#7a7a96', .9);
  }
  ctx.strokeStyle = '#8a8aa8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R + 6 * k, 0, 7); ctx.stroke();
  // seven chevrons around the rim; the top one is the master chevron
  for (let c = 0; c < 7; c++) {
    const a = -Math.PI / 2 + c / 7 * Math.PI * 2, on = c < locked;
    ctx.save(); ctx.rotate(a); ctx.translate(R + 6 * k, 0);
    ctx.fillStyle = failed ? (Math.floor(el / 150) % 2 ? '#ff4a4a' : '#5a2020') : on ? accent : '#3a3a4e';
    if (on && !failed) { ctx.shadowColor = accent; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.moveTo(4 * k, 0); ctx.lineTo(-5 * k, -5 * k); ctx.lineTo(-5 * k, 5 * k); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
/** Where the ring sits in each gate's picture (384 px tall): its centre, and the radii of the band the chevrons light up on. */
const GATE_ART = { stargate: { h: 150, cx: 186, cy: 183, rx: 113, ry: 132, c: '#5fe0e8' }, supergate: { h: 184, cx: 313, cy: 197, rx: 97, ry: 103, c: '#ffd25a' } } as const;
/**
 * A raised spacegate. Dark and empty until someone dials it; then the seven glyphs light up round the ring one at a time,
 * and the wormhole opens. A wrong address flashes red and goes dark again. Returns false until the pictures have loaded.
 */
export function drawGateArt(o: WorldObj, cx: number, cy: number, t: number, now: number) {
  const G = GATE_ART[o.type as 'stargate' | 'supergate'], id = 'obj_' + o.type, img = sprite(id + '_idle'); if (!img) return false;
  const dl = S.dials.get(o.id), el = dl ? now - dl.t0 : 1e9, step = 600, openAt = 7 * step + 300, end = 11 * step + 1500;
  const locked = dl && el < end ? Math.min(7, Math.floor(el / step + .35)) : 0, open = !!dl?.ok && el >= openAt && el < end, failed = !!dl && !dl.ok && el >= 7 * step;
  if (dl) sprite(id); // have the open gate ready before the last glyph locks
  drawSprite(ctx, id + '_idle', cx, cy, { h: G.h });
  const k = G.h / 384, x0 = cx - img.naturalWidth * k / 2, y0 = cy + 14 - G.h, rx = x0 + G.cx * k, ry = y0 + G.cy * k;
  if (open) {
    const f = Math.min(1, (el - openAt) / 450) * Math.min(1, (end - el) / 500);
    drawSprite(ctx, id, cx, cy, { h: G.h, alpha: f });
    if (el - openAt < 700) { const b = (el - openAt) / 700; ctx.save(); ctx.globalAlpha = (1 - b) * .8; ctx.strokeStyle = '#e8d8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(rx, ry, G.rx * k * (.5 + b), G.ry * k * (.5 + b), 0, 0, 7); ctx.stroke(); ctx.restore(); }
  } else if (locked && !(failed && el > 7 * step + 1500)) {
    for (let c = 0; c < locked; c++) {
      const a = -Math.PI / 2 + c / 7 * Math.PI * 2, x = rx + Math.cos(a) * G.rx * k, y = ry + Math.sin(a) * G.ry * k, col = failed ? (Math.floor(el / 150) % 2 ? '#ff4a4a' : '#5a2020') : G.c;
      const fresh = Math.max(0, 1 - (el - (c + .65) * step) / 400);
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 10 + fresh * 14; ctx.fillStyle = '#0a0812'; ctx.beginPath(); ctx.arc(x, y, 7 + fresh * 2, 0, 7); ctx.fill(); drawGlyph(ctx, dl!.glyphs[c], x, y, 10 + fresh * 4, col, 1.4); ctx.restore();
    }
  }
  void t; return true;
}
/** An Engineer's turret. */
export function drawTurret(cx: number, cy: number, t: number) {
  shadow(cx, cy + 8, 10); ctx.fillStyle = '#3a3e48'; for (const a of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx + a * 9, cy + 8); ctx.lineTo(cx + a * 9 + 2, cy + 8); ctx.fill(); }
  ctx.fillStyle = '#545b69'; ctx.beginPath(); ctx.arc(cx, cy - 8, 7, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(cx, cy - 8); ctx.rotate(Math.sin(t * 1.5) * .8); ctx.fillStyle = '#6a6e7a'; ctx.fillRect(0, -2, 12, 4); ctx.restore();
  ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.arc(cx, cy - 8, 2.5, 0, 7); ctx.fill(); ctx.restore();
}
/** Your private random events: a space bunny, a meteor, a rift. */
export function drawEvent(ev: NonNullable<Scene['ev']>, cx: number, cy: number, t: number) {
  if (ev.kind === 'bunny') {
    const hop = Math.abs(Math.sin(t * 5)) * 6; shadow(cx, cy + 12, 9);
    ctx.fillStyle = '#f4f0ff'; ctx.beginPath(); ctx.ellipse(cx, cy + 2 - hop, 10, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 7, cy - 6 - hop, 6, 0, 7); ctx.fill();
    for (const ex of [4, 9]) { ctx.beginPath(); ctx.ellipse(cx + ex, cy - 17 - hop, 2.2, 7, ex === 4 ? -.2 : .2, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffb8d8'; for (const ex of [4, 9]) { ctx.beginPath(); ctx.ellipse(cx + ex, cy - 17 - hop, 1, 5, ex === 4 ? -.2 : .2, 0, 7); ctx.fill(); }
    ctx.save(); ctx.strokeStyle = '#8ad8ffaa'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx + 7, cy - 7 - hop, 9, 0, 7); ctx.stroke(); ctx.restore(); // its little space helmet
    ctx.fillStyle = '#1a1420'; ctx.fillRect(cx + 9, cy - 8 - hop, 1.6, 1.6); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 10, cy - hop, 3, 0, 7); ctx.fill();
  } else if (ev.kind === 'meteor') {
    shadow(cx, cy + 10, 22); ctx.fillStyle = '#2a1e1a'; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 24, 10, 0, 0, 7); ctx.fill();
    ctx.save(); const p = .6 + .4 * Math.sin(t * 3); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 18 * p;
    ctx.fillStyle = '#4a3a36'; blob(cx, cy - 6, 15 + ev.n, 77, 8); ctx.fill();
    ctx.fillStyle = `rgba(255,${120 + 80 * p | 0},60,.9)`; for (let k = 0; k < 6; k++) ctx.fillRect(cx - 10 + hash(k, 3) * 20, cy - 16 + hash(3, k) * 18, 3, 3);
    ctx.restore();
    ctx.fillStyle = '#ffffff22'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx + Math.sin(t + k) * 4, cy - 24 - ((t * 12 + k * 9) % 20), 3, 0, 7); ctx.fill(); }
  } else {
    ctx.save(); ctx.translate(cx, cy - 16); ctx.rotate(t * .8); ctx.shadowColor = '#c89aff'; ctx.shadowBlur = 20;
    for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI * 2 / 3); ctx.strokeStyle = k % 2 ? '#c89aff' : '#8ad8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 1.3); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 4 + Math.sin(t * 4) * 1.5, 0, 7); ctx.fill(); ctx.restore();
  }
}
