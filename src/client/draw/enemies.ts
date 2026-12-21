// Drawing every kind of enemy, from scuttlers to the Empress.
import { drawGlyph } from '../glyph.ts';
import { type REnemy, scr, screenFace, S, shadow, ctx, blob, big } from '../render.ts';

export function drawEnemy(e: REnemy, t: number, now: number) {
  const [cx, cy] = scr(e.px, e.py), sw = Math.max(0, 1 - (now - e.swingAt) / 300), f = screenFace('e' + e.id, cx + S.camX, cy + S.camY, e.face || 1)[0];
  if (e.kind === 'drone' || e.kind === 'goldbot') {
    const gold = e.kind === 'goldbot', b = Math.sin(t * 3 + e.hx) * 3; shadow(cx, cy + 12, 10);
    if (gold) { ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 16; }
    ctx.fillStyle = gold ? '#c8941a' : '#8f95a3'; ctx.beginPath(); ctx.ellipse(cx, cy - 6 + b, 13, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = gold ? '#ffe08a' : '#bfc4cf'; ctx.beginPath(); ctx.ellipse(cx, cy - 9 + b, 9, 4, 0, 0, 7); ctx.fill();
    if (gold) ctx.restore();
    ctx.save(); ctx.fillStyle = '#ff4a4a'; ctx.shadowColor = '#f44'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(cx + f * 5, cy - 5 + b, 2.5 + sw * 2, 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#bfc4cf'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 13, cy - 6 + b); ctx.lineTo(cx - 18, cy - 12 + b); ctx.moveTo(cx + 13, cy - 6 + b); ctx.lineTo(cx + 18, cy - 12 + b); ctx.stroke();
  } else if (e.kind === 'crawler') {
    shadow(cx, cy + 10, 15); ctx.strokeStyle = '#3b2350'; ctx.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) { const lx = -9 + k * 6, w = Math.sin(t * 10 + k) * 3; ctx.beginPath(); ctx.moveTo(cx + lx, cy); ctx.lineTo(cx + lx - 5, cy + 9 + w); ctx.moveTo(cx + lx, cy); ctx.lineTo(cx + lx + 4, cy - 9 - w); ctx.stroke(); }
    ctx.fillStyle = '#6b3d8c'; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8f5bb5'; ctx.beginPath(); ctx.ellipse(cx - 2, cy - 3, 9, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d6ff5a'; ctx.fillRect(cx + f * 10 - 1, cy - 3, 3, 3); ctx.fillRect(cx + f * 7 - 1, cy - 5, 2, 2);
  } else if (e.kind === 'stalker') {
    const sway = Math.sin(t * 4 + e.hx) * 2; shadow(cx, cy + 12, 11);
    ctx.strokeStyle = '#5a3a70'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 5, cy + 12); ctx.lineTo(cx - 3 + sway, cy - 4); ctx.moveTo(cx + 5, cy + 12); ctx.lineTo(cx + 3 + sway, cy - 4); ctx.stroke();
    ctx.fillStyle = '#7d4fa0'; ctx.beginPath(); ctx.ellipse(cx + sway, cy - 10, 8, 11, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 10; ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(cx + sway, cy - 22, 12, 6, 0, Math.PI, 0); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#7d4fa0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 6 + sway, cy - 10); ctx.lineTo(cx + f * (14 + sw * 6) + sway, cy - 4 + sw * 4); ctx.stroke();
    ctx.fillStyle = '#ff6b8a'; ctx.fillRect(cx + f * 3 + sway - 1, cy - 13, 3, 3);
  } else if (e.kind === 'rat') {
    const sc = Math.sin(t * 14 + e.hx) * 1.5; shadow(cx, cy + 10, 10);
    ctx.strokeStyle = '#8a6a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - f * 8, cy + 4); ctx.quadraticCurveTo(cx - f * 16, cy + 2, cx - f * 18, cy - 4 + sc); ctx.stroke();
    ctx.fillStyle = '#6a5a5a'; ctx.beginPath(); ctx.ellipse(cx, cy + 3, 10, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a6a6a'; ctx.beginPath(); ctx.ellipse(cx + f * 8, cy + 1, 5, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8a0a0'; ctx.beginPath(); ctx.arc(cx + f * 6, cy - 3, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(cx + f * 10 - 1, cy - 1, 2, 2);
  } else if (e.kind === 'hound') {
    const run = Math.sin(t * 10 + e.hx) * 3; shadow(cx, cy + 12, 16);
    ctx.fillStyle = '#3a1e1a'; for (const lx of [-9, -4, 4, 9]) ctx.fillRect(cx + lx - 1.5, cy + 2, 3, 10 + (lx < 0 ? run : -run) * .4);
    ctx.fillStyle = '#5a2a1e'; ctx.beginPath(); ctx.ellipse(cx, cy - 2, 14, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 10; ctx.strokeStyle = '#ff7a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 10, cy - 6); ctx.lineTo(cx - 3, cy - 3); ctx.lineTo(cx + 4, cy - 7); ctx.lineTo(cx + 9, cy - 4); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#5a2a1e'; ctx.beginPath(); ctx.ellipse(cx + f * 15, cy - 6 - sw * 2, 7, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + f * 18 - 1, cy - 8 - sw * 2, 2, 2);
    if (sw > .2) { ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffb35a'; ctx.beginPath(); ctx.arc(cx + f * 24, cy - 6, 4 * sw, 0, 7); ctx.fill(); ctx.restore(); }
  } else if (e.kind === 'wraith') {
    const fl = Math.sin(t * 2 + e.hx) * 4;
    ctx.save(); ctx.globalAlpha = .85; ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 16;
    const g = ctx.createLinearGradient(0, cy - 36 + fl, 0, cy + 10); g.addColorStop(0, '#e8fbff'); g.addColorStop(1, '#9ee8ff00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 12, cy + 10); ctx.quadraticCurveTo(cx - 16, cy - 20 + fl, cx, cy - 36 + fl); ctx.quadraticCurveTo(cx + 16, cy - 20 + fl, cx + 12, cy + 10); ctx.fill();
    ctx.restore(); ctx.fillStyle = '#1a3a4a'; ctx.fillRect(cx + f * 2 - 5, cy - 26 + fl, 3, 4); ctx.fillRect(cx + f * 2 + 2, cy - 26 + fl, 3, 4);
    ctx.strokeStyle = '#dff6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 8, cy - 14 + fl); ctx.lineTo(cx + f * (16 + sw * 8), cy - 6 + fl); ctx.stroke();
  } else if (e.kind === 'stinger') {
    const hov = Math.sin(t * 6 + e.hx) * 3, wing = Math.sin(t * 40) * 6; shadow(cx, cy + 12, 10);
    ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = '#d8fff0'; ctx.beginPath(); ctx.ellipse(cx - 6, cy - 18 + hov, 8, 4 + wing * .3, -.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + 6, cy - 18 + hov, 8, 4 - wing * .3, .5, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#2e7a52'; ctx.beginPath(); ctx.ellipse(cx, cy - 12 + hov, 7, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.ellipse(cx - f * 8, cy - 9 + hov, 7, 4, f * .4, 0, 7); ctx.fill(); ctx.fillStyle = '#1a2a1a'; ctx.fillRect(cx - f * 9 - 1, cy - 12 + hov, 2, 6);
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(cx + f * 5, cy - 14 + hov, 2, 2);
    ctx.strokeStyle = '#1a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - f * 14, cy - 8 + hov); ctx.lineTo(cx - f * (18 + sw * 6), cy - 4 + hov); ctx.stroke();
  } else if (e.kind === 'brute') {
    const b = sw * 4; shadow(cx, cy + 14, 18);
    ctx.fillStyle = '#2e4a2a'; ctx.fillRect(cx - 12, cy, 8, 13); ctx.fillRect(cx + 4, cy, 8, 13);
    ctx.fillStyle = '#4a6a3a'; ctx.beginPath(); ctx.ellipse(cx, cy - 10, 17, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a8a4a'; blob(cx - 2, cy - 18, 10, e.hx, 8); ctx.fill();
    ctx.fillStyle = '#4a6a3a'; ctx.beginPath(); ctx.ellipse(cx + f * 18, cy - 6 + b, 6, 10, f * .3, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(cx + f * 6 - 1, cy - 16, 3, 3); ctx.fillRect(cx + f * 1 - 1, cy - 16, 3, 3);
  } else if (e.kind === 'shade') {
    const fl = Math.sin(t * 1.6 + e.hx) * 3;
    ctx.save(); ctx.globalAlpha = .9; const g = ctx.createRadialGradient(cx, cy - 16 + fl, 2, cx, cy - 16 + fl, 22); g.addColorStop(0, '#0a0a14'); g.addColorStop(1, '#0a0a1400'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy - 16 + fl, 22, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 10; ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.ellipse(cx + f * 2 - 5, cy - 18 + fl, 2.5, 1.5, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + f * 2 + 5, cy - 18 + fl, 2.5, 1.5, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#0a0a14'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + f * 10, cy - 10 + fl); ctx.quadraticCurveTo(cx + f * 18, cy - 4, cx + f * (20 + sw * 8), cy + 2); ctx.stroke();
  } else if (e.kind === 'hydra') {
    shadow(cx, cy + 16, 36, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.5, 1.5); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#1e5a3a'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 22, 11, 0, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) {
      const a = -1.1 + k * .55, sway = Math.sin(t * 2 + k * 1.3) * 3 + (k === 2 ? sw * 6 : 0), hx = cx + Math.sin(a) * 16 + sway, hy = cy - 22 - Math.cos(a) * 6;
      ctx.strokeStyle = '#2e7a52'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * 8, cy - 2); ctx.quadraticCurveTo(cx + Math.sin(a) * 14, cy - 10, hx, hy); ctx.stroke();
      ctx.fillStyle = '#2e7a52'; ctx.beginPath(); ctx.ellipse(hx, hy, 6, 4, a * .4, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd25a'; ctx.fillRect(hx + f * 2 - 1, hy - 2, 2, 2);
    }
    ctx.restore();
  } else if (e.kind === 'seraph') {
    const fl = Math.sin(t * 2 + e.hx) * 3, beat = Math.sin(t * 5) * 4;
    ctx.save(); ctx.globalAlpha = .7; ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 12; ctx.fillStyle = '#e8dcff';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * 4, cy - 18 + fl); ctx.lineTo(cx + s * (22 + beat), cy - 30 + fl); ctx.lineTo(cx + s * 14, cy - 10 + fl); ctx.fill(); }
    ctx.restore(); shadow(cx, cy + 12, 10);
    ctx.fillStyle = '#c8b8f0'; ctx.beginPath(); ctx.moveTo(cx, cy - 30 + fl); ctx.lineTo(cx + 7, cy - 14 + fl); ctx.lineTo(cx, cy + 4 + fl); ctx.lineTo(cx - 7, cy - 14 + fl); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(cx, cy - 28 + fl); ctx.lineTo(cx + 3, cy - 16 + fl); ctx.lineTo(cx - 2, cy - 16 + fl); ctx.fill();
    ctx.strokeStyle = '#ff9ad8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + f * 6, cy - 14 + fl); ctx.lineTo(cx + f * (16 + sw * 6), cy - 4 + fl); ctx.stroke();
  } else if (e.kind === 'devourer') {
    const pulse = 1 + Math.sin(t * 3 + e.hx) * .08 + sw * .25; shadow(cx, cy + 12, 16);
    ctx.save(); ctx.translate(cx, cy - 12);
    ctx.fillStyle = '#2a1e3a'; ctx.beginPath(); ctx.arc(0, 0, 16 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(f * 2, 0, 10 * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ff9ad8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(f * 2, 0, 10 * pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff'; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + t; ctx.beginPath(); ctx.moveTo(f * 2 + Math.cos(a) * 10 * pulse, Math.sin(a) * 10 * pulse); ctx.lineTo(f * 2 + Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(f * 2 + Math.cos(a + .2) * 10 * pulse, Math.sin(a + .2) * 10 * pulse); ctx.fill(); }
    ctx.restore();
  } else if (e.kind === 'guardian' || e.kind === 'colossus') {
    // Builder constructs: a stone body with a glyph-lit core and orbiting ring plates
    const K = e.kind === 'colossus' ? 2.2 : 1.7, col = e.kind === 'colossus' ? '#ff9ad8' : '#6ab8ff';
    shadow(cx, cy + 16, 22 * K / 1.7, 8 * K / 1.7);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K, K); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#3a3648'; ctx.fillRect(cx - 10, cy - 2, 7, 13); ctx.fillRect(cx + 3, cy - 2, 7, 13);
    ctx.fillStyle = '#4e4862'; ctx.beginPath(); ctx.moveTo(cx - 13, cy); ctx.lineTo(cx - 10, cy - 24); ctx.lineTo(cx + 10, cy - 24); ctx.lineTo(cx + 13, cy); ctx.fill();
    ctx.fillStyle = '#5a5470'; ctx.fillRect(cx - 7, cy - 33, 14, 10);
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fillStyle = col; ctx.fillRect(cx - 5 + f * 1.5, cy - 30, 10, 2.5);
    drawGlyph(ctx, (Math.floor(t * 1.5) + e.hx) % 26, cx, cy - 13, 10, '#ffffff', 1.4); ctx.restore();
    for (let k = 0; k < 3; k++) { const a = t * (1.2 + sw) + k * 2.1; ctx.fillStyle = '#6a6488'; ctx.save(); ctx.translate(cx + Math.cos(a) * 18, cy - 14 + Math.sin(a) * 6); ctx.rotate(a); ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    ctx.strokeStyle = '#4e4862'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + f * 12, cy - 20); ctx.lineTo(cx + f * (20 + sw * 6), cy - 8 - sw * 6); ctx.stroke();
    ctx.restore();
  } else if (e.kind === 'voidling' || e.kind === 'nightstalker') {
    // shadow creatures: a dark blob with many eyes (voidlings), or a tall thin hunter (nightstalkers)
    const tall = e.kind === 'nightstalker', b = Math.sin(t * 4 + e.hx) * 2; shadow(cx, cy + 12, tall ? 12 : 14);
    ctx.save(); ctx.globalAlpha = tall ? .9 : 1; ctx.fillStyle = tall ? '#1a1228' : '#24183a';
    if (tall) { ctx.beginPath(); ctx.moveTo(cx - 6, cy + 10); ctx.lineTo(cx - 3, cy - 30 + b); ctx.lineTo(cx + 3, cy - 30 + b); ctx.lineTo(cx + 6, cy + 10); ctx.fill(); ctx.strokeStyle = '#1a1228'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx + f * 3, cy - 20); ctx.lineTo(cx + f * (12 + sw * 8), cy - 8 - sw * 6); ctx.stroke(); }
    else { ctx.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r = 12 + Math.sin(t * 5 + k * 2) * 2.5; ctx.lineTo(cx + Math.cos(a) * r, cy - 6 + Math.sin(a) * r * .8 + b); } ctx.fill(); }
    ctx.shadowColor = tall ? '#ff4a6a' : '#b48aff'; ctx.shadowBlur = 8; ctx.fillStyle = tall ? '#ff6a8a' : '#d8c0ff';
    for (const [ex, ey] of tall ? [[-1.5, -24], [1.5, -24]] : [[-5, -9], [0, -11], [5, -9], [-3, -4], [3, -4]]) { ctx.beginPath(); ctx.arc(cx + ex + f * 1.5, cy + ey + b, 1.6, 0, 7); ctx.fill(); }
    ctx.restore();
  } else if (e.kind === 'eclipse_knight' || e.kind === 'abyss_titan') {
    const big = e.kind === 'abyss_titan', K = big ? 1.9 : 1.15; shadow(cx, cy + 14, 14 * K, 6 * K);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    ctx.fillStyle = big ? '#2a2238' : '#1e1a2a'; ctx.fillRect(-7, -2, 5, 12); ctx.fillRect(2, -2, 5, 12);
    ctx.fillStyle = big ? '#3a2e50' : '#2e2840'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-8, -22); ctx.lineTo(8, -22); ctx.lineTo(10, 0); ctx.fill();
    ctx.fillStyle = big ? '#4a3a68' : '#3a3450'; ctx.fillRect(-6, -31, 12, 10);
    ctx.save(); ctx.shadowColor = big ? '#6a4aa8' : '#ffd25a'; ctx.shadowBlur = 10; ctx.fillStyle = big ? '#b8a0ff' : '#ffe08a'; ctx.fillRect(-1 , -28, 6, 2);
    if (!big) { ctx.beginPath(); ctx.arc(0, -34, 5, Math.PI, 0); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
    if (big) { ctx.fillStyle = '#4a3a68'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 11, -18, 5, 0, 7); ctx.fill(); } }
    else { ctx.save(); ctx.translate(9, -14); ctx.rotate(-.6 + sw * 1.4); ctx.fillStyle = '#c8c0e0'; ctx.fillRect(-1.5, -20, 3, 22); ctx.fillStyle = '#ffd25a'; ctx.fillRect(-4, 0, 8, 2.5); ctx.restore(); }
    ctx.restore();
  } else if (e.kind === 'empress') {
    shadow(cx, cy + 16, 36, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 1.9);
    ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 20; ctx.fillStyle = '#0a0612'; ctx.beginPath(); ctx.arc(0, -40, 14, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -40, 14, 0, 7); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#1a1028'; ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-7, -18); ctx.lineTo(7, -18); ctx.lineTo(14, 10); ctx.fill();
    ctx.fillStyle = '#2a1a40'; ctx.fillRect(-6, -18, 12, 12);
    ctx.fillStyle = '#d8c8f0'; ctx.beginPath(); ctx.arc(0, -24, 6, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-6 + k * 3, -29); ctx.lineTo(-4.5 + k * 3, -35); ctx.lineTo(-3 + k * 3, -29); ctx.fill(); } ctx.restore();
    ctx.fillStyle = '#ff4a6a'; ctx.fillRect(-3 + f * 1.5, -25, 6, 1.5);
    ctx.save(); ctx.translate(f * 12, -12); ctx.rotate(f * (-.5 + sw * 1.2)); ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 12; ctx.fillStyle = '#b48aff'; ctx.fillRect(-1.5, -24, 3, 26); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'overseer' || e.kind === 'overseer_mk2' || e.kind === 'overseer_omega') {
    // the derelict's security AI: a floating eye in a ring of armour plates
    const K = e.kind === 'overseer' ? 1.6 : e.kind === 'overseer_mk2' ? 1.9 : 2.2, col = e.kind === 'overseer' ? '#ff6b4a' : e.kind === 'overseer_mk2' ? '#ffd25a' : '#ff4aff';
    const b = Math.sin(t * 2) * 3; shadow(cx, cy + 16, 18 * K, 6 * K);
    ctx.save(); ctx.translate(cx, cy - 24 * K + b); ctx.scale(K, K);
    for (let k = 0; k < 6; k++) { const a = t * .8 + k / 6 * Math.PI * 2; ctx.save(); ctx.rotate(a); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(13, -4, 6, 8); ctx.fillStyle = '#6a6e7a'; ctx.fillRect(13, -4, 6, 2); ctx.restore(); }
    ctx.fillStyle = '#2a2e36'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 16 + sw * 10; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(f * 2, 0, 5 + sw * 2, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f * 2.5, -1, 1.8, 0, 7); ctx.fill(); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'behemoth') {
    // a huge armoured beast of rock and molten seams
    const K = 2.4; shadow(cx, cy + 18, 46, 16);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    ctx.fillStyle = '#3a2a24'; for (const lx of [-11, -4, 5, 11]) ctx.fillRect(lx - 2.5, 0 + Math.sin(t * 4 + lx) * 1, 5, 10);
    ctx.fillStyle = '#5a4034'; ctx.beginPath(); ctx.ellipse(0, -6, 17, 11, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff7a3a'; ctx.shadowBlur = 10; ctx.strokeStyle = '#ff9a4a'; ctx.lineWidth = 1.2; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 6, -14); ctx.lineTo(-10 + k * 6 + Math.sin(k) * 2, -1); ctx.stroke(); } ctx.restore();
    ctx.fillStyle = '#6a4a3c'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 6, -15); ctx.lineTo(-9 + k * 6, -22 - (k % 2) * 3); ctx.lineTo(-6 + k * 6, -15); ctx.fill(); }
    ctx.fillStyle = '#4a342a'; ctx.beginPath(); ctx.ellipse(16 + sw * 3, -6, 7, 6, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff5a2a'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd25a'; ctx.fillRect(18 + sw * 3, -8, 2.5, 2); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'leviathan') {
    // a void serpent rising in coils
    const K = 2.2; shadow(cx, cy + 16, 44, 15);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    for (let k = 8; k >= 0; k--) { const a = t * 2 + k * .7, x = -14 + k * 3.2 + Math.sin(a) * 3, y = -2 - k * 2.4 + Math.cos(a) * 1.5, r = 5.5 - k * .25;
      ctx.fillStyle = k % 2 ? '#1e2a5a' : '#2a3a7a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    const hx = 14 + Math.sin(t * 2) * 2 + sw * 4, hy = -24;
    ctx.fillStyle = '#2a3a7a'; ctx.beginPath(); ctx.ellipse(hx, hy, 8, 5, -.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8f0ff'; for (const d of [-3, 0, 3]) { ctx.beginPath(); ctx.moveTo(hx + 4 + d, hy + 3); ctx.lineTo(hx + 5 + d, hy + 7); ctx.lineTo(hx + 6 + d, hy + 3); ctx.fill(); }
    ctx.save(); ctx.shadowColor = '#6ab8ff'; ctx.shadowBlur = 12; ctx.fillStyle = '#8ad8ff'; ctx.beginPath(); ctx.arc(hx + 3, hy - 2, 1.8, 0, 7); ctx.fill();
    for (let k = 0; k < 6; k++) { const a = t + k; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(Math.cos(a) * 20, -14 + Math.sin(a * 1.3) * 10, 1.2, 0, 7); ctx.fill(); } ctx.restore();
    ctx.restore();
  } else if (e.kind === 'starwyrm') {
    // a winged dragon of starfire
    const K = 2.5; shadow(cx, cy + 18, 50, 16);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(K * (f < 0 ? -1 : 1), K);
    const flap = Math.sin(t * 3) * 6;
    ctx.save(); ctx.shadowColor = '#ff9ad8'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#5a2a6a'; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-2, -14); ctx.lineTo(-14 * s2 - 4, -30 - flap); ctx.lineTo(-20 * s2, -16 - flap / 2); ctx.lineTo(-8 * s2, -10); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#3a1a4a'; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-26, 2, -30, -6 + Math.sin(t * 3) * 3); ctx.lineTo(-16, -8); ctx.fill();
    ctx.fillStyle = '#4a2a5a'; ctx.beginPath(); ctx.ellipse(-4, -8, 14, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a1a4a'; ctx.fillRect(-12, -2, 4, 10); ctx.fillRect(2, -2, 4, 10);
    ctx.strokeStyle = '#4a2a5a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(6, -12); ctx.quadraticCurveTo(12, -22, 16 + sw * 3, -24); ctx.stroke();
    ctx.fillStyle = '#5a2a6a'; ctx.beginPath(); ctx.ellipse(18 + sw * 3, -25, 6, 4, .2, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(20 + sw * 3, -26, 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(-14 + k * 4, -10 + Math.sin(k * 2 + t * 4) * 2, .9, 0, 7); ctx.fill(); }
    if (sw > 0) { ctx.globalAlpha = sw; ctx.fillStyle = '#ffb35a'; ctx.beginPath(); ctx.moveTo(23, -26); ctx.lineTo(40, -32); ctx.lineTo(40, -18); ctx.fill(); }
    ctx.restore(); ctx.restore();
  } else if (e.kind === 'sovereign') {
    shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.8, 1.8); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#3a2a5a'; ctx.beginPath(); ctx.moveTo(cx - 14, cy + 10); ctx.lineTo(cx - 9, cy - 20); ctx.lineTo(cx + 9, cy - 20); ctx.lineTo(cx + 14, cy + 10); ctx.fill();
    ctx.fillStyle = '#e8dcff'; ctx.fillRect(cx - 8, cy - 20, 16, 14);
    ctx.fillStyle = '#c8b8f0'; ctx.beginPath(); ctx.arc(cx, cy - 26, 7, 0, 7); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(cx - 7, cy - 31); for (let k = 0; k < 5; k++) { ctx.lineTo(cx - 7 + k * 3.5 + 1.75, cy - 38); ctx.lineTo(cx - 7 + (k + 1) * 3.5, cy - 31); } ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ff9ad8'; ctx.fillRect(cx - 4 + f * 1.5, cy - 27, 8, 2);
    ctx.save(); ctx.translate(cx + f * 14, cy - 14); ctx.rotate(f * (-.6 + sw * 1.4)); ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffffff'; ctx.fillRect(-1.5, -22, 3, 24); ctx.fillStyle = '#ffe08a'; ctx.fillRect(-5, 0, 10, 3); ctx.restore();
    ctx.restore();
  } else if (e.kind === 'warden') {
    const pulse = 1 + sw * .08; shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse * 1.5, pulse * 1.5); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#4a6070'; ctx.fillRect(cx - 12, cy + 2, 9, 12); ctx.fillRect(cx + 3, cy + 2, 9, 12);
    ctx.fillStyle = '#7aa8c0'; ctx.beginPath(); ctx.moveTo(cx - 18, cy + 4); ctx.lineTo(cx - 14, cy - 24); ctx.lineTo(cx + 14, cy - 26); ctx.lineTo(cx + 18, cy + 4); ctx.fill();
    ctx.fillStyle = '#b8e4f8'; ctx.beginPath(); ctx.moveTo(cx - 14, cy - 24); ctx.lineTo(cx - 6, cy - 36); ctx.lineTo(cx, cy - 26); ctx.lineTo(cx + 7, cy - 38); ctx.lineTo(cx + 14, cy - 26); ctx.fill();
    ctx.shadowColor = '#9ee8ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#dff6ff'; ctx.fillRect(cx - 7 + f * 2, cy - 20, 14, 3);
    ctx.fillStyle = '#9ee8ff'; ctx.beginPath(); ctx.arc(cx, cy - 8, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#7aa8c0'; ctx.fillRect(cx + f * 19 - 4, cy - 20 + sw * 4, 8, 22);
    ctx.restore();
  } else if (e.kind === 'golem') {
    const b = sw * 3; shadow(cx, cy + 14, 17);
    ctx.fillStyle = '#4a4656'; ctx.fillRect(cx - 11, cy + 2, 8, 12); ctx.fillRect(cx + 3, cy + 2, 8, 12);
    ctx.fillStyle = '#5e5a6c'; ctx.beginPath(); ctx.moveTo(cx - 16, cy + 4); ctx.lineTo(cx - 13, cy - 22); ctx.lineTo(cx + 13, cy - 24); ctx.lineTo(cx + 16, cy + 4); ctx.fill();
    ctx.fillStyle = '#4a4656'; ctx.fillRect(cx - 9, cy - 32, 18, 11);
    ctx.save(); ctx.shadowColor = '#eef2ff'; ctx.shadowBlur = 10; ctx.fillStyle = '#eef2ff'; ctx.fillRect(cx - 5 + f * 2, cy - 28, 10, 3);
    ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 16); ctx.lineTo(cx, cy - 8); ctx.lineTo(cx + 5, cy - 14); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#5e5a6c'; ctx.fillRect(cx + f * 16 - 4, cy - 18 + b, 8, 18);
  } else if (e.kind === 'queen' || e.kind === 'queen_echo') {
    // the echo is a smaller, see-through memory of the Queen
    if (e.kind === 'queen_echo') { ctx.globalAlpha = .6 + Math.sin(t * 3) * .1; }
    const pulse = 1 + Math.sin(t * 2) * .04 + sw * .12; shadow(cx, cy + 16, 34, 12);
    ctx.save(); ctx.translate(cx, cy - 6); ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#4a2a60'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) { const a = -Math.PI * .1 + k * Math.PI / 5, w = Math.sin(t * 3 + k) * 4; ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(Math.cos(a) * 30, 10 + w, Math.cos(a) * 40, 22 + w); ctx.stroke(); }
    ctx.fillStyle = '#5a3270'; ctx.beginPath(); ctx.ellipse(0, 4, 30, 20, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d4fa0'; ctx.beginPath(); ctx.ellipse(0, -2, 22, 14, 0, 0, 7); ctx.fill();
    ctx.shadowColor = '#5fd4c4'; ctx.shadowBlur = 14;
    for (const [ox, oy, r] of [[-14, -14, 7], [2, -20, 9], [16, -12, 6]]) { ctx.fillStyle = '#5fd4c4'; ctx.beginPath(); ctx.ellipse(ox, oy, r, r * .7, 0, Math.PI, 0); ctx.fill(); }
    ctx.shadowColor = '#ff6b4a'; ctx.fillStyle = '#ff6b4a'; for (const ox of [-8, -3, 3, 8]) { ctx.beginPath(); ctx.arc(ox + f * 4, 0, 2.2, 0, 7); ctx.fill(); }
    ctx.restore();
  } else {
    shadow(cx, cy + 13, 14); ctx.fillStyle = '#4a4e5a'; ctx.fillRect(cx - 10, cy, 6, 13); ctx.fillRect(cx + 4, cy, 6, 13);
    ctx.fillStyle = '#7a7f8c'; ctx.fillRect(cx - 13, cy - 22, 26, 24); ctx.fillStyle = '#5c606c'; ctx.fillRect(cx - 13, cy - 6, 26, 4);
    ctx.fillStyle = '#2b2d35'; ctx.fillRect(cx - 8, cy - 30, 16, 10);
    ctx.save(); ctx.shadowColor = '#ff6b4a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff6b4a'; ctx.fillRect(cx - 6 + f * 2, cy - 27, 12, 3); ctx.restore();
    ctx.save(); ctx.translate(cx + f * 14, cy - 14); ctx.rotate(f * (-.3 + sw)); ctx.fillStyle = '#9096a4'; ctx.fillRect(-3, 0, 6, 16); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
