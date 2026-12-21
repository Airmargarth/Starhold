// Accounts and saves, kept in one JSON file. Plenty for a group of friends; swap for a database later if you grow.
// Writes are atomic (temp file, fsync, rename) and, while the game runs, off the tick thread's way (flushStoreAsync).
import { CAVE_IDS, type CaveSave } from '../shared/caves.ts';
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { copyFileSync, statSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { offsiteOn, putBackup } from './offsite.ts';
import { JOBS } from '../shared/jobs.ts';
import { CROPS, ENEMY, cleanLook, freshSave, INV_SIZE, isItem, stacks, PETS, START, STORY_VERSION, type ItemId, type PlayerSave } from '../shared/data.ts';

const scrypt = promisify(scryptCb) as (pass: string, salt: Buffer, len: number) => Promise<Buffer>;
// Saves go to DATA_DIR, or to a /data volume when one is mounted (Railway), or ./data when running locally.
const DIR = process.env.DATA_DIR || (existsSync('/data') ? '/data' : join(process.cwd(), 'data'));
const FILE = join(DIR, 'accounts.json');

interface Account { name: string; salt: string; hash: string; save: PlayerSave; created: number; tokens?: { h: string; at: number }[] }
let accounts: Record<string, Account> = {};
let dirty = false;

// ---- Shared world state: the market board and the world boss timer ----
export interface Listing { id: number; seller: string; item: ItemId; qty: number; price: number; at: number }
export interface Meta { market: Listing[]; nextId: number; nextBoss: number; bossTurn: number; mail: Record<string, string[]>; jobs: Record<string, string[]>; sold: Record<string, { price: number; at: number }> }
const META = join(DIR, 'world.json');
export const meta: Meta = { market: [], nextId: 1, nextBoss: 0, bossTurn: 0, mail: {}, jobs: {}, sold: {} };
export function touchMeta() { dirty = true; }
/** A message for a pilot who is offline, shown when they next log in. */
export function mail(name: string, text: string) { const k = name.toLowerCase(); (meta.mail[k] ??= []).push(text); if (meta.mail[k].length > 30) meta.mail[k].shift(); dirty = true; }
export function takeMail(name: string) { const k = name.toLowerCase(), m = meta.mail[k] ?? []; if (m.length) { delete meta.mail[k]; dirty = true; } return m; }

const BACKUPS = join(DIR, 'backups');
export function loadStore() {
  mkdirSync(DIR, { recursive: true }); mkdirSync(BACKUPS, { recursive: true });
  if (existsSync(FILE)) {
    try { accounts = JSON.parse(readFileSync(FILE, 'utf8')); }
    catch (err) {
      // a damaged save file: fall back to the newest backup that reads cleanly, and keep the damaged file for a look later
      console.error('accounts.json is damaged:', err);
      copyFileSync(FILE, join(DIR, `accounts-damaged-${Date.now()}.json`));
      const files = readdirSync(BACKUPS).filter(f => f.endsWith('.json') && !f.startsWith('world-')).map(f => join(BACKUPS, f)).sort((a, b) => statTime(b) - statTime(a));
      for (const f of files) { try { accounts = JSON.parse(readFileSync(f, 'utf8')); console.error('Restored from backup', f); break; } catch { /* try the next one */ } }
    }
  }
  console.log(`Loaded ${Object.keys(accounts).length} account(s) from ${FILE}`);
  if (existsSync(META)) { try { Object.assign(meta, JSON.parse(readFileSync(META, 'utf8'))); meta.market = meta.market.filter(l => isItem(l.item) && l.qty > 0); } catch (err) { console.error('world.json is damaged; starting the market empty', err); } }
}
function statTime(f: string) { try { return statSync(f).mtimeMs; } catch { return 0; } }
/**
 * Backups: one copy per hour (the last 24 are kept, named by hour) and one per day (the last 14 days are kept),
 * in DATA_DIR/backups on the same volume as the saves. When a bucket is configured (see offsite.ts), the same copies
 * also go there, so they survive losing the volume.
 */
export function backupStore() {
  if (!existsSync(FILE)) return;
  const now = new Date(), day = now.toISOString().slice(0, 10), hour = String(now.getUTCHours()).padStart(2, '0');
  try {
    copyFileSync(FILE, join(BACKUPS, `hourly-${hour}.json`));
    if (existsSync(META)) copyFileSync(META, join(BACKUPS, `world-hourly-${hour}.json`));
    const daily = join(BACKUPS, `daily-${day}.json`); if (!existsSync(daily)) copyFileSync(FILE, daily);
    const days = readdirSync(BACKUPS).filter(f => /^daily-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    for (const f of days.slice(0, Math.max(0, days.length - 14))) unlinkSync(join(BACKUPS, f));
  } catch (err) { console.error('Backup failed', err); }
  if (offsiteOn()) void backupOffsite(day, hour);
}
/** Copies the saves to the bucket: hourly files overwrite themselves (24 kept), one file per day is kept. */
export async function backupOffsite(day: string, hour: string) {
  try {
    const acc = readFileSync(FILE), world = existsSync(META) ? readFileSync(META) : null;
    const ok = await putBackup(`hourly-${hour}.json`, acc) && await putBackup(`daily-${day}.json`, acc) && (!world || await putBackup(`world-daily-${day}.json`, world));
    if (ok) console.log(`Off-site backup done (${day} ${hour}:00 UTC)`);
    return ok;
  } catch (err) { console.error('Off-site backup failed', err); return false; }
}
/** Every pilot, for the hiscores. */
export function allSaves() { return Object.values(accounts).map(a => ({ name: a.name, save: a.save })); }
/**
 * Saves are written to a temp file, flushed to disk and renamed over the old one, so a crash mid-write never leaves
 * half a file. Each write gets a number; an older write that finishes late never replaces a newer one.
 */
let writeGen = 0, committedGen = 0, inFlight: Promise<void> | null = null, again = false;
function snapshot() { dirty = false; return { gen: ++writeGen, acc: JSON.stringify(accounts), world: JSON.stringify(meta) }; }
/** Writes now and waits for it: for shutdown, logins and tests. */
export function flushStore() {
  if (!dirty) return;
  const s = snapshot();
  for (const [f, body] of [[FILE, s.acc], [META, s.world]] as const) { writeFileSync(f + '.tmp', body); renameSync(f + '.tmp', f); }
  committedGen = s.gen;
}
/** Writes in the background, so the game tick never waits on the disk. Calls made while a write runs are folded into one more write. */
export function flushStoreAsync(): Promise<void> {
  if (inFlight) { if (dirty) again = true; return inFlight; }
  if (!dirty) return Promise.resolve();
  const s = snapshot();
  inFlight = (async () => {
    try {
      for (const [f, body] of [[FILE, s.acc], [META, s.world]] as const) {
        const tmp = `${f}.${s.gen}.tmp`, fh = await open(tmp, 'w');
        try { await fh.writeFile(body); await fh.sync(); } finally { await fh.close(); }
        if (s.gen > committedGen) await rename(tmp, f); else await unlink(tmp).catch(() => {});
      }
      if (s.gen > committedGen) committedGen = s.gen;
    } catch (err) { console.error('Saving failed; will retry', err); dirty = true; }
    finally { inFlight = null; }
    if (again) { again = false; await flushStoreAsync(); }
  })();
  return inFlight;
}

export const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _]{1,10}[A-Za-z0-9]$/;

export async function register(name: string, pass: string): Promise<Account | string> {
  if (!NAME_RE.test(name)) return 'Names are 3 to 12 letters, numbers, spaces or underscores.';
  if (pass.length < 6 || pass.length > 128) return 'Passwords need at least 6 characters.';
  const key = name.toLowerCase();
  if (accounts[key]) return 'That name is taken.';
  const salt = randomBytes(16);
  const hash = await scrypt(pass, salt, 32);
  const acc: Account = { name, salt: salt.toString('hex'), hash: hash.toString('hex'), save: freshSave(), created: Date.now() };
  accounts[key] = acc; dirty = true;
  return acc;
}

export async function login(name: string, pass: string): Promise<Account | string> {
  const acc = accounts[String(name).toLowerCase()];
  if (!acc) return 'No pilot by that name. Create an account first.';
  const hash = await scrypt(pass, Buffer.from(acc.salt, 'hex'), 32);
  if (!timingSafeEqual(hash, Buffer.from(acc.hash, 'hex'))) return 'Wrong password.';
  acc.save = repair(acc.save);
  return acc;
}

// ---- "Stay logged in" tokens. Only a hash is stored; each device gets its own, and the newest 5 are kept. ----
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const TOKEN_DAYS = 30;
export function issueToken(name: string) {
  const acc = accounts[name.toLowerCase()]; if (!acc) return '';
  const token = randomBytes(32).toString('base64url');
  acc.tokens = [...(acc.tokens || []).filter(t => Date.now() - t.at < TOKEN_DAYS * 864e5), { h: sha(token), at: Date.now() }].slice(-5);
  dirty = true; return token;
}
export function loginToken(name: string, token: string): Account | string {
  const acc = accounts[String(name).toLowerCase()];
  const h = sha(String(token));
  const t = acc?.tokens?.find(t => t.h === h && Date.now() - t.at < TOKEN_DAYS * 864e5);
  if (!acc || !t) return 'Your saved login has expired. Please log in again.';
  acc.save = repair(acc.save);
  return acc;
}
export function revokeToken(name: string, token: string) {
  const acc = accounts[String(name).toLowerCase()]; if (!acc?.tokens) return;
  const h = sha(String(token)); acc.tokens = acc.tokens.filter(t => t.h !== h); dirty = true;
}

/** The account's name as its owner typed it, or null if there is no such pilot. */
export function accountName(name: string) { return accounts[String(name).toLowerCase()]?.name ?? null; }

export function store(name: string, save: PlayerSave) {
  const acc = accounts[name.toLowerCase()];
  if (acc) { acc.save = save; dirty = true; }
}
/** Change the save of a pilot who is offline (friend requests, mostly). */
export function updateOffline(name: string, f: (s: PlayerSave) => void) {
  const acc = accounts[name.toLowerCase()]; if (!acc) return false;
  acc.save = repair(acc.save); f(acc.save); dirty = true; return true;
}

/** Fill in anything missing from older saves, so new fields never break old accounts. */
export function repair(s: Partial<PlayerSave> & { quest?: unknown }): PlayerSave {
  const f = freshSave(), storyV = typeof s.storyV === 'number' ? s.storyV : 0;
  // Strength was split out of Attack: older pilots start with Strength equal to their Attack so they hit as hard as before.
  if (s.xp && (s.xp as Partial<PlayerSave['xp']>).strength === undefined) s.xp = { ...s.xp, strength: s.xp.attack || 0 };
  const out: PlayerSave = { ...f, ...s, xp: { ...f.xp, ...(s.xp || {}) }, quests: { ...(s.quests || {}) }, bank: { ...(s.bank || {}) } };
  delete (out as { quest?: unknown }).quest;
  // saves from before armour slots kept body armour in "armor"
  const oldEq = (s.eq || {}) as Record<string, string | null>;
  out.eq = { ...f.eq };
  for (const k of Object.keys(f.eq) as (keyof PlayerSave['eq'])[]) if (isItem(oldEq[k])) out.eq[k] = oldEq[k];
  if (isItem(oldEq.armor) && !out.eq.body) out.eq.body = oldEq.armor;
  for (const k of Object.keys(out.bank)) if (!isItem(k)) delete out.bank[k];
  for (const k of ['friends', 'friendReqs', 'gates', 'raised', 'addresses', 'glyphs', 'debris'] as const) if (!Array.isArray(out[k])) (out as unknown as Record<string, unknown[]>)[k] = [];
  if (!Array.isArray(out.pads)) out.pads = ['outpost'];
  if (!['kessra', 'vesper', 'zenith', 'umbra'].includes(out.world)) out.world = 'kessra';
  if (!Array.isArray(out.inv)) out.inv = f.inv;
  out.inv = Array.from({ length: INV_SIZE }, (_, i) => isItem(out.inv[i]) ? out.inv[i] : null);
  if (!Array.isArray(out.pos)) out.pos = [...START];
  if (!out.jobs || typeof out.jobs !== 'object') out.jobs = f.jobs;
  out.look = cleanLook(out.look);
  out.agility = !!out.agility;
  // stacks for noted items, loadouts, the collection log and achievements
  out.invQ = out.inv.map((id, i) => stacks(id) ? Math.max(1, Math.floor(Number(Array.isArray(s.invQ) ? s.invQ[i] : 1)) || 1) : 0);
  // seeds used to take a slot each (or be noted): gather each kind into one stack
  out.inv.forEach((id, i) => {
    const seed = id?.startsWith('n:seed_') ? id.slice(2) : id; if (!seed?.startsWith('seed_')) return;
    const at = out.inv.indexOf(seed);
    if (at >= 0 && at < i) { out.invQ[at] += out.invQ[i]; out.inv[i] = null; out.invQ[i] = 0; } else out.inv[i] = seed;
  });
  out.loadouts = Array.from({ length: 4 }, (_, i) => { const l = Array.isArray(s.loadouts) ? s.loadouts[i] : null; if (!l || typeof l !== 'object') return null; const eq = { ...f.eq }; for (const k of Object.keys(eq) as (keyof typeof eq)[]) eq[k] = isItem(l.eq?.[k]) ? l.eq[k] : null; return { name: String(l.name ?? `Set ${i + 1}`).slice(0, 16), eq }; });
  for (const k of ['clog', 'kc', 'stats'] as const) if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
  if (!Array.isArray(out.ach)) out.ach = [];
  if (out.pet && !PETS[out.pet]) out.pet = null;
  if (!out.bounty || !ENEMY[out.bounty.kind] || !(out.bounty.left > 0)) out.bounty = null;
  out.bpts = Math.max(0, Math.floor(Number(out.bpts) || 0)); out.bstreak = Math.max(0, Math.floor(Number(out.bstreak) || 0));
  if (out.job && !(out.job in JOBS)) out.job = null;
  out.jxp = Math.max(0, Number(out.jxp) || 0); out.seen = Number(out.seen) || 0;
  out.eatAt = Number.isFinite(Number(s.eatAt)) ? Math.max(0, Math.min(90, Math.round(Number(s.eatAt)))) : 40;
  const cv = (s.caves && typeof s.caves === 'object' ? s.caves : {}) as Record<string, Partial<CaveSave>>; out.caves = {};
  for (const c of CAVE_IDS) if (cv[c]) out.caves[c] = { dig: Math.max(0, Number(cv[c].dig) || 0), open: !!cv[c].open, clears: Math.max(0, Number(cv[c].clears) || 0), week: String(cv[c].week ?? ''), flawless: !!cv[c].flawless };
  out.tablets = Array.isArray(s.tablets) ? CAVE_IDS.filter(c => s.tablets!.includes(c)) : [];
  out.digs = Array.isArray(s.digs) ? [...new Set(s.digs.filter(d => typeof d === 'string'))].slice(0, 500) : [];
  out.locked = Array.isArray(s.locked) ? [...new Set(s.locked.filter(isItem))].slice(0, 200) : [];
  const h = (s.heir ?? {}) as Partial<PlayerSave['heir']>; out.heir = { acc: Number(h.acc) || 0, pow: Number(h.pow) || 0, def: Number(h.def) || 0, g: Array.from({ length: 5 }, (_, i) => Number(h.g?.[i]) || 0) };
  out.plots = Array.from({ length: 6 }, (_, i) => { const pl = Array.isArray(s.plots) ? s.plots[i] : null; return pl && CROPS.some(c => c.seed === pl.seed) && Number.isFinite(pl.at) ? { seed: pl.seed, at: pl.at } : null; });
  // The story was rewritten (version 2: the Veyl and the glyphs; version 3: the First Night on Kessra campaign):
  // everyone starts it again from the beginning. Skills, items and credits are kept. Pilots off-world come home to Haven Outpost.
  if (storyV < STORY_VERSION) {
    out.quests = {}; delete out.stats.firstRare; out.gates = []; out.raised = []; out.addresses = []; out.glyphs = []; out.agility = false; out.debris = [];
    out.pads = out.pads.filter(p => ['outpost', 'bazaar', 'ember', 'frost'].includes(p));
    if (out.world !== 'kessra') { out.world = 'kessra'; out.pos = [...START]; }
    out.storyV = STORY_VERSION;
  }
  if (out.world !== 'kessra' && !out.gates.includes(out.world)) { out.world = 'kessra'; out.pos = [...START]; }
  return out;
}
