# ULC T36 – Stage-only Bridge-Release mit kontrolliertem Betreiber-GO

**Stand:** 6. Dezember 2026. **Quellcode-PR**, kein sofortiges Cloudflare-Deployment oder SQL. Der operative Status bleibt ausschließlich in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## Ausgangslage

- T31/T34 signieren exakt T22-Stagebasis plus drei geprüfte 69/70-kompatible Readiness-Quellen und die serverseitige Katalogschreibsperre. **Sobald** T36 auf Stage deployed wird, antworten schreibende HTTP-Aufrufe des Übungskatalogs mit **503**, solange bis ein gesondert freigegebener Full-T29-Worker diese Sperre ablöst. Lesen, Anmeldung, Anwesenheit und die übrigen Funktionen sollen unverändert bleiben; das wird durch source-regression und anschließende Tests abgesichert, aber die Fachabnahme ist separat.
- T35-Manual-Check [#47695660626](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47695660626) **PASS** auf Main `9069017156287697b8b355a3539ddb2b7771966d`: Cloudflare Stage/Prod-Readbacks, tatsächliche Stage-Hyperdrives, App-Rollen-/SQL-Read-only-Check und signierter Worker mit echten Bindungen erfolgreich. Dieser Nachweis ist zeitabhängig; T36 wiederholt die kritischen Abfragen unmittelbar vor dem mutierenden Schritt.
- T33-Snapshot `snap-holy-dawn-b1qg1v5e` von Preview `cool-unit-46141580` / Branch `br-delicate-surf-b1eu6ikn`, Ablauf **20.12.2026 23:59 UTC**. Wiederherstellung `br-orange-darkness-b15232kp`, nicht finalisiert, jeweils 69 Tabellen/3 Fences/4 Rechte; von Neon unabhängiger DR-Nachweis weiterhin offen.

## Bedienung erst nach grünem PR- und Main-Review

Neuer Workflow: `.github/workflows/ulc-linz-t36-stage-bridge-protected-release.yml`, GitHub-Environment `generated-preview-ulc-linz`, nur Workflow-Dispatch auf dem aktuellen `main`.

**Preflight ohne Writes:** `mode=preflight`, `confirmation=CHECK-ULC-T36-BRIDGE`, `expected_head_sha=<aktueller main SHA>`, `backup_attestation` leer. Falsche SHA oder fehlende Stage-Isolation bricht ab.

**Echter Stage-Bridge-Upload – NUR nach eigener Betreiberentscheidung:** `mode=deploy`, `confirmation=DEPLOY-ULC-T36-BRIDGE-503`, `expected_head_sha=<aktueller main SHA>`, `backup_attestation=T33-snap-holy-dawn-b1qg1v5e-br-orange-darkness-b15232kp-checked`. Dieses Attest darf erst nach erneuter, unmittelbar vor dem Dispatch lesend geprüfter Neon-Snapshot-/Restore-/Source-Metadatenkontrolle und bewusster Abnahme der Stage-Übungskatalog-Schreibsperre eingegeben werden.

**Sicherheitsgrenze:** Die Workflow-Stage-Umgebung enthält bewusst **keinen Neon-API-Key**. Die `backup_attestation`-Zeichenfolge ist lediglich eine manuelle Betreiber-Bestätigung und **kein automatischer, unabhängiger Snapshot-Readback**. Der Code prüft die exakte ID und das harte Ablaufdatum; die tatsächliche Existenz/Gültigkeit der Sicherung muss außerhalb dieses Workflows mit Neon GET/SELECT belegt und in Issue #716 dokumentiert werden. Ohne diese externe Kontrolle kein echtes Deploy-GO.

## Fail-closed technische Kontrolle

1. Nur ein erster Workflowversuch und identische aktuelle `main`-SHA. PR-Jobs haben keine Provider-Secrets. Stage-only Environment/Worker/URL, keine Produktions-DB-Credentials, kein Schema-Migrationstoken.
2. Cloudflare GET auf existierenden Stage- und Produktionsworker mit je **genau einer aktiven 100-%-Version**; bestehende Worker-Subdomain und fehlende zusätzliche Domains nachweisen. Die zwei vorhandenen Stage-Hyperdrives müssen mit dem aktuell live publizierten Stage-Version-Readback übereinstimmen. Stage-`BETTER_AUTH_SECRET`-Binding muss als bestehender Secret-Binding existieren (Wert wird nicht ausgegeben).
3. `REPEATABLE READ, READ ONLY` mit der aktuellen Preview-Anwendungsrolle: 69 Tabellen, 0 neue Optionstabelle, drei aktivierte Subject-Fences, vier notwendige UPDATE-ACLs, mindestens eine Gruppe unter `ulc-linz-preview`, keine fremden Gruppen. Öffentlicher Stage-HTML/JS-`TESTVERSION`-GET.
4. Signierte T31-Source erneut rekonstruieren, T34-Signaturnachweise und HTTP-Schreibschutz prüfen, echte bereits auf Stage gespeicherte Hyperdrive-IDs mit T19-Stage-Konfiguration verwenden. Typecheck und Wrangler `--dry-run` ohne Provider-Token.
5. Nur `mode=deploy`: gesonderte bestätigte T33-Sicherung, Gültigkeit vor Ablauf, GitHub-Main-GET und beide Cloudflare-Versionen **erneut direkt vor Upload** gegen Vorabversionen prüfen. Danach genau ein `wrangler deploy` für `appbasis-ulc-linz` mit vorhandener Stage-Konfiguration, `keep_vars=true` und `--experimental-provision=false --experimental-auto-create=false`. Kein Prod-Target, keine zusätzliche Cloudflare-Ressource und kein SQL.
6. Nach Upload: Cloudflare-GET muss eine neue einzige Stage-Live-Version zu **100 %** und **exakt dieselbe** Produktionsversion bestätigen. Stage-Hyperdrives, vorhandene Auth-Secret-Bindung und Base-URL erneut prüfen. Stage-Seite und `/app.js` liefern die Testversionskennzeichnung; zwei private APIs müssen ohne Anmeldung HTTP 401/403 zurückgeben. Kein automatischer Rollback bei Fehlern – Fehlzustand transparent melden und gesondert sicher bewerten, insbesondere nach dem 69→70-Schema-Cutover.
7. Immer ausschließlich selbst verwaltete temporäre Worktrees löschen.

## Abgrenzungen

- Das Anlegen/Mergen der T36-Workflowdateien **ändert keine** Cloudflare-Worker, Neon-Daten, Secrets, Rollen, Nutzer oder Traffic. Schon das `preflight`-Dispatch ist rein lesend.
- Erfolgreicher T36-Stage-Release ist **nicht** T29-Abschluss. Der Übungskatalog ist während des Bridge-Fensters lesbar, aber nicht bearbeitbar (HTTP 503); Fachabnahme auf Testversion bleibt notwendig.
- Neon-Preview-Migration **69→70**, vollständiger T29-Stage-Worker-Release und jeder Produktionsrelease sind **je eigenständig freigabepflichtige Gates**. Nach Nutzung des neuen Optionsvokabulars niemals ohne vorgängigen Datenkompatibilitätsnachweis auf die alte Bridge zurückrollen.
