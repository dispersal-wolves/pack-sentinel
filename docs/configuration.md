# Configuration

Configuration is a JSON document. Start from `config/example.json`.

| Field | Default | Meaning |
| --- | --- | --- |
| `database` | `.pack-sentinel/pack-sentinel.db` | SQLite database path |
| `bind` | `127.0.0.1` | HTTP bind address |
| `port` | `7331` | HTTP port |
| `apiToken` | unset | Bearer token; required beyond loopback |
| `retentionDays` | `30` | Age at which unreferenced signals can be pruned |
| `dedupeWindowSeconds` | `300` | Time during which matching fingerprints are ignored |
| `maxConcurrentCollectors` | `2` | Maximum active child processes |
| `webhooks` | `[]` | Incident notifications; see [webhooks](webhooks.md) |

Each collector defines an identifier, executable, argument array, adapter, interval, timeout, and optional working directory or environment additions. Commands are never interpreted by a shell.

A collector run fails when its exit code is not `0`. Some tools report findings with a non-zero exit code: `honeyfile status` exits 1 when a canary changed, and `host-check --strict` exits 1 when there are warnings. List those codes in the collector's optional `successExitCodes`, for example `[0, 1]`, so their report is still read. Any other exit code still fails the run.

```json
{"id": "canary", "command": "honeyfile", "args": ["status", "/srv/canary.txt", "--format", "json"], "adapter": "honeyfile", "successExitCodes": [0, 1], "enabled": true, "intervalSeconds": 60, "timeoutSeconds": 10}
```

Environment values in configuration may contain secrets. Keep the file outside source control and limit its filesystem permissions.
