# @business-orbit/opsx-review

OpenSpec-style AI review gates for Spec Coding workflows.

It provides two focused gates:

- `/opsx:spec_review`: reviews an OpenSpec design spec before implementation.
- `/opsx:code_review`: reviews code changes against the approved OpenSpec change.

Both gates produce:

- structured JSON for machines and CI
- Markdown reports for humans and PR comments
- quality gates with decision, scores, risks, evidence, owners and close conditions

## Requirements

- Node.js 18+
- Local `codex` CLI available in `PATH`
- Run `codex login` first if your local Codex CLI is not authenticated
- An OpenSpec-style project with `openspec/changes/<change-id>/`

## Quick Use

Run spec review without installing:

```bash
npx @business-orbit/opsx-review spec_review --change add-dark-mode --flow requirement --skills review-skills
```

Run code review against a git range:

```bash
npx @business-orbit/opsx-review code_review --change add-dark-mode --base main --skills review-skills
```

Install into your project:

```bash
npm install -D @business-orbit/opsx-review
npx opsx-review init
```

Then run:

```bash
npm run openspec:spec-review -- --change add-dark-mode --flow requirement --skills review-skills
npm run openspec:code-review -- --change add-dark-mode --base main --skills review-skills
```

## Slash Commands

After `opsx-review init`, Codex and Claude command templates are installed:

```text
/opsx:spec_review <change-id> [requirement|technical|testcase]
/opsx:code_review <change-id> [--base <ref>|--staged|--diff <path>]
```

`/opsx:review` remains as a compatibility alias for spec review.

## Spec Review

Review an OpenSpec change before implementation:

```bash
opsx-review spec_review --change <change-id> --flow requirement
opsx-review spec_review --change <change-id> --flow technical --project-path .
opsx-review spec_review --change <change-id> --flow testcase
```

Review standalone files:

```bash
opsx-review spec_review --file docs/prd.md --flow requirement
```

Default outputs for `--change <id>`:

```text
openspec/changes/<change-id>/spec-review.json
openspec/changes/<change-id>/spec-review.md
```

## Code Review

Review code changes against an OpenSpec change:

```bash
opsx-review code_review --change <change-id> --base main
opsx-review code_review --change <change-id> --base main --head feature/add-dark-mode
opsx-review code_review --change <change-id> --staged
opsx-review code_review --change <change-id> --diff /path/to/change.diff
```

Default behavior without `--base`, `--staged`, or `--diff` is `git diff HEAD`.

Default outputs for `--change <id>`:

```text
openspec/changes/<change-id>/code-review.json
openspec/changes/<change-id>/code-review.md
```

## CI Gates

Use strict mode to fail unless the decision is `准入`:

```bash
opsx-review spec_review --change "$CHANGE_ID" --flow requirement --skills review-skills --strict
opsx-review code_review --change "$CHANGE_ID" --base origin/main --skills review-skills --strict
```

## Init

```bash
opsx-review init
```

This writes the following into the target project:

```text
review-skills/*.md
.codex/prompts/opsx-review.md
.codex/prompts/opsx-spec-review.md
.codex/prompts/opsx-code-review.md
.claude/commands/opsx-review.md
.claude/commands/opsx-spec-review.md
.claude/commands/opsx-code-review.md
openspec/OPSX_REVIEW.md
package.json scripts.openspec:review
package.json scripts.openspec:spec-review
package.json scripts.openspec:code-review
```

## Options

```text
spec_review          Review OpenSpec documents before implementation.
code_review          Review code changes against an OpenSpec change.
--change <id>        Review openspec/changes/<id> as one spec bundle.
--file <path>        Review a single markdown/text file. Can be repeated for spec_review.
--root <dir>         Target project root. Defaults to current working directory.
--flow <flow>        requirement, technical, testcase, or Chinese flow name.
--skills <dir>       Append markdown files in a skills directory.
--project-path <dir> Add target project context for technical spec review.
--diff <path>        Read a pre-generated diff file for code_review.
--base <ref>         Git base ref for code_review. Defaults to HEAD when omitted.
--head <ref>         Git head ref for code_review. Used with --base.
--staged             Review staged changes with git diff --cached.
--out <path>         Write structured JSON result.
--report <path>      Write markdown report. Defaults beside JSON output.
--strict             Exit 1 unless decision is 准入.
```

## Publishing

Before publishing:

```bash
npm run check
npm pack --dry-run
```

Publish as public scoped package:

```bash
npm publish --access public
```

Before public release, update `package.json` with your real npm scope, author and license.
