# TP-02 – T52 overlay deduplication (SOURCE ONLY)

## Verified evidence at base `83cd959da4db70640630aabaae1b77b876b3f999`

An exact Git *blob-SHA* comparison on the current main tree found 14 archived
T52 overlay sources (263,707 bytes) and 12 byte-identical copies of canonical
source/test files (182,600 bytes). The 12 redundant copies include all nine
training-plans module files (143,355 bytes). Only the following archived
snapshots differ from current canonical code and are therefore kept:

- `apps/ulc-linz/proposals/t52/overlays/apps/ulc-linz/worker/training-plans-http.ts`
- `apps/ulc-linz/proposals/t52/overlays/apps/ulc-linz/worker/training-plans-service.ts`

## Change

- Delete the 12 *exactly identical* archived files. Do **not** delete or
  rewrite any canonical `modules/training-plans/` or live `apps/ulc-linz/worker/` files.
- The existing offline-only T52 candidate assembler reads those 12 files
  directly from their canonical paths into disposable Stage/Production
  fixture roots. For the two divergent historical snapshots it continues
  to load archived source. The allowlist and no-provider-write gates remain.
- Update the existing T52 regression to read the canonical training-plan
  contract and prevent future reintroduction of the deleted duplicates.
- Retain the T52/v3 SQL proposal and independent T52/T54 signed provenance,
  readiness, legacy cutover and recovery verifiers; they remain relevant
  to current production gates and are not part of this cleanup.

## Constraints / boundary

This is **not** a historical release replay and must not be used to
reconstruct a signed immutable 2026 T52/T54 deployment. Those one-shot
deployment workflows are retired; current Production and Stage use their
protected permanent release procedures. The historical assembler is only
an offline regression fixture, and its future canonical source changes
must be judged by those regression tests.

Expected repository reduction: **12 files and 182,600 bytes** (Git-tracked
content; not a runtime bundle reduction). No application feature change,
database migration, SQL execution, secrets, ACL, Worker upload, Stage or
Production traffic mutation. CI + independent code review + separate
SOURCE MERGE GO remain mandatory before merging.

TP-01 production deployment is **independent**. Do not start it as part of
TP-02. A separately failing read-only canonical-origin audit on main must
be resolved before a production release is authorized.
