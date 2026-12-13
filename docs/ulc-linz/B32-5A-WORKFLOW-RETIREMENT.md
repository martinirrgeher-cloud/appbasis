# B32.5A – 89 Workflows analysiert, historische K2-Prüfer konsolidiert

**Ausgangsstand:** main `cb373a786d58e20cdc9f69dfb3acfcb1c6e9b006` (13.12.2026), genau **89** YAML-Workflows. **Nur Source, kein Merge/Deploy, kein SQL, keine Cloudflare-/Neon-/Secrets-/ACL-/Backup-Änderung.**

## Befund und Maßnahmen

- Vier separate, pfadabhängige K2-PR-Prüfworkflows werden auf **einen bereits bestehenden Quality-Gate-Job** konsolidiert. Alle **sieben aktuellen** K2-Tests (Retention, Medien, Quarantäne, Restore-Evidence, Operator-Gates, RPO/RTO, Cross-Package) bleiben erhalten und laufen für alle Source-PRs über `ci.yml`. Keine neue Workflow-Datei, kein neuer Runner-Job, keine neue Secret-Berechtigung.
- Das K2-Integrationsskript und sein Test waren ausschließlich an **sechs Draft-PRs #633–#638 und die fixierte Base `d1b8de78...`** gebunden. Diese historischen Freigabe-Replays werden gelöscht. Die unabhängigen fachlichen Cross-Package-Tests bleiben bestehen; nur ihr historischer PR-HEAD-Fixture-Test entfällt.
- `m5-ulc-production-admin-bootstrap.yml` dient der einmaligen Anlage von **`ulc.production.admin`**, nicht der heute verwendeten `ulc.admin`-Club-Adminverwaltung. Nur der alte Workflow-Einstieg wird entfernt; Code und Datenbankbenutzer werden nicht angefasst. Die aktuellen `ulc-linz-production-club-admin.yml` und Passwort-Recovery bleiben vorhanden.
- Retirements werden durch einen neuen Offline-Regressionscheck abgesichert: alte Dateien abwesend, aktuelle K2-Backup-/Restore-/Stage-/Production-/Rollback-/Club-Admin-Operatoren vorhanden, sieben aktuelle K2-Tests in der zentralen CI registriert.

**Nach einem späteren Merge:** 89 → **84 Workflows**; **fünf** YAML-Dateien, **zwei** historische K2-Skripte/Tests entfernt. Exakte Nettozeilen erst nach dem endgültigen PR-Diff zählen. Deutlich weniger Spezial-Workflows, aber **kein garantierter Rückgang der Quality-Gate-Wall-Clock**, da K2-Tests jetzt zentral laufen. Separater PR-CI-Beleg erforderlich.

## Geprüfte Abhängigkeiten und Einschränkungen

- Alle 89 YAML-Entrypoints wurden nach Triggern, Jobs, Workflow-Verkettungen und Hauptskripten gesichtet. `package.json`, `ci.yml`, der B19-Retirement-Test und der Callgraph-Auditor referenzieren die beiden alten K2-Skripte nicht; die einzige gefundene operative Verwendung liegt im entfernten K2-Kombinationsworkflow.
- Die drei kleineren K2-Offline-Workflows hatten nur begrenzte PR-Pfadfilter; die neue zentrale CI prüft die sieben K2-Suiten bei allen nicht nur dokumentarischen PRs. Bestehende branch-required-check-Konfiguration war über die GitHub-Integration **nicht lesbar**; daher vor dem Merge unabhängig prüfen, dass kein entferntes Check-Namensfeld als erforderlich hinterlegt ist.
- Die historische M5-Technikadmin-Ersteinrichtung wird nicht mit einer aktuellen Notfall- oder Passwort-Wiederherstellung gleichgesetzt. Im Zweifel die M5-Löschung separat aus dem PR nehmen.
- **B36, B37 und B38** sind seit dem ursprünglichen Audit auf `main` übernommen worden. Der korrigierte B32.5A-Branch basiert daher direkt auf `05a53b4de50c25b9252b523f480ca33a9be198b0`. Die neuesten CI-Verträge bleiben erhalten; vor einem Merge erneut PR-CI, unabhängigen Review und Main-Driftcheck prüfen.

