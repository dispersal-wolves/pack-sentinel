# Honeyfile adapter

Run `honeyfile status <canary> --format json` as the collector. Each entry in its `findings` list (`event`, `severity`, `target`, `message`) becomes a `canary.touched` signal with honeyfile's severity, and correlation immediately opens a canary incident. An intact canary reports no findings and produces no signals. Output from older honeyfile releases, which listed `events` as bare strings, is still accepted.

Do not place credentials or real confidential material in canary files.
