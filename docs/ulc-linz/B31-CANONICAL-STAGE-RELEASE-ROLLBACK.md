# B31 — Ein kanonischer Stage-Release und gezielter Worker-Rollback (Architekturentscheidung)

**B33-Statusabgleich (13.12.2026):** Der nachfolgende Architekturtext dokumentiert den *damaligen* Entwurf von PR #937. B31 Stage-Release, signierter Rollback und Wiederherstellung wurden anschließend technisch mit PASS durchgeführt; siehe [B32-Retirement](./B32-LEGACY-PREVIEW-OPERATOR-RETIREMENT.md) und die signierten GitHub-Nachweise. Die Schritte mit „noch nicht implementiert“ unten sind historische Planungsstände, **keine aktuell gültigen Operatoranweisungen**. Verbindlich für neue Starts ist [ULC-LINZ-RELEASE](../../tooling/ULC-LINZ-RELEASE.md). Diese redaktionelle Korrektur erteilt keine neue Stage-/Produktivfreigabe.

**Historischer Planungsstand:** 13.12.2026 · SOURCE IMPLEMENTATION IN DRAFT PR #937, damals technisch noch nicht abgenommen.

## Ziel und Nichtziele

Ein einziger geschützter Stage-Einstieg bedient dauerhaft die beiden klar getrennten Operationen **RELEASE** und **ROLLBACK**. Keine Kopie der in B26–B30 entfernten T19/T32/T54/K04-/gekoppelten Stage→Production-Workflows. Kein eigenständiger Production-Teil im Stage-Operator. Die bisherigen signierten Nachweise bleiben unangetastet.

**Nichtziele:** Datenbankrollback, SQL-Migration, automatisches Recovery, globale Stage-/Production-Promotion, Änderungen an Rechten, Secrets, Backup, Hyperdrive, Cloudflare-Routen oder Produktivtraffic. Eine unbelegte alte Worker-Version darf nie als Rollbackziel aus einer bloßen Versionsliste gewählt werden.

## Reale Ausgangslage am B30-Main `2973eea8b43107b4b6dbbc0cc442aaac9068b740`

- Der bestehende Operator `.github/workflows/ulc-linz-stage-worker-update.yml` ist **Stage-only**, setzt aber fest auf `tooling/ulc-linz-stage-worker-update.mjs`, `assembleP05StageCandidate` und die T54→P01→P05-Overlaykette. Er ist **kein** aktueller-Main-Release. Vor einer erfolgreichen Umstellung darf er nicht mit dem Etikett „aktuelle Testversion“ gestartet werden.
- Die separate geschützte `.github/workflows/ulc-linz-production-only-release.yml` und `tooling/ulc-linz-production-only-release.mjs` bleiben unberührt. Ihr V2-Quellprüfpfad entscheidet selbst über Produktivfreigaben; ein Stage-Receipt ist **kein** Production-Receipt.
- Die vorhandene `.github/workflows/ulc-linz-k03c-canonical-build.yml` prüft bereits Stage- und Production-Bundles offline ohne Provider-Credentials. Wiederverwenden, **keinen zweiten Bundle-Workflow** erzeugen.
- B30 entfernte den historischen Stage/Production-Kopplungsoperator und die T19-/T32-Operatoren. B28/B29 entfernten alte T54-/K04-Stage-Recovery-Einmalpfade. Keinen davon wiederbeleben.
- Der Stage-Worker heißt `appbasis-ulc-linz`; Production heißt `appbasis-ulc-linz-production`. Stage bleibt auf `generated-preview-ulc-linz` mit eigener Vorschau-Datenbank/HYPERDRIVE und `SECURITY_LOG_HYPERDRIVE`, getrennt von Production.

## Architektur: bestehender Operator, ein Runner, ein enges Policy-Modul

