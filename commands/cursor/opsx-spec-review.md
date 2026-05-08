# opsx-spec-review

Review an OpenSpec design spec before implementation.

## Usage

```text
/opsx-spec-review <change-id> [requirement|technical|testcase]
```

## Instructions

1. Identify the target change id from the user input.
2. Identify the review flow; default to `requirement` if omitted.
3. Run:

```bash
npm run openspec:spec-review -- --change <change-id> --flow <flow> --skills review-skills --strict
```

4. Summarize the decision, total score, failed/warn quality gates, and blocking questions.
5. Tell the user to open `openspec/changes/<change-id>/spec-review.md` for the full report.

For English output, add `--lang en --skills review-skills-en`.
