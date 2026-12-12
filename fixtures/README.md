# Fixtures

`honeyfile.json`, `log-howl.json`, and `host-check.json` are real output captured from the tools with `node scripts/capture-fixtures.mjs` (sibling checkouts by default, or `--tools <dir>`). Rerun it after a tool changes its output. CI also runs it against each tool's main branch, so the adapter tests fail when a tool's output drifts.

The other fixtures are hand-written examples of each tool's documented contract.
