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

## B19 zweite Sammelwelle: 20 weitere historische YAML-Einstiege (Quelle: main 13.12.2026)

Die erste Welle mit acht alten Produktiv-Workflows und dem erhaltenen T19-/T23-Provider-Schutz ist um **20** zusätzliche historisch benannte Einmal-Workflows erweitert. **Kein neuer Workflow.** Die 24 Dateien sind bereits auf GitHub main vorhanden, aber ihr beabsichtigter Ausführungszweck wurde durch neue Releases bzw. allgemeine CI/Releasepfade abgelöst.

- **11 ausschließliche PR-/Offline-Quellprüfpfade:** beide t38, t45 Import Source, t46 Dropdown Source, t49 Source Policy, t54 Option und Stage Readiness Source sowie p01–p04 Stage Source.
- **7 historisch gepinnte Stage-/Produktiv-Deployment-Einstiege:** t42, t43, t45 Worker, t49 Stage/Prod, t52 Stage, t54 Stage und t54 Production Cutover.
- **Absichtlich NICHT entfernt:** aktuelle V2 Production-only-Release/Source-Policy, kanonischer Origin-Audit, K2 tägliches Backup, isolierter/Offline-Restore, T23 Production-Rollback, T54 Stage Exact-Rollback und Guard-Recovery.
- Produktiv-Worker-, App-UI-, Datenbank-/SQL-, Berechtigungs-, Secret-, Backup- und Restore-Quellcode unverändert. Es werden in dieser zweiten Welle keine weiteren Tooling-Tests entfernt; bestehende Tests bleiben für den getrennten echten Aufrufgraph-Nachweis erhalten.
- Der vorhandene `tooling/ulc-linz-retired-oneoff-production-releases.test.mjs` verifiziert sämtliche 20 neuen Abwesenheiten, neun ausdrücklich geschützte Eintrittspunkte sowie keine verbleibenden YAML-Querverweise. Die bestehenden CI-/PostgreSQL-/Browserprüfungen müssen komplett PASS sein.
- Wichtig: Dies ist ein **Entwurf und kein Freigabenachweis zur Produktivänderung**. Speziell historische Restore-Abhängigkeiten und unabhängiger Review müssen positiv bestätigt werden; bei Gegenbefund wird die Liste korrigiert, statt einen Schutztest zu deaktivieren.

### Mitgezogene historisch funktionslose Quellgates

Da ihre spezifischen T52-/T54-Stage-Deploy-YAMLs in derselben Welle entfallen, werden die zwei ausschließlich darauf referenzierenden PR-Source-Gates `ulc-linz-t52-stage-source-policy.yml` und `ulc-linz-t54-stage-only-source-policy.yml` ebenfalls gelöscht. Diese konnten beim reinen YAML-Rückbau noch auslösen und den entfernten Workflow prüfen, statt aktuelle Funktionen abzusichern. Gesamtumfang dieser zweiten Welle: **20** zusätzliche Workflow-Dateien. Die zwei T52/T54-Quellgates sind enthalten. Der aktuelle V2-Gate bleibt unangetastet.

### P2-Fund vom erweiterten unabhängigen Review

Das neue unabhängige Codex-Review hat belegt, dass einzelne historische YAML-Vertragstests die gelöschten Dateien weiterhin einlesen und dadurch ENOENT werfen können, obwohl die zentrale CI grün wird. Deshalb werden sechs YAMLs mit nicht vollständig ersetzter Altvertragsabdeckung **vorläufig aus der Löschliste herausgenommen** (T30/T31/T34/T39/T40/T41). Die Tests müssen erhalten bleiben, bis ihre Source-/Provider-Fences explizit und äquivalent migriert sind. Für T42/T43/T52/T54 werden gezielt nur die verwaisten YAML-Assertions entfernt, während separate Source-/Provider- und SQL-/Backup-/Rollback-Negativtests bestehen bleiben. Keine Skip-Schalter. Die reduzierte Massenwelle entfernt dennoch 28 Workflows insgesamt.

### P2-Provenienz-Nachweis: historischer T54-Cutover, aktiver K04-Verifier

Der Independent Review auf HEAD `3a71314d` meldete einen weiteren echten P2: `ulc-linz-t54-production-provenance.test.mjs` verlor mit dem entfernten T54-Cutover-YAML seinen einzigen automatischen Ausführungspfad, obwohl der geschützte K04-Produktiv-Preflight weiterhin `readT54ProductionEvidence()` verwendet. Acht weiterhin relevante Release-Provenienz-/Readiness-/Quellvertrags-Tests werden deshalb in dem **bestehenden CI-Job** aufgerufen (keine neue Workflow-Datei). Der vorhandene B19-Negativtest prüft ihre Existenz und tatsächliche CI-Einbindung. Der komplette konkrete Testlauf muss vor jeder Freigabe PASS sein; keine Test-Skips. Weitere historische Runner dürfen erst nach getrenntem Caller-Beleg entfernt werden.
