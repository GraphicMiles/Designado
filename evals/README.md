# Designado Evals

Lightweight behavioral test cases (`cases.json`) to verify that agents actually follow `designado` rules instead of falling back to generic AI defaults.

## How to run

1. Run a case's `prompt` **with** the listed skill loaded (and optionally once without it as a baseline).
2. Inspect the generated code and rendered UI against every item in `expected` and `forbidden`.
3. Where UI code is produced, also run `node scripts/audit-ui.mjs <output>` and check `0` errors.
4. Any triggered `forbidden` item is a skill failure — tighten the corresponding rule (or add a check to `scripts/audit-ui.mjs`) using `learntaste.md`.

## Validating the suite

```bash
node scripts/check-skills.mjs
```
