# ULC K05 – Performanceänderung direkt in Produktion, dann Test spiegeln

**Betreiberentscheidung 12.12.2026:** Test und Produktion sind nicht deckungsgleich. K05 wird deshalb nicht vorab in Stage veröffentlicht. Es wird der **aktuelle geschützte Produktionscode** mit ausschließlich vier reviewten K05-Performance-/Testdateien erweitert. Erst nach Production-PASS wird derselbe kanonische Code in einem **separat freigegebenen** Stage-only-Release veröffentlicht; niemals die Produktivdatenbank kopieren.

## Code- und Reviewgrenze

- Reviewte P2-bereinigte Performancequelle: PR #889, HEAD `a2129979780f31410564b37cff89de2c96091552`; vier fest gepinnte Git-Blob-SHAs in `tooling/ulc-linz-k05-production-first-contract.mjs`.
- Geschützte K04-Routenkorrektur: Source-only Merge-Commit `6943d2861d2ae0d483308e91d2ba53f2e364f181`; K04 Production muss `workers_dev:true` halten.
- Der Release-Runner erlaubt in der `main`-Diff seit K04 nur diese vier Dateien und das eigene K05-Releasepaket. Andere UI-/DB-/Auth-/Workflowänderungen führen zu STOP.
- **Nicht** den verbrauchten Workflow `ulc-linz-k04-canonical-production-recovery.yml` wiederholen oder dessen alten Stage-Signatur-Fence abschalten. Der neue K05-Operatorvertrag ist unabhängig und fail-closed.
- Eigenständige CI auf endgültigem Release-PR-HEAD, neue unabhängige Code-/Security-Review und Main-Push-CI sind Voraussetzung. Ein grüner Offline-Doppel-Build allein ist keine Produktionsfreigabe.

## Einmaliger geschützter Release

Workflow: `.github/workflows/ulc-linz-k05-production-first-release.yml`, **manuell auf `main`, Umgebung `m4-dr`, ein Versuch**. Ein Operatorfeld `confirmation` mit exakt `ULC-K05-PRODUCTION-FIRST-WORKER-ONLY`. Die Änderung dieser Repositorydatei allein löst **keinen** Workflow und **keinen** Provider-Write aus.

1. Offline-Quell-/Testsicherheit: exakt aktueller `main`-Commit, vier geprüfte Blob-SHAs, keine zusätzlichen Source-/SQL-Diffs, erfolgreiche vollständige Main-CI, Benutzer-Freigabe, gültige Workflowidentität/erstes Run-Attempt. 
2. **READ ONLY:** tatsächliche Cloudflare-Produktion mit genau einer 100-%-Version; Produktions-URL aktiv, Preview-URL inaktiv, keine fremden Custom Routes; signierter K04-Live-Canary; Stage und Production eigene Versionen, Auth und **vier unterschiedliche Hyperdrives**; überprüfte unveränderte Origins. Verbindlich G04-Dienstagskalender, PROD-70-Tabellen, richtige Neon-App-Rolle und Berechtigungen (nur lesende SQL-Transaktion).
3. **READ ONLY:** vorhandener frischer, wirklich hochgeladener und origin-geprüfter verschlüsselter EU-R2-K2-Produktivbackup-Lauf innerhalb 48 h. Keine neue Sicherungs-/Restore-Ausführung.
4. **OFFLINE:** TypeScript + K05-Regressionstests; **derselbe kanonische Worker** wird für Stage/Prod mit den echten, unabhängig nur lesend geprüften Ziel-Bindings als Wrangler-Dry-Run gebaut, JS-Digests müssen identisch sein. Stage-Wrangler-Config wird nach Offline-Prüfung gelöscht; kein Stage-Upload.
5. **Einziger Provider-Write vor Traffic:** genau eine neue Cloudflare-**Production-Worker-Version** ohne Trafficwechsel hochladen. Bestehende Auth-HMAC, URL, Stage, Hyperdrives und alle Bindings (außer korrektem Build-SHA) nachprüfen. Beim FAIL **nicht rerunnen**.
6. Erst nach erneuter unveränderter Source-/Main-/Production-/Stage-Kontrolle die überprüfte Version **einmalig auf 100 %** aktivieren. Produktions-URL ON, Canary-SHA, Auth/403, Kalender, Übungskatalog, Trainingsplanung, App-JavaScript, Stage unverändert durch Live-GETs bestätigen. Bei FAIL: STOP, kein automatisches Wiederholen oder Rollback.
7. Nur bei PASS GitHub-Deployment-Receipt mit Produktionsversions-ID, vorheriger Version, Quell-SHA, Backup-Lauf, Bundle-Digest und **0 DB-/Rechte-/Secretänderungen**. Funktionelle Betreiberabnahme folgt getrennt.

## Freigabe und Abnahme

**STOP bis:** dieses Releasepaket selbst CI/Review/Merge/Main-CI bestanden hat und der Betreiber separat **K05 PRODUCTION GO** erteilt. Ein allgemeines „weiter“ berechtigt keinen Worker-Upload oder Trafficwechsel. Kein SQL, keine Datenbankmigration, keine Rechte-/Secrets-/Ingressmutation. Vor Release den tatsächlichen Cloudflare/Neon-Livestand neu prüfen, niemals veraltete Gate-Texte als Livebeweis verwenden.

**Prod Fachtest:** Kindertraining am Dienstag, 15.12.2026; Anwesenheit ändern/speichern, Seite neu laden und Persistenz prüfen; Trainingstag-Pfeile mehrfach verwenden; Trainingsplanung, Übungskatalog, Login/Logout und Berechtigungen prüfen; Vorher-/Nachher-Metriken aus `interaction.kids-day-visible`, `api.get.kids-session` und `api.get.kindertraining-calendar` mit ausreichend Wiederholungen erfassen.

**Danach Testspiegelung:** dieselbe freigegebene kanonische Source-/Bundle-Version unter Stage-spezifischen Hyperdrive-/Neon-/Auth-/Org-Bindings und eigener `STAGE GO`; **keine Kopie** produktiver Athleten, Elternkontakte, Trainingsteilnahmen, Trainingsdaten, Konten, Secrets oder Backups in die Testumgebung. Nachspiegelung unter separaten Testdaten fachlich nachprüfen.

Verweise: [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), [#890](https://github.com/martinirrgeher-cloud/appbasis/issues/890), [PR #889](https://github.com/martinirrgeher-cloud/appbasis/pull/889), [PR #888](https://github.com/martinirrgeher-cloud/appbasis/pull/888).
