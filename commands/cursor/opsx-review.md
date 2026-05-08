# opsx-review

Compatibility alias for `opsx-spec-review`.

## Usage

```text
/opsx-review <change-id> [requirement|technical|testcase]
```

Prefer `/opsx-spec-review` for new workflows.

Run:

```bash
npm run openspec:spec-review -- --change <change-id> --flow <flow> --skills review-skills --strict
```

For English output, add `--lang en --skills review-skills-en`.
