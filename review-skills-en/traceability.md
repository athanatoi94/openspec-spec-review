# Skill: Traceability Review

Review goal: check whether requirements, design, tasks, and tests form a traceable chain.

Focus areas:

- Each requirement can map to a design decision or implementation task.
- Each design decision explains the related business goal or constraint.
- Each task has a requirement source, preventing AI over-implementation.
- Each acceptance criterion has a test case or verification method.
- There are no broken links such as uncovered requirements, source-less tasks, or assertion-less tests.
- Lightweight identifiers such as requirement_id, decision_id, task_id, and test_id are considered when useful.

Provide concrete examples of missing links instead of generic advice.
