# Skill: Testability Review

Review goal: determine whether the spec can be verified and can guide test case design.

Focus areas:

- Each core requirement has observable acceptance criteria.
- Main paths, exception flows, boundary values, permissions, compatibility, and regression scope are covered.
- Test data, prerequisites, dependent services, and environment configuration are clear.
- Expected results include UI, API response, persisted data, messages, logs, metrics, or other observable changes.
- Required smoke tests, regression checks, rollout validation, and production monitoring are defined.
- No acceptance item relies only on subjective manual judgment without a verification path.

Prioritize issues where there is no test entry point or no clear success criterion.
