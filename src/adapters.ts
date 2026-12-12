import type { SignalInput } from './domain.ts';

export interface AdapterContext { collector: string; host: string }
export type Adapter = (value: unknown, context: AdapterContext) => SignalInput[];

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('collector output must be a JSON object');
  return value as Record<string, unknown>;
}

function array(value: unknown, key?: string): unknown[] {
  if (Array.isArray(value)) return value;
  const record = object(value);
  const candidate = key ? record[key] : undefined;
  if (!Array.isArray(candidate)) throw new Error(key ? `collector output has no ${key} array` : 'collector output must be an array');
  return candidate;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** The first value that is a non-blank string: tools often write "" for an absent field. */
function firstText(...values: unknown[]): string {
  for (const value of values) if (typeof value === 'string' && value.trim()) return value;
  return '';
}

function baseName(value: string): string {
  return value.split(/[\\/]/).pop() || value;
}

function level(value: unknown): SignalInput['severity'] {
  const normalized = text(value, 'medium').toLowerCase();
  if (normalized === 'critical' || normalized === 'high' || normalized === 'medium' || normalized === 'low' || normalized === 'info') return normalized;
  if (normalized === 'warn' || normalized === 'warning') return 'medium';
  if (normalized === 'notice') return 'low';
  if (normalized === 'fail' || normalized === 'error') return 'high';
  return 'info';
}

const generic: Adapter = (value, context) => array(value, 'findings').map((entry, index) => {
  const finding = object(entry);
  return {
    source: context.collector,
    kind: firstText(finding.kind, finding.check) || 'finding',
    title: firstText(finding.title, finding.message) || `Finding ${index + 1}`,
    summary: firstText(finding.summary, finding.detail, finding.message) || 'Collector reported a finding',
    severity: level(finding.severity ?? finding.status), host: context.host,
    evidence: finding, tags: [context.collector],
  };
});

const openPorts: Adapter = (value, context) => {
  const record = object(value);
  const listeners = Array.isArray(record.listeners) ? record.listeners : Array.isArray(value) ? value : [];
  const added = Array.isArray(record.added) ? record.added : listeners;
  return added.map(entry => {
    const listener = object(entry);
    const address = text(listener.address, 'unknown');
    const port = String(listener.port ?? '?');
    const protocol = text(listener.protocol, 'tcp');
    return {
      source: context.collector, kind: 'network.listener.added', title: `New ${protocol.toUpperCase()} listener on ${port}`,
      summary: `${address}:${port} is accepting connections`, severity: address.startsWith('127.') || address === '::1' ? 'low' : 'medium',
      host: context.host, evidence: listener, tags: ['network', 'listener'], fingerprint: `${context.host}:${protocol}:${address}:${port}`,
    };
  });
};

const fileWatch: Adapter = (value, context) => array(value, 'changes').map(entry => {
  const change = object(entry);
  const path = text(change.path, 'unknown path');
  const type = text(change.kind, text(change.change, 'changed'));
  return {
    source: context.collector, kind: `file.${type}`, title: `File ${type}: ${path}`,
    summary: `Integrity baseline reports ${type}`, severity: type === 'removed' ? 'high' : 'medium', host: context.host,
    evidence: change, tags: ['filesystem', 'integrity'], fingerprint: `${context.host}:${type}:${path}`,
  };
});

const hostCheck: Adapter = (value, context) => {
  const record = object(value);
  return array(record, 'findings').filter(entry => text(object(entry).status) !== 'pass').map(entry => {
    const finding = object(entry);
    // host-check writes the headline in `summary` and optional context in `detail` (often "").
    const check = firstText(finding.check) || 'posture';
    const headline = firstText(finding.summary, finding.message);
    return {
      source: context.collector, kind: `host.${check}`,
      title: firstText(finding.title, headline) || `Host check: ${check}`,
      summary: [headline, firstText(finding.detail)].filter(Boolean).join(' ') || 'Host posture requires attention',
      severity: level(finding.status), host: context.host, evidence: finding, tags: ['host', 'posture'],
    };
  });
};

const secretSweep: Adapter = (value, context) => array(value, 'findings').map(entry => {
  const finding = object(entry);
  return {
    source: context.collector, kind: 'secret.detected', title: `Potential secret in ${text(finding.file, 'repository')}`,
    summary: text(finding.rule, text(finding.type, 'Secret pattern detected')), severity: level(finding.severity ?? 'high'),
    host: context.host, evidence: { ...finding, match: undefined }, tags: ['secret', 'repository'],
  };
});

// honeyfile `status --format json` and `watch` write `findings` objects; older releases wrote
// only `events` as bare strings ("content_changed"), so accept both.
const honeyfile: Adapter = (value, context) => {
  const record = object(value);
  const entries = Array.isArray(record.findings) ? record.findings : array(record, 'events');
  const reportTarget = baseName(firstText(record.target));
  return entries.map(entry => {
    const event = typeof entry === 'string' ? { event: entry } : object(entry);
    const name = firstText(event.event, event.action) || 'changed';
    const target = firstText(event.target, reportTarget, event.path) || 'unknown canary';
    return {
      source: context.collector, kind: 'canary.touched', title: `Canary ${name.replaceAll('_', ' ')}: ${target}`,
      summary: firstText(event.message) || 'A monitored canary changed', severity: level(event.severity ?? 'critical'),
      host: context.host, evidence: event, tags: ['canary', 'filesystem'],
    };
  });
};

// log-howl `scan --format json`: one finding per alert, with rule, severity, source and a redacted message.
const logHowl: Adapter = (value, context) => array(value, 'findings').map(entry => {
  const alert = object(entry);
  const rule = firstText(alert.rule, alert.kind) || 'match';
  const source = firstText(alert.source) || 'log';
  const message = firstText(alert.message, alert.summary, alert.detail) || 'A log rule matched';
  return {
    source: context.collector, kind: `log.${rule}`, title: firstText(alert.title) || `${rule} in ${source}`,
    summary: message, severity: level(alert.severity), observedAt: firstText(alert.time) || undefined,
    host: context.host, evidence: alert, tags: ['log', rule], fingerprint: `${context.host}:${context.collector}:${source}:${rule}:${message}`,
  };
});

const adapters: Record<string, Adapter> = {
  generic, 'open-ports': openPorts, 'file-watch': fileWatch, 'host-check': hostCheck,
  'secret-sweep': secretSweep, honeyfile,
  'container-check': generic, 'log-howl': logHowl, 'ssh-guard': generic, 'firewall-kit': generic,
};

export function adapt(name: string, value: unknown, context: AdapterContext): SignalInput[] {
  const adapter = adapters[name];
  if (!adapter) throw new Error(`unknown adapter: ${name}`);
  return adapter(value, context);
}

export function adapterNames(): string[] { return Object.keys(adapters).sort(); }
