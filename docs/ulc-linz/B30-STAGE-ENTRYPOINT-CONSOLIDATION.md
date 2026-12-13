# B30 — Stage-Release-Einstiegspunkte konsolidieren

Stand: 13. Dezember 2026. **SOURCE ONLY. NO MERGE / STAGE / PRODUCTION / PROVIDER WRITE.**

## Befund am B29-Main (`3ce052c782c868e53b8aa445dbd71dbd2e06b3b4`)

- **T19/T22 Protected Preview Stage Release** (`ulc-linz-t19-protected-stage-release.yml`, rund 409 Zeilen): Ein manuell deploybarer historischer T19-Worker, in dessen isolierten Quellbaum nur die hashfixierten T20/T21/T22-Oberflächen nachgezogen werden. Das ist keine Stage-Fassung der aktuellen Anwendung. Ein Wiederstart würde unter Umständen ältere Funktionen in Stage wiederherstellen, nicht einen aktuellen Stand.
- **T32 Stage Readonly Preflight** (`ulc-linz-t32-stage-readonly-preflight.yml`, rund 235 Zeilen): an den historischen T31-Brückenschritt, den damaligen 69-Tabellen-Stand und die T29-Freigaben gebunden. Keine allgemeine Recovery-Funktion; ausschließlich eigenes YAML-Contract-Testskript.
- **ULC Linz – Update veröffentlichen** (`ulc-linz-worker-release.yml`, rund 159 Zeilen): manueller zweistufiger Job: zuerst Stage und danach Production (`needs: testversion-worker-only`). T48/T49-Quelle und 70-Tabellen-Kandidaten, also nicht der aktuelle kanonische Production-only V2-Weg. Für aktuelle Releases unnötige Kopplung zwischen Stage und Production.
- **ULC Linz – Testversion aktualisieren** (`ulc-linz-stage-worker-update.yml`): ist weiterhin vorhanden, aber Runner `ulc-linz-stage-worker-update.mjs` prüft ausdrücklich den signierten P04-Vorgänger und baut ausschließlich P05. Deshalb **nicht als aktuelle, allgemeine Stage-Update-Funktion verkaufen oder auf Verdacht umfunktionieren**.

## Änderungen B30

1. Entferne die drei überholten GitHub-Operator-Workflows T19/T22, T32 und den kombinierten Stage→Production-Release.
2. Entferne den ausschließlich die T32-YAML prüfenden Regressionstest.
3. Behalte die nicht ausschließlich operatorbezogenen T19-/T20-/T21-/T22-Quell- und Stage-Isolationsprüfungen. Zwei reine T19-Workflowtext-Prüfungen fallen weg; stattdessen wird der konkrete weiterhin aktive UI-Testversions-Indikator direkt geprüft.
4. Eine zentrale Negativregression verbietet erneute Verwendung dieser Workflows in CI/anderen Workflows und verlangt die weiter notwendigen Production-/K2-/Herkunftsschutzpfade.
5. Keine Runtime- oder Provider-Änderung. Ein eventuell bereits ausgelöster historischer GitHub-Run wird nicht abgebrochen, ältere Signaturen oder Releases werden nicht aus GitHub gelöscht.

## Zielbild für **ein** wiederverwendbares Stage Recovery / Release

**Diese Architektur ist noch nicht implementiert und ausdrücklich nicht produktionsreif.**

Ein sinnvoller zukünftiger Stage-only-Operator müsste:
- Vor jeder Provider-Mutation prüfen: aktueller `main` + vollständig grüne CI, signierter Ausgangszustand mit Cloudflare-Version-ID, unveränderter Production-Worker, exakter Preview-Datenbankursprung und beide Stage-Hyperdrives inklusive Auth-/Bindings;
- über genau eine Stage-Environment-Freigabe entscheiden, ob er eine neue vollständige Stage-Version deployt **oder** gezielt eine bereits signierte, zuvor gesunde Cloudflare Stage-Version auf 100 % zurückschaltet;
- jede Abweichung vor Traffic-Änderung stoppen; keine SQL-/Neon-Migration, keine Rechte/Secrets/Backup-Änderung und kein Production-Traffic;
- nach dem Umschalten sicherheitskritische GET-/Auth-/UI-Smokes und beide Worker-Versionen lesen und den Erfolg signiert nachweisen; bei Fehlschlag kontrolliert anhalten, nie automatisch eine zweite alte Aktion starten.