| Komponente | B31-Auftrag | Zusätzlicher Workflow? |
| --- | --- | --- |
| `.github/workflows/ulc-linz-stage-worker-update.yml` | Bestehenden Stage-Einstieg **in-place** auf exakten Main-Release und gesicherten Rollback umstellen. `workflow_dispatch` mit `action`, `expected_main_sha`, `expected_live_stage_version`, `approval`; beim Rollback zusätzlich `target_stage_evidence_id`. | **Nein** |
| `tooling/ulc-linz-stage-worker-update.mjs` | Historischen P05-Assembler aus dem **aktiven Ausführungspfad** lösen; dieselbe CLI für `preflight/build/upload/deploy/verify/record/cleanup` bzw. `preflight/rollback/verify/record/cleanup` verwenden. Kein Prod-Runner-Aufruf und kein Prod-Schreibzugriff. | Nein |
| Kleines reines Stage-Policy-Modul | Session-/Target-/Receipt-/Bindings-/Schema-Guard: ausschließlich Daten, die zuvor aus GitHub/Cloudflare/Preview-DB authentisch gelesen wurden, validieren. Keine Provideraufrufe beim Import. | Nein |
| Vorhandene Stage-Operator-/CI-Tests | Die P05-Exklusivbehauptungen für den neuen Operator aus dessen aktiven Tests entfernen und wenige **parametrisierte** negative B31-Fälle ergänzen; historische P05-Fach-/Evidenztests nur behalten, soweit sie noch echte Verträge absichern. | **Keine neuen top-level CI-Workflows** |
| Ein neues B31-Architekturdokument | Operative Freigaben, Guards und Rollbackgrenzen auf einer Seite dokumentieren. | Nein |

**Vereinfachungsregel:** Ein Operator, ein ausführbarer Stage-Runner, ein einheitlicher Stage-Receipt-Vertrag, ein Stage-Testbündel. Keine separaten `-recovery`, `-fix`, `-policy-exception` oder Release-pro-Versionsnummer-Dateien.

## Gemeinsame READ-ONLY Admission — vor jeder Cloudflare-Mutation

1. **Operatoridentität:** `workflow_dispatch` ausschließlich auf `refs/heads/main`, exakte Repository-/Workflowkennung, `GITHUB_RUN_ATTEMPT=1`, exakte 40-stellige `GITHUB_SHA == expected_main_sha`, passende explizite Zustimmung zu genau **einer** Aktion. Manuelle GitHub-Environment-Freigabe `generated-preview-ulc-linz`; niemals PROD-Environment oder PROD-GO übernehmen. Der Operator muss den derzeitigen GitHub-Main-HEAD frisch gegenprüfen.
2. **CI/Source:** vollständig erfolgreiche Main-Push-CI und die für geänderte Quellen erforderlichen PR-/Risk-/Build-Nachweise auf den richtigen SHAs. Ein unsicherer, unreviewter oder zwischenzeitlich weitergeschobener Main blockiert. Kein bloßes „CI irgendwann grün“.
3. **Live-Ausgangszustand:** Cloudflare GET für Stage und Production, eindeutige Version mit **100 % Traffic**, exakte Worker-/Subdomain-/Route-Identität, aktuelle Version-/Bindingsinventur. Keine bereits gesplitteten 90/10-Deployments oder parallelen ungeklärten Changes.
4. **Stage-Isolation:** beide aktiven Stage-Hyperdrive-IDs, Stage-Preview-DB-/Auditrollen, `BETTER_AUTH_SECRET`-Bindung, `APPBASIS_RUNTIME_ENVIRONMENT`, `APPBASIS_BASE_URL` und Origin-Schutz bestätigen. Aus den vorhandenen Guards der P05-/K04-/Production-only-Kontrakte ableiten, **nicht** Identitäten aus frei formulierter Dispatch-Eingabe übernehmen. Kein Production-Datenbank-URL-/Secret-/Binding-Pfad.
5. **Nachweisquelle:** letzter vertrauenswürdiger erfolgreicher Stage-Release-/Rollback-Receipt und tatsächliche Cloudflare-Liveversion müssen zusammenpassen. Fehlender/veralteter/unvollständiger Receipt bedeutet STOP. Für den **ersten** B31-Release ist ausschließlich ein begrenzter, separat authentisch geprüfter Übergang von der vorhandenen signierten Stage-Evidenz zulässig; keine frei erfundene „initiale gesunde Version“.
6. **Kompatibilität:** tatsächliche Vorschau-Schema-/Rollen-/Auth-Eigenschaften lesen, kompatible bekannte App-Verträge prüfen. Stage-Code-Rollback stellt **keine Daten** zurück. Bei nicht nachgewiesener Abwärtskompatibilität, geänderten Hyperdrives, fehlender referenzierter Version oder Provider-Ressourcen-Drift STOP.
7. **Rennbedingungen:** die bestehende Concurrency-Gruppe serialisiert die geschützten Release-Operatoren. Vor jedem irreversiblen Schritt **main, Stage-Liveversion und Production-Liveversion erneut lesen**; jeder Mismatch bricht vor Trafficänderung ab.

