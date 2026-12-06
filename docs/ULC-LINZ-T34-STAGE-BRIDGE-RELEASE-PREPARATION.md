# ULC T34 – Geschützte Stage-Brücke als Offline-Releasepaket

**Scope:** ausschließlich neuer Repository-Quellcode/Tests für den späteren Stage-Release. Kein Cloudflare-/Neon-Write, kein tatsächlicher Worker-Upload, keine Secrets, keine Änderung an produktiven oder laufenden Testdaten. Die zentrale Live-Dokumentation bleibt in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## Ausgangszustand

- T31 rekonstruiert die geschützte historische T22-Stage-Quelle mit exakt drei signierten 69/70-Readiness-Patches und einer signierten serverseitigen Katalog-Schreibsperre. Ab dem ersten Brücken-Deploy werden mutierende Katalog-HTTP-Anfragen mit 503 blockiert, bereits bei 69 Tabellen. Die Brücke enthält keine neue T29-Options-API. Andere Module bleiben unverändert.
- T32 hat einen unabhängig freigegebenen ausschließlich lesenden Cloudflare-/Neon-Staging-Preflight mit PASS geprüft. Dieser Nachweis ist zeitabhängig und muss unmittelbar vor dem künftigen Deployment aktualisiert werden.
- T33 hat einen manuellen Neon-Preview-Snapshot auf einer neuen isolierten Quarantänebranch mit denselben 69 Tabellennamen, drei Triggern, vier Anwendungs-ACLs, 0 unvalidierten Constraints und überprüfbaren Datenaggregaten wiederhergestellt. Das beweist keinen projektunabhängigen Backup-Restore bei vollständigem Neon-Projektverlust. Der Snapshot hat ein explizites Ablaufdatum; aktuelle ID und TTL nur aus Live-Neon/Issue #716 übernehmen.
- Der historische T22-Stage-Release-Workflow baut nicht T31 und darf für T34 nicht als erneuter Deploymentpfad verwendet werden. Die alte Produktionsreleasekette ist ebenfalls nicht geeignet.

## T34-Paket – nur offline, keinerlei Provider-Credentials

Der GitHub-Workflow .github/workflows/ulc-linz-t34-stage-bridge-release-dryrun.yml wird ausschließlich per Pull Request und Push auf main ausgelöst, nicht über workflow_dispatch. Er benötigt keine Environment-Secrets, kein Cloudflare-Token, keine Neon-Verbindung und hat nur GitHub contents: read.

1. Historische Stage-Worktree-Struktur im temporären Verzeichnis aus signierten Quell-Git-Blobs herstellen (assembleT31StageBridge). Vier Stage-Guards, die exakt vier T31-Sourceänderungen, der Write-Maintenance-Router, fehlende T29-Options-Dateien, Null SQL-Migration und ausgeschlossene Provider-Writes werden hart geprüft. Jeder Drift: FAIL.
2. Stage-Konfiguration aus dem existierenden T19-Stage-Konfigurationsvertrag erzeugen. Target ausschließlich appbasis-ulc-linz / https://appbasis-ulc-linz.martin-irrgeher.workers.dev, Runtime-Environment generated-preview-ulc-linz, Stage-Protected-Entrypoint, keep_vars=true, preview_urls=false, zwei getrennte Hyperdrive-Bindungen, keine R2-Bucket-Bindung, erwarteter Git SHA.
3. **Wichtig:** Für das Paket werden nur die bewusst ungültigen synthetischen Hyperdrive-IDs t34-offline-not-real-* eingesetzt. Sie müssen im Config-Contract identisch sein; eine reale Provider-Bindung würde den Offline-Test absichtlich scheitern lassen. Diese JSON-Konfiguration darf niemals live deployed werden. Eine echte Stage-Releasekette muss ihre bereits vorhandenen isolierten Hyperdrive-IDs neu bei Cloudflare verifizieren.
4. TypeScript-Checks und echte T31-Katalog-Maintenance-/Stage-Protected-/Sign-out-/Katalog-Lesetests laufen im temporären, rekonstruierten Kandidaten. Die test-only HTTP-503-Fixture wird ausschließlich im temporären Baum verwendet, nicht in den Worker veröffentlicht.
5. Wrangler deploy mit --dry-run, --experimental-provision=false und --experimental-auto-create=false kompiliert den realen Stage Worker mit dem synthetischen Stage-Config. Kein tatsächlicher Upload, keine Cloudflare-API-Credentials, kein Anlegen/Provisionieren einer Ressource.
6. Der Workflow löscht am Ende, auch nach Fehler, nur seine eigene signierte, temporäre Stage-Worktree.

