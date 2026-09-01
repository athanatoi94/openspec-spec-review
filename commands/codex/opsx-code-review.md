# /prompts:opsx-code-review

Review code changes against an OpenSpec change.

## Usage

```text
/prompts:opsx-code-review <change-id> [--base <ref>|--staged|--diff <path>]
```

## Instructions

1. Identify the target change id from the user input.
2. Identify the diff source; default to `--base main` when the user does not specify one.
3. Run one of:

Internally run:

```bash
npm run openspec:code-review -- --change <change-id> --base main --skills review-skills --strict
npm run openspec:code-review -- --change <change-id> --staged --skills review-skills --strict
npm run openspec:code-review -- --change <change-id> --diff <path> --skills review-skills --strict
```

4. Summarize the decision, total score, spec alignment gaps, over-implementation risks, and blocking questions.
5. Tell the user to open `openspec/changes/<change-id>/code-review.md` for the full report.

## Gate Rule

If the command exits non-zero, do not merge or finalize the code change until the blocking issues are fixed or the user explicitly overrides the gate.


## Language

For English output, add `--lang en --skills review-skills-en`.
