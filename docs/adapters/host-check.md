# Host Check adapter

Run `host-check --format json` as the collector. Passing Host Check findings are omitted. Warnings, failures, and unknown results become posture signals using the check name as their stable kind: Host Check's `summary` is the signal title, and the signal summary adds its `detail` when there is one.

Recommended interval: fifteen to sixty minutes, depending on host sensitivity.
