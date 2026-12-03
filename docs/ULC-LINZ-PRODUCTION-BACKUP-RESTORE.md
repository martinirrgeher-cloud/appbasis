# ULC Linz Production Backup & Restore Contract

Status: canonical M5/M6 operational contract for `ulc-linz` production.

## Scope

This contract applies only to the dedicated ULC Linz production PostgreSQL database and its isolated restore rehearsal target. It does not authorize a production release, a public route, or a database mutation by itself.

## Managed backup history

The production evidence run MUST resolve the exact Neon production project through the provider API and MUST fail closed unless `history_retention_seconds > 0`. The observed provider value is the source for `automaticBackupsEnabled` and `retentionDefined`; repository documentation alone never satisfies those claims.

## Pre-migration backup rule

Before every future ULC Linz production schema migration that can affect existing production data, the protected migration procedure MUST verify a non-zero Neon recovery history immediately before the migration and MUST record the pre-migration UTC timestamp as the recovery point. A migration MUST NOT proceed when that recovery history is unavailable or cannot be bound to the exact production project and branch.

For the initial production schema materialization, this requirement is satisfied only when the database was independently verified empty before the first migration. It does not waive the rule for later migrations.

## Controlled restore rehearsal

M5 High-Privacy evidence MUST come from a fresh controlled restore of the exact current ULC Linz production database into a different isolated restore database. The source is read-only. The target MUST be proven empty before restore. Restore uses a custom PostgreSQL dump, a single-transaction `pg_restore`, and no public runtime or route.

The restore rehearsal MUST use separate credentials on the exact same isolated restore database for each security boundary:

- a protected restore/owner credential used only for restore mechanics and owner-level restore inspection;
- a least-privileged application credential used for normal ULC auth, permissions, lifecycle and reconciliation operations and forbidden from owning or directly accessing the protected audit objects;
- a dedicated security-log ingest credential with only the canonical ingest-role membership and no administrative delegation capability;
- a dedicated security-log read credential with only the canonical read-role membership and no administrative delegation capability.

The four restore principals MUST be distinct. The application, ingest and read credentials MUST NOT inherit owner-level access. Audit writes during the runtime smoke MUST use only the restored ingest principal; audit reads, retention observations and ACL verification MUST use only the restored read principal.

The rehearsal MUST verify all of the following before emitting evidence:

- source and restore target are distinct encrypted PostgreSQL endpoints;
- the restore target was empty before the write;
- the restore completed successfully;
- source and restored schema fingerprints match;
- source and restored per-table row-count inventories match without exporting row values;
- ULC PostgreSQL identity/auth, deny-by-default permissions, lifecycle, export, retention and security-event tests pass against the restore environment;
- restore application ownership/access isolation and restored ingest/read least-privilege memberships are verified fail-closed;
- restore reconciliation behavior is covered by the same current lifecycle contract digest;
- temporary dumps and evidence workspaces are removed even after failure.

## Evidence boundary

The production evidence bundle may contain opaque provider/resource identifiers, timestamps, booleans, hashes and criterion states. It MUST NOT contain database URLs, credentials, cookies, authorization headers, secrets, request/response bodies, row values or personal data.

The restore rehearsal and provider observation MUST occur inside one short-lived M5 evidence window and MUST bind to one resource-binding fingerprint. Any provider, runtime, database, lifecycle or time-window drift keeps M5 fail-closed.
## First-stage technical backup recovery in an ephemeral local PostgreSQL container (no Neon write)

A fully restored, *technical* copy of one actual encrypted daily ULC Linz EU-R2 backup is now supported through [ULC Linz K2 – verschlüsseltes Backup offline wiederherstellen](../.github/workflows/ulc-linz-k2-offline-restore.yml).

The workflow is manually initiated on the **main** branch and uses the already tested **ulc-linz-k2-backup** environment with read-only operations against R2. It accepts a single explicitly scoped daily **backup_key** and exact operator confirmation **VERIFY-ULC-OFFLINE-RESTORE**. For the ULC production backup created on 03.12.2026 the repository-defined key is **appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.tar.aesgcm** (verify the source workflow run before launching).

It performs the following checks, without transmitting database rows or credentials into the Actions log:

1. Verify app/database/day key scope, EU bucket, object metadata and SHA-256 checksum of the downloaded immutable encrypted object.
2. Authenticate AES-256-GCM ciphertext, allow only database.pgdump and manifest.json archive entries, compare ULC app/source-commit/object-key metadata.
3. Stream the full actual dump **over stdin**, not a host Docker mount, into a PostgreSQL 18 container with network disabled, a read-only root filesystem and volatile /tmp; all the restored data lives only in this container for the duration of the job.
4. Execute an actual single-transaction PostgreSQL restore, attest all eight canonical ULC owners, the production 69 public tables, the five required write fences, validated constraints and the additional protected **ulc_linz_operations.club_admin_recovery_audit** table.
5. Remove all temporary decrypted archives and dump files from the runner even on failure. Do not retain screenshots, SQL dumps or confidential artifacts.

**Interpretation:** A successful run demonstrates that the **real** encrypted R2 archive can be downloaded, authenticated, decrypted and restored to a fresh PostgreSQL 18 database with the documented minimum schema controls. It does **not** prove production Neon recovery, source-vs-restore row-count parity, application/ingest/read role isolation, confidential-media recovery, PII deletion reconciliation or legal release of old backup data. Such higher-level M5/T07 obligations remain separate and continue to require a dedicated empty Neon restore endpoint with explicit operator authorisation; this workflow neither creates a Neon branch nor touches a production database.

Do not re-run a failed job blindly. Record Run ID, exact backup object date, CI/review status, restore result and remaining gates in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). No remote restore/promotion is permitted by a local technical PASS.
