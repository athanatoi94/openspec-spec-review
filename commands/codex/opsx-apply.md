# /prompts:opsx-apply

Implement an approved OpenSpec change.

1. Read proposal, design, specs, tasks, and relevant repository rules.
2. Treat running this prompt as the solo developer's decision to accept the current plan and begin implementation.
3. Keep the diff minimal and within the approved files/modules/country scope.
4. Stop and update OpenSpec if ID/MX/PH impact, API contracts, schema, or module scope expands.
5. Implement tasks, run targeted checks where possible, and update task status.

Do not merge or claim completion without running `/prompts:opsx-ci` and `/prompts:opsx-code-review`.