## Sicherheitsgrenze

Unverändert bleiben der signierte Production-only-Release, dessen Source Policy, Stage-Update, T23-Rollback, K2 verschlüsselte Backups, Quarantäne-Restore und Offline-Restore, T07-Datenschutz, Origin-/Provider-Audits, Hyperdrive-Reconciliation sowie M6-Refresh- und Recovery-Operatoren. Keine Provider-Writes oder Produktionswirkungen in B32.5A.

## Folgeprüfungen (B32.5B und danach)

1. **M4 vs. K2:** zeitgesteuerte Backup- und Evidence-Jobs getrennt nach echter Datenquelle, Objektpfad, Aufbewahrung, Rechtsgrundlage und Wiederherstellung verifizieren. Nichts löschen, solange Backup-Reichweite unklar ist.
2. **M6:** private Refresh-Chain + acht historische First-Start-Schritte integrativ prüfen; keine einzelne Child-Datei aus der laufenden Evidence-/Recovery-Kette entfernen.
3. **D4/E6/E7/Preview:** Abgleich mit realer Preview-Umgebung; One-off-Migrationen, verwaiste Deploy-Operatoren und getrennte AppBasis-Demo-Apps voneinander trennen.
4. **CI-Dauer:** reale Step-Zeiten und Kritischen Pfad der beiden parallelen Jobs messen; historische P2-, M3- und T-Regressionsgruppen nur mit aktivem Aufruf-/Schutzbeweis reduzieren.

## Vollständiges YAML-Inventar am Ausgangsstand

Die Gruppen geben eine *vorsichtige Einstufung*, keine ungeprüfte Löschfreigabe. Die tatsächlich entfernten Dateien sind mit **RETIRE B32.5A** markiert.

- **KEEP / required gate or operator: 8**
- **SEPARATE APP / no ULC deletion: 22**
- **REVIEW / legacy backup, no deletion: 5**
- **KEEP pending proof / active operator: 9**
- **REVIEW / original M5-M6, coupled: 23**
- **RETIRE B32.5A: 5**
- **KEEP / recovery: 4**
- **REVIEW / preview/legacy: 11**
- **KEEP / independent offline or account audit: 2**

