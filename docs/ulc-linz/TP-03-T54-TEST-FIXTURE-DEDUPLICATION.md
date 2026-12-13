# TP-03 – three immutable T54 test snapshots, one canonical source

Base `7eee65bd7b120ddbf5c7ccd76d63a2e14acbba72`: verified using Git **blob SHA** equality. Three files in
`tooling/ulc-linz-t54-fixtures/` are byte-identical to their existing,
actively tested counterparts in `apps/ulc-linz/test/k03b-t54-*.test.ts`:

- `exercise-options-lifecycle.test.ts` – Git blob `f2c917064a14f9e3518221a139ffdd4fef5cdc9b`, 5445 bytes.
- `training-block-category-gate.test.ts` – Git blob `42c3963b97ed673a0744efc6179cef0aa2d804c7`, 3816 bytes.
- `standard-module-inactive-duplicates.test.ts` – Git blob `3eaf835e1b5faf02e57709218cdd7c7ebc7e659b`, 3089 bytes.

**Change:** delete those three duplicates (12,350 bytes), retain canonical
tests. Two historical offline-only T54 build consumers copy the exact original
bytes through a shared helper. That helper fail-closes on Git blob mismatch
before copying into disposable build roots. An existing T54 test suite gains
regression coverage for byte equality, checksum mismatch and no reintroduction.

**Unchanged:** signed T52/T54 provenance, T54 runtime/exercise-catalog tests,
all protected current Stage/Production workflows, live app code, schemas,
migration proposals, release manifests, access control, secrets, backups.
No Cloudflare, Neon, SQL or deployment action. The prior one-shot Stage
release is historical and cannot be invoked through an active workflow.

Only a separate explicit `TP-03 SOURCE MERGE GO` may integrate this PR after
the full final-HEAD PR CI and an independent review have passed.
