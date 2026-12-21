// Slows down password guessing. Counts failed sign-ins per account and per address across every connection,
// so reconnecting does not reset anything, and caps how many accounts one address can create.
const WINDOW = 15 * 60_000;
export const LIMITS = {
  accountFree: 5,       // failures on one account before it starts making people wait
  accountMaxWait: 15 * 60_000,
  ipFails: 30,          // failures from one address (any accounts) before that address is paused
  ipPause: 15 * 60_000,
  registersPerHour: Number(process.env.REGISTERS_PER_HOUR) || 5,  // new accounts from one address
};

interface Rec { fails: number[]; until: number }
const byAccount = new Map<string, Rec>(), byIp = new Map<string, Rec>(), registers = new Map<string, number[]>();
const rec = (m: Map<string, Rec>, k: string) => { let r = m.get(k); if (!r) m.set(k, r = { fails: [], until: 0 }); return r; };
const recent = (a: number[], now: number, span = WINDOW) => { while (a.length && now - a[0] > span) a.shift(); return a; };

/** Why this attempt must wait, or null if it may go ahead. */
export function checkAuth(ip: string, name: string, mode: string, now = Date.now()): string | null {
  const ipr = byIp.get(ip);
  if (ipr && ipr.until > now) return `Too many failed sign-ins from your connection. Try again in ${mins(ipr.until - now)}.`;
  if (mode === 'register') {
    const r = recent(registers.get(ip) ?? [], now, 3600_000);
    if (r.length >= LIMITS.registersPerHour) return 'Too many new accounts from your connection. Try again later.';
    return null;
  }
  const ar = byAccount.get(name.toLowerCase());
  if (ar && ar.until > now) return `Too many wrong passwords for ${name}. Try again in ${mins(ar.until - now)}.`;
  return null;
}
/** Records how an attempt went. */
export function noteAuth(ip: string, name: string, mode: string, ok: boolean, now = Date.now()) {
  if (mode === 'register') { if (ok) { const r = registers.get(ip) ?? []; r.push(now); registers.set(ip, recent(r, now, 3600_000)); } return; }
  const key = name.toLowerCase();
  if (ok) { byAccount.delete(key); return; }
  if (mode === 'token') return; // saved logins expire normally; they are 256-bit random, so guessing them is hopeless anyway
  const ar = rec(byAccount, key), n = recent(ar.fails, now).push(now);
  // after the free tries, each further miss doubles the wait: 30 s, 1 min, 2 min... up to 15 min
  if (n > LIMITS.accountFree) ar.until = now + Math.min(LIMITS.accountMaxWait, 30_000 * 2 ** (n - LIMITS.accountFree - 1));
  const ipr = rec(byIp, ip);
  if (recent(ipr.fails, now).push(now) >= LIMITS.ipFails) { ipr.until = now + LIMITS.ipPause; ipr.fails = []; }
}
/** Forget old records now and then so the maps stay small. */
export function sweepAuth(now = Date.now()) {
  for (const m of [byAccount, byIp]) for (const [k, r] of m) if (r.until < now && !recent(r.fails, now).length) m.delete(k);
  for (const [k, r] of registers) if (!recent(r, now, 3600_000).length) registers.delete(k);
}
/**
 * The caller's address. On Railway the edge puts it in X-Real-IP. Anywhere else that header could be typed by anyone,
 * so it is only believed on Railway or with TRUST_PROXY=1 (behind your own proxy that sets it).
 */
const TRUST = !!process.env.RAILWAY_ENVIRONMENT || process.env.TRUST_PROXY === '1';
export function clientIp(headers: Record<string, string | string[] | undefined>, socketAddr?: string) {
  const real = headers['x-real-ip'];
  if (TRUST && typeof real === 'string' && real) return real.trim();
  return socketAddr || 'unknown';
}
const mins = (ms: number) => { const s = Math.ceil(ms / 1000); return s < 60 ? `${s} seconds` : `${Math.ceil(s / 60)} minute${s > 60 ? 's' : ''}`; };
