# T37 – Endlich bedienbarer Übungskatalog auf der Testversion

**Ziel:** Eine einzige, gesondert vom Betreiber freigegebene Stage-Aktion aktiviert die bereits vollständig entwickelten und quellgeprüften T29-Optionen: bearbeitbare Kategorien, Unterkategorien, Material-Mehrfachauswahl, Planungsparameter, zentrale Stammdaten-Optionen mit getrennten Rechten und Excel-Import/-Export v3.

T36 hat bereits am 06.12.2026 den signierten, auf 69 **und** 70 Tabellen vorbereiteten Stage-Bridge-Worker erfolgreich auf `appbasis-ulc-linz` veröffentlicht ([Run #47699538025](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47699538025)). Er blockiert vorübergehend **nur Übungskatalog-Schreibzugriffe** mit HTTP 503, bis der neue Worker aktiv ist. **Kein weiteres Bridgepaket.**

## Ein einziger kontrollierter Cutover – nur Stage

Workflow `.github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml`. Der PR ist source-only; lediglich `workflow_dispatch` auf aktuellem `main` darf DB/Worker ändern. Eine **neue ausdrückliche** Betreiberfreigabe für **kombiniertes Stage-Schema + Stage-Worker** ist notwendig; das bereits erteilte T36-GO umfasste ausdrücklich keine SQL-Migration.

1. Vor dem ersten Write: exakte Main-SHA, erster Job-Versuch, bestätigter T33-Neon-Snapshot/Restore (hartes Ablaufdatum 20.12.2026 23:59 UTC), echte Preview-Datenbank, **getrennte Stage-Migrations-, Anwendungs- und Securitylog-Rollen**, 69 Tabellen/keine Optionstabelle, Preview-Organisation, bestehende Katalog-UPDATE-Rechte. Aktuell laufende signierte T36-Brücke muss 100 % Stage-Traffic bedienen, mit Build-SHA `a2c8a0ab2ff97790a7f4578ecfbb4653b8cc4848`, eigenem Stage-Auth-Secret und den exakten beiden getrennten Preview-Hyperdrives. Exakte unveränderte Prod-Live-Version dokumentieren.
2. Exaktes T29-Signed-Patchpaket (14 geänderte + 2 neue Dateien), **4 unveränderte Stage-Schutzvorkehrungen**, Preview-only Worker-Konfiguration, Typecheck, fokussierte Catalog-/Excel-/Planer-/Login-Regressionstests und Wrangler `--dry-run` vollständig vor dem ersten Write. Exakte T29-Migration durch Git-Blob `0b0a26eeae159cc576af298ba04eefad01d6d9ce` gepinnt. No-op falls Main- oder Cloudflare-Version vor Mutation abweicht.
3. **Eine** `psql -X -v ON_ERROR_STOP=1`-Ausführung der gepinnten transaktionalen Datei `tooling/ulc-linz-t29-exercise-options-migration.sql` gegen **ausschließlich** `APPBASIS_MIGRATION_DATABASE_URL` der Neon-Preview `appbasis_ulc_linz_preview`. Erwartete 69→70 Tabelle und beibehaltene Übungs-IDs/Parameter, bestehende Materialkanonisierung nur soweit erforderlich. Unmittelbar danach APP-ROLLE-READBACK: 70 Tabellen, Organisationsoptionen existieren, `SELECT/INSERT/UPDATE` erlaubt, `DELETE` verboten.
4. **Direkt danach** neuer voller signierter T29-Worker ausschließlich auf `appbasis-ulc-linz` (Stage), `keep_vars=true`, ohne zusätzliche Ressourcen. Cloudflare-GET muss eine neue einzige 100%-Stage-Version, identische Auth-/Hyperdrive-/Origin-Bindungen und **exakt unveränderte Production-Version** belegen; GET/JS-`TESTVERSION` und 401/403 an geschützten anonymen API-Endpunkten prüfen.
5. Mit Stage-PASS ist endlich die **Fachabnahme in der Testversion** möglich. Dort im Übungskatalog mindestens Kategorie/Unterkategorie/Material/Parameter hinzufügen, umbenennen, Mehrfachmaterial speichern, neue Begriffe im Trainingsplan verwenden und Excel v3 importieren/exportieren. Mit anderem Modulrecht zentrale Stammdaten prüfen. Keine echten Produktivdaten/Benutzerkonten ändern.

### Genau ein Bedienerschritt – erst nach PR-Finalreview und Merge

Unter GitHub Actions → **ULC Linz T37 – one-step Stage exercise vocabulary test release**:

- Branch `main`
- `confirmation=RELEASE-ULC-T37-EXERCISE-STAGE`
- `expected_head_sha` = exakter dann aktueller `main`-SHA
- `backup_attestation=T33-snap-holy-dawn-b1qg1v5e-br-orange-darkness-b15232kp-checked` **nur** wenn der Snapshot und isolierte Restore unmittelbar vorher extern über Neon GET/SELECT erneut bestätigt wurden

**Wichtig:** Das Attest wird manuell übergeben, der Workflow hat keinen Neon-API-Key. Eine frühere bestandene T36-Abnahme gilt nicht als SQL-Freigabe. Der Connector unterstützt keinen GitHub-Dispatch, daher muss der Betreiber einmal `Run workflow` betätigen. Der Workflow ist **kein** produktiver Release.

### Fehlerpfad

Falls die Transaktion **vor Commit** scheitert, keine Worker-Mutation; Bridge bleibt auf 69 Tabellen, SQL wird zurückgerollt. Falls **nach SQL-Commit** der neue Worker nicht erfolgreich aktiviert oder verifiziert wird, behält die kompatible T36-Brücke das **70-Tabellen-Schema** mit temporärer Katalog-Schreibsperre. **Keine unkontrollierte DB-Rückmigration, kein blindes Wiederholen**: konkreten FAIL im Run ablesen, gezielte nur-Stage-Reparatur mit neuer Prüfung. Keine weiteren Rechte, Secrets, Rollen, Routing oder Produktivdaten werden durch T37 geändert. Der T33-Snapshot ist eine zeitlich befristete projektinterne Wiederherstellung, **kein unabhängiger DR-Nachweis**.

**Begründung für dieses Vorgehen:** Ein separates DB-first- oder Worker-first-Release ist wegen alter 69-Tabellen-Guards bzw. neuer Optionsabfragen fehlerträchtig. Die bereits aktive T36-Brücke überbrückt genau diesen Übergang. Deshalb ist nun ein **einmaliger kombinierter Stage-SQL- und Worker-Cutover** der schnellste kontrollierte Weg zur echten Fachprüfung.