## Modus RELEASE — aktuelle Main-Anwendung nach Stage

1. Die **kanonische** App-Quelle aus dem überprüften aktuellen `main` bauen; K03c-Dual-Bundle/Production-only-Offlinelogik als **reinen Builder** wiederverwenden, ohne den Production-Release-Runner oder dessen Produktivfreigabe aufzurufen.
2. Eindeutiges Stage-Wrangler-Config-Manifest ausschließlich aus bereits authentisch validierten bestehenden Preview-Bindings erzeugen; Stage-Worker-Name/-URL sind **fest verdrahtet**. `APPBASIS_BUILD_SHA` = aktueller `main`; Artefakt-/Source-Digest und Bindings-Fingerprint festhalten. Typecheck, relevante Runtime-/Security-Tests und Wrangler-Dry-Run ohne Provider-Schreibzugriff.
3. Neue Stage-Worker-Version **zunächst ohne Trafficänderung hochladen** und deren echte Cloudflare-Version-ID und Bindings read-only zurücklesen; keine Wiederholung bei unklarem Uploadausgang. Falls das gewählte Provider-/Wrangler-Verfahren keinen entkoppelten Upload erlaubt, wird die Implementierung vor Freigabe umgestellt — **kein direktes `wrangler deploy` als stiller Ersatz**.
4. Unveränderten vorigen Stage-Stand, Production-Stand und aktuelle Main-Commit-ID **erneut** bestätigen. Dann ausschließlich die genau geprüfte neue Stage-Version mit **100 % Stage-Traffic** aktivieren. Kein Schreiben an Production.
5. Cloudflare Readback der tatsächlichen 100%-Version, Binding-Parität und unveränderten Production durchführen; öffentliche Stage-Auth-/Deny-/UI-/API-Smokes ohne Testdatenerzeugung oder personenbezogene Daten. Fehler -> STOP und schreibbereinigtes Recovery-Journal; **kein automatisches Zurückrollen**.
6. Erst nach allem PASS einen eindeutig diesem Lauf zugeordneten erfolgreichen GitHub-Deployment-Receipt ausstellen; fehlerhafte/abgebrochene Läufe dürfen keinen PASS-Receipt erhalten.

## Modus ROLLBACK — ausschließlich signierte zuvor gesunde Stage-Version

1. Der Operator wählt nur **Rollback**; die Evidence-ID wird **automatisch** aus dem zuletzt verifizierten Stage-Receipt bezogen, nicht als freie Benutzerangabe. Ziel ist ausschließlich die **unmittelbar vorherige** gesunde Stage-Version aus der vertrauenswürdigen Receipt-Kette. Auch ein zweiter zurückliegender Zustand ist **nicht** generisch zulässig.
2. Der Runner liest die authentischen GitHub-Deployment-Objekte, Status, Bot-Identität, exakte Commit- und Run-Nachweise, unveränderliche Vorversions-/Build-SHA-Referenz und Cloudflare-Version **read-only**. Eine fehlende oder nicht mehr vorhandene Version ist unzulässig.
3. Aktuell live, Ausgangs-Receipt, signierter Ziel-Receipt und Deployment-Run müssen kohärent sein; die Zielversion muss bei ihrer erfolgreichen Stage-Smoke tatsächlich **100 % Stage** bedient haben. Produktionsversion/Bindungen dürfen während des ganzen Vorgangs nicht verändert werden.
4. Vor Umschalten müssen Stage-Bindings mit der geprüften Zielversion kompatibel sein, inklusive derselben Stage-Hyperdrive-IDs und Secret-Bindung; **aktuelles Stage-Schema und aktueller Auth-Vertrag** müssen einen Rücksprung erlauben. Kein Rollback bei zurückgebauten/änderten externen Ressourcen.
5. Es gibt **genau eine** ausdrückliche 100%-Traffic-Mutation auf die authentisch verifizierte vorhandene Version; kein Rebuild eines historischen Quellstands. Cloudflare dokumentiert ein Rollback als neuen 100%-Deployment-Eintrag, nicht als alte Workflow-Wiederholung.
6. Danach identisches read-only Smoke-/Live-/Production-Readback und **neuer** GitHub-Receipt vom Typ `rollback` mit Verweis auf signiertes Ausgangs- und Ziel-Evidence-ID. Fehlgeschlagener Smoke = STOP, kein zweiter automatischer Versuch.

