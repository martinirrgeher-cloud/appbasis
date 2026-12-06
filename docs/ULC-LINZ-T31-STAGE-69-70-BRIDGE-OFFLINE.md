# T31 – Geschützter 69/70-Staging-Übergang (nur OFFLINE-Kandidat)

**Stand 06.12.2026: keine Freigabe zur Auslieferung, kein Neon-SQL ausgeführt, keine Cloudflare-Änderung.** Zentrale Nachweise: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## Problem und Wahl der Lösung

Der bisherige signierte T22-Staging-Worker erwartet 69 öffentliche Tabellen. Das T29-Schema fügt public.ulc_linz_exercise_option als **70. Tabelle** hinzu. Der vollständige T29-Worker benötigt diese Tabelle bei normalen Katalogabfragen. Ein isoliertes DB-first blockiert alte Readiness-Verträge; ein isoliertes T29-Worker-first blockiert Katalogabfragen. Cloudflare- und Neon-Änderungen sind **nicht** atomar.

**T31-Brücke:** Den alten signierten T22-Stage-Worker mit unverändertem API-/UI-/Auth-/Logout-/Anwesenheits-/Planungsfunktionsumfang rekonstruieren und ausschließlich die **drei** bereits von T29 geprüften geschützten Stage-Readiness-Quelltexte übernehmen. Diese akzeptieren sowohl die attestierte 69-Tabellen-Struktur als auch **exakt 70 Tabellen**, aber dann nur mit der vorgesehenen Optionstabelle, dem eindeutigen Index, SELECT/INSERT/UPDATE ohne DELETE/TRUNCATE, bestehenden Parameter-UPDATE-Rechten und allen bisherigen Marker-/Trigger-/Rollengrenzen. **71 Tabellen, falsche Rolle/Datenbank und unvollständiges T29-Schema werden verweigert.**

Die Brücke enthält **weder** die neue Options-Repositorydatei noch die neuen T29-API-Endpunkte. Vor der Datenbankmigration dürfen keine neuen Optionswerte angeboten oder geschrieben werden. Sie stellt somit zunächst nur das **bisherige Staging-Verhalten** auf einem Schema mit 69 *oder* 70 Tabellen sicher. Alle vier historischen Stage-only-Guards bleiben verifiziert; der vierte wird gar nicht geändert. Die Produktionsquelle und der produktive Worker bleiben vollständig unberührt.

## Offline-Implementierung und Nachweis

- tooling/ulc-linz-t31-stage-bridge.mjs: Baut aus dem signierten T22-Stage-Quellbaum und dem exakten T29-Stage-Quellbaum einen **temporären** Brückenquellbaum. Die drei Stage-Zieldateien müssen den Git-Blob-Pins des T29-Manifests entsprechen. Vorher/nachher-Inventar muss **exakt drei** Änderungen ergeben; alle anderen Dateien/Dateizahl einschließlich UI und Login bleiben unverändert. Kein SQL, kein Providerzugriff, kein Upload.
- tooling/ulc-linz-t31-stage-bridge.test.mjs: Prüft 69 **PASS**, 70 nur mit vollständigen Berechtigungen **PASS**, 70 ohne Freigabevertrag **FAIL**, 71/falsche Datenbank/falsche Rolle/fehlende Schutztrigger **FAIL** für Katalog, Blöcke und Doku. Prüft kein Aktivieren der T29-Optionen und rückstandsfreies Cleanup.
- .github/workflows/ulc-linz-t31-stage-bridge-offline.yml: Ausschließlich contents: read, keine Secrets/Provider-Tools. Baut und testet den echten Brückenworker mit TypeScript und bestehenden Regressionstests; entfernt temporäre Git-Worktrees auch bei Fehlern. workflow_dispatch ist nur ein **OFFLINE-Check**; der Bestätigungstext ist **keine Auslieferungsfreigabe**.

