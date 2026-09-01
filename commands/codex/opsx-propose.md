# /prompts:opsx-propose

Create or continue an OpenSpec change for the user's request.

1. Inspect the repository architecture and existing OpenSpec conventions.
2. Create `openspec/changes/<change-id>/` with proposal, design, specs, and tasks as required by the configured schema.
3. Record minimal diff scope and an ID/MX/PH country impact matrix.
4. Do not modify production code during this prompt.

After the artifacts are ready, ask the user to review them before running `/prompts:opsx-apply`.
