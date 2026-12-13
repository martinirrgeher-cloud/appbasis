# B32.5B – alten M6-Release-Assistenten stilllegen (Source only)

**Auditbasis:** `main` `987e3fe046f0ca059ec8a79f73e6667673b3245b` (13.12.2026), 84 verbliebene Workflows.

## Befund

- `ulc-linz-release-assistant.yml` ist **nur manuell** (`workflow_dispatch`), dispatcht selbst den alten `m6-ulc-production-refresh-chain.yml`-Vorbereitungspfad mit acht Erst-/Pilot-Schritten und verknüpft keine neuen Stage-/Production-only-Releases. Seine zwei exklusiven Quelldateien `tooling/ulc-linz-release-assistant.mjs` und `*.test.mjs` werden nach der Stilllegung nicht benötigt.
- Der GitHub-Gesamtlaufverlauf der `workflow_dispatch`-Aktionen (897 Läufe, ab August 2026) zeigt **13 historische Aufrufe**, zuletzt **28.11.2026 12:02:22 UTC**. Seitdem existiert der tatsächlich verwendete, separat geschützte `ulc-linz-production-only-release.yml`-Operator (17 manuelle Aufrufe im Dezember-Stichprobenverlauf, zuletzt 13.12.2026), plus kanonischer `ulc-linz-stage-worker-update.yml`-Operator.
- Der aktuelle Production-only-Operator hat eine eigene Erstversuchs-/Main-HEAD-Freigabe, `ULC-PRODUCTION-ONLY-APPROVED` und die `m4-dr`-Schutzumgebung. **Der alte Assistent ist keine Voraussetzung** dieses aktuellen Releasepfads.
- Entfernt werden **ein** alter Workflow und **zwei** ausschließlich dafür vorhandene Hilfs-/Testdateien. In `ci.yml` ersetzt ein neuer permanenter Negativ- und Schutztest den veralteten Assistententest. Die M6-Refresh-Chain selbst bleibt als manuelle Notfall-/Legacy-Grenze erhalten, bis separat geprüft.

## Harte Grenzen

Unverändert bleiben der tatsächliche Production-only-Release, seine Source Policy, Stage-Update, T23-Rollback, M6-Refresh-Chain, K2 verschlüsselte Tagesbackups und isolierte Restores, M4 externe Backups/Evidence und alle produktiven SQL-/Auth-/Secrets-/ACL-/Retention-/Ingress-Operationen. **Kein Provider-Write, kein Deployment, keine Datenbankänderung und keine Recovery-Löschung.**

## Einsparpotential der nächsten Tranchen (erst nach Nachweis)

- **Jetzt sicher abgrenzbar:** 1 Workflow (84 → 83), der 158-Zeilen-Wrapper plus 115-Zeilen-Selektor und 116-Zeilen-Historientest; neuer Schutztest ersetzt nur die alte Freigabeprüfung. Exaktes Netto: PR-Diff.
- **M3 / Referenz / Generated Preview:** 22 historische/Einrichtungsworkflows, teilweise seit August/September nicht ausgeführt. Nur nach Prüfung von Recovery/Neuanlage/Plattformnutzung und laufenden Vertrags-/Unit-Tests eine Teilmenge stilllegen; historische Untätigkeit allein ist kein ausreichender Grund.
- **M6:** 13 Workflow-Dateien mit insgesamt ca. 163 kB YAML; erhebliche mögliche Strukturreduzierung, aber lange Provider-/Rollback-/Pilotkette und bereits verknüpfte Tests. Keine pauschale Löschung von Child-Operatoren.
- **M4:** 8 Workflows, mehrere geplante Backup- und Evidence-Jobs **heute ausgeführt**. Diese gehören zur M3/AppBasis-Backupkette und sind keine Kopien des ULC-K2-Backups. Vorläufig **nicht** entfernen.
- **CI-Performance:** Dieser Rückbau entfernt nur einen manuell auslösbaren Weg, daher **keine messbare Zeitverkürzung bei automatischen Main-/PR-CI-Jobs zu erwarten**. Ein eigener Folgeauftrag muss die kritischen Testschritte nach Dauer und fachlicher Relevanz bewerten.

## Abnahme vor Source-Merge

Präziser Final-HEAD, PR scope + Identity PostgreSQL E2E + Quality Gate, V2 Diff Risk, unabhängiger Review und Main-Driftcheck; Main-Push-CI danach. Kein produktiver Write durch Source-Merge.

Übergeordnete Historie: Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).
