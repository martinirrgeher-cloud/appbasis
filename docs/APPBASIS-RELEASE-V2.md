# AppBasis Release V2 – schnellere und risikobasierte Veröffentlichungen

Stand: 07.12.2026 · Tracking [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) / [#820](https://github.com/martinirrgeher-cloud/appbasis/issues/820)

## Grundsatz

**Code-Updates dürfen nicht an einem unnötigen Datenbankbackup warten.** Der vorhandene K2-Tagesbackupbetrieb und seine Alarme laufen unabhängig weiter; jede tatsächliche Release-Mutation benötigt den passenden geprüften Risikopfad und eine **separate Betreiberfreigabe**. Weder die Klasse noch ein eingereichter YAML-Input ersetzt die tatsächliche Dateidiff-/Liveproviderprüfung.

| Klasse | Erkennung aus dem tatsächlichen Git-Diff | Release-Anforderungen |
|---|---|---|
| NONE | Nur geprüfte Test-/Dokumentationspfade | Kein App-Release |
| FAST | Nur eng erlaubte Client-UI-/Asset-Dateien ohne sensitive Pfade | spezifische CI + Testapp, vorhandener Prod-Worker-/Binding-SHA-Abgleich, geschützter Worker-Release + Betreiber-GO, 100%-Readback und geplanter Rollback; **kein K2-Releasebackup** |
| STANDARD | App-Code oder **streng additive**, neu angelegte SQL-Migration ohne Daten-/Berechtigungsänderung (neue Tabellen, nullable Felder, nur `CREATE INDEX CONCURRENTLY` außerhalb einer SQL-Transaktion) | geprüfte Testmigration, Stage-Fach-PASS, echtes herkunftsgeprüftes EU-R2-Backup, bestehende Recovery-Mechanik, exakte live Schema-/Version-/ACL-Pins, getrenntes DB-/Worker-GO |
| CRITICAL | Auth, Secrets, Rollen, RLS, Backup-/Deploycode, unbekannte Pfade, **jede** Änderung an vorhandenen SQL-Migrationen, Datenänderung oder inkompatible DDL | eigenständige Herkunftsprüfung, frisches Offsite-Backup und isolierter Recovery-Nachweis für den konkreten Risikoumfang, Negativtests und gesondertes Betreiber-GO; niemals automatisch veröffentlichen |

Die Klassifikation ist **fail-closed**: größte Risikoklasse gewinnt; unbekannte oder nicht rein additive SQL ist CRITICAL. Die Klassifikation unterscheidet den **Git-Quellcode-Änderungsumfang**, nicht automatisch den tatsächlich ausgerollten Cloudflare-Worker-Build. Bei unterschiedlichem Stage-/Produktiv-Signed-Source muss ein Release zusätzlich alle originalen Code-/Bindings-/Sicherheits-Gates nachweisen. Eine als FAST klassifizierte Datei darf keine versteckte Berechtigungslücke legitimieren.

### Bestehender Übungskatalog T41 gehört zu CRITICAL

Die bereits geprüfte `tooling/ulc-linz-t29-exercise-options-migration.sql` verwendet neben `CREATE TABLE` auch `DROP CONSTRAINT`, `UPDATE`, `GRANT` und `DO`-Blöcke. Die Quelle ist damit **nicht** rein additiv im Sinne von Release V2. Bereits bestandene Stage-Praxisprüfungen, T44 Main-CI, signierte SQL-Datei und der echte [T12 Offline-Restore #47204717275](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47204717275) werden wiederverwendet, aber nie als neue herkunftsgeprüfte T41-Sicherung ausgegeben.

## Konkrete Umsetzung in diesem Paket

1. **Risikoklassifikator** `tooling/appbasis-release-v2-risk.mjs`: liest tatsächliche Git-Dateiänderungen zwischen geprüften SHAs, prüft **neu angelegte** SQL durch eine enge DDL-Whitelist, erzeugt ein prüfbares JSON-Manifest mit SHA-256-Digest. Unbekannte Dateien, Löschungen, Shell/Workflow-/Cloud-/K2-Änderungen werden CRITICAL.
2. **Read-only GitHub Policy** `.github/workflows/appbasis-release-v2-policy.yml`: auf Pull Requests automatisch, auf `main` nur manuell mit exaktem Basis- und HEAD-SHA; keine Secrets oder Provider-Schreibrechte. Ausgabe im Actions-Summary. Dies ist ein **Preflight**, kein Deploy-Workflow.
3. **On-Demand EU-R2 Release-Checkpoint** im **bestehenden K2 Backup-Workflow** `ulc-linz-k2-encrypted-backup.yml`: `apply=true`, `release_checkpoint=true`, `expected_head_sha=<aktueller main SHA>`, Branch `main`, Erstversuch. Erzeugt ein **neues** verschlüsseltes Backup-Objekt unter demselben geprüften 30-Tage-`daily/`-Präfix mit einzigartigem GitHub-Run-ID-/Source-SHA-Schlüssel. Der tägliche Schlüssel `YYYY-MM-DD.tar.aesgcm` bleibt vollständig unverändert, ebenso historische Backups.
4. **Offline-Recovery-Kompatibilität:** Der bestehende netzlose `ulc-linz-k2-offline-restore.yml`-Pfad erkennt auch `YYYY-MM-DD-release-<SHA>-<RunID>` unter demselben geprüften Backup-Präfix. Er prüft das ISO-Tag anhand der ersten zehn Zeichen **und** gleicht den SHA im neuen Schlüsselnamen mit dem signierten Objekt-Metadaten-Commit ab. Ein Bash-Shell-Regressionstest prüft Daily- und Release-Formate sowie einen falsch zugeordneten Commit.
5. Der neue K2-Run nutzt unverändert: exakt gepinnten Production-Neon-Origin-Check vor dem Dump und unmittelbar vor pg_dump; Konsistenz-Dump, AES-256-GCM, Bucket-/EU-Jurisdiction-/Lifecycle-Kontrolle, `--if-none-match '*'` und Provider-Metadaten-Readback. **Keine** Änderung an Backup-Secret, Bucket-Lifecycle, bestehenden Objekten, Produktivtabellen, App/Neon oder Benutzern.

### Konkrete Bedienung nach CI, Review und Source-Only-Merge

**Risikoanalyse:** `AppBasis Release V2 - risk classification (READ ONLY)` auf `main` mit `base_sha` und `expected_head_sha` starten (nur Informationsprüfung). Nicht ungeprüft die Deploy-Basis mit `main` gleichsetzen.

**Backup für T41 oder STANDARD/CRITICAL ohne Tageswartezeit:** GitHub → Actions → `ULC Linz K2 – verschlüsseltes Datenbankbackup` → `Run workflow` auf `main`:
- `apply=true`
- `release_checkpoint=true`
- `expected_head_sha=<aktueller main SHA>`

Die Job-Status- und **tatsächlich neuen Upload**-Schritte sowie die Run-ID dokumentieren. Eine grüne `apply=false`-Prüfung oder ein vorhandener täglicher Key zählen nicht. Der geschützte T41-Release-Workflow akzeptiert ausschließlich einen entsprechend neuen Herkunfts-PASS-Upload aus **demselben K2-Workflow** und innerhalb von 48 Stunden; es braucht weiterhin die **separate** `RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER`-Freigabe und unabhängige Recovery-Attestierung. Der Quellen-Merge allein ist kein Betreiber-GO.

## Geplante zweite Ausbaustufe, **noch nicht produktiv umgesetzt**

- Wiederverwendbare, versionsbasierte **FAST-Worker-Releasepipeline** pro App mit signiertem Ziel-Worker-Manifest, Stage-Abnahme, Cloudflare-Binding-/Auth-Vergleich, 100%-Rollout und abgesichertem Rückweg. Bestehende geprüfte UI-only Releaseworkflows sind bis dahin zu verwenden.
- STANDARD-Schema-Release-Orchestrierung (isolierte Migration und rückwärtskompatibler Worker-Cutover). Kein beliebiges SQL allein wegen STANDARD automatisch ausführen.
- Regelmäßiger eigenständiger Restore-Drill und RPO/RTO-Überwachung statt Restore bei jedem FAST-Update. Bis dahin den bestehenden echten T12-Mechanik-Nachweis nicht grundlos wiederholen.
- App-übergreifende integrierte Berechtigungs-/Datenfluss-Analyse: eine Pfad-Allowlist ist konservativer Vorfilter, kein vollständiger Security-Code-Review.

**Status dieser PR:** SOURCE-ONLY. Keine GitHub-Environments, Secrets, Cloudflare, Neon, R2-Objekte, produktiven Backup-Uploads oder Releases wurden durch diesen PR erstellt, verschoben, geändert oder gelöscht. Die spezielle `T41`-Produktiv-Backup-Prüfung bleibt aktiv und wird durch den neuen On-Demand-Backup-Pfad erfüllt, **nicht** umgangen.