| Workflow | Einstufung |
|---|---|
| `appbasis-release-v2-policy.yml` | KEEP / required gate or operator |
| `ci.yml` | KEEP / required gate or operator |
| `codex-review-notify.yml` | KEEP / required gate or operator |
| `generated-app-preview-access-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `generated-app-preview-lifecycle.yml` | SEPARATE APP / no ULC deletion |
| `generated-tasks-preview-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `generated-tasks-preview-deploy.yml` | SEPARATE APP / no ULC deletion |
| `generated-tasks-preview-hyperdrive-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `generated-tasks-preview-migrate.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-deploy.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-execution-readiness.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-hyperdrive-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-initial-version.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-migrate.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-post-deploy-acceptance.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-root-admin-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-smoke-principals-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `m3-preview-worker-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `m4-backup-readiness.yml` | REVIEW / legacy backup, no deletion |
| `m4-backup-schedule.yml` | REVIEW / legacy backup, no deletion |
| `m4-free-external-backup.yml` | REVIEW / legacy backup, no deletion |
| `m4-pre-migration-snapshot.yml` | KEEP pending proof / active operator |
| `m4-r2-backup-evidence.yml` | REVIEW / legacy backup, no deletion |
| `m4-r2-restore-rehearsal.yml` | REVIEW / legacy backup, no deletion |
| `m4-restore-rehearsal.yml` | KEEP pending proof / active operator |
| `m4-restore-verification.yml` | KEEP pending proof / active operator |
| `m5-reference-control-plane-evidence.yml` | KEEP pending proof / active operator |
| `m5-ulc-acl-semantic-diagnostic.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-cloudflare-read-preflight.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-private-security-smoke.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-production-admin-bootstrap.yml` | RETIRE B32.5A |
| `m5-ulc-production-evidence.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-protected-lifecycle-operations.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-restore-credential-preflight.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-security-log-retention-backup-role-diagnostic.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-security-log-retention-diagnostic.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-security-log-retention.yml` | REVIEW / original M5-M6, coupled |
| `m5-ulc-security-log-role-binding.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-application-hyperdrive-role-reconcile.yml` | KEEP / recovery |
| `m6-ulc-private-preingress-documentation-auth-smoke.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-private-production-refresh-deploy.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-composition-gate.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-db-binding.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-domain-diagnostic.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-pilot-ingress-deactivation.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-pilot-ingress.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-post-deploy-smoke.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-refresh-chain.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-runtime-refresh-config.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-production-smoke-principal-bootstrap.yml` | REVIEW / original M5-M6, coupled |
| `m6-ulc-provider-state-preflight.yml` | REVIEW / original M5-M6, coupled |
| `reference-preview-demo-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `reference-preview-deploy.yml` | SEPARATE APP / no ULC deletion |
| `reference-preview-migrate.yml` | SEPARATE APP / no ULC deletion |
| `reference-preview-permission-cutover.yml` | SEPARATE APP / no ULC deletion |
| `reference-preview-root-admin.yml` | SEPARATE APP / no ULC deletion |
| `reference-preview-smoke.yml` | SEPARATE APP / no ULC deletion |
| `reference-role-admin-secret-bootstrap.yml` | SEPARATE APP / no ULC deletion |
| `ulc-linz-canonical-origin-audit.yml` | KEEP pending proof / active operator |
| `ulc-linz-d4-migration-apply.yml` | REVIEW / preview/legacy |
| `ulc-linz-d4-post-migration-reconcile.yml` | REVIEW / preview/legacy |
| `ulc-linz-d4-preview-access-bootstrap.yml` | REVIEW / preview/legacy |
| `ulc-linz-d4-preview.yml` | REVIEW / preview/legacy |
| `ulc-linz-e4e-d-preview-schema-inspect.yml` | REVIEW / preview/legacy |
| `ulc-linz-e6h-preview-runtime-refresh.yml` | REVIEW / preview/legacy |
| `ulc-linz-e7b9-preview.yml` | REVIEW / preview/legacy |
| `ulc-linz-g04-v17-preview.yml` | REVIEW / preview/legacy |
| `ulc-linz-k03c-canonical-build.yml` | KEEP / independent offline or account audit |
| `ulc-linz-k2-cloudflare-inventory.yml` | KEEP / independent offline or account audit |
| `ulc-linz-k2-combined-offline-regression.yml` | RETIRE B32.5A |
| `ulc-linz-k2-encrypted-backup.yml` | KEEP / recovery |
| `ulc-linz-k2-isolated-restore.yml` | KEEP / recovery |
| `ulc-linz-k2-offline-restore.yml` | KEEP / recovery |
| `ulc-linz-k2-operator-release-gates.yml` | RETIRE B32.5A |
| `ulc-linz-k2-recovery-objectives-regression.yml` | RETIRE B32.5A |
| `ulc-linz-k2-restore-evidence-regression.yml` | RETIRE B32.5A |
| `ulc-linz-m6-aggregate-readiness.yml` | REVIEW / original M5-M6, coupled |
| `ulc-linz-p02-pilot-admission.yml` | REVIEW / preview/legacy |
| `ulc-linz-p04-lifecycle-preview.yml` | REVIEW / preview/legacy |
| `ulc-linz-preview-fixture-audit.yml` | REVIEW / preview/legacy |
| `ulc-linz-production-club-admin-password-recovery.yml` | KEEP pending proof / active operator |
| `ulc-linz-production-club-admin.yml` | KEEP pending proof / active operator |
| `ulc-linz-production-onboarding-preflight.yml` | KEEP pending proof / active operator |
| `ulc-linz-production-only-release.yml` | KEEP / required gate or operator |
| `ulc-linz-production-only-source-policy.yml` | KEEP / required gate or operator |
| `ulc-linz-release-assistant.yml` | KEEP pending proof / active operator |
| `ulc-linz-stage-worker-update.yml` | KEEP / required gate or operator |
| `ulc-linz-t07-protected-athlete-erasure.yml` | KEEP / required gate or operator |
| `ulc-linz-t23-production-rollback.yml` | KEEP / required gate or operator |

Verfolgung: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).
