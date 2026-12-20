# AP17 – CI scope implementation plan (20.12.2026)

Status: preparation, not activated. AP13.2 completed (Production run 50648586961, operator 6/6 PASS). No Codex implementation.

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

## Indirect CI dependency findings
- AP10 historical V24 readiness rehearsal invokes p4-three-protected-modules-real-role.postgres.e2e.test.ts, also in ULC test:postgres, but with AP10_V24_READINESS_REHEARSAL=1, maxWorkers=1 and a named test filter. Not proven redundant; retain.
- Current migration gate uses signed Worker and exact event base/head; retain unconditionally.
- Three real Chromium scripts are standalone tooling tests, not inferred by workspace manifests. Retain all until source/fixture coverage verified.
- verify:repo expands into toolchain, modules, apps, migrations, adoption, preview contracts, db check, legacy audit and whitespace. Treat as cross-workspace until each command's dependencies are certified.
- B36 serial contract suite remains required; no demonstrated duplicate elimination.
- Build currently recursive across workspace. Candidate closure is advisory only.
- Root configuration, SQL, generated artifacts, fixtures and tooling are not covered by manifest closure. No certification of complete indirect dependency inventory; all checks remain required.
- Shadow planner and negative fixtures at 2d7e24d96952e0fedaf2f3fd677aaa3bd37e1bd7 remain unexecuted. Next: reconcile current main after AP13.2, run targeted local tests and inspect remaining non-import dependency paths before proposing any actual skip.


## Reconciliation after AP13.2
- Main `2c63723b10211b2b1d7b19e4549546dfe2832206` is the new parent/source base. Preserve all AP13/AP13.1/AP13.2 admission and app changes, especially the exact multi-commit review-base regression. AP17 release exceptions cannot apply when AP13 evidence is present.
- Prior targeted CI 50640671156 PASS on `e0efcf135a0bcb59acd6f61587fcd5e58e9fafb0`; new merged source needs its targeted release-admission tests. The temporary branch-only workflow stays until that proof, then remove before final PR.
- CI routing still unchanged, preview advisory only. Before Main merge, design exact reviewed policy transition from the actual signed AP13.2 production baseline; a tooling-only squash must not strand the next app release. No policy waiver effective before independent exact-HEAD review and operator approval.


## First CI optimization and policy transition
- Reconciliation targeted run 50649722173 PASS. All 18 workspace TypeScript scripts are tsc --noEmit, with no pre/posttypecheck scripts or DB setup. Move both existing Typecheck variants from PostgreSQL job to parallel Quality job, preserving identical commands, scope conditions, checkout and install prerequisites; contract test pins one pair and all other gates. No narrower test scope or workspace closure activation.
- Measured AP13.2 Main CI 50647743374: PG 222s, Quality 150s, Typecheck 45s. Predicted critical job path 195s (~12% shorter); not yet measured. Runner total time unchanged in this estimate.
- AP13.2 release-run signed receipt 8707466160, worker 6a911bf7-0ab4-45a6-91f4-d5e38f228a9d. One-time isolated AP17 policy-only squash permits exact nine paths after this receipt, exact complete reviewed tree and signed baseline, no app/module/schema changes, same AP13 readiness, CRITICAL classification, independent exact-HEAD review and all CI, explicit SHA-bound Production GO. AP17 itself cannot use the layout exception. The separate operator step refreshes the signed source baseline; no DB or Stage change. No automatic release.
- The temporary targeted workflow is excluded from final diff. Manifest shadow planner remains non-activating. Broader workspace routing and deduplication are deferred until complete dependency/coverage proof; this avoids speculative skips.