## Ein einziges B31-Evidence-Schema (neu, getrennt von Production)

GitHub Deployment `ulc-linz-stage-current-evidence`, durch `github-actions[bot]` und erfolgreichen GitHub-Deployment-Status legitimiert. Payload-Version 1; Felder:
- `mode`: `release` oder `rollback`, `runId`, `runAttempt=1`, `runSha`, `headSha`;
- `fromStageVersion`, `toStageVersion`, `toBuildSha`, `sourceDigest`;
- `previousEvidenceId`, bei Rollback `targetEvidenceId`, `observedProductionVersion`;
- `stageBindingsDigest`, `previewCompatibilityEvidence` (nur IDs/Digests/Status, **keine** URL-Passwörter oder personenbezogenen Werte);
- `smokePassed=true`, `stageTrafficPercent=100`, `productionUnchanged=true`, Signatur der Lauf-/Job-Identität über GitHub.

**Wichtig:** GitHub-Bot-Deployment + überprüfte Workflow-Historie ist ein authentifizierter Evidence-Mechanismus, **keine eigene kryptographische Signatur**. Nur die vom geschützten Workflow erzeugte Receipt-Kette zählt; ältere T52/T54/P05-Records bleiben historisch lesbar, gelten aber nicht automatisch als B31-Release.

## Mutationsgrenzen und Fehlermatrix

| Fall | Ergebnis |
| --- | --- |
| PR/Push/Rerun statt erstem, freigegebenem Main-Dispatch | **STOP vor Providerzugriff** |
| Main oder Stage-Version driftet vor Upload oder Trafficwechsel | **STOP vor Trafficwechsel** |
| Main CI/Review/Source-Digest fehlen | **STOP vor Upload** |
| Stage/Production-Origin, Hyperdrive-IDs, DB-Rollen oder Secret-Binding abweichend | **STOP vor Upload bzw. Rollback** |
| Zielversion nicht signiert, veraltet, gelöscht oder nicht schema-kompatibel | **STOP vor Rollback** |
| Deployment-API/Netzwerkresultat unklar | **STOP**, read-only Inventur, kein Auto-Retry |
| Smokes/Readback nach Umschaltung fehlschlagen | **FAIL**, Recovery-Journal, **kein** zweiter Trafficwechsel |
| Productive Worker ändert sich während des Laufs | **FAIL / Incident**, keine Signatur |
| Alles nachweislich PASS | **ein** neuer Stage-Receipt, kein Production-Receipt |

## Minimaler Test- und Abnahmeumfang (keine Testfabrik)

**Vor SOURCE MERGE:**
- Vorhandene CI (PR Scope, Quality Gate, Identity PostgreSQL E2E), Release-V2-Risk-Klassifizierung, K03c-Dual-Bundle und unabhängiger Review auf **exaktem letzten PR-HEAD**.
- In den **bestehenden Stage-Vertragstests** tabellarisch: falsches Repo/Main, Rerun, falscher GO, fehlende Liveversion/Receipt, Cross-Worker-/Binding-Drift, fremdes Rollbackziel, Schema-Inkompatibilität, Main-Drift, Cloudflare-Fehler, fehlende Smokes, keine PASS-Receipt nach Fehlzustand.
- Ein paar positive, rein lokale Mocks für `release` und `rollback`; dokumentierter Wrangler-Syntaxcheck, keine Providerwrite-Tests in PR-CI. Keine zusätzlichen historischen Release-Matrix-Workflows.

**Erst nach separatem STAGE GO:** echter Stage-only Pilotlauf auf freigegebenem aktuellen `main`, Production-Version vor/nach unverändert, authentifizierte Stage-Fachabnahme. Erst nach **gesonderter** Freigabe einen kontrollierten Rollback-Probelauf auf das unmittelbar vorherige, signiert kompatible Stage-Ziel. Der Test darf keine Echtdatenlöschung benötigen.