**Ein erfolgreicher Test ist noch kein Produktions- oder Staging-Release.** Erst nachdem Branch-CI und unabhängiger Review PASS sind, darf der Quellcode technisch in main zusammengeführt werden.

## Späteres Staging-Gate – Operator-Freigaben stehen noch aus

1. **Lesender Preflight:** GitHub-Main-Commit/SHA, echte Cloudflare-Staging-Worker-Version/Route/Traffic und Bindings, Neon-Projekt cool-unit-46141580, Branch br-delicate-surf-b1eu6ikn, DB appbasis_ulc_linz_preview, Anwendungsrolle appbasis_ulc_linz_preview_application, Organisation ulc-linz-preview; 69 Tabellen; keine Optionstabelle; bestehende vier UPDATE-Rechte. Aktuell laufende App und geschützte Secrets niemals aus PR-Daten ableiten. Vor dem ersten Write aktuellen Backupstand und Restore auf **separater, isolierter** DB mit Nachweis kontrollieren.
2. **Stage Bridge Deploy GO (gesondert):** Neue sichere, stage-only, SHA-/Worker-Version-/Traffic-gebundene Releasekette mit expliziter Freigabe. Brücke auf dem **unveränderten 69-Tabellen-Schema** veröffentlichen. Nachweise: Login/Logout, Katalog/Anwesenheit/Trainingsplanung/Doku, Session und altes Schema. Bei FAIL ursprüngliche Staging-Worker-Version wiederherstellen, **kein Schema-Write**.
3. **Stage Schema GO (gesondert):** Erst nach aktivem Bridge-PASS die versionierte expand-only-Migration tooling/ulc-linz-t29-exercise-options-migration.sql im **genau geprüften Preview-Ziel** durchführen; Operator-/Rollen-/Constraint-/Snapshot-Check direkt zuvor wiederholen. Danach 70 Tabellen, Ziel-Index/ACL/Seeds/Audit prüfen und **Brücken-Worker** auf seinen bisherigen Funktionen erneut testen. Keine automatische Rückwärts-SQL-Migration: Bei Teilfehler **Abbruch**, Bridge weiter betreiben und nur nach gesonderter Restore-Freigabe wiederherstellen.
4. **Stage Full T29 Worker GO (gesondert):** Erst bei Stage-Schema-/Bridge-PASS den zuvor T30-offline geprüften vollständigen T29-Stage-Worker mit allen vier Stage-Guards über einen **neuen** geschützten Backend-Releasepfad ausliefern. Zuerst begrenzter Smoke-Test mit Testnutzer: Listen anlegen/umbenennen, Mehrfachmaterial, Parameter, Excel-v3-Import, Trainingsplan-Picker, Rechte (Stammdaten getrennt), Rename-Konsistenz sowie Standardmodule. Beim Worker-FAIL zurück zur Bridge (70-kompatibel) und T29-Funktionen bis zur Korrektur sperren.
5. **Nachabnahme:** Staging/Backup-/Rollback-/Monitoring-Protokoll in Issue #716 aktualisieren. Erst nach Staging-PASS die getrennte **Produktionsfreigabe** planen, niemals aus diesem Staging-GO ableiten.

## Noch nicht gelöst / harte Grenzen

Dieser PR implementiert **noch keinen Cloudflare-Deploy-Workflow** und **keine Neon-Migration-Ausführung**. Ein echtes Staging-GO darf erst erbeten werden, wenn die Version-/Route-/Binding-Abfrage, Backend-Release-Workflow mit Stage-Environment und separater Freigabe, Vorher-/Nachher-Readback, sichere Preview-Backup-Restore-Evidenz, beschränkte Rollbackrechte sowie unabhängige CI/Review dokumentiert und geprüft sind. Der alte T23-Release-Workflow oder T28 UI-only-Deploy ist für diesen Schema-/Backendwechsel ausdrücklich unzulässig.
