# B19 – Stillgelegte T11–T19-Einmal-Produktivpfade entfernen (DRAFT)

Stand der Untersuchung: 13.12.2026, `main` `fa2c33676a973a787408617fb3415be5060415bf`.

## Technische Beweise
- **8** T11/T13/T14/T15/T16/T17/T18/T19 Einmal-Produktiv-Workflows existieren noch in `.github/workflows/`.
- Alle 8 sind laut GitHub Workflow-API `active`; alle lassen `workflow_dispatch` auf `main` mit historischen `deploy`/`resume`-Modi zu (keine Dauer-`if: false`-Sperre).
- Die aktuell geschützte `ulc-linz-production-only-release.yml`, der aktuelle Runner `tooling/ulc-linz-production-only-release.mjs` sowie das V2-Admission-Modul referenzieren keinen der acht historischen Workflow-Dateinamen.
- Acht ältere CI-Aufrufe enthielten je einen weiterhin genutzten Provider-/Quellvertrag und einen nur zum stillgelegten YAML-Einstieg gehörenden Workflow-Vertrag. **Die acht Quell-/Provider-Tests müssen erhalten bleiben**: T23 und Stage verifizieren teilweise weiterhin diese Negativfälle.
- Die acht YAML-Dateien enthalten zusammen ca. **2.891** Zeilen. Die aktuell verwendeten App-UI-Tests, PostgreSQL-Tests, V2 Source/Risk-Policies, der geschützte `m4-dr`-Production-only-Release und der K2-Backup-Workflow bleiben bestehen.

## Änderung
- 8 nicht wiederverwendbare historische manuelle Production-Release-YAML-Einstiege löschen.
- Ausschließlich 7 nicht mehr referenzierte YAML-spezifische Workflow-Testdateien entfernen. Den noch aus T23 und T19-Stage aufgerufenen T19-Workflow-Test als kurzen Kompatibilitätswächter auf die neue geschützte V2-Pipeline umstellen (alte Deploy-YAML bleibt gelöscht). Alle 8 Provider-/Quell-Contracttests behalten und konsolidiert in CI ausführen, da T23-/Stage-Releases alte Versions- und Herkunftsfences weiterverwenden.
- 8 isolierte CI-Aufrufe durch 1 Abwesenheits-/Aufrufgraphtest und 1 gebündelten Provider-Regressionsschritt ersetzen. Der Abwesenheitstest scannt **alle verbleibenden Workflow-YAMLs** und stoppt, falls noch ein Aufruf einer tatsächlich gelöschten YAML-Testdatei vorhanden ist.
- **Nicht löschen:** UI-/Fachtests für Kalender, Datenschutz, Berechtigungen oder Anwesenheit; signierte Deployment-Receipts, Release-Historie, R2-Sicherungen oder Restore-Werkzeuge.
- Codex-Finding PR #920 vom 13.12.2026 (P2): Source-/Provider-Tests wurden in der ersten Fassung zu breit gelöscht. Korrigiert durch Wiederherstellung aller acht und verbindliche Aufruf-/CI-Negativtests. Nach Quellkontrolle verbleibender T23-/Stage-YAML-Aufrufe wurde der T19-Workflow-Test zusätzlich als expliziter V2-Guard erhalten, damit Node 24 eine fehlende Datei nicht stillschweigend übergeht.
- Historische Runner-Skripte bleiben in dieser Welle ausdrücklich liegen, bis ein separater Import-/Script-Callgraph die Entfernung mit weiteren Verträgen bestätigt. Dies ist daher kein Abschluss aller Altlasten.

## Sicherheitsgrenze / Merge-Reihenfolge
**DRAFT – nicht nach `main` mergen, bevor die bereits geprüfte B18-Quellkette und das nächste echte reguläre App-Worker-Release ordnungsgemäß abgeschlossen und die Source-Policy für diese neue geschützte Workflow-Löschwelle gesondert geprüft ist.** PR #919 erlaubt nur seine exakt gepinnte vierteilige Source-Chain, nicht diese zusätzliche Löschwelle. Keine Änderung an Cloudflare, Neon, DB, Auth, Backup, Retention oder Produktion allein durch diese PR. Die Main-/PR-CI inklusive PostgreSQL sowie ein unabhängiger Review müssen vor dem Merge erfolgreich sein.