**Abschlusskriterien B31:** Ein konkreter freigegebener Workflow ersetzt den P05-Operator vollständig, keine T19/T32/T54/K04-Restaktivierung, alle Negativ-/Positive-Tests PASS, unabhängiger Review, aktueller Stage-Release und gesonderter Rollback real PASS, dokumentierte Postchecks. Vorher ist **nur das Architekturkonzept**, nicht der Stage-Rollback, PASS.

## Wichtige Integrationsentscheidung zum Production V2 Gate

Der aktuelle Production-only-Admission-Pfad hat strenge, historisch SHA-/PR-gebundene Source-Chain-Regeln. Die B30-/B31-Merges dürfen daher **nicht** unbemerkt als frei erlaubte Produktions-Source-Prefixes behandelt werden. Für den **nächsten produktiven App-Release** muss im gleichen fachlich zusammengehörenden, reviewten Source-Paket gezielt nachgewiesen und ggf. angepasst werden, wie B30/B31 in die V2-Source-Kette passen. **Keine Lockerung des Sicherheitsvertrags allein wegen eines neuen Stage-Operators.**

## Arbeits- und Freigabegrenze dieser B31-Dokumentation

Dieses Dokument autorisiert **keinen** Providerzugriff, kein Stage-/Produktives Deployment, keine SQL-/Neon-/Cloudflare-/Secrets-/ACL-/Backupänderungen. Die praktische Implementierung soll **im selben B31-PR** fortgesetzt werden, statt für Design, Workflow, Runner, Review und Fix mehrere Folge-PRs aufzubauen. Der bestehende P05-Workflow ist bis dahin historisch und für allgemeine aktuelle Releases gesperrt.

## Verifiziertes Codeinventar und Rückbaupotenzial (vor Implementierung)

Am B30-Main gezählte **physische Zeilen**, keine Aussage über Laufzeitwirkung:

| Heute vorhandener Stage-Pfad | Zeilen |
| --- | ---: |
| `ulc-linz-stage-worker-update.yml` | 90 |
| `ulc-linz-stage-worker-update.mjs` | 618 |
| `ulc-linz-stage-worker-update.test.mjs` | 351 |
| Fünf P01–P05-Stage-Candidate-Skripte zusammen | 1.069 |
| **Summe inventarisierter Dateien** | **2.128** |

Diese 2.128 Zeilen sind **nicht** automatisch löschbar: P01–P05-Kandidaten können von historischen Beweisen, Quelltests oder anderen Runnern importiert werden. Rückbau nur nach echtem Referenz-/Aufrufnachweis und bestehender Sicherheits-/Historienregel. Ziel ist eine kleinere **aktive** Release-Kette; eine Nettoeinsparung darf erst nach der tatsächlichen Implementierung gezählt werden. Nicht den historischen Testbestand pauschal durch eine ebenso große neue Testmatrix ersetzen.

**Sofortiger belegter Nutzen dieses Designs:** keine neue Workflowdatei, kein neuer einmaliger Recovery-Operator, keine Kopplung an das Produktivdeployment. Die konkreten Netto-Zeilen und eingesparten manuellen Freigaben werden erst nach dem finalen B31-Source-Diff und einem real erfolgreichen Stage-Fachtest beziffert.

## Review-Korrektur: Identität der tatsächlich ausgerollten Worker-Version

Ein signierter B31-Rollback-Receipt hält explizit `workerIdentity=legacy-p05` oder `canonical` fest. Die Unterscheidung wird **aus der überprüften Zielversion** übernommen, nicht aus der Aktionsart `release`/`rollback` geraten. Dadurch bleibt ein späterer zweiter Rollback auf die ursprüngliche P05-Version zulässig, selbst wenn die unmittelbar vorangehende, signierte Vorgängerversion ein **B31-Rollback-Receipt** und keine ursprüngliche P05-Release-Evidence ist. Der historische P05-Fallback darf weiterhin keine kanonische Canary-Route voraussetzen. Falsche/unbekannte Identitäten führen zu STOP. Separate Negativ- und Mehrfach-Rollback-Regression ergänzt.

