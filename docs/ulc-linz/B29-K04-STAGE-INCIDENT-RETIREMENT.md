# B29 – K04 Stage Incident-Operatoren zurückbauen

Datum: 13. Dezember 2026. **SOURCE ONLY. NO MERGE / NO STAGE / NO PRODUCTION / NO PROVIDER WRITES.**

## Nachgewiesene Historie

- K04 Canonical Stage-Release [#48876816148](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48876816148) vom **11.12.2026**: Deployment-Schritt PASS, Signatur-/Record-Schritt FAIL. Der originale One-off ist damit bereits erledigt und darf nicht erneut gestartet werden.
- K04 Canonical Stage-Recovery [#48887405981](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48887405981) vom **11.12.2026**: Stage-Reparatur inklusive signiertem LIVE-Receipt **PASS**.
- K04 Stage FIX [#48946323287](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48946323287) vom **12.12.2026**: vollständiger Stage-Only-Deploy und signierter Nachweis **PASS**. Die Runner-Funktion `noPriorFix()` verbietet nach vorhandener Signatur eine Wiederholung.
- Production-only [#49105646882](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49105646882) vom **13.12.2026**: aktueller eigenständiger Production-only-Release **PASS**. Er benötigt nicht die K04 Stage-Fix-Workflowdatei oder deren Einmal-Runner.

## Ziel und exakter Rückbau

Die drei manuell startbaren, abgeschlossenen K04 Stage Incident-Workflows sowie die ausschließlich dazugehörige Source-Policy werden entfernt. Zusätzlich entfallen der K04 Stage-Fix-Einmal-Runner und seine rein operatorspezifischen Testdateien, einschließlich der zwei ausschließlich historische Stage-One-Shots prüfenden Tests. Die zentrale Negativregression prüft, dass entfernte Einstiegspunkte nicht wiederkommen oder von verbliebenen Workflows aufgerufen werden.

## Bewusst erhalten

- `tooling/ulc-linz-k04-production-contract.mjs`, `tooling/ulc-linz-k04-stage-fix-contract.mjs` und zugehörige Produktions-Verifikationen, um den früher signierten Stage-Fix **weiterhin unabhängig als historische Herkunft** prüfen zu können. Die historischen Strings zu gelöschten Workflows im Beleg sind Daten, keine operativen Entrypoints.
- `tooling/ulc-linz-k04-canonical-stage-release.mjs`: wird noch von einem historischen K04-Production-Verifikationsrunner für `stableStageSmoke` und Hyperdrive-Origin-Vergleiche importiert. **Nicht blind entfernen**, sondern mit dessen noch notwendigem Restcode separat analysieren.
- `.github/workflows/ulc-linz-stage-worker-update.yml`: trotz P01–P05-Pin zunächst belassen, weil ein neuer generischer Stage-Release-/Rollback-Vertrag noch nicht geprüft ist.
- Production-only V2, K2 EU Backup/Restore, T23 Production-Rollback, Auth-/PostgreSQL-/Modultests.

## Architektur-Befund

**Der Rückbau erzeugt keinen generischen Stage-Rollback.** Der verbleibende `stage-worker-update` ist auf P05 fixiert; der `worker-release` enthält Stage **und** Produktion und ist T48-historisch; der T19 Stage-Workflow rekonstruiert einen alten T22-Stand. Keiner dieser Workflows wird hier zum universellen, sicheren Recovery-Verfahren erklärt.

Empfohlenes Zielbild für ein eigenes, später freizugebendes Stage-Recovery-Design: eine exakt identifizierte letzte signierte gesunde Stage-Version; überprüfte Live-Bindings inklusive Auth und zwei Hyperdrives; einmaliger Worker-Traffic-Switch ohne Neu-Upload, SQL/Secrets oder Production-Traffic; Postflight mit Auth-/API-Smoke; Fail-Close bei Versionsabweichung und kein Rerun. **Keinen weiteren einmaligen Recovery-Workflow als Übergang erfinden.**

## Gates

CI PR Scope, Quality, Identity PostgreSQL E2E, V2 Risk und unabhängiger Code-Review auf exaktem PR-HEAD; danach nur mit explizitem `B29 SOURCE MERGE GO`. Kein Deployment.
