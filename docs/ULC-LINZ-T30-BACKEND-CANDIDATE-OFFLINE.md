# ULC T30 – Geschützter T29-Backend-Kandidat ohne Providerzugriff

**Ziel:** Die bereits in main enthaltenen, aber **nicht ausgelieferten** T29-Quelländerungen müssen in **beiden** tatsächlich geschützten und unabhängig rekonstruierten Workern typisierbar und mit gezielten Funktionsregressionen testbar sein. Eine erfolgreich abgeschlossene Standard-PR-CI auf dem unbearbeiteten historischen Quellbaum genügt dafür nicht.

## Abgegrenzter Umfang

Der Workflow `.github/workflows/ulc-linz-t30-backend-candidate-offline.yml` rekonstruiert mit `assembleUlcT29DualFeature({keepBuild:true})` die exakten, Git-Blob-gepinnten T22-Stage- und T23-Produktionsquellen. Er verifiziert 14 geänderte und zwei neue Source-Dateien, die vier unveränderten Stage-only-Schutzregeln, die Quellparität und die Negativverträge **kein Datenbank-Write, kein Deployment**.

Anschließend werden **beide tatsächlichen temporären Worker-Quellbäume** unabhängig durch `pnpm install --frozen-lockfile`, strikten TypeScript-Check für `@appbasis/training-documentation` und `@appbasis/app-ulc-linz` sowie gezielte Vitest-Regressionen für Übungskatalog/Optionslisten, Übungskatalog-Service, Editor, Trainingsplanung, unabhängiges Abmelden und geschützte Worker-Zugriffe geprüft. Beide Git-Worktrees werden auch bei Fehlern auf ihren von der T29-Quelle bestätigten Eigentümerpfaden abgebaut. Die Quelle und bestehenden Staging-/Produktiv-Workern bleiben unverändert.

Der Workflow nutzt ausschließlich `contents: read`, enthält **keine Provider-Secrets**, SQL-Ausführung, Migration, Cloudflare-/Neon-Abfrage, Wrangler-Upload oder Traffic-Änderung. Er läuft bei betroffenem PR/Push automatisch oder auf `main` nach manueller Wahl `CHECK-ULC-T30-OFFLINE` und exakt passendem Main-SHA. Die automatische Ausführung ist keine Freigabe zu einem Release. Der begleitende Node-Test schützt diese Bedingungen gegen unbeabsichtigtes Aufweichen.

## Abnahmekriterien

- Vollständige aktuelle PR-CI und T30-Workflow PASS, inklusive tatsächlicher geschützter Stage- und Produktions-Worker-Typisierung sowie aller angeführten Regressionstests.
- Bei relevanten Befunden finaler unabhängiger Codex-Review auf genau dem freizugebenden PR-HEAD; ein rein technischer Merge erst nach allen dokumentierten Prüfungen.
- Kein Git-Worktree-Leak und keinerlei Änderung der ursprünglichen signierten T22-/T23-Quellen, vier Stage-only-Guards, Login-/Anwesenheitsrechte oder produktiver Daten.
- Main-Push-CI nach dem Merge kontrollieren; Source-Merge niemals als Deployment ausgeben.

## Nächstes echtes Betreiber-Gate – **ausdrücklich noch NICHT freigegeben**

Die Preview-Datenbank hat 69 Tabellen; die T29-Migration würde die 70. Tabelle `public.ulc_linz_exercise_option` ergänzen. Das **alte** Staging-Backend prüft exakt 69 Tabellen, das **neue** T29-Backend braucht die Optionstabelle. Weder Migration-alleine noch Worker-alleine ist ein sicherer Live-Schritt.

**Vor einer Staging-Mutation** ist deshalb ein eigenständig geprüftes, versioniertes und separat autorisiertes gemeinsames DB-/Backend-Veröffentlichungspaket notwendig: aktuelle Main-/Neon-/Cloudflare-/Hyperdrive-/Rollen-/Rechte-/69-Tabellen-Fakten *lesend* bestätigen; T29-Migrations-SHA und Zielorganisation `ulc-linz-preview` sperren; rückrollbare Releaseversion, enges Wechsel-/Wartungsfenster, Recovery und unabhängigen Readback vorsehen. Der nachgelagerte Workflow muss explizite Operator-Bestätigung für den **konkreten Stage-DB- und Worker-Write** verlangen und jede Abweichung **fail-closed** behandeln. Ein automatisch umkehrbarer Schema-Rollback wird ausdrücklich nicht behauptet. Erst nach echter Staging-Fachabnahme und eigenem späteren Produktiv-GO darf Produktion betrachtet werden.

**Operative Source of Truth:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Die bestehenden T19/T23-/T28-UI-only-Auslieferer dürfen nicht für diese Backend-/Schema-Migration zweckentfremdet werden.
