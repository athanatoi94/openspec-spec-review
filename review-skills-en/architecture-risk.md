# Skill: Architecture Risk Review

Review goal: determine whether the technical design can safely enter implementation.

Focus areas:

- The main architecture is closed-loop, with clear module responsibilities and boundaries.
- API, MQ, callback, scheduled job, and other contracts define inputs, outputs, errors, and compatibility strategy.
- State machines include initial states, terminal states, exception states, retries, idempotency, and concurrency handling.
- Data models explain uniqueness, indexes, field semantics, historical data, migration, and consistency strategy.
- Failure recovery covers compensation, rollback, replay, manual intervention, and operational troubleshooting.
- Performance bottlenecks, capacity limits, hot spots, and external dependency risks are identified.

Separate must-fix design gaps from implementation-stage focus areas.
