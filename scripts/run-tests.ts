// Runs every check: the typecheck, the offline sims, and (with --net) the network tests against a throwaway server.
// Usage: npm test            (typecheck + offline sims)
//        npm run test:net    (also starts a server on a spare port and runs the bot, social and craft tests)
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const SIMS = ['campaign', 'caves', 'saves', 'hud', 'tanks', 'story', 'jobs', 'qol', 'world', 'umbra', 'forge', 'expansion', 'rares', 'ranged', 'boss'];
const NET = ['bot-test', 'social-test', 'craft-test'];
const net = process.argv.includes('--net');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));

const results: { name: string; ok: boolean; secs: number }[] = [];
function run(name: string, cmd: string, args: string[], env: Record<string, string> = {}) {
  const t0 = Date.now();
  process.stdout.write(`\n=== ${name}\n`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, NO_WORLD_BOSS: '1', ...env } });
  const ok = r.status === 0;
  results.push({ name, ok, secs: (Date.now() - t0) / 1000 });
  return ok;
}
const tsx = (file: string, env?: Record<string, string>) => run(file, 'npx', ['tsx', `scripts/${file}.ts`], env);

if (!only.length) run('typecheck', 'npx', ['tsc', '--noEmit']);
for (const s of SIMS) if (!only.length || only.includes(s)) tsx(`${s}-sim`);

if (net) {
  const dir = mkdtempSync(join(tmpdir(), 'starhold-net-'));
  const port = String(20000 + Math.floor(Math.random() * 20000));
  const url = `ws://localhost:${port}/ws`;
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], { env: { ...process.env, DATA_DIR: dir, PORT: port, NO_WORLD_BOSS: '1', REGISTERS_PER_HOUR: '1000' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('server did not start')), 30000);
      server.stdout!.on('data', d => { if (String(d).includes(port)) { clearTimeout(t); res(); } });
      server.once('exit', c => rej(new Error('server exited with ' + c)));
    });
    // craft-test signs in as an existing pilot, so make one (a local test account on the throwaway server)
    await new Promise<void>(res => {
      const ws = new WebSocket(url);
      ws.on('open', () => ws.send(JSON.stringify({ t: 'auth', mode: 'register', name: 'Nova', pass: 'secret123' })));
      ws.on('message', d => { const m = JSON.parse(String(d)); if (m.t === 'welcome' || m.t === 'authFail') { ws.close(); res(); } });
    });
    for (const t of NET) tsx(t, { URL: url });
  } finally {
    // let it save and exit before its folder goes
    if (server.exitCode === null) await new Promise(res => { server.once('exit', res); server.kill('SIGTERM'); setTimeout(() => { server.kill('SIGKILL'); res(null); }, 5000); });
    rmSync(dir, { recursive: true, force: true });
  }
}

console.log('\n' + results.map(r => `${r.ok ? 'pass' : 'FAIL'}  ${r.name.padEnd(16)} ${r.secs.toFixed(1)}s`).join('\n'));
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `\n${failed} failed` : `\nall ${results.length} passed`);
process.exit(failed ? 1 : 0);
