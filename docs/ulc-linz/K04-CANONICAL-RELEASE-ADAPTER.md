# ULC Linz K04 – kanonischer Worker-Release-Adapter

Stand: 11.12.2026. **K04a = SOURCE-ONLY, NO MERGE/NO DEPLOY/NO SQL.**

## Festgestellter Live-Ausgangsstand

- PR #877 K03c/K03d wurde nach `main` als Merge-Commit
  `cbaab54954eb95aa763771d25a74c9bb4cc66000` übernommen.
  `main` enthält P01–P05, T54-Optionen und T52/v3-Einzelsätze in den regulären
  Modulen. Ein `main`-Merge ändert noch keinen Cloudflare-Worker.
- Stage ist bereits **P05 LIVE** mit signiertem
  Stage-Update-Receipt (Release-Run #48779619839). Kein neuer K04-Stage-Worker
  wurde veröffentlicht.
- Production ist bereits **T52/T54-v3 LIVE** nach dem vollständigen, einmaligen
  Cutover-Run #48617366362 vom 10.12.2026 (Schema, Bridge, enger DELETE-Grant,
  finaler Worker, Deployment-Receipt erfolgreich).
- Read-only Neon: Stage-Datenbank ist `appbasis_ulc_linz_preview` auf
  `cool-unit-46141580/main`, nicht das dort separate `neondb`. Production:
  `bold-dew-01343606/production/neondb`. Beide 70 öffentliche Tabellen,
  `set_details` und Options-DELETE erlaubt, TRUNCATE verboten.
  **Keine zweite v3-Migration oder zweiter DELETE-GRANT nötig.**

## Zielarchitektur

Eine App-Quellbasis unter `apps/ulc-linz/worker`, dieselben
Trainingsplan-Module unter `modules/training-plans`, kein Overlay-Composer als
alleinig ausführender Feature-Stand. Ein und dieselbe geprüfte Worker-JS-Bundle-
SHA256 wird mit **getrennten** bestehenden Stage-/Production-Bindings gebaut.
Die bewährten signierten historischen Releasebelege bleiben unverändert.

Der neue K04a-Adapter
`tooling/ulc-linz-k04-canonical-release-adapter.mjs` exportiert ausschließlich
providerfreie Sicherheitsverträge:

1. Strikt separates manuelles Operator-GO, erster `main`-Workflow-Versuch.
   Keine Push-/PR-Veröffentlichung, keine Wiederholung alter Cutover-Workflows.
2. Aktuelle authentifizierte Cloudflare-Versionen müssen zu den signierten
   P05-Stage- und T54-Produktions-Receipts passen. Produktion muss weiter
   das v3-Browserprotokoll nachweisbar ausliefern.
3. Beiderseits exakt das vorhandene v3-70-Tabellen-Schema einschließlich
   `set_details`-CHECK und Options-DML-Privilegien bei gesperrtem TRUNCATE.
4. Existierende Hyperdrive-/Auth-/URL-/Kalender-/Preview-Fences bleiben
   erhalten; zwei getrennte Hyperdrives je Worker und keine Überkreuz-Bindung.
5. Zwei offizielle Wrangler-Konfigurationsrenderer verwenden denselben
   kanonischen Entrypoint; der Adapter enthält keine Secrets oder Deploy-Befehle.
6. Eine spätere Produktionsveröffentlichung ist **ohne frischen, unabhängig
   signierten K04-Stage-LIVE-Receipt auf EXAKTEM Kandidaten und vollständig
   bestandenen Stage-Praxistests verboten**.

**Wichtig:** Die reinen K04-Funktionen attestieren keine Provider-Authentizität
eines beliebig übergebenen Objekts. Der spätere ausführende Operator-Runner
muss sämtliche Readbacks aus GitHub/Cloudflare und Datenbank aus den eigenen
lesenden, überprüften API-/DB-Aufrufen ermitteln, inklusive frischem
K2-EU-Backup, aktuellem `main`-CI-Nachweis und vollständiger Versions-/Binding-
Wiederholungsprüfung unmittelbar vor und nach jedem Release-Schritt.