## Umsetzung im laufenden B31 Draft-PR (noch keine Live-Abnahme)

- Bestehendes `ulc-linz-stage-worker-update.yml` **in-place** auf zwei klar getrennte Operationen umgestellt; kein neuer Workflow, Production-only unverändert.
- Aktiver `ulc-linz-stage-worker-update.mjs` nutzt **aktuelles kanonisches `main`** statt `assembleP05StageCandidate`. Version zuerst ohne Traffic hochladen, danach genau eine geprüfte 100%-Stage-Umstellung. Rollback verwendet dieselbe CLI ohne alten Workflow-Replay.
- Neue reine `ulc-linz-b31-stage-contract.mjs`-Validierungen und `ulc-linz-b31-stage-contract.test.mjs`-Negativtests. Bestehende Stage-/T23-/B30-Regressionsprüfungen auf aktive B31-Grenzen aktualisiert. Tests dem **vorhandenen** Quality Gate hinzugefügt; kein neuer CI-Workflow.
- Status explizit: **Source-Implementierung vorhanden, PR/CI/Review und echte geschützte Stage-/Rollback-Akzeptanz noch ausständig.** Kein technisches Live-PASS und kein neues signiertes Stage-Receipt behauptet.
- Für den allerersten B31-Release wird eine echte signierte P05-Bootstrap-Evidence (gleicher Live-Version/Build-SHA/Run) verlangt. Ein Stage-Stand ohne überprüfbaren Vorgänger **stoppt**; dies ist keine Freigabe zur improvisierten alten T19-/K04-Wiederherstellung.
- Zum Schutz des regulären Releaseprozesses bleibt PR #937 **Draft** bis das vollständige CI und unabhängige Review auf dem letzten HEAD bestanden sind. Danach ist ein gesondertes `B31 SOURCE MERGE GO` und später ein eigenes `B31 STAGE GO` nötig.

## B31.1 – Übergang vom tatsächlich live geschalteten K04 Stage FIX (13.12.2026)

**Belegter IST-Stand:** [K04 Stage FIX Run #48946323287](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48946323287) war am 12.12.2026 erfolgreich; der signierte GitHub-Deployment-Nachweis **#8491716762** führt die Stage-Version `8df35efa-7853-4da7-8b4e-13c62faa5308` mit Build-SHA `eb355c3cfabe5ae65920cd1d50abcd428817614f` und dem Kalenderflag `enabled`. Der alte P05-Receipt ist daher **nicht** der aktuelle Stage-Ausgangszustand. B31 vor dieser Änderung würde beim ersten Source-to-Stage-Release fail-closed stoppen. Das ist kein Grund, historische Release-Workflows erneut zu aktivieren.

**Korrektur:** B31 erkennt exakt **diesen einen** signierten K04-Stage-FIX-Receipt (Deploy-ID, Run, SHA, Workflow, Job, Success-Status, Vorgänger-Recovery, echte Worker-Version, Build-SHA, G04-Befund, 0 Datenbank-/Rechteänderungen) als erlaubten ersten Vorgänger. Für spätere Releases gilt ausschließlich die eigene aktuelle signierte B31-Receipt-Kette. Es ist **keine generische Ausnahmeregel für beliebige alte Releases**.

Der kanonische Stage-Renderer erhält den live vorhandenen Kalenderzustand `enabled` ohne Rückbau auf `t19-stage-protected`; exakt die `APPBASIS_BUILD_SHA` darf sich mit dem neuen Release ändern. Der B31-Rollback erlaubt die signierte K04-Version als unmittelbaren Vorgänger, prüft zusätzlich den Fingerprint der B31-Vorversion und die aktuelle v3/G04-Lesebereitschaft. Production-Renderer, Worker-Name, Origin, Secrets, Datenbank-/Hyperdrive-Zuordnungen und der Traffic von Production bleiben unverändert.

B31.1 führt **keinen neuen Workflow**, keinen Stage-/Produktivrelease, kein SQL-Write und keine Secrets-/ACL-/Backupänderung ein. Ein echter Stage-Durchlauf erfordert weiterhin separaten `B31 STAGE GO`; Source-Korrekturen dürfen erst nach vollständiger eigener PR-CI und expliziter Source-Freigabe nach `main`.

