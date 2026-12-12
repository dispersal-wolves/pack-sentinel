// Regenerate fixtures from the real tools, so adapter tests run against what the tools print today.
// Usage: node scripts/capture-fixtures.mjs [--tools <dir with honeyfile, log-howl, host-check checkouts>] [--out fixtures]
// Defaults to sibling checkouts (..). Set PYTHON to choose the interpreter.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const option = name => { const index = process.argv.indexOf(name); return index > 0 ? process.argv[index + 1] : undefined; };
const tools = resolve(option('--tools') ?? '..');
const out = resolve(option('--out') ?? 'fixtures');
const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');

function run(args, cwd, okCodes = [0]) {
  const result = spawnSync(python, args, { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (!okCodes.includes(result.status)) throw new Error(`${args.join(' ')} exited ${result.status}: ${result.stderr}`);
  return JSON.parse(result.stdout);
}

function save(name, value) {
  writeFileSync(join(out, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
  console.log(`Captured fixtures/${name}.json`);
}

const work = mkdtempSync(join(tmpdir(), 'pack-sentinel-fixtures-'));
try {
  // honeyfile: create a canary, tamper with it, then check it. Exit 1 means "changed".
  const honeyfile = join(tools, 'honeyfile', 'src', 'honeyfile.py');
  const created = spawnSync(python, [honeyfile, 'create', 'canary.txt'], { cwd: work, encoding: 'utf8' });
  if (created.status !== 0) throw new Error(`honeyfile create failed: ${created.stderr}`);
  writeFileSync(join(work, 'canary.txt'), 'tampered\n');
  save('honeyfile', run([honeyfile, 'status', 'canary.txt', '--format', 'json'], work, [1]));

  // log-howl: scan a small sample auth log with two rules: two failed logins and one session.
  writeFileSync(join(work, 'auth.log'), [
    'Jan  1 00:00:01 demo sshd[101]: Failed password for root from 192.0.2.10 port 52144 ssh2',
    'Jan  1 00:00:02 demo sshd[102]: pam_unix(sshd:session): session opened for user wolf',
    'Jan  1 00:00:03 demo sshd[101]: Failed password for root from 192.0.2.10 port 52144 ssh2',
    '',
  ].join('\n'));
  writeFileSync(join(work, 'rules.json'), JSON.stringify({
    files: ['auth.log'],
    rules: [
      { name: 'failed-login', severity: 'warning', pattern: 'failed password|authentication failure' },
      { name: 'new-session', severity: 'notice', pattern: 'session opened' },
    ],
  }));
  save('log-howl', run([join(tools, 'log-howl', 'src', 'log_howl.py'), 'scan', '--config', 'rules.json', '--format', 'json'], work));

  // host-check: a real read-only report of the machine running this script.
  save('host-check', run([join(tools, 'host-check', 'src', 'host_check.py'), '--format', 'json'], work));
} finally {
  rmSync(work, { recursive: true, force: true });
}
