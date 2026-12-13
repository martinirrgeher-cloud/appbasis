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
  #962, #965, #968, #970, #966, #971, #972, #973, #975 und #979.
- Letzte Source-SHA vor diesem Recovery-PR:
  `dfd55eb1204790730d968e63ab5cee43f2197722`.
  Der GitHub-Gesamtvergleich enthält 25 Commits;
  als tatsächliche main-Übernahmen zählen zehn. Der kumulative Source-Diff
  umfasst im GitHub-Vergleich 66 Dateien inklusive fünf entfernter alter
  Workflowdateien. Kein SQL-Migrationspfad ist darin enthalten.
- Änderungen betreffen auch `worker/index.ts`, `worker/ui.ts` und Release-/CI-Dateien.
  Daher **CRITICAL** und keinesfalls automatisch ein gewöhnlicher UI-FAST-Release.

## Sicherheitsvertrag

Der zusätzliche Einmalpfad darf nur bei unverändert signierter Live-Baseline,
exakt gepinnter first-parent-Main-Abstammung und einem **separaten neuen**
Source-Review-PR (ausschließlich dieser Admission-Vertrag, Tests und Dokumentation)
greifen. Alle zehn früheren PRs müssen durch aktuelle GitHub-Daten ihre Identität,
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

## Nachgewiesene P1-Korrektur: PR #975 → #979

PR #975 wurde unter dem exakten Merge-Commit
`daac1c8476eea14334e03d053736949c959211dc` unabhängig
reviewt und besitzt **einen bestätigten offenen P1-Befund** (Review-Kommentar
`4906205139`, Autosave-/Athleten-Race-Condition). Dieser Befund wird weder
als `PASS` umgedeutet noch aus der GitHub-Historie gelöscht.

PR #979 wurde danach als **nächste Main-Übernahme** auf
`dfd55eb1204790730d968e63ab5cee43f2197722` gesquasht;
sein vollständiger finaler Source-HEAD ist
`d12fa6eb64cfb7f02cc6111f4d7fe4e90509a757`.
Für diese Korrektur sind die exakte Vier-Dateien-Änderung, PR-CI,
erfolgreiche Main-Push-CI
[#49167773073](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49167773073)
und unabhängiger Codex-Review ohne Findings belegt.

Die kumulative Zulassung verlangt **beide** unverfälschten Tatsachen:
das exakt identifizierte P1-Finding aus #975 und dessen durch #979
unabhängig überprüfte Korrektur. Ein anderes Finding, eine andere
Remediation-SHA, fehlende PR-Gates, zusätzliche Dateien oder ein veränderter
First-Parent-Pfad führen zu STOP. Kein pauschales Review-Bypass.

## Sichere Reihenfolge

1. PR #979 mit exakt geprüftem finalem HEAD, Codex-Review und Main-CI: **PASS, gemergt**.
2. Diesen Source-PR mit aktualisierter Policy und Negativtests unabhängig reviewen,
   CI vollständig PASS und sämtliche historischen Belege fail-closed prüfen.
3. Separat freigegebener Source-Merge nach Main; neue vollständige Main-CI.
4. Neue gesonderte Produktionsfreigabe. **Nicht** den fehlgeschlagenen Lauf
   erneut ausführen und keinen historischen Workflow als Umgehung verwenden.
