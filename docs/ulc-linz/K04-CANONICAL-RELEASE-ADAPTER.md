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

## Geplante eng begrenzte Ausführungsfolge K04b

**K04a:** Reine Sicherheits-/Quelladapter und Negativtests im bestehenden
K03c Offline-Doppel-Build-Workflow. **K04b Stage liegt zusätzlich in diesem
Draft-PR**: getrennte manuelle Action mit exakter GO-Eingabe und
Stage-Environment. Sie ist auf dem Branch und **nicht nach `main` übernommen**,
somit noch nicht ausführbar und nicht gestartet.

**K04b Stage (im Draft implementiert, NICHT ausgeführt):**
- Ein einziger kontrollierter neuer `workflow_dispatch`, Branch `main`, Stage
  Environment, zuerst vollständiger lesender P05-T54-Neon/K2-/Cloudflare-Preflight.
- `pnpm` Typecheck/Vitest/Chromium, zwei Wrangler Dry-Runs aus dem regulären
  Quellbaum und exakter gemeinsamer JS-Digest.
- Erst nach eigenständigem **K04 STAGE GO** ein Worker-only Stage-Update,
  ohne SQL, Rollen-/Secret-/Binding-/Hyperdrive-/Routenänderung, gefolgt von
  anonymem 401/403/Health-Smoketest und überprüftem Release-Receipt.
- Praxisprüfung: Kids/U12/U14/IRG, Trainingsblöcke/Übungen, Import/Export,
  Trainingsplanung mit Einzelsätzen/verschachtelten Übungen, Autosave,
  Revisionskonflikte, alte Browser-Tabs, LocalStorage-Recovery, Rechte und
  Loadtime-Vorher/Nachher.

**K04b Production (eigener Folgeweg):**
- Frisches Read-only Production-Readiness-Gate (live T54/v3, 70 Tabellen,
  Rechte und v3-CHECK, frisches EU-K2-Backup, 2 Hyperdrive-Origins,
  identische vollständige Bindings, API-Auth/Privacy).
- Exakter signierter K04-Stage-LIVE-Receipt plus Fachabnahme zur exakt
  gleichen kanonischen Bundle-SHA und Git-Commit.
- **Separates PRODUCTION GO**, kontrollierter Worker-only-Upload/Readback
  ohne Trafficwechsel, danach 100%-Traffic-Cutover mit strengem Postflight
  und neuem signierten Production-Receipt. Keine Migration und kein
  GRANT/REVOKE. **Nie** den einmaligen alten T52/T54-Cutover neu ausführen.
  Alte v2/T51-Worker nach v3-Daten niemals als Rollback nutzen.
- Erst nach verifizierter Stage/Production-Parität den alten ausführenden
  Overlay-Rekonstruktionspfad abschalten. Historische SHA-Quellen,
  Recovery-Nachweise und Backupbelege bleiben erhalten.

## Aktuelle STOP-Grenze

K04a stellt die providerfreien Verträge bereit, K04b Stage stellt den
**noch nicht freigegebenen** separat geschützten Stage-only-Workflow bereit.
Dieser ist ausschließlich ein Draft. Kein Merge oder manuelles Dispatch ohne
separate Betreiberfreigabe. Vollständige CI, unabhängiger Review und
Provider-/Backup-Preflight bleiben vor dem echten Stage-LIVE zwingend.
Für Production fehlt weiterhin ein eigener kanonischer Worker-only Runner. Das alte
`ulc-linz-worker-release.yml` (T51-Quelle) und
`ulc-linz-t54-production-cutover.yml` (einmalige Migration) nicht starten.

Referenzen: Issue #864, #716, PR #877, Stage #48779619839,
Production #48617366362.
