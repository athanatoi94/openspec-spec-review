---
description: Compatibility alias for OpenSpec spec review
argument-hint: <change-id> [requirement|technical|testcase]
---

Review OpenSpec change `$ARGUMENTS` before implementation. Prefer `/opsx:spec_review` for new workflows.

Run:

```bash
npm run openspec:spec-review -- --change <change-id> --flow <flow> --skills review-skills --strict
```

Default `<flow>` to `requirement` when omitted.

Summarize:

- Decision and total score
- Failed or warning quality gates
- Blocking and freeze questions
- Full report path

Do not implement until the review gate passes or the user explicitly overrides it.

For English output, add `--lang en --skills review-skills-en`.
