# AP17 – CI scope implementation plan (20.12.2026)

Status: preparation, not activated. AP13.2 first. No Codex implementation.

## AP17.3 dependency inventory
Use the actual workspace manifests, lockfile, imports, generated artifacts and test fixtures to derive transitive dependencies and reverse consumers. Record explicit non-import dependencies (SQL, browser fixtures, release scripts, workflow contracts). Unknown dependency or missing inventory means full CI. Existing ci-ulc-scope allowlist remains active until replacement is independently reviewed.

## AP17.4 execution matrix
- DOC: existing inert documentation gate only.
- FAST: exact regular-blob modifications, strict layout proof, affected app and dependency tests/typecheck/build, mandatory release evidence. No automatic exemption for mixed TS files.
- STANDARD: affected app, transitive dependencies and reverse consumers, relevant integration/browser tests. No PostgreSQL exclusion until dependency and persistence impact are proven.
- CRITICAL/full: auth, permissions, persistence, SQL, migrations, backup/restore, privacy, provider, shared security, CI/tooling/classifier, lockfiles, unknown or mixed risk. All existing checks.
- Main: full CI unchanged. No release without current exact-head evidence.
- Classifier changes always full; trusted base classifier or equivalent independently verified mechanism required before enabling skips. Never let a candidate classifier authorize its own exemption.

## AP17.5 duplication investigation
Baseline run 50629575840: PG 255s, quality 152s (failed before build); typecheck 53s, workspace test 52s, verify:repo 40s, ULC PG 36s, historical V24 35s, B36 21s, unrelated app PG 20s. Inspect verify:repo subcommands and B36 command expansion; compare actual test files, environment, flags, fixtures and assertions before deduplication. Repeated filenames alone are not proof. Retain historical tests until replacement coverage demonstrated. No deletions in preparation.

## AP17.6 acceptance and negative tests
Exact HEAD/base/ancestry, empty diff, mode changes, rename/add/delete, symlink, executable, unknown path, missing graph, dependency cycle, shared consumer, mixed risk, SQL/auth, lockfile, workflow/classifier self-change, stale evidence, unresolved findings, invalid CSS comments/strings/URLs/templates. Every uncertain case full. Verify no required job silently disappears; required check names stable. Independent review of final implementation.

## AP17.7 measurement
Use successful full CI baseline and equivalent candidate runs for DOC, FAST, STANDARD, shared and CRITICAL; same runner class/cache state where practical. Record run IDs, exact SHAs, job wall time, end-to-end elapsed time, runner seconds, executed/skipped tests and outcomes. Compare medians of repeated comparable runs only when budget permits; initial paired run is indicative. Target 25–40% PR elapsed-time reduction for eligible changes, hypothesis not guarantee. No degradation of critical coverage or main CI. No background polling.

## Activation
Finish AP13.2, reconcile AP17 branch with current main and release baseline, implement and validate dependency graph and CI routing, independently review exact final HEAD, obtain required operator gates. No deployment or policy activation from this document.

## Manifest inventory – 20.12.2026
18 package manifests inspected on main, recursive tree not truncated. Names below omit @appbasis/ prefix. Declared workspace edges (including dev/peer/optional):

| Package | Direct dependencies |
|---|---|
| app-exercise-catalog-minimal | database, exercise-catalog, identity, permissions |
| app-m3-preview | database, identity, permissions, tasks |
| app-minimal | identity |
| reference | database, identity, permissions, tasks |
| app-tasks-minimal | database, identity, permissions, tasks |
| app-ulc-linz | athletes, countdown, database, exercise-catalog, identity, permissions, training-blocks, training-documentation, training-plans, xlsx |
| app-unterrichtsverwaltung | database, identity, permissions, tasks |
| athletes | xlsx |
| countdown | none |
| exercise-catalog | none |
| tasks | none |
| training-blocks | database |
| training-documentation | database |
| training-plans | database |
| database | none |
| identity | database |
| permissions | database |
| xlsx | none |

Manifest-only reverse consumers: identity/database all seven apps; permissions six; tasks four; exercise-catalog two; other ULC modules and xlsx one. Not a complete execution dependency proof: inspect relative imports, generated sources, fixtures, SQL and tooling before enabling skips. Direct textual .test.mjs/.test.ts path comparison across root package scripts and CI YAML returned no identical normalized paths; indirect script/filter/test discovery overlap remains unverified. No deduplication authorized by this result.
