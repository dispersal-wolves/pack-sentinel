import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adapt } from '../src/adapters.ts';

const fixtures = process.env.PACK_SENTINEL_FIXTURES ?? 'fixtures';
const load = (file: string): unknown => JSON.parse(readFileSync(`${fixtures}/${file}.json`, 'utf8'));
const context = (collector: string) => ({ collector, host: 'fixture' });

// honeyfile, log-howl and host-check fixtures are real tool output from scripts/capture-fixtures.mjs.
// CI regenerates them from each tool's main branch, so a change in a tool's output fails here.
const captured = ['honeyfile', 'log-howl', 'host-check'];

for (const [file, adapter] of [['open-ports','open-ports'],['file-watch','file-watch'],['secret-sweep','secret-sweep'],['container-check','container-check'],['ssh-guard','ssh-guard'],['firewall-kit','firewall-kit']] as const) {
  test(`${file} fixture remains compatible`, () => { assert.ok(adapt(adapter, JSON.parse(readFileSync(`fixtures/${file}.json`, 'utf8')), context(file)).length > 0); });
}

for (const name of captured) {
  test(`${name} real output declares its schema`, () => {
    assert.match(String((load(name) as { schema?: unknown }).schema), new RegExp(`^dispersal-wolves/${name}(-[a-z]+)?/v\\d+$`));
  });
  test(`${name} real output gives every signal a title and summary`, () => {
    for (const signal of adapt(name, load(name), context(name))) {
      assert.ok(signal.title.trim(), `${name} signal has a blank title`);
      assert.ok(signal.summary.trim(), `${name} signal has a blank summary`);
    }
  });
}

test('honeyfile real output becomes critical canary signals', () => {
  const report = load('honeyfile') as { findings: Array<{ event: string; message: string }> };
  const signals = adapt('honeyfile', report, context('honeyfile'));
  assert.equal(signals.length, report.findings.length);
  assert.ok(signals.length > 0);
  for (const [index, signal] of signals.entries()) {
    assert.equal(signal.kind, 'canary.touched');
    assert.equal(signal.severity, 'critical');
    assert.match(signal.title, /canary\.txt/);
    assert.equal(signal.summary, report.findings[index].message);
  }
});

test('log-howl real output becomes one signal per alert', () => {
  const report = load('log-howl') as { summary: { alerts: number }; findings: Array<{ rule: string; message: string }> };
  const signals = adapt('log-howl', report, context('log-howl'));
  assert.equal(signals.length, report.summary.alerts);
  assert.deepEqual(signals.map(signal => signal.kind), report.findings.map(alert => `log.${alert.rule}`));
  assert.deepEqual(signals.map(signal => signal.summary), report.findings.map(alert => alert.message));
  assert.equal(signals.find(signal => signal.kind === 'log.failed-login')?.severity, 'medium');
  assert.equal(new Set(signals.map(signal => signal.fingerprint)).size, signals.length);
});

test('host-check real output keeps every non-passing check', () => {
  const report = load('host-check') as { findings: Array<{ check: string; status: string; summary: string }> };
  const open = report.findings.filter(finding => finding.status !== 'pass');
  const signals = adapt('host-check', report, context('host-check'));
  assert.deepEqual(signals.map(signal => signal.kind), open.map(finding => `host.${finding.check}`));
  for (const [index, signal] of signals.entries()) assert.ok(signal.summary.startsWith(open[index].summary));
});
