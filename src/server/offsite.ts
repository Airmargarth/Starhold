// Off-volume backups: copies the saves to any S3-compatible bucket (a Railway bucket, AWS S3, Cloudflare R2, MinIO...).
// Off unless configured. A Railway bucket's own variables work as they are (BUCKET, ENDPOINT, REGION, ACCESS_KEY_ID,
// SECRET_ACCESS_KEY); for anything else use the BACKUP_S3_* names. No SDK needed: requests are signed here (AWS SigV4).
import { createHash, createHmac } from 'node:crypto';

const env = process.env;
export const offsite = {
  bucket: env.BACKUP_S3_BUCKET || env.BUCKET || '',
  endpoint: (env.BACKUP_S3_ENDPOINT || env.ENDPOINT || '').replace(/\/+$/, ''),
  region: env.BACKUP_S3_REGION || env.REGION || 'auto',
  key: env.BACKUP_S3_ACCESS_KEY_ID || env.ACCESS_KEY_ID || '',
  secret: env.BACKUP_S3_SECRET_ACCESS_KEY || env.SECRET_ACCESS_KEY || '',
  /** Older buckets want https://endpoint/bucket/key instead of https://bucket.endpoint/key. */
  pathStyle: env.BACKUP_S3_PATH_STYLE === '1',
  prefix: (env.BACKUP_S3_PREFIX ?? 'starhold/').replace(/^\/+/, ''),
};
export const offsiteOn = () => !!(offsite.bucket && offsite.endpoint && offsite.key && offsite.secret);

const sha256 = (d: string | Buffer) => createHash('sha256').update(d).digest('hex');
const hmac = (k: string | Buffer, d: string) => createHmac('sha256', k).update(d).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** Signs one request (AWS Signature Version 4) and returns the headers to send. Exported for the test vector check. */
export function sign(o: { method: string; host: string; path: string; headers: Record<string, string>; body: string | Buffer; region: string; key: string; secret: string; date: Date }) {
  const amz = o.date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), day = amz.slice(0, 8);
  const payload = sha256(o.body);
  const h: Record<string, string> = { ...o.headers, host: o.host, 'x-amz-content-sha256': payload, 'x-amz-date': amz };
  const names = Object.keys(h).map(k => k.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const canonical = [o.method, o.path.split('/').map(enc).join('/'), '', names.map(n => `${n}:${lower[n]}\n`).join(''), names.join(';'), payload].join('\n');
  const scope = `${day}/${o.region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha256(canonical)].join('\n');
  const kSign = hmac(hmac(hmac(hmac('AWS4' + o.secret, day), o.region), 's3'), 'aws4_request');
  const sig = createHmac('sha256', kSign).update(toSign).digest('hex');
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${o.key}/${scope}, SignedHeaders=${names.join(';')}, Signature=${sig}` };
}

/** Uploads one file's contents under the backup prefix. Resolves to true when the bucket accepted it. */
export async function putBackup(name: string, body: string | Buffer): Promise<boolean> {
  if (!offsiteOn()) return false;
  const base = new URL(offsite.endpoint);
  const host = offsite.pathStyle ? base.host : `${offsite.bucket}.${base.host}`;
  const path = (offsite.pathStyle ? `/${offsite.bucket}/` : '/') + offsite.prefix + name;
  const headers = sign({ method: 'PUT', host, path, headers: { 'content-type': 'application/json' }, body, region: offsite.region, key: offsite.key, secret: offsite.secret, date: new Date() });
  delete (headers as Record<string, string>).host; // fetch sets it
  try {
    const res = await fetch(`${base.protocol}//${host}${path.split('/').map(enc).join('/')}`, { method: 'PUT', headers, body: typeof body === 'string' ? body : new Uint8Array(body), signal: AbortSignal.timeout(30000) });
    if (!res.ok) console.error(`Off-site backup of ${name} failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.ok;
  } catch (err) { console.error(`Off-site backup of ${name} failed:`, (err as Error).message); return false; }
}