**Lücke nach B30:** Eine aktuelle, für beliebige neue Main-Commits passende Stage-Release-/Rollback-Funktion wird durch das Entfernen alter Einmal-Workflows nicht geschaffen. Bis ein neues Verfahren unabhängig geprüft ist, keine veralteten P05/T19/T32-Operatoren manuell für moderne App-Releases starten.

## Freigabe und Nachweis

PR-CI Quality Gate + Identity PostgreSQL E2E, V2 Risk, unabhängiger Review. Source-Merge erst nach ausdrücklichem `B30 SOURCE MERGE GO`. Kein Deployment.

## Nachprüfung B30: historische Source-Policy entkoppeln

Der zunächst ausgelöste Legacy-Release-Source-Check scheiterte ausschließlich daran, dass er noch die gelöschte kombinierte Workflowdatei als YAML einlas. Daher wurde derselbe weiterhin genutzte Source-Check gezielt angepasst:

- Er parst stattdessen den tatsächlich vorhandenen geschützten Production-only-Workflow, behält die vorhandenen Offline-Provenance-/Builder-/T54-Tests und verwendet die alte Workflowdatei nicht mehr als PR-Pfadfilter.
- Der ausschließlich für den ehemaligen Branch `feat/ulc-linz-t52-individual-training-sets` definierte T52-Postgres-Overlay-Job entfällt. Er wird auf aktuellem `main` nie ausgeführt und ist kein allgemeiner Identity-Test; die bestehenden Modul-/PostgreSQL-E2E in der zentralen CI bleiben unverändert.
- Der alte Test, der ausschließlich den Aufbau des gekoppelten Stage→Production-YAML verifizierte, entfällt. **Behalten** werden die Tests der historischen signierten GitHub-Deployment-Nachweise und des T50-Record-only-Fails; `SIGNED_WORKFLOW_PATH` bleibt als unveränderliche **historische Belegkennung** erhalten, nicht als ausführbarer Operator.

Dieser zusätzliche Rückbau ist SOURCE ONLY; keine Änderung an produktiven Worker-Routen, Datenbanken, Secrets oder Backups.

## Weitere B30-Regressionen

Der unabhängige Review identifizierte zwei rein historische, aber noch ausgeführte YAML-Leseaufrufe:

- Das `T52-stage-only-release.test.mjs` verifizierte neben den unveränderten T52-Runner-Fences auch einen nicht mehr vorhandenen, kombinierten Production-Job. Dieser Teil prüft jetzt die vorhandene **Production-only V2**-Schutzkonfiguration (Umgebung und Operator-GO).
- Das historische `T23-production-workflow.test.mjs` las direkt die T19/T22-Stage-YAML. Die Isolation wird stattdessen gegenüber der verbliebenen **P05 Stage-only**-YAML geprüft. Die übrigen T23 Production-/Rollback-Fences bleiben unverändert.

Damit werden historische Provider-Nachweise **nicht umgeschrieben**, sondern nur Tests entfernt bzw. auf aktive Sicherheitsgrenzen umgestellt, die auf die inzwischen entfernten Operator-YAML-Dateien zugriffen.

## Historische T23-Quellbasis statt aktueller UI-Hash

Im separaten T23-Offline-Gate gab es einen veralteten Vergleich des heutigen `apps/ulc-linz/worker/training-blocks-ui.ts` mit dem ursprünglichen T19-Blob `b34e2155…`. Die heutige Datei ist wegen späterer fachlicher Änderungen nicht mehr identisch; ein aktueller HEAD-Vergleich ist keine sinnvolle Prüfung des alten T23-Releases.

**Nur dieser mutable-HEAD-Vergleich entfällt.** Die unveränderte T23-Regressionsprüfung assembliert den historischen signierten Quellstand weiterhin isoliert und validiert die drei exakt hashfixierten UI-Overlays, die Produktions-Readiness-Datei sowie die Stage-/Produktions- und Rollback-Fences. Keine Änderung an der App-Datei oder den signierten Nachweisen.
