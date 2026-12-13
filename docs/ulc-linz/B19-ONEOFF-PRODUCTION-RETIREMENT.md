# B19 – Stillgelegte T11–T19-Einmal-Produktivpfade entfernen (DRAFT)

Stand der Untersuchung: 13.12.2026, `main` `62b832767a785e2cab76d054456c1affc8c34e0f`.

## Technische Beweise
- **8** T11/T13/T14/T15/T16/T17/T18/T19 Einmal-Produktiv-Workflows existieren noch in `.github/workflows/`.
- Alle 8 sind laut GitHub Workflow-API `active`; alle lassen `workflow_dispatch` auf `main` mit historischen `deploy`/`resume`-Modi zu (keine Dauer-`if: false`-Sperre).
- Die aktuell geschützte `ulc-linz-production-only-release.yml`, der aktuelle Runner `tooling/ulc-linz-production-only-release.mjs` sowie das V2-Admission-Modul referenzieren keinen der acht historischen Workflow-Dateinamen.
- Acht ältere CI-Aufrufe testen je zwei historische, release-spezifische Skript-/Workflow-Verträge (**16** Testdateien), statt den heute verwendeten V2-Releasepfad abzusichern.
- Die acht YAML-Dateien enthalten zusammen ca. **2.891** Zeilen. Die aktuell verwendeten App-UI-Tests, PostgreSQL-Tests, V2 Source/Risk-Policies, der geschützte `m4-dr`-Production-only-Release und der K2-Backup-Workflow bleiben bestehen.

## Änderung
- 8 nicht wiederverwendbare historische manuelle Production-Release-YAML-Einstiege löschen.
- Ihre 16 spezifischen Contract-Testdateien entfernen sowie 8 isolierte Testaufrufe der zentralen CI durch 1 Negativtest auf die **Abwesenheit** aller 8 YAML-Einstiege ersetzen.
- **Nicht löschen:** UI-/Fachtests für Kalender, Datenschutz, Berechtigungen oder Anwesenheit; signierte Deployment-Receipts, Release-Historie, R2-Sicherungen oder Restore-Werkzeuge.
- Historische Runner-Skripte bleiben in dieser Welle ausdrücklich liegen, bis ein separater Import-/Script-Callgraph die Entfernung mit weiteren Verträgen bestätigt. Dies ist daher kein Abschluss aller Altlasten.

## Sicherheitsgrenze / Merge-Reihenfolge
**DRAFT – nicht nach `main` mergen, bevor die bereits geprüfte B18-Quellkette und das nächste echte reguläre App-Worker-Release ordnungsgemäß abgeschlossen und die Source-Policy für diese neue geschützte Workflow-Löschwelle gesondert geprüft ist.** PR #919 erlaubt nur seine exakt gepinnte vierteilige Source-Chain, nicht diese zusätzliche Löschwelle. Keine Änderung an Cloudflare, Neon, DB, Auth, Backup, Retention oder Produktion allein durch diese PR. Die Main-/PR-CI inklusive PostgreSQL sowie ein unabhängiger Review müssen vor dem Merge erfolgreich sein.
