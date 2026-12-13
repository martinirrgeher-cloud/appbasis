# B43 – Quality Gate: identische Testwiederholungen einsparen

Stand 13.12.2026. SOURCE ONLY. Kein Merge, Stage-/Production-Deploy oder Provider-/Datenbank-Write. Baseline main=870872369653ffaa7aa61b39fe67c4959508c7ec.

## Nachgewiesene Dubletten

1. verify:generated-preview-smoke wiederholte apps/m3-preview/test/preview-worker.test.ts, das bereits im Paket-Test von @appbasis/app-m3-preview läuft und damit im weiterhin verpflichtenden pnpm run test des Quality Gate. Die Node-Preview-Smoke- und Tasks-Preview-Tests bleiben.
2. verify:generated-preview-migrations wiederholte apps/tasks-minimal/tooling/apply-generated-preview-migrations.test.mjs, das bereits in @appbasis/app-tasks-minimal test ausgeführt wird. Alle anderen Schema-/Migrations-/Workflowtests bleiben.
3. Der historische T45-Test führte assembleT45CatalogImportRepair zweimal aus. Der vollständige, signierte Stage-/Production-Build mit XLSX-Blob, v3-Diagnostik, Auth-Fence, Null-Provider-Writes und Worktree-Leak-Nachweis bleibt. Die zweite allein auf Metadaten fokussierte Archiv-Rekonstruktion wird durch den bisherigen Offline-/Secrets-Quelltest ersetzt. Die default-cleanup-Ausführung wird nicht mehr separat dynamisch getestet; der ausführliche Cleanup und der gleiche Builder werden weiterhin im ersten Test ausgeführt. Kein aktiver Release-Operator und kein Runtimecode geändert.

## Baseline und erwartete Wirkung

Main-CI https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152720055: verify:repo rund 43 s, B36-scoped suite rund 24 s, gesamtes Quality Gate rund 221 s. Zwei frühere T45-Assembly-Tests dauerten jeweils etwa 3,6–3,8 s. Erwartet: etwa 3–4 s für eine historische Worktree-Rekonstruktion plus eine kleine weitere Einsparung durch die zwei doppelt aufgerufenen Tests. Prognose, noch kein CI-Nachweis. GitHub-Runner-Streuung darf nicht als Gesamterfolg ausgegeben werden.

## Schutzgrenzen

Pflicht: verify:repo, typecheck, pnpm run test, Chromium, Build, B36-K03-/T45–T51-Regressionsprüfungen, Release-V2, Source Policy, PostgreSQL-, Mandanten-, Rechte- und K2-Backup-Prüfungen. Kein historischer Prüflauf mit Provider-/Datenbankzugriff.
Exakt finaler PR-HEAD: alle drei CI-Jobs sowie V2 Risk PASS und unabhängiger Review ohne offene Findings. Danach Main-Drift abgleichen und Source-Merge nur mit gesonderter Freigabe. Kein Timeout-Verlängern zur Schönung von Tests.

Lokale Vollabnahme: verify:repo UND pnpm run test ausführen; standalone verify:repo enthält die zwei doppelt entfernten App-Testaufrufe nicht mehr.

## Finaler Abgleich nach B41 Source-Merge

B41 wurde nach erfolgreicher vollständiger CI und unabhängiger Review unter Main-Commit `e6cb513e84325c475387b8acd0b55b76ec0c2c1c` abgeschlossen. B43 übernimmt den damit kanonischen PostgreSQL-Zwei-Worker-Lauf, die bereinigten historischen SQL-Replays und B32.6 als unveränderte Basis; B43 selbst verändert weiterhin ausschließlich zwei Root-Preview-Wiederholungen, den T45-Test und die fail-closed CI-Deckungsprüfung. Full-CI und Review müssen auf dem nach diesem Abgleich neuen exakten B43-HEAD wiederholt werden. Keine Produktiv-, Datenbank-, Provider- oder Secrets-Mutation.
