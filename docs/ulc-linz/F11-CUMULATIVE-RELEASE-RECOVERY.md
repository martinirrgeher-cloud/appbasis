# F11 – Konsolidierter, quellgeprüfter F1.1-Produktivrelease

**Stand:** Source-only, kein Merge und kein Deployment. Der fehlgeschlagene Run
[#49161487283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49161487283)
wurde im schreibgeschützten Admission-Preflight gestoppt. Build, Upload,
Trafficwechsel und Signierung wurden übersprungen; kein Rerun.

## Tatsächliche Ausgangslage

- Letzter beobachteter erfolgreicher geschützter Worker-Release:
  [#49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283)
  auf signiertem Source-Commit `75860f4fc623bbc3040fbe77913338acfa5aaac1`.
- Nachfolgend auf der **ersten Elternlinie von main**:
  #962, #965, #968, #970, #966, #971, #972, #973 und #975.
- Letzte Source-SHA vor diesem Recovery-PR:
  `daac1c8476eea14334e03d053736949c959211dc`.
  Der GitHub-Gesamtvergleich enthält 24 Commits, davon 15 auf dem F1.1-Featurebranch;
  als tatsächliche main-Übernahmen zählen neun. Der kumulative Source-Diff
  umfasst im GitHub-Vergleich 65 Dateien inklusive fünf entfernter alter
  Workflowdateien. Kein SQL-Migrationspfad ist darin enthalten.
- Änderungen betreffen auch `worker/index.ts`, `worker/ui.ts` und Release-/CI-Dateien.
  Daher **CRITICAL** und keinesfalls automatisch ein gewöhnlicher UI-FAST-Release.

## Sicherheitsvertrag

Der zusätzliche Einmalpfad darf nur bei unverändert signierter Live-Baseline,
exakt gepinnter first-parent-Main-Abstammung und einem **separaten neuen**
Source-Review-PR (ausschließlich dieser Admission-Vertrag, Tests und Dokumentation)
greifen. Alle neun früheren PRs müssen durch aktuelle GitHub-Daten ihre Identität,
den exakten finalen PR-HEAD, vollständige PR-Gates, unabhängige Code-Review-
Nachweise und Main-CI belegen.

Einzige historische Ausnahme: Die Main-CI zu PR #971 wurde als
`cancelled` gemeldet, obwohl laut
[Run #49156118342](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49156118342)
alle drei Pflichtjobs mit PASS abgeschlossen waren. Dieser **exakt**
gepinnte Fall bleibt `cancelled`; weder andere Abbrüche noch fehlende
Prüfungen werden pauschal akzeptiert.

Die Quelle des neuen Source-Review-PR darf **keine** anderen Worker-, Workflow-,
Datenbank-, Auth-, Rechte-, Secrets- oder Runtime-Dateien verändern. Main-CI,
neue unabhängige Review-Bestätigung, Produktions-Backup, Live-Signatur,
Hyperdrive-/Rollen-/Origin-Isolation sowie geschützter operatorischer GO
bleiben zwingend. Der Production-only-Workflow selbst wird nicht geändert.

## Aktuell offener Befund: PR #975

Die ursprüngliche Codex-Review-Zusammenfassung in [PR #975](https://github.com/martinirrgeher-cloud/appbasis/pull/975)
bezog sich auf `9f51613eca756837b1cc2ea6c25aad9fb8dad9e6`;
der finale gemergte Feature-HEAD war jedoch
`8e6a923b5dd6d1c1c89f83ac783d87304fc2b276`.
Eine gezielte neue Codex-Review wurde per PR-Kommentar angefordert. GitHub/Codex
prüft beim Nachreview des bereits gemergten PR den **exakten Merge-Commit**
`daac1c8476eea14334e03d053736949c959211dc`. Nur wenn die neue,
unabhängige und zeitlich nach dem Merge abgeschlossene Bot-Review ausdrücklich
**keine Findings** meldet, wird sie als kompensierender Nachweis akzeptiert.
Die ältere Review, bloße CI-Checks, eine laufende Review oder ein Bot-Bericht
für einen anderen Commit bleiben **FAIL**. So wird die tatsächlich nach `main` übernommene F1.1-Quellversion geprüft,
nicht ein veralteter Featurestand.

## Sichere Reihenfolge

1. Source-PR mit Policy und Negativtests unabhängig reviewen, CI vollständig PASS.
2. Exakten finalen F1.1-Stand unabhängig nachprüfen und den fehlenden
   Review-Nachweis schließen; **nicht** stillschweigend übergehen.
3. Separat freigegebener Source-Merge nach Main; neue vollständige Main-CI.
4. Neue gesonderte Produktionsfreigabe. **Nicht** den fehlgeschlagenen Lauf
   erneut ausführen und keinen historischen Workflow als Umgehung verwenden.
