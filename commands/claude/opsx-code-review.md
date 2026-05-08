---
description: Review code changes against an OpenSpec change
argument-hint: <change-id> [--base <ref>|--staged|--diff <path>]
---

Review code changes for OpenSpec change `$ARGUMENTS`.

Run one of:

```bash
npm run openspec:code-review -- --change <change-id> --base main --skills review-skills --strict
npm run openspec:code-review -- --change <change-id> --staged --skills review-skills --strict
npm run openspec:code-review -- --change <change-id> --diff <path> --skills review-skills --strict
```

Default to `--base main` when no diff source is specified.

Summarize:

- Decision and total score
- Spec alignment gaps and over-implementation risks
- Failed or warning quality gates
- Blocking and freeze questions
- Full report path

Do not merge or finalize until the code review gate passes or the user explicitly overrides it.

For English output, add `--lang en --skills review-skills-en`.
