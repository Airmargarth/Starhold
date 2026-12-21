// Sound effects and ambient music, all synthesized with Web Audio: no sound files to download.
// Browsers only allow audio after the player has clicked or pressed a key, so init() runs on the first gesture.

let ac: AudioContext | null = null, sfxGain: GainNode, musicGain: GainNode, verb: DelayNode;
const settings = { sfx: true, music: true, sfxVol: 1, musicVol: 1 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('starhold-audio') || '{}')); } catch { /* private mode */ }
export const audioSettings = settings;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  const master = ac.createGain(); master.gain.value = .8; master.connect(ac.destination);
  sfxGain = ac.createGain(); sfxGain.gain.value = settings.sfx ? .5 * settings.sfxVol : 0; sfxGain.connect(master);
  musicGain = ac.createGain(); musicGain.gain.value = settings.music ? .22 * settings.musicVol : 0; musicGain.connect(master);
  // a simple echo for the music, so it feels like it's in a big space
  verb = ac.createDelay(1); verb.delayTime.value = .38;
  const fb = ac.createGain(); fb.gain.value = .42; const lp = ac.createBiquadFilter(); lp.frequency.value = 1800;
  verb.connect(lp); lp.connect(fb); fb.connect(verb); lp.connect(musicGain);
  startMusic();
}
export function setSfx(on: boolean) { settings.sfx = on; save(); if (ac) sfxGain.gain.setTargetAtTime(on ? .5 * settings.sfxVol : 0, ac.currentTime, .05); }
export function setMusic(on: boolean) { settings.music = on; save(); if (ac) musicGain.gain.setTargetAtTime(on ? .22 * settings.musicVol : 0, ac.currentTime, .4); }
/** Volume from 0 to 1; the Sound and Music buttons still switch each on and off. */
export function setSfxVol(v: number) { settings.sfxVol = Math.max(0, Math.min(1, v)); setSfx(settings.sfx); }
export function setMusicVol(v: number) { settings.musicVol = Math.max(0, Math.min(1, v)); setMusic(settings.music); }
function save() { try { localStorage.setItem('starhold-audio', JSON.stringify(settings)); } catch { /* */ } }

// ---------- building blocks ----------
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = .3, slideTo?: number, delay = 0) {
  if (!ac || !settings.sfx) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + .02);
}
let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, freq: number, type: BiquadFilterType = 'bandpass', vol = .3, q = 1, delay = 0) {
  if (!ac || !settings.sfx) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
}
const vary = (f: number) => f * (.94 + Math.random() * .12);

// ---------- sound effects ----------
export const sfx = {
  click() { tone(vary(660), .05, 'triangle', .12); },
  mine() { tone(vary(1450), .12, 'square', .07, 900); noise(.08, 4200, 'highpass', .18); },
  salvage() { tone(vary(320), .14, 'sawtooth', .08, 1400); noise(.1, 2500, 'bandpass', .12, 4); },
  forage() { noise(.22, vary(1800), 'bandpass', .14, .7); },
  cook() { noise(.35, 5000, 'highpass', .08); tone(vary(180), .1, 'sine', .05); },
  craft() { tone(vary(900), .05, 'square', .06); tone(vary(1200), .05, 'square', .06, undefined, .09); },
  refine() { noise(.3, 700, 'lowpass', .2); tone(vary(140), .25, 'sawtooth', .05, 90); },
  hit() { noise(.12, 260, 'lowpass', .5); tone(vary(140), .12, 'sine', .25, 60); },
  miss() { noise(.14, 1600, 'bandpass', .12, 2); },
  shoot() { tone(vary(1500), .16, 'square', .07, 260); tone(vary(2200), .06, 'sine', .05); },
  hurt() { tone(vary(240), .2, 'sawtooth', .1, 90); noise(.12, 400, 'lowpass', .25); },
  coin() { tone(1320, .09, 'sine', .14); tone(1760, .16, 'sine', .12, undefined, .07); },
  eat() { for (let i = 0; i < 3; i++) noise(.05, vary(2400), 'bandpass', .2, 3, i * .09); },
  level() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .32, 'triangle', .14, undefined, i * .11)); },
  death() { tone(440, .9, 'sawtooth', .1, 70); noise(.6, 300, 'lowpass', .2); },
  open() { tone(880, .08, 'sine', .08); tone(1320, .12, 'sine', .06, undefined, .06); },
  rare() { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, .5, 'sine', .12, undefined, i * .08)); [1568, 2349].forEach((f, i) => tone(f, .9, 'triangle', .06, undefined, .45 + i * .1)); },
  kill() { noise(.3, 900, 'lowpass', .3); tone(vary(300), .25, 'square', .05, 80); },
};

// ---------- music: slow generated pads with a sparse melody, mood follows the time of day ----------
let mood = 0; // 0 = day, 1 = night or caverns
export function setMood(m: number) { mood = m; }
const CHORDS = [[146.8, 220, 261.6, 329.6], [116.5, 174.6, 233.1, 293.7], [130.8, 196, 246.9, 329.6], [110, 164.8, 220, 277.2]]; // Dm9, Bb, Cmaj7, A
const SCALE = [293.7, 329.6, 349.2, 392, 440, 523.3, 587.3, 659.3];
function startMusic() {
  if (!ac) return;
  let step = 0;
  const playChord = () => {
    if (!ac) return;
    const t = ac.currentTime, chord = CHORDS[step % CHORDS.length], len = 9;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 - mood * 450; f.Q.value = .6;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + 3); g.gain.linearRampToValueAtTime(.13, t + len - 2); g.gain.linearRampToValueAtTime(0, t + len + 1.5);
    f.connect(g); g.connect(musicGain); g.connect(verb);
    for (const fr of chord) for (const det of [-6, 6]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr * (mood > .5 ? .5 : 1); o.detune.value = det;
      const og = ac.createGain(); og.gain.value = .05; o.connect(og); og.connect(f); o.start(t); o.stop(t + len + 2);
    }
    // a few soft bell notes over the top
    for (let i = 0; i < 4; i++) {
      if (Math.random() < .35) continue;
      const nt = t + 1 + i * 2 + Math.random() * .5, o = ac.createOscillator(), ng = ac.createGain();
      o.type = 'sine'; o.frequency.value = SCALE[Math.floor(Math.random() * SCALE.length)] * (mood > .5 ? 1 : 2);
      ng.gain.setValueAtTime(0, nt); ng.gain.linearRampToValueAtTime(.05, nt + .02); ng.gain.exponentialRampToValueAtTime(.0005, nt + 2.5);
      o.connect(ng); ng.connect(musicGain); ng.connect(verb); o.start(nt); o.stop(nt + 2.6);
    }
    step++;
    setTimeout(playChord, len * 1000);
  };
  playChord();
}
