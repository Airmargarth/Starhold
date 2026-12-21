// Player settings, kept in this browser: interface and text size, effects, volumes, telegraph colour, chat options,
// muted pilots and key bindings. Auto-eat lives on the server (auto mode runs there) and is sent as a preference.
import { audioSettings, setMusicVol, setSfxVol } from './audio.ts';
import { fxOpts } from './fx.ts';
import { teleOpts } from './render.ts';

export type Action = 'inv' | 'skills' | 'gear' | 'quest' | 'friends' | 'eat' | 'auto' | 'map' | 'job' | 'log' | 'hiscores' | 'timers' | 'help' | 'settings'
  | 'ability1' | 'ability2' | 'rotL' | 'rotR' | 'zoomIn' | 'zoomOut';
export const ACTIONS: [Action, string][] = [
  ['inv', 'Cargo tab'], ['skills', 'Skills tab'], ['gear', 'Gear tab'], ['quest', 'Quests tab'], ['friends', 'Friends tab'],
  ['eat', 'Eat the best food'], ['auto', 'Auto mode on/off'], ['ability1', 'Job ability 1'], ['ability2', 'Job ability 2'],
  ['map', 'World map'], ['job', 'Occupation'], ['log', 'Collection log'], ['hiscores', 'Hiscores'], ['timers', 'Timers'],
  ['help', 'Shortcuts help'], ['settings', 'Settings'],
  ['rotL', 'Rotate camera left'], ['rotR', 'Rotate camera right'], ['zoomIn', 'Zoom in'], ['zoomOut', 'Zoom out'],
];
export const DEFAULT_KEYS: Record<Action, string> = {
  inv: 'i', skills: 'k', gear: 'g', quest: 'q', friends: 'f', eat: 'e', auto: 'a', map: 'm', job: 'j', log: 'l', hiscores: 'h', timers: 't', help: '?', settings: 'o',
  ability1: '1', ability2: '2', rotL: 'arrowleft', rotR: 'arrowright', zoomIn: '=', zoomOut: '-',
};
/** Keys that always work as well, whatever the bindings say. */
const EXTRA: Record<string, Action> = { '[': 'rotL', ']': 'rotR', '+': 'zoomIn', '/': 'help' };

export type TeleColor = 'red' | 'amber' | 'magenta' | 'cyan';
export const TELE_RGB: Record<TeleColor, [number, number, number]> = { red: [255, 60, 40], amber: [255, 176, 0], magenta: [255, 40, 220], cyan: [40, 220, 255] };
export const prefs = {
  ui: 1, text: 13, particles: 'full' as 'full' | 'low' | 'off', flashes: true, tele: 'red' as TeleColor, stamps: false,
  muted: [] as string[], keys: { ...DEFAULT_KEYS }, timers: false, tracker: true, track: '' as string,
};
try { const s = JSON.parse(localStorage.getItem('starhold-prefs') || '{}'); Object.assign(prefs, s, { keys: { ...DEFAULT_KEYS, ...(s.keys || {}) } }); } catch { /* private mode */ }
export function savePrefs() { try { localStorage.setItem('starhold-prefs', JSON.stringify(prefs)); } catch { /* */ } applyPrefs(); }
export function applyPrefs() {
  document.documentElement.style.setProperty('--ui', String(prefs.ui));
  document.documentElement.style.setProperty('--text', prefs.text + 'px');
  fxOpts.density = prefs.particles === 'full' ? 1 : prefs.particles === 'low' ? .35 : 0;
  teleOpts.rgb = TELE_RGB[prefs.tele];
}
applyPrefs();

