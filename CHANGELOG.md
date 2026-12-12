# Changelog

## Unreleased

- Honeyfile adapter reads the `findings` that `honeyfile status --format json` prints and no longer crashes on its string `events`.
- Host Check signals use the check's `summary`, so they no longer show a blank summary when `detail` is empty.
- Log Howl has its own adapter for `log-howl scan --format json`, one signal per alert.
- Honeyfile, Log Howl, and Host Check fixtures are real tool output from `scripts/capture-fixtures.mjs`, and CI checks the adapters against each tool's main branch.

## 0.1.0

- Introduces the local collector scheduler, normalized signal store, deterministic correlation, and incident lifecycle.
- Includes first-party Dispersal Wolves adapters, dashboard, versioned HTTP API, exports, retention, and audit history.
- Provides container and Linux service packaging with privacy-safe demo data.
