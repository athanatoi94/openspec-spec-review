# /prompts:opsx-ci

Run deterministic CI checks for an approved OpenSpec change.

The developer-facing command is `/prompts:opsx-ci <change-id>`.

Internally run:

```bash
npm run openspec:ci -- --change <change-id> --profile customerprod --strict
```

The command writes `openspec/changes/<change-id>/ci-report.json` and fails when plan approval is missing or tests fail.
