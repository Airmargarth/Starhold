// Accounts and saves, kept in one JSON file. Plenty for a group of friends; swap for a database later if you grow.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { freshSave, INV_SIZE, isItem, START, type PlayerSave } from '../shared/data.ts';

const scrypt = promisify(scryptCb) as (pass: string, salt: Buffer, len: number) => Promise<Buffer>;
// Saves go to DATA_DIR, or to a /data volume when one is mounted (Railway), or ./data when running locally.
const DIR = process.env.DATA_DIR || (existsSync('/data') ? '/data' : join(process.cwd(), 'data'));
const FILE = join(DIR, 'accounts.json');

interface Account { name: string; salt: string; hash: string; save: PlayerSave; created: number; tokens?: { h: string; at: number }[] }
let accounts: Record<string, Account> = {};
let dirty = false;

export function loadStore() {
  mkdirSync(DIR, { recursive: true });
  if (existsSync(FILE)) accounts = JSON.parse(readFileSync(FILE, 'utf8'));
  console.log(`Loaded ${Object.keys(accounts).length} account(s) from ${FILE}`);
}
export function flushStore() {
  if (!dirty) return;
  const tmp = FILE + '.tmp';
  writeFileSync(tmp, JSON.stringify(accounts));
  renameSync(tmp, FILE);
  dirty = false;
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

/** Fill in anything missing from older saves, so new fields never break old accounts. */
export function repair(s: Partial<PlayerSave> & { quest?: { stage: number; kills: number } }): PlayerSave {
  const f = freshSave();
  // Strength was split out of Attack: older pilots start with Strength equal to their Attack so they hit as hard as before.
  if (s.xp && (s.xp as Partial<PlayerSave['xp']>).strength === undefined) s.xp = { ...s.xp, strength: s.xp.attack || 0 };
  const out: PlayerSave = { ...f, ...s, xp: { ...f.xp, ...(s.xp || {}) }, quests: { ...(s.quests || {}) }, bank: { ...(s.bank || {}) } };
  // saves from before the quest system kept the first quest in "quest"
  if (s.quest && !out.quests.lanes) out.quests.lanes = { stage: s.quest.stage, kills: { drone: s.quest.kills } };
  delete (out as { quest?: unknown }).quest;
  // saves from before armour slots kept body armour in "armor"
  const oldEq = (s.eq || {}) as Record<string, string | null>;
  out.eq = { ...f.eq };
  for (const k of Object.keys(f.eq) as (keyof PlayerSave['eq'])[]) if (isItem(oldEq[k])) out.eq[k] = oldEq[k];
  if (isItem(oldEq.armor) && !out.eq.body) out.eq.body = oldEq.armor;
  for (const k of Object.keys(out.bank)) if (!isItem(k)) delete out.bank[k];
  if (!Array.isArray(out.friends)) out.friends = [];
  if (!Array.isArray(out.pads)) out.pads = ['outpost'];
  if (!Array.isArray(out.gates)) out.gates = [];
  if (!['kessra', 'vesper', 'zenith'].includes(out.world)) out.world = 'kessra';
  if (!Array.isArray(out.inv)) out.inv = f.inv;
  out.inv = Array.from({ length: INV_SIZE }, (_, i) => isItem(out.inv[i]) ? out.inv[i] : null);
  if (!Array.isArray(out.pos)) out.pos = [...START];
  return out;
}