## IST-Stand und K04 Stage-Recovery, 11.12.2026

**K04a/#878 wurde nach separatem Betreiber-MERGE-GO als reiner Source-Merge
übernommen:** main `774b3c575e0729c79e34dc605db5544c90fab35d`,
Main-CI `48875097563` PASS; damals kein Cloudflare-/Neon-Write.

**K04b Stage wurde nach separatem Stage-GO ausgeführt, aber KEIN PASS:**
GitHub-Run `48876816148` hat den Stage-Worker tatsächlich aktualisiert:
Preflight, dualer Offline-Build und `deploy` PASS. `record` schlug mit
`GET /api/modules/exercise-catalog/options` = HTTP 500 fehl.
Drei nachfolgende Betreiber-Browser-Aufrufe bestätigten denselben
`INTERNAL_ERROR`. Es gibt keinen signierten K04-Stage-LIVE-Receipt. Die
Testversion darf bis zur Recovery nicht als funktionierend gemeldet werden.

Die Ursache ist im Quellcode lokalisiert: Die vorherige kanonische Stage
kompilierte das ausschließlich für Produktion gebaute
`worker/production-protected.ts`. Es aktiviert rollenabhängige Produktions-
Readiness-Guards auf der isolierten Testdatenbank. Die Produktion hat
mittlerweile selbst das bestätigte 70-Tabellen-/T54-DELETE-Recht; damit ist
die historische Source-Admission auch für einen neuen kanonischen
Produktionsrelease nicht passend. Der erste grüne Live-Smoke trotz späteren
500 kann durch Provider-Propagation erklärt werden, ist aber nicht bewiesen.

