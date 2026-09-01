---
name: opsx-minimal-change
description: Guide Codex to plan, implement, test, and review the smallest safe repository change. Use for OpenSpec changes, backend code edits, multi-country services, API or database work, and any task where compatibility and low regression risk matter.
---

# OPSX Minimal Change

Apply “less is more” throughout the change lifecycle. Preserve existing behavior, architecture, country routing, and public contracts unless the approved OpenSpec explicitly requires otherwise.

## Non-negotiable rules

- Inspect before editing: read the relevant OpenSpec artifacts, repository rules, module boundaries, and existing tests.
- Define the smallest file/module scope that can satisfy the request. Do not perform opportunistic refactors, formatting sweeps, dependency upgrades, renames, or cleanup.
- Prefer one focused patch over abstractions. Reuse existing patterns before introducing helpers, frameworks, or new dependencies.
- Treat `ID`, `MX`, and `PH` as separate behavior surfaces. Do not change shared code when a country-gated extension or existing hook is sufficient.
- Preserve API, database, MQ, error, logging, and configuration compatibility. Flag any unavoidable contract change before implementation.
- Change one concern at a time. After each meaningful edit, run the narrowest relevant check.
- Never claim success without test evidence. Never hide failures by skipping tests or weakening assertions.
- Stop when the requested behavior is implemented and verified. Do not keep improving unrelated code.

## OpenSpec workflow

Use the Codex commands:

1. `/prompts:opsx-propose <change-id>`: create proposal, design, specs, and tasks. Do not edit production code.
2. `/prompts:opsx-spec-review <change-id> technical`: optional AI design review.
3. `/prompts:opsx-apply <change-id>`: accept the current plan and implement only approved tasks.
4. `/prompts:opsx-ci <change-id>`: run deterministic tests and safety checks.
5. `/prompts:opsx-code-review <change-id>`: compare the diff with the approved OpenSpec.

Human review and merge remain mandatory. Multi-person plan approval belongs to the repository PR/DevOps platform, not a local acknowledgement file.

## Scope gate

Before implementation, write down:

```text
Goal:
In-scope files/modules:
Out-of-scope files/modules:
Country impact: ID / MX / PH
API or schema impact:
Required tests:
Rollback:
```

If implementation discovers a new country, shared API, schema, dependency, or module impact, pause and update OpenSpec before continuing.

## Review checklist

- Is every changed file necessary?
- Can any new code be replaced by an existing pattern?
- Did the diff preserve App/Service/Repository direction?
- Did it avoid hardcoded country branches where an ability/display extension exists?
- Are retries, timeouts, idempotency, concurrency, and partial failures addressed where relevant?
- Are sensitive values absent from logs and test fixtures?
- Do tests prove the requested behavior and important negative paths?
- Is the rollback path clear?

## References

Read [customerprod.md](references/customerprod.md) only when working in the customerprod repository or another Java multi-country service with similar layering.
