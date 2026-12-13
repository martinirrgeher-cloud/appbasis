# B32.6 – CI-Kritischer-Pfad ausgleichen, ohne Tests oder Jobs zu streichen

## Ausgangslage am 13.12.2026

- Main-Source: `870872369653ffaa7aa61b39fe67c4959508c7ec`; Workflow `.github/workflows/ci.yml`; keine anderen Dateien an der Ablauf-Logik beteiligt.
- Acht tatsächlich **erfolgreiche** GitHub-CI-Läufe (PR und Main) gemessen; Job-Dauern aus `/actions/runs/{id}/jobs` einschließlich deren echten Step-Timestamps. `Quality gate` und `Identity PostgreSQL E2E` starten unabhängig voneinander nach dem kurzen `PR scope`.
- Median Quality Gate **220.5 s**, Median PostgreSQL **143.5 s**, Median Typecheck **37 s**. Beide großen Prüfjobs liefen also deutlich ungleich lang. Dabei war der Typecheck ein großer, read-only Schritt am Ende von Quality Gate.

| CI-Run | Trigger | Quality (s) | PostgreSQL (s) | Typecheck (s) | Simulierte CI-Kritische-Dauer nach Umverteilung (s) |
|---|---|---:|---:|---:|---:|
| [#49152720055](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152720055) | main | 221 | 145 | 38 | 183 |
| [#49152400616](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152400616) | PR | 213 | 142 | 35 | 178 |
| [#49152257760](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152257760) | PR | 221 | 139 | 35 | 186 |
| [#49152154748](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152154748) | PR | 296 | 142 | 35 | 261 |
| [#49152046467](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152046467) | PR | 220 | 133 | 40 | 180 |
| [#49151510995](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151510995) | main | 217 | 183 | 38 | 221 |
| [#49151337830](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151337830) | PR | 279 | 153 | 52 | 227 |
| [#49151062928](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151062928) | PR | 218 | 171 | 36 | 207 |

## Umsetzung

**Exakt denselben** Befehl `pnpm run typecheck` vom vorhandenen Quality-Gate-Runner in den bereits parallelen **Identity PostgreSQL E2E**-Runner direkt nach Dependency-Install verschieben. Nicht kopieren: genau **ein** Typecheck bleibt verpflichtend; alle anderen Jobs, Tests, Check-Namen, Checkout-/Main-SHA-, Secrets-, Branch-/PR-Filter, PostgreSQL-Container, Test-Kommandos und Build bleiben identisch.

Das führt weder ein weiteres Workflow-YAML noch einen neuen Job, weitere Runner-Kosten, Secrets oder neue Apps ein. Der vorhandene Datenbanktest-Runner besitzt lediglich eine isolierte lokale `DATABASE_URL` (PostgreSQL-Testcontainer). Das Typecheck-Kommando ist die bestehende monorepo-weite `pnpm -r --if-present typecheck`-Prüfung und verändert weder diese Datenbank noch Cloudflare, Neon oder R2.

## Schätzwert – ausdrücklich kein Messresultat

Bei rein additiven Schrittzeiten erwarten wir nach Verteilung die neue kritische Gesamtdauer (ohne feste Job-Start-/Setup-Schwankungen) von Median **196.5 s** statt **220.5 s**. Mittel der acht simulierten Verbesserungen: **30 Sekunden**. Das ist lediglich eine Rechenprognose auf bestehenden Runs, kein garantierter Effekt; neuer PR-Lauf muss die beiden Job-Dauern erneut messen.

## Prüfungen und Abbruchkriterien

- Typecheck wird genau einmal unter PostgreSQL E2E ausgeführt und darf Fehler nicht unterdrücken. Pflichtstatusnamen `Quality gate`, `Identity PostgreSQL E2E`, `PR scope` bleiben unverändert.
- PR Scope darf Docs-only-Ausnahmen weiterhin genauso handhaben wie zuvor; nur source-relevante PRs oder Main-Push werden schwer geprüft.
- Ein Scheitern von Typecheck muss jetzt **Identity PostgreSQL E2E** rot setzen und den Gesamtmerge blockieren; fachliche Testausfälle dürfen nicht ignoriert werden. Quality Gate behält `pnpm run verify:repo`, `pnpm run test`, alle Offline-Sicherheits-/Privacy-/Backup-/Restore-/Rollback-Regressionsgruppen, Chromium-Tests und `pnpm run build`.
- Finaler PR-HEAD, PR scope + PostgreSQL E2E + Quality Gate, V2 diff risk, unabhängiger Review und Main-Driftcheck; Main-Push-CI danach. Bei unerwarteten Dauer-/Runner-Effekten Rebalancing gesondert untersuchen, **nicht** Tests abschalten.

**Nur Source. Kein Deployment, keine Datenbank-, Rechte-, Secrets-, Provider-, Backup- oder Produktivmutation.** Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## Erste PR-Messung und Korrektur (B32.6R1)

Der erste real getestete PR-HEAD `dc7ee0b4c69d028cf130064e716a92b937cdf41e` (`CI #49153273814`) war funktional komplett PASS, aber **zeitlich kein Erfolg**: Quality Gate **189 s**, PostgreSQL **241 s** (statt 221/145 s im unmittelbar vorherigen Main-Lauf), Typecheck auf dem PostgreSQL-Runner **52 s**. Die dadurch bedingte längere kritische Pfaddauer **241 statt 221 s** war der Grund, **nicht** sofort nach main zu mergen.

Detailanalyse GitHub-Schrittzeiten: Typecheck auf dem PG-Runner **19:27:54–19:28:46 UTC** und zugleich `Verify repository and toolchain` auf dem Quality-Gate-Runner **19:28:00–19:28:35 UTC**. Bei gleicher CI-Konfiguration dauerte die ULC PostgreSQL Lifecycle Suite im Versuch **53 s** statt zuvor typischerweise **32–33 s**. Eine zeitliche Korrelation, kein bewiesener Kausalzusammenhang; gemeinsam genutzte Runner-Kapazitäten können variieren.

**R1-Anpassung:** Typecheck nun am **Ende** des PG-E2E-Jobs nach sämtlichen Datenbanktests. Somit kann der Datenbanktest vor der zusätzlichen Typecheck-Last laufen, und der Typecheck startet nach dem frühen `verify:repo`-Abschnitt. Es bleibt **genau ein** Typecheck und unveränderte Check-Namen/Jobs/Tests. R1 benötigt frischen kompletten PR-CI-PASS und unabhängigen Review auf **dem neuen HEAD**; die tatsächlichen Laufzeiten entscheiden über die Übernahme, nicht nur der Funktions-PASS.
