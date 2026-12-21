// Offline checks for saving: atomic background writes that never go backwards, off-site backups to an
// S3-compatible bucket (a fake one on localhost, checked against AWS's published signing examples), and the
// sign-in throttle that holds across reconnects.
// Usage: npx tsx scripts/saves-sim.ts
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const DIR = '/tmp/starhold-saves-sim';
rmSync(DIR, { recursive: true, force: true });
const uploads = new Map<string, { body: string; auth: string }>();
const fake = createServer((req, res) => {
  let body = ''; req.on('data', d => body += d);
  req.on('end', () => { uploads.set(req.url!, { body, auth: String(req.headers.authorization) }); res.writeHead(req.method === 'PUT' ? 200 : 405).end(); });
});
await new Promise<void>(r => fake.listen(0, r));
const port = (fake.address() as { port: number }).port;
Object.assign(process.env, {
  DATA_DIR: DIR, NO_WORLD_BOSS: '1', BACKUP_S3_BUCKET: 'saves', BACKUP_S3_ENDPOINT: `http://127.0.0.1:${port}`, BACKUP_S3_REGION: 'auto',
  BACKUP_S3_ACCESS_KEY_ID: 'TESTKEY', BACKUP_S3_SECRET_ACCESS_KEY: 'testsecret', BACKUP_S3_PATH_STYLE: '1',
});
const { sign } = await import('../src/server/offsite.ts');
const store = await import('../src/server/store.ts');
const T = await import('../src/server/throttle.ts');

let ok = true; const check = (c: boolean, m: string) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };

// ---------- signing matches AWS's own examples ----------
const ex = { host: 'examplebucket.s3.amazonaws.com', region: 'us-east-1', key: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', date: new Date('2013-05-24T00:00:00Z') };
check(sign({ ...ex, method: 'GET', path: '/test.txt', headers: { range: 'bytes=0-9' }, body: '' }).authorization.endsWith('f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'), 'request signing matches the AWS GET example');
check(sign({ ...ex, method: 'PUT', path: '/test$file.text', headers: { date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' }, body: 'Welcome to Amazon S3.' }).authorization.endsWith('98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd'), 'and the AWS PUT example');

// ---------- writes ----------
store.loadStore();
const a = await store.register('Nova', 'secret123'); if (typeof a === 'string') throw new Error(a);
const s = a.save; s.credits = 1;
store.store('Nova', s); await store.flushStoreAsync();
const read = () => JSON.parse(readFileSync(join(DIR, 'accounts.json'), 'utf8')).nova.save.credits;
check(read() === 1, 'a background save lands on disk');
// several saves while one is writing fold into one more write, and the last value wins
s.credits = 2; store.store('Nova', s); const p1 = store.flushStoreAsync();
s.credits = 3; store.store('Nova', s); store.flushStoreAsync();
s.credits = 4; store.store('Nova', s); store.flushStoreAsync();
await p1; await new Promise(r => setTimeout(r, 200));
check(read() === 4, 'saves made during a write are not lost (credits = 4)');
// a shutdown save while a background write is still going: the older write must not land on top
s.credits = 5; store.store('Nova', s); const slow = store.flushStoreAsync();
s.credits = 6; store.store('Nova', s); store.flushStore();
await slow; await new Promise(r => setTimeout(r, 100));
check(read() === 6, 'an older background write never replaces a newer one');
check(!readdirSync(DIR).some(f => f.endsWith('.tmp')), 'no temp files are left behind');

// ---------- off-site backups ----------
store.backupStore();
check(existsSync(join(DIR, 'backups')) && readdirSync(join(DIR, 'backups')).some(f => f.startsWith('daily-')), 'the local daily backup is written');
const day = new Date().toISOString().slice(0, 10), hour = String(new Date().getUTCHours()).padStart(2, '0');
check(await store.backupOffsite(day, hour), 'the off-site backup reports success');
const up = uploads.get(`/saves/starhold/daily-${day}.json`);
check(!!up && JSON.parse(up.body).nova.save.credits === 6, 'the bucket gets the current saves');
check(!!up && up.auth.startsWith('AWS4-HMAC-SHA256 Credential=TESTKEY/') && uploads.has(`/saves/starhold/hourly-${hour}.json`) && uploads.has(`/saves/starhold/world-daily-${day}.json`), 'signed, with hourly, daily and world copies');
fake.close();

// ---------- sign-in throttle ----------
const t0 = 1_000_000_000_000;
for (let i = 0; i < 5; i++) T.noteAuth('1.1.1.1', 'Nova', 'login', false, t0 + i);
check(T.checkAuth('1.1.1.1', 'Nova', 'login', t0 + 10) === null, 'the first five wrong passwords cost nothing extra');
T.noteAuth('2.2.2.2', 'nova', 'login', false, t0 + 20);
check(/Too many wrong passwords/.test(T.checkAuth('3.3.3.3', 'Nova', 'login', t0 + 30) ?? ''), 'the sixth locks the account for a while, from any address or connection');
check(T.checkAuth('3.3.3.3', 'Nova', 'login', t0 + 20 + 31_000) === null, 'only for 30 seconds at first');
T.noteAuth('2.2.2.2', 'nova', 'login', false, t0 + 40_000);
check(T.checkAuth('2.2.2.2', 'Nova', 'login', t0 + 40_000 + 31_000) !== null && T.checkAuth('2.2.2.2', 'Nova', 'login', t0 + 40_000 + 61_000) === null, 'then each miss doubles the wait (1 minute)');
T.noteAuth('2.2.2.2', 'nova', 'login', true, t0 + 200_000);
check(T.checkAuth('2.2.2.2', 'Nova', 'login', t0 + 200_001) === null, 'a correct password clears it');
for (let i = 0; i < 30; i++) T.noteAuth('9.9.9.9', 'pilot' + i, 'login', false, t0 + i);
check(/your connection/.test(T.checkAuth('9.9.9.9', 'Someone', 'login', t0 + 100) ?? ''), 'one address guessing at many accounts gets paused');
check(T.checkAuth('8.8.8.8', 'Someone', 'login', t0 + 100) === null, 'other addresses are not affected');
for (let i = 0; i < 5; i++) T.noteAuth('7.7.7.7', 'new' + i, 'register', true, t0 + i);
check(/new accounts/.test(T.checkAuth('7.7.7.7', 'new9', 'register', t0 + 10) ?? ''), 'five new accounts an hour per address');
for (let i = 0; i < 20; i++) T.noteAuth('6.6.6.6', 'Nova', 'token', false, t0 + i);
check(T.checkAuth('6.6.6.6', 'Nova', 'login', t0 + 30) === null, 'expired saved logins do not lock anyone out');
check(T.clientIp({ 'x-real-ip': '5.5.5.5' }, '10.0.0.1') === (process.env.RAILWAY_ENVIRONMENT ? '5.5.5.5' : '10.0.0.1'), 'X-Real-IP is only believed behind Railway');

console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
