# /prompts:opsx-review

Compatibility alias for `/prompts:opsx-spec-review`.

## Usage

```text
/prompts:opsx-review <change-id> [requirement|technical|testcase]
```

## Instructions

1. Identify the target change id from the user input.
2. Identify the review flow; default to `requirement` if omitted.
3. Prefer `/prompts:opsx-spec-review` for new workflows. For compatibility, run:

```bash
npm run openspec:spec-review -- --change <change-id> --flow <flow> --skills review-skills --strict
```

4. Summarize the decision, total score, failed/warn quality gates, and blocking questions.
5. Tell the user to open `openspec/changes/<change-id>/spec-review.md` for the full report.

## Gate Rule

If the command exits non-zero, do not proceed to implementation. Ask the user to update the spec first.


## Language

For English output, add `--lang en --skills review-skills-en`.
