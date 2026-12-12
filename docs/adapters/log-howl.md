# Log Howl adapter

Run `log-howl scan --config <rules.json> --format json` as the collector. Each alert in its `findings` list becomes a `log.<rule>` signal: the redacted log line is the summary, the alert time is the observation time, and Log Howl severities map as `warning` to medium and `notice` to low. Keep excerpts short and configure upstream redaction for logs that may contain session identifiers or personal data.

Pack Sentinel adds deduplication across repeated rule matches.