**Neon ausschließlich read-only überprüft:** Stage
`appbasis_ulc_linz_preview/appbasis_ulc_linz_preview_application`;
Produktion `neondb/ulc_linz_application`. Beide haben genau 70
`public`-Tabellen, Option SELECT/INSERT/UPDATE/**DELETE**, niemals
TRUNCATE, die benötigten Parameter-UPDATE-Rechte und die verifizierten
Dokumentations-/Subject-Marker-Sperren. Keine Datenwerte wurden abgefragt,
keine Datenbank-/SQL-/Rollen-/Secret-/Backup-Änderungen ausgeführt.

### K04-C Quellreparatur in Draft PR #879

- Neue gemeinsame, regulär versionierte
  `apps/ulc-linz/worker/canonical-protected.ts`, **kein Overlay**.
  Bestehende `production-protected.ts` und deren historische Testfixture
  bleiben bytegleich zum signierten Original und behalten die alte Policy.
- Kanonische Stage schaltet ausschließlich die isolierten, original signierten
  T54-Preview-Katalog-/Block- sowie Dokumentations-Guards mit exakt 70
  Tabellen und dem echten Stage-Rollenpaar ein.
- Kanonische Produktion aktiviert künftig nur im neuen Entry die
  getrennt geprüfte T54-70-Tabellen-Admission unter der Produktionsrolle,
  mit gezielt erforderlichem DELETE und verbotenem TRUNCATE. Der historische
  M6-Production-Entry bleibt unberührt. Unbekannte Ziel-Basis-URLs
  führen ohne Fallback zum Abbruch.
- K03c rekonstruiert den historischen T52/T54-Stand separat aus einem
  unveränderlichen K04-Merge-Commit-Worktree; die alten bytegenauen
  Sicherheitsprüfungen werden weder deaktiviert noch umgeschrieben.
- Unit-/Negativtests, Typecheck, Chromium, PostgreSQL-E2E, historischer
  Vertragstest, identische vollständige Stage/Prod-Offline-Wrangler-Bundles
  und unabhängiger Review sind vor dem Merge zu absolvieren.

### Separater Stage-Recovery-Workflow – noch nicht ausgeführt

Nach grünem PR #879 und **explizitem `K04 RECOVERY MERGE GO`** ist der
Fix zunächst nur im Quellcode. Erst nach einem weiteren, ausdrücklich
separaten **`K04 STAGE RECOVERY GO`** darf ausschließlich
`.github/workflows/ulc-linz-k04-canonical-stage-recovery.yml`
auf `main` gestartet werden, mit Eingabe
`ULC-K04-CANONICAL-STAGE-RECOVERY-ONLY`. Der Workflow ist manuell,
Stage-Environment-geschützt, Erstversuch-only und im bestehenden
Release-Concurrency-Lock.

Die Abfolge ist fail-closed:

1. Exaktes `main` + vollständig grüne Main-CI; vollständig verifizierter
   **ursprünglicher** fehlgeschlagener Run `48876816148`, inklusive
   `deploy=success` und `record=failure`, First Attempt.
2. Aktuell veröffentlichte Stage-Version muss vom signierten P05-Stand
   abweichen, exakt den defekten K04-Merge-Build-SHA tragen und alle
   Baseline-Bindings außer Build-SHA identisch erhalten. Stage-API muss
   aktuell exakt `INTERNAL_ERROR` auf der betroffenen Route liefern;
   bei anderem Verlauf STOP. Kein bereits signierter K04-Receipt.
3. Produktion live exakt wie signierter T54-Abschluss, HTTP-401/403,
   v3-Browserstand, Produktionworker-Version/Bindings und beide
   Hyperdrive-Origin-Ziele unverändert. Stage DB v3/70/ACL lesend geprüft.
4. Einmaliger **Worker-only STAGE**-Upload aus derselben kanonischen
   Quellversion mit verifizierten Dry-Run-Bundles, kein SQL,
   kein Hyperdrive-/Secret-/Binding-/ACL-/Routen-Write.
5. Cloudflare-Propagation mit **vier aufeinanderfolgenden erfolgreichen**
   Gesundheits-, echten geschützten 401/403-, Browser-/P05-v3- und
   Build-SHA-/Worker-Versionsprüfungen abwarten. Bei fehlender Stabilität
   STOP, niemals automatischer Upload-Retry. Unmittelbar vor dem
   Stage-Erfolgsreceipt dieselbe mehrfache Prüfung wiederholen.
6. Nur dann signierten K04-Stage-LIVE-Receipt mit Quelle, exaktem JS-Digest,
   Stage-Version, Original-P05-T54-Baselines, Failed-Run-Referenz und
   unveränderter Produktion erstellen. Ein Receipt ist kein
   eigenständiges Production-GO.

**Noch nicht fertig:** Stage-Fachabnahme und dokumentierte
Ladezeiten/P01–P05-Praxisprüfungen; anschließend eigener kanonischer
Worker-only-Produktionsrunner, signierter Stage-/Prod-Bundlevergleich,
frischer K2-Backup-/Live-Readiness-Nachweis und eine eigene
`PRODUCTION GO`. Erst nach vollständiger Live-Parität darf der alte
ausführende Overlay-Pfad abgeschaltet werden.

### Unverrückbare STOP-Grenzen

- **Niemals** Run `48876816148` per Rerun ausführen oder den bisherigen
  K04b-Stage-One-Shot erneut dispatchen.
- **Niemals** den alten T52/T54-Produktionscutover samt Migration oder
  historische T29/T54-Overlay-Releases wiederholen.
- Kein Stage-/Produktionsdeployment, keine SQL-/Rollen-/Secrets-/ACL-Änderung
  durch PR #879, CI, Test oder Review. Stage-Recovery erst nach eigenem GO.
- Ein grüner **Offline-Doppel-Build** ist kein nachgewiesener Live-Release.
  Jede ungesicherte Runtime-/Provider-Abweichung führt zu STOP.

Zentrale Nachweise: GitHub Issue #716, PR #878, Draft-PR #879,
Stage-FAIL #48876816148 und Production-T54 #48617366362.
