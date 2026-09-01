# customerprod reference

- Java 8 and Maven multi-module project.
- Main modules: `api`, `biz`, `repository`, `itl`, `plugins`, `dal`, `bootstrap`, `test`.
- Preferred business flow: `api/application -> app -> service -> repository -> itl`.
- App orchestrates use cases and protocol-to-command mapping.
- Service owns atomic capabilities and internal results.
- Repository owns database/downstream access and ITL mapping.
- Country selection uses `app.country.code`: `ID`, `MX`, `PH`.
- Avoid hardcoded country conditionals in services; use ability, display, repository, or conditional beans already defined by project rules.
- Root Maven properties currently allow skipped tests; CI must explicitly disable skipping.
- Canonical test command: `mvn -pl test -am test -DskipTests=false -DisSkipUnitTest=false -DisSkipIntegrationTest=false`.
- Inspect `.cursor/rules` only as repository policy files; Codex does not need Cursor installed to use them.