**T34 PASS besagt nur**: Das geplante Stage-Paket lässt sich mit den exakt gepinnten Quellen und Stage-Konfigurationsverträgen offline bauen und enthält die erforderliche serverseitige Katalog-Schreibsperre. T34 PASS ist weder ein echtes Deploy-GO noch ein Provider-/Recovery-Abnahmebeleg.

## Unverhandelbare T35-Gates vor dem ersten echten Stage-Upload

Eine neue, getrennt geprüfte Stage-Releasekette mit eigener Operator-Freigabe muss vor dem Upload:

- Den exakten aktuellen main SHA, unveränderte T31-Source-Blobs und die tatsächliche Cloudflare-Stage-Arbeitsversion/100%-Traffic/Route/Beschränkung gegenüber der aktiven Produktionsversion vor/nach Upload separat pinnen. Kein Worker-/Domain-/Traffic-Wechsel auf Produktion.
- Die echten Stage-separaten Cloudflare-Hyperdrives, Neon-Projekt/Branch/Datenbank/Rolle/Org und die zwingende 69-Tabellen-Quelle mit drei Schutztriggern und unveränderten ACLs frisch lesend prüfen. Niemals einen realen Provider-Zugang aus synthetischen T34-Bindungen ableiten.
- Einen zum Ausführungszeitpunkt gültigen Snapshot der tatsächlich ausgewählten Stage-DB sowie den isoliert erfolgreich getesteten Restore nachweisen. Ablauffrist, Quelle und Restore-Abgrenzung ausdrücklich prüfen; für projektübergreifende Disaster Recovery ggf. zusätzliche unabhängige Backup-Restores fordern.
- Den alten Stage-Worker-Versionsstand als Rückfallpunkt nur vor T29-inkompatiblen Schritten festhalten. Nach erster T29-Übung mit neuen Kategorie-/Parameter-Keys kann die Bridge trotz 70-Tabellen-Schema unlesbar sein. Dann nur nach extern nachgewiesenem Write-Drain und positivem read-only Bridge-Datenkompatibilitätscheck zurückrollen, sonst ausschließlich separat freigegebener Forward-Fix oder isolierter Restore.
- Für jedes der folgenden realen mutierenden Gates ein gesondertes Betreiber-GO einholen: (a) Brücken-Upload auf 69-Stage, (b) Neon-Preview-DB-Migration 69→70, (c) Full-T29-Stage-Worker-Upload. Produktionsdeployment bleibt danach separat freigabepflichtig.

Der erwartete Benutzerhinweis während der Brücke: Übungskatalog lesbar, aber bis zum erfolgreichen T29-Stage-Cutover nicht bearbeitbar (HTTP 503). Dieser vorübergehende Funktionsverlust muss vor dem tatsächlichen Stage-Deploy bewusst akzeptiert werden. Bestehende geprüfte Produktionsfunktionen bleiben unverändert.

### Freigabegrenze

Bis zum ausdrücklich beauftragten tatsächlichen Stage-Upload: keinen Release-Workflow für Stage/Prod dispatchen, keinen Neon-SQL-Schritt ausführen, keine Secrets/Rollen/Provider-/Traffic-Einstellungen ändern, keinen Quarantänebranch promoten oder löschen.