export const keyName = (k: string) => ({ arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', ' ': 'Space', escape: 'Esc' } as Record<string, string>)[k] ?? (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));
export function actionFor(e: KeyboardEvent): Action | null {
  const k = e.key.toLowerCase();
  for (const [a, key] of Object.entries(prefs.keys) as [Action, string][]) if (key === k) return a;
  return EXTRA[k] ?? null;
}
export const isMuted = (name: string) => prefs.muted.some(m => m.toLowerCase() === name.toLowerCase());
export function setMuted(name: string, on: boolean) {
  prefs.muted = prefs.muted.filter(m => m.toLowerCase() !== name.toLowerCase());
  if (on) prefs.muted.push(name);
  savePrefs();
}

/** The settings window. `eatAt` is read from the save; changing it calls `onEatAt`. */
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let activeGrab: ((e: KeyboardEvent) => void) | null = null;
export function openSettings(el: HTMLElement, eatAt: number, onEatAt: (v: number) => void) {
  if (activeGrab) removeEventListener('keydown', activeGrab, true);
  let waiting: Action | null = null;
  const draw = () => {
    const row = (label: string, ctl: string, help = '') => `<label class="setrow"><span>${label}${help ? `<small>${help}</small>` : ''}</span>${ctl}</label>`;
    const sel = (id: string, v: string, opts: [string, string][]) => `<select id="${id}">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    el.innerHTML = `<div class="setbox"><h2>Settings</h2><button class="x" id="setx" aria-label="Close settings">✕</button>
      <h3>Interface</h3>
      ${row('Interface size', `<input type="range" id="s-ui" min="0.8" max="1.4" step="0.05" value="${prefs.ui}"><b>${Math.round(prefs.ui * 100)}%</b>`, 'Side panel, chat and windows')}
      ${row('Chat text size', `<input type="range" id="s-text" min="11" max="19" step="1" value="${prefs.text}"><b>${prefs.text}px</b>`)}
      ${row('Quest tracker', `<input type="checkbox" id="s-tracker" ${prefs.tracker ? 'checked' : ''}>`, 'Your current objective, pinned over the game')}
      ${row('Timers panel', `<input type="checkbox" id="s-timers" ${prefs.timers ? 'checked' : ''}>`)}
      <h3>Effects</h3>
      ${row('Particles', sel('s-parts', prefs.particles, [['full', 'Full'], ['low', 'Fewer'], ['off', 'Off']]))}
      ${row('Screen flashes', `<input type="checkbox" id="s-flash" ${prefs.flashes ? 'checked' : ''}>`, 'When you are knocked out or arrive somewhere new')}
      ${row('Boss telegraph colour', sel('s-tele', prefs.tele, [['red', 'Red'], ['amber', 'Amber'], ['magenta', 'Magenta'], ['cyan', 'Cyan']]), 'Danger tiles are always striped and marked with ! too')}
      <h3>Sound</h3>
      ${row('Sound effects', `<input type="range" id="s-sfx" min="0" max="1" step="0.05" value="${audioSettings.sfxVol}"><b>${Math.round(audioSettings.sfxVol * 100)}%</b>`)}
      ${row('Music', `<input type="range" id="s-mus" min="0" max="1" step="0.05" value="${audioSettings.musicVol}"><b>${Math.round(audioSettings.musicVol * 100)}%</b>`)}
      <h3>Combat</h3>
      ${row('Auto mode eats below', `<input type="range" id="s-eat" min="0" max="90" step="5" value="${eatAt}"><b>${eatAt ? eatAt + '% health' : 'never'}</b>`, 'Saved on your account')}
      <h3>Chat</h3>
      ${row('Timestamps', `<input type="checkbox" id="s-stamps" ${prefs.stamps ? 'checked' : ''}>`)}
      <div class="setrow"><span>Muted pilots<small>Their chat and whispers are hidden. Also /mute name and /unmute name.</small></span><div class="mutes">${prefs.muted.length ? prefs.muted.map(m => `<button class="btn alt" data-unmute="${esc(m)}">${esc(m)} ✕</button>`).join('') : '<em>Nobody</em>'}</div></div>
      <h3>Keys</h3>
      <div class="keys">${ACTIONS.map(([a, n]) => `<div class="krow"><span>${n}</span><button class="kbtn ${waiting === a ? 'wait' : ''}" data-key="${a}">${waiting === a ? 'Press a key…' : keyName(prefs.keys[a])}</button></div>`).join('')}</div>
      <div class="two"><button class="btn alt" id="s-reset">Reset keys</button><button class="btn" id="s-done">Done</button></div></div>`;
    const on = (id: string, ev: string, f: (t: HTMLInputElement) => void) => el.querySelector<HTMLInputElement>('#' + id)!.addEventListener(ev, e => f(e.target as HTMLInputElement));
    on('s-ui', 'input', t => { prefs.ui = Number(t.value); t.nextElementSibling!.textContent = Math.round(prefs.ui * 100) + '%'; });
    on('s-ui', 'change', () => { savePrefs(); draw(); });
    on('s-text', 'input', t => { prefs.text = Number(t.value); t.nextElementSibling!.textContent = prefs.text + 'px'; savePrefs(); });
    on('s-tracker', 'change', t => { prefs.tracker = t.checked; savePrefs(); });
    on('s-timers', 'change', t => { prefs.timers = t.checked; savePrefs(); });
    on('s-parts', 'change', t => { prefs.particles = t.value as typeof prefs.particles; savePrefs(); });
    on('s-flash', 'change', t => { prefs.flashes = t.checked; savePrefs(); });
    on('s-tele', 'change', t => { prefs.tele = t.value as TeleColor; savePrefs(); });
    on('s-sfx', 'input', t => { setSfxVol(Number(t.value)); t.nextElementSibling!.textContent = Math.round(Number(t.value) * 100) + '%'; });
    on('s-mus', 'input', t => { setMusicVol(Number(t.value)); t.nextElementSibling!.textContent = Math.round(Number(t.value) * 100) + '%'; });
    on('s-eat', 'input', t => { const v = Number(t.value); t.nextElementSibling!.textContent = v ? v + '% health' : 'never'; });
    on('s-eat', 'change', t => { eatAt = Number(t.value); onEatAt(eatAt); });
    on('s-stamps', 'change', t => { prefs.stamps = t.checked; savePrefs(); });
    el.querySelectorAll<HTMLButtonElement>('[data-unmute]').forEach(b => b.onclick = e => { e.preventDefault(); setMuted(b.dataset.unmute!, false); draw(); });
    el.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(b => b.onclick = () => { waiting = b.dataset.key as Action; draw(); });
    el.querySelector('#s-reset')!.addEventListener('click', () => { prefs.keys = { ...DEFAULT_KEYS }; savePrefs(); draw(); });
    const close = () => { el.style.display = 'none'; removeEventListener('keydown', grab, true); };
    el.querySelector('#s-done')!.addEventListener('click', close);
    el.querySelector('#setx')!.addEventListener('click', close);
  };
  // while waiting for a key, the next key press is the new binding (Esc cancels); it is taken from any action that had it
  const grab = (e: KeyboardEvent) => {
    if (!waiting) { if (e.key === 'Escape') { el.style.display = 'none'; removeEventListener('keydown', grab, true); e.stopPropagation(); } return; }
    e.preventDefault(); e.stopPropagation();
    const k = e.key.toLowerCase();
    if (k !== 'escape' && !['enter', 'tab', 'shift', 'control', 'alt', 'meta'].includes(k)) {
      for (const a of Object.keys(prefs.keys) as Action[]) if (prefs.keys[a] === k) prefs.keys[a] = '';
      prefs.keys[waiting] = k; savePrefs();
    }
    waiting = null; draw();
  };
  activeGrab = grab; addEventListener('keydown', grab, true);
  el.style.display = 'grid'; draw();
}
