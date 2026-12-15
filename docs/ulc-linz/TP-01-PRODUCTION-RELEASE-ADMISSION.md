# TP-01 – einmalige kritische Production-only-V2-Quellzulassung (historischer Nachweis)

**B41-Nachtrag 13.12.2026:** Diese Liste enthält die **damals** einzeln geprüften 17+1/19-Commit-Ausnahmen, einschließlich des fehlgeschlagenen Preflights #49147370416. Danach wurde die Korrektur PR #964 gemergt, und der geschützte [Production-only-Release #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) veröffentlichte die Source `75860f4fc623bbc3040fbe77913338acfa5aaac1` mit PASS inklusive Signatur. **Die nachstehenden Anweisungen zum künftigen GO gelten heute nicht mehr als ausstehender Releaseauftrag**; die historische Beweiskette bleibt unverändert. Nachfolgende B40/B32.5B-Main-Commits sind gesondert freizugeben. Aktuelles Runbook: [tooling/ULC-LINZ-RELEASE.md](../../tooling/ULC-LINZ-RELEASE.md).

**Stand:** 13.12.2026. **Letzter signierter Produktions-Source:** `8b93b54a28a746dec07ba7b408f9a4355da3d146` (Production-only Run #49126433675). **Geprüfter Main-Freeze:** `0715c94be08f2fd29b2523667addf1ff6afd11ae`. Der bestehende aktuelle Production-Receipt wird vor einem späteren Worker-Upload nochmals live und unabhängig verifiziert; keine historische `current.json`-Datei ersetzt ihn.

## 17 exakt signierte Main-Vorgänger

| PR | Squash-Commit |
| --- | --- |
| #944 B32 | `dc00b2ca3f6f625728e280bb00565a05d0d0c199` |
| #943 TP-01 | `18d389c0ca42c1968046c19cfc6ea0a591aa6e5e` |
| #945 B32.2 | `83cd959da4db70640630aabaae1b77b876b3f999` |
| #946 TP-02 | `7eee65bd7b120ddbf5c7ccd76d63a2e14acbba72` |
| #947 B32.3 | `e00a7ded9194a6d885cf3f9044c8fa8909db7a27` |
| #948 TP-03 | `002674e5a7f6577ea03a69152e239b370f03a7dd` |
| #949 B32.4A | `c7101f6d9b6ed15332c70b93be5a1787c04fa62a` |
| #950 B33 | `25f5d5c33bf4602b6ea1835ddf076348491ae49b` |
| #952 B34 | `79e9d3eb704ea9b4526d209fdeaf2236333517d6` |
| #951 TP-04 | `58b50282331411cf51162b39d08889ee622efad3` |
| #954 B35 | `1edb6641e7fae8dc9dfc8a7c4bd874a7146f43a9` |
| #953 B32.4B | `cb373a786d58e20cdc9f69dfb3acfcb1c6e9b006` |
| #955 B36 | `790af6753201e34d900b024f84379c63348b5557` |
| #957 B37 | `ad6f0224ace909f194418f2b610dc51b9d8c71e9` |
| #958 B38 | `05a53b4de50c25b9252b523f480ca33a9be198b0` |
| #960 B36-P1-Recovery | `c30499efa9883ff475dd22b3fac85b42553f9e96` |
| #959 B32.5A | `0715c94be08f2fd29b2523667addf1ff6afd11ae` |

Der *achtzehnte* Commit muss exakt dieser separat geprüfte Policy-only-PR sein. Der kumulierte Diff ist **CRITICAL** und wird niemals als FAST/STANDARD umklassifiziert. Jede weitere Main-Änderung vor Abschluss macht den Pin ungültig.

## Exakte historische CI-Ausnahmen statt erfundener grüner Checks

Die historischen PR-HEAD-CI- und unabhängigen Final-HEAD-Reviews bleiben zwingend. Für historische Main-Push-CI wird normalerweise ebenfalls `completed/success` verlangt. Genau drei frühere Main-Push-Runs wurden infolge paralleler Main-Merges durch die Main-CI-Concurrency abgebrochen und können nicht als PASS attestiert werden:

- **B36 #955:** Run #49143080279 `completed/cancelled`; die drei sichtbaren Einzeljobs PR scope, PostgreSQL E2E und Quality gate sind jeweils SUCCESS.
- **B37 #957:** Run #49143102966 `completed/cancelled`, noch vor Start eines Jobs. Der GitHub-API-Versuch, lediglich fehlgeschlagene Jobs erneut auszuführen, wurde mit HTTP 403 `This workflow run cannot be retried` abgewiesen.
- **B36-Fix #960:** Run #49144602734 `completed/cancelled`; alle drei sichtbaren Einzeljobs SUCCESS.

Der V2-Runner verifiziert diese drei exakten Run-IDs, SHAs, Branches, Pfade, Run-Attempts, Status und Job-Inventare read-only. Alle anderen Main-CIs müssen erfolgreich sein. Zusätzlich müssen **der spätere vollständige Main-CI-Lauf des finalen Release-SHA und sämtliche PR-Head-Gates erfolgreich sein**. Diese Ausnahme gilt nur für die hier festgelegten drei historischen, unveränderlichen Abbrüche.

## Historischer P1-Fund B36 #955

Der Codex-Review zu #955 meldete einen **P1-Fund** über eine entfernte positive Auth-/DELETE-/TRUNCATE-Testabdeckung. Dieser Review wird ausdrücklich **nicht** als grün umgedeutet. Der Source-Vertrag akzeptiert lediglich dieses exakt referenzierte alte P1-Finding und verlangt die im Nachfolge-Squash #960 wiederhergestellte positive und tatsächlich ausgeführte SQL-Prädikatprüfung, eigenständige erfolgreiche PR-HEAD-CI und unabhängigen Codex-Review des finalen #960-HEAD ohne Findings. Sonstige Review-Funde bleiben STOP.

## Sicherheitsgrenzen / nächster Betreiberentscheid

Nur Quellzulassung für den vorhandenen `ulc-linz-production-only-release.yml`, **kein neuer Workflow**, keine Datenbankmigration, keine SQL-/Neon-/Cloudflare-/Secrets-/ACL-/Backup-/Ingress-Mutation. Der unveränderte spätere produktive Preflight prüft weiterhin den tatsächlich signierten LIVE-Receipt, unabhängige Main-CI, Auth und Rollen, Cloudflare-Bindings, Neon70 und frisches verschlüsseltes K2-EU-R2-Backup. Stage wird nicht automatisch veröffentlicht.

**Source-Merge:** nur bei vollständiger finaler PR-CI, unabhängigen Review ohne Befund und erneut geprüftem eingefrorenem `main`, mit ausdrücklichem Betreiber-GO. **Produktivdeployment:** getrennte ausdrückliche Freigabe `TP-01 PRODUCTION GO` und GitHub-Environment-Schutz. Kein automatischer Merge oder Dispatch. Der spätere Release beinhaltet zusätzlich alle zuvor gemergten B32–B38-/TP-Änderungen, nicht nur den Trainingsplan-Fix.

## TP-01 PRE-FLIGHT RECOVERY – 13.12.2026 (NO DEPLOY)

Die separat freigegebene Production-only-Ausführung [#49147370416](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49147370416), auf `main=fca15db29ade35f37fcc0786b58bc7f84365e6d5`, ist im **rein lesenden Preflight** mit `PERMANENT PROD FIRST STOP: V2 reviewed source drift` fehlgeschlagen. Die vorgeschalteten 34 Offline-Source-Tests und Typechecks waren PASS. **Build, Worker-Upload, Trafficwechsel und neuer Receipt wurden nicht ausgeführt; die Recovery-Journal-Datei war noch nicht angelegt.** Ein Retry desselben SHA ist nach dem bestehenden `firstAttemptOnly`-Vertrag unzulässig.

### Reproduzierbare Ursache

Die bestehende V2-Zulassung verwendet `git diff --name-status --no-renames`. Bei der früheren M6-Test-Dateiumbenennung wird der alte Pfad als **D** und der neue als **A** erfasst. Der nachgelagerte `sourceAndMainFence` verwendete hingegen `git diff --name-only` **mit aktivierter Rename-Erkennung**, die nur den neuen Pfad liefert. Der Vergleich zweier verschieden normalisierter, ansonsten unveränderter Pfadlisten löst die falsche Drift-Sperre aus. Das ist **keine nachgewiesene Main-/Live-Manipulation**; das Fehlerbild ist durch einen isolierten Git-Commit-Rename-Test reproduzierbar.

### Eingrenzung des Source-Fixes

- Ein einziger gemeinsam verwendeter `readChangedPaths`-Parser mit `--name-status --no-renames` dient V2-Zulassung **und** nachgelagertem Pre-/Post-Upload-Quellschutz. Verschiedene Rename-Semantik kann nicht mehr unbeabsichtigt zwischen den beiden Prüfungen entstehen. Unbekannte Git-Diff-Statuswerte bleiben STOP.
- Ein echter Wegwerf-Git-Repositorytest erzeugt eine Umbenennung und verifiziert, dass die alte `--name-only`-Prüfung auseinanderlief, während die neue gemeinsame D/A-Pfadinventur identisch ist. Der bisherige B12-Workflow-Vertragstest wurde vom veralteten `--name-only`-Textmarker auf einen Nachweis des neuen **gemeinsamen** Parsers korrigiert (erster CI-Lauf hatte hier erwartungsgemäß FAIL). Die bestehende Sperre für erneute Production-Dispatches auf derselben SHA bleibt.
- Die kritische V2-Brücke erhält **genau einen zusätzlichen Vorgänger-Pin**: separat geprüfter PR #963, Squash `fca15db29ade35f37fcc0786b58bc7f84365e6d5`, finaler PR-HEAD `b95dfa597fe1e46dd16a7c728ead40f3754d199b`. Künftig muss der 19. Squash-Commit exakt diesem gesondert geprüften Source-Recovery-PR entsprechen; der alte 18er-Release-Head bleibt nach dem Fehlversuch unzulässig.
- **Unverändert:** signierter LIVE-Receipt, sämtliche PR-/Main-CI-/Codex-Nachweise, historischer B36-P1-Fix, die drei explizit dokumentierten `cancelled` Main-Runs, Risiko `CRITICAL`, Produktautorisierung, Cloudflare-/Neon-/Hyperdrive-/R2-/Auth-/Origin-/Backup-Gates und der aktive Production-only-Workflow.

Es gibt **keine** automatische Freigabe zur Produktion aus dieser Quellreparatur. Nach vollständiger erneuter PR-CI, unabhängigem Review und separater Source-Freigabe muss der neue Main-Commit erfolgreich die gesamte Main-CI bestehen; erst danach darf auf der neuen SHA eine **neue ausdrückliche Production-GO-Entscheidung** getroffen werden. Den roten Run #49147370416 nicht rerunnen. Bei weiterem Preflight-STOP erneut zuerst die Ursache und nachgelagerte Prüfpfade analysieren.
