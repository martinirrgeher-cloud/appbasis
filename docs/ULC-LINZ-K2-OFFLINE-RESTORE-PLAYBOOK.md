# ULC Linz K2 – technischer Offline-Restore aus EU-R2

**Geltung:** Ergänzende Betriebsanleitung, kein Ersatz für den unverändert fixierten [ULC-Linz-Produktiv-Backup-/Restore-Vertrag](ULC-LINZ-PRODUCTION-BACKUP-RESTORE.md).

## First-stage technical backup recovery in an ephemeral local PostgreSQL container (no Neon write)

A fully restored, *technical* copy of one actual encrypted daily ULC Linz EU-R2 backup is now supported through [ULC Linz K2 – verschlüsseltes Backup offline wiederherstellen](../.github/workflows/ulc-linz-k2-offline-restore.yml).

**Eingabehinweis:** Beim ersten Funktionslauf [#47191372648](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47191372648) enthielt der manuell eingefügte Backup-Key ein führendes Tab-Zeichen. Die strikte Scope-Prüfung stoppte korrekt, noch bevor R2 geöffnet wurde. Die überarbeitete Eingabeprüfung entfernt ausschließlich äußere ASCII-Leerzeichen, Tabulatoren und Zeilenenden, validiert danach den vollständigen Key weiterhin unverändert streng und lehnt innere Steuerzeichen/fremde Datenbank-/App-Präfixe ab. Die Live-Neon-Datenbankadresse wird für diesen **Offline**-Workflow nicht mehr benötigt oder als Secret an ihn übergeben. Nach einem gescheiterten Lauf immer einen **neuen** Workflow-Lauf auslösen, niemals Re-run.

The workflow is manually initiated on the **main** branch and uses the already tested **ulc-linz-k2-backup** environment with read-only operations against R2. It accepts a single explicitly scoped daily **backup_key** and exact operator confirmation **VERIFY-ULC-OFFLINE-RESTORE**. For the ULC production backup created on 03.12.2026 the repository-defined key is **appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.tar.aesgcm** (verify the source workflow run before launching).

It performs the following checks, without transmitting database rows or credentials into the Actions log:

1. Verify app/database/day key scope, EU bucket, object metadata and SHA-256 checksum of the downloaded immutable encrypted object.
2. Authenticate AES-256-GCM ciphertext, allow only database.pgdump and manifest.json archive entries, compare ULC app/source-commit/object-key metadata.
3. Stream the full actual dump **over stdin**, not a host Docker mount, into a PostgreSQL 18 container with network disabled, a read-only root filesystem and volatile /tmp; all the restored data lives only in this container for the duration of the job.
4. Execute an actual single-transaction PostgreSQL restore, attest all eight canonical ULC owners, the production 69 public tables, the five required write fences, validated constraints and the additional protected **ulc_linz_operations.club_admin_recovery_audit** table.
5. Remove all temporary decrypted archives and dump files from the runner even on failure. Do not retain screenshots, SQL dumps or confidential artifacts.

**Interpretation:** A successful run demonstrates that the **real** encrypted R2 archive can be downloaded, authenticated, decrypted and restored to a fresh PostgreSQL 18 database with the documented minimum schema controls. It does **not** prove production Neon recovery, source-vs-restore row-count parity, application/ingest/read role isolation, confidential-media recovery, PII deletion reconciliation or legal release of old backup data. Such higher-level M5/T07 obligations remain separate and continue to require a dedicated empty Neon restore endpoint with explicit operator authorisation; this workflow neither creates a Neon branch nor touches a production database.

Do not re-run a failed job blindly. Record Run ID, exact backup object date, CI/review status, restore result and remaining gates in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). No remote restore/promotion is permitted by a local technical PASS.
