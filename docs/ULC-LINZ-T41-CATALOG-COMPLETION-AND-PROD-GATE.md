# T41 – Übungskatalog abschließen: belegter Stand und Produktionsfreigabe-Gate

Stand 07.12.2026, aktualisiert nach T43-Stage-Apply · Tracking [#820](https://github.com/martinirrgeher-cloud/appbasis/issues/820) / [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## Aktueller T43/T44-Abnahmestand (07.12.2026)

- **T43 Excel Import in TESTVERSION – PASS:** [Stage-Workflow #47910564002](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47910564002). Echter Betreiber-Excel-Export nach Bearbeitung: Vorschau 1 neu, 3 ändern, 0 Fehler; anschließend Betreiber-Apply und unabhängiger lesender Neon-Nachweis: **3 bestehende Übungen aktualisiert, 1 hinzugefügt, 2 andere erhalten**, Katalog nun **6** Datensätze. Kein Produktivimport.
- **Noch offen:** Erneuter Export aus dem **jetzt 6 Übungen** umfassenden Testkatalog und browserseitiger Export→Import-Vorschau-Roundtrip mit 0 Änderungen. Der zuvor fehlerhafte v2-Clientvalidator akzeptiert auf T43 exakt den v3-Backend-Vertrag. **Kein** ungetesteter Produktiv-Go aus Stage-Daten-Apply.
- **T44 Production-Candidate-only:** Der bestehende T41-69/70-Worker würde sonst noch den v2-Client-Fehler enthalten. Source-Builder bekommt deshalb ausschließlich im temporären FULL-Produktions-Worktree den signierten Einzeilen-fix auf **v3**; daneben wird das Read-only-Stage-Pin des T41-Release-Skripts auf das real veröffentlichte **T43-Build-SHA `866ec6d2e9a3505a1326dd28a7179edcdda69c8e`** aktualisiert. Der T40-Produktiv-Worker mit 69 Tabellen bleibt unverändert.
- **STOP vor Produktivmutationen** bleibt: neuer Herkunfts-geprüfter K2-Backup-Upload, isolierter Restore-Nachweis, exakte Cloudflare-/Neon-Bindings, separater `RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER` Betreiber-GO mit aktuellem Main-SHA, dann erst Bridge→SQL→FULL. Ohne diese Nachweise **kein Produktionsworkflow-Dispatch**.

## Belegte Bestandteile (kein erneuter Funktions-Neubau)

- `apps/ulc-linz/worker/exercise-catalog-options.ts`: optionale Kategorien, kategoriengebundene Unterkategorien, Material, Parameter; Organisationsscope, revisionsgebundene Änderungen und serverseitige Validierung.
- `apps/ulc-linz/worker/exercise-catalog-options-ui.ts`: Katalog- und zentrale Stammdaten-Verwaltungsmaske, Anlegen/Umbenennen.
- `apps/ulc-linz/worker/exercise-catalog-single-sheet.ts`: Einblatt-XLSX ohne technische IDs, menschenlesbare Dropdowns, Vorschau/Import-Brücke.
- `tooling/ulc-linz-t29-exercise-options-migration.sql`: transaktionale neue Optionstabelle sowie gezielte Legacy-Constraint-Anpassungen, Altwertübernahme und Rechte.
- `.github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml`: separater, schutzgeprüfter Stage-Schema-/Worker-Cutover.
- T39 Stage XLSX: [Workflow #47708597138](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47708597138) technisch PASS und durch Betreiber fachlich PASS für Einblatt, Dropdowns, Export/Importvorschau. Tatsächliches `Import anwenden` nach T43 nun durch Betreiber und Neon-Readback nachgewiesen (1 Create + 3 Updates, 2 andere Übungseinträge unverändert).
- T40: [Workflow #47865346679](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47865346679) technisch PASS, Betreiber bestätigt Banner aus Produktivansicht entfernt. T40 enthält bewusst *nicht* die T29-Optionsfunktion und verwendet die signierte 69-Tabellen-Quelle.

## Akute Lieferlücke

In `.github/workflows/` gibt es T29–T40 Offline-, Stage- und kosmetischen Prod-Release, aber **keinen geschützten Production-Schema-plus-Katalog-Worker-Cutover** für den aktuellen dynamischen Übungskatalog. Die Testversion verwendet 70 Tabellen, die Produktion noch 69. Ein allgemeines Worker-Deployment von `main` oder ein erneuter T40-Dispatch wäre sachlich falsch. Es ist unzulässig, nur die aktuelle Testversion oder die vollständige T29-Patchmenge ungeprüft gegen die alte Produktivdatenbank zu veröffentlichen.

## T41 gebündelte technische Umsetzung

### A – Katalog-Funktionsregression auf Stage (kein Prod-Write)

1. Kategorie, Unterkategorie mit Elternbezug, Material und Parameter jeweils anlegen und umbenennen; Revision/409 bei konkurrierender Änderung.
2. Material-Mehrfachauswahl speichern/wiederlesen; Parametertyp und Einheit im Katalog, Trainingsplan und Trainingsblock prüfen; bei Umbenennung bestehende Referenzen in beiden Katalogspeichern kontrollieren.
3. Zwei strikt getrennte Rollen prüfen: `exercise_catalog:edit` ohne Stammdatenzugriff darf nur im Katalog verwalten; `athletes:edit` ist für zentrale Stammdaten-Verwaltung erforderlich. Authentifizierte Negativtests (401/403) und Organisationstrennung.
4. Eine **synthetische** Stage-Importdatei erstellen, Vorschau, **Import anwenden**, Wiederlesen und erneuten Export durchführen; Duplikat/ungültiges Material/veränderte Optionsrevision abweisen. Keine Produktivdaten verwenden.
5. Mobile Übungsmaske und Login/Logout als gezielte Regression; bekannte T39-PASS nicht unnötig neu abnehmen.

### B – Geschützter produktiver Schema-/Worker-Cutover (neues separates Workflow-Gate)

1. Vor dem ersten Write: exaktes aktuelles `main`-SHA, separater eindeutiger Betreiber-GO mit erwarteter SHA und erster Versuch; aktuelle **Live-**Produktivversion T40 zu 100 % sowie TESTVERSION T43 zu 100 % aus Cloudflare lesen; Ingress/Origin, Auth-Fingerprints, beide Hyperdrive-ID-Bindings, Produktiv-/Stage-Bindings und historische Schutzfunktionen gegen signierte Werte validieren.
2. Vorab nur lesende **Produktiv-SQL-Abfragen** über aktuelle echte Datenbank und jeweilige Rollen: genau erwartete 69 Tabellen; Optionstabelle fehlt; Legacy-/Standard-Katalog und Privilegien/Constraints/Altwerte kompatibel; migrationsfähige Rolle; kein fremder Org-Scope. Eindeutigen täglichen Backup-Beleg und isolierte Restore-Eignung aktuell prüfen; bei fehlendem Backup-/Recovery-Nachweis STOP.
3. T29-Migrationsblob exakt pinnen und vor Write vollständig mit `psql -X -v ON_ERROR_STOP=1` und transaktionalem `BEGIN/COMMIT` verifizieren. Vorab neuen T41-Worker ausschließlich aus signierter produktiver T40-Quelle **plus nachgewiesenen** Options-/Excel-Overlays bauen (keine stillschweigende T29/T38-/Stage-Konfig-Verwechslung); Typecheck, alte Features, Rollen/Auth, XLSX und Wrangler Dry-run ohne Providerwrite.
4. Eine **streng produktionsgebundene** additive Migration durchführen, danach Rollen-Readback 70 Tabellen, Organisationswerte/Optionen, `SELECT/INSERT/UPDATE` erlaubt und `DELETE` verboten, ursprüngliche Übungs-IDs/Plan-/Blockdaten unverändert. Erfolgt SQL-Commit, aber scheitert Worker, **nicht** automatisch rückmigrieren oder blind retryen; expliziten kompatiblen Fail-Safe-Status nachweisen.
5. Neue Version **nur** `appbasis-ulc-linz-production` ohne Traffic hochladen, Auth/Hyperdrive/Ingress gegen Original vergleichen. Vor Umschalten nochmals unverändertes Main sowie Stage-/Prod-100%-Version-Fence nachweisen (50/50 verbieten); exakt hochgeladene Version einmalig @100 % schalten; TESTVERSION unangetastet.
6. Readback: korrekte Prod/Stage-Versionen, Katalog-UI & JS, 401/403, Logout, Privacy, keine PROD-Kennzeichnung, Stage TESTVERSION. Den echten Produktiv-Import **nicht** unbeaufsichtigt ausführen. Die finale Betreiber-Fachabnahme erfolgt danach in der Produktiv-App.

### C – Freigabe und STOP-Grenzen

- **Jetzt zulässig:** read-only Inventur, source-only PR, Offline-/Stage-Tests. Diese Datei ist keine Freigabe von SQL- oder Produktiv-Worker-Mutationen.
- **Nicht zulässig ohne gesondertes GO:** Produktiv-SQL, produktive Cloudflare-Veröffentlichung, Kopie von Preview-Daten, Änderungen an Rechten/Secrets/Benutzern, fremde Domains, ungetestete Merges.
- Bekannte funktionierende T20–T23-/T39-/T40-Funktionen und ursprüngliche Produktionsdaten bleiben erhalten. Bei Schema-/Authentifizierungs-/Versionabweichung STOP mit konkreter Meldung.
- Source-/CI-PASS ≠ Stage-Fach-PASS ≠ Prod-Live-PASS. Alle Gates mit exakten Run-IDs in #820/#716 verankern.

## Implementierte T41-Releasekette – weiterhin SOURCE-ONLY, kein GO

- **Production Source**: `tooling/ulc-linz-t41-prod-catalog-candidate.mjs` rekonstruiert den signierten T23/T29/T38-Vollkatalog samt Einblatt-Excel und ruhigem T40-Produktivbanner.
- **69/70-Bridge**: `tooling/ulc-linz-t41-prod-catalog-bridge.mjs` verwendet ausschließlich die signierte T40-Produktivquelle plus die **genau drei** geprüften T29-Produktions-Readiness-Guards und den hashgepinnten T31-Wartungsrouter (Katalog-POST 503). Keine vollständigen Optionsfunktionen vor Schemaänderung.
- **Offline-Gates**: `.github/workflows/ulc-linz-t41-catalog-source-preflight.yml` inkl. TypeScript, historischer FULL-Katalog-Mutationstests, separater 503-Bridge-Regression, Git-Worktree-Cleanup und Bash-Syntaxprüfungen. Auch die neue Release-Policy wird ohne Providerzugriffe in PR-CI geprüft.
- **Geschützter kombinierter Release**: `.github/workflows/ulc-linz-t41-catalog-production-release.yml` ruft nach separatem `workflow_dispatch` den schrittweisen Script-Controller `tooling/ulc-linz-t41-prod-release.sh` auf: (1) read-only SHA/Provider/DB/Backup/Secret-Gate, (2) beide signierten Worker offline komplett testen + dry-run, (3) Bridge bei 100%, (4) die unveränderte T29-Migration genau einmal mit `neondb_owner`, (5) 70-Tabellen-/ACL-/Übungs-ID-Prüfung, (6) finaler Full-Worker bei 100%, Login/Privacy/TESTVERSION/401-403-Smokes und Cleanup. Alles andere bleibt geschützt.
- **Nach SQL-Commit**: Wenn der Worker-Deploy oder eine Postprüfung scheitert, bleibt die Bridge mit HTTP 503 für Katalog-Schreibzugriffe aktiv. **Keine automatische Schema-Rückmigration, kein Workflow-Rerun und kein unkontrolliertes Rollback.** Manuelle Diagnose/Rettung mit separat geprüften Schritten notwendig.

### Ein einziges späteres Betreiber-GO – erst nach finalem PR-CI/Codex-PASS und source-only Merge

GitHub Actions → **ULC Linz T41 - protected Production catalog bridge, SQL, FULL Worker (OPERATOR GO)**, Branch `main`.

| Workflow-Eingabe | Verbindlicher Wert |
| --- | --- |
| `confirmation` | `RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER` |
| `expected_head_sha` | **Frisch geprüfter dann aktueller main-Commit**, 40 Hex-Zeichen |
| `backup_run_id` | ID eines innerhalb 48 Stunden erfolgreichen K2-**Neu-Uploads** auf `main` mit nachgewiesenem `Verify exact ULC Production Neon source origin before backup dump=success`, `Store immutable ciphertext and verify provider metadata=success` und `Confirm local preflight passed without uploading=skipped` |
| `recovery_attestation` | `T41-ISOLATED-RECOVERY-REVIEWED` – nur nach aktueller unabhängiger Prüfung der isolierten Wiederherstellung |

**Backup-Herkunftsgrenze:** Ein R2-Ciphertext mit richtigem Namen oder eine erfolgreiche `apply=false`-Vorprüfung beweist **nicht**, dass die Sicherung aus dem tatsächlich eingesetzten produktiven Neon-Branch stammt. Deshalb muss der K2-Quellworkflow ab dieser T41-Version **im selben neuen Upload-Run** das exakt M6-gepinnte Neon-Produktionsziel prüfen. Alte erfolgreiche Backup-Runs vor dieser Prüfung – auch ein echter Upload am 07.12.2026 – sind für die T41-Migration **nicht** als ausreichender Herkunftsnachweis nutzbar. Bestehende verschlüsselte Objekte werden weder verändert noch gelöscht. Wird für den betreffenden UTC-Tag bereits eine Sicherung ohne Herkunftsnachweis gefunden, findet **kein** erneuter Upload mit Überschreiben statt; erst eine neue reguläre Sicherung mit Herkunftsprüfung kann das T41-Gate erfüllen. Bei falsch konfiguriertem K2-Source-Secret muss der zukünftige Backup-Lauf bewusst FAIL statt eine falsche Datenbank zu sichern.

**Zusätzliche technische Voraussetzung:** Im geschützten GitHub Environment `m4-dr` muss vor dem Release die temporäre Secret-Variable `ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL` für die Rolle `neondb_owner` zur **exakt gleichen** produktiven Neon-Branch/DB `neondb` wie die bestehende Anwendungs-URL vorhanden sein. Das Script gleicht beide Endpoint-Hostnamen und Benutzerrollen ab; ohne sie STOP vor jeder Änderung. Die URL **nie** in Issue, PR, Chat oder Log kopieren; nach dem Release das zusätzliche privilegierte Secret wieder sicher entfernen. Die bestehende Prod-Auth-Secret wird per nicht-reversibler T40-HMAC-Pin geprüft, nicht rotiert.

**Noch keine Live-PASS-Behauptung:** Diese Workflow-Dateien sind vor einem operatorseitigen Dispatch nur Code. Finaler PR-CI/Codex und Quellen-Merge sind separat nachzuweisen. Produktive SQL- und Worker-Änderungen werden **nicht** aus `weiter`, PR-Merge oder diesen Notizen abgeleitet. Danach ist die abschließende echte Übungskatalog-Browserabnahme und dokumentierte Schließung von [#820](https://github.com/martinirrgeher-cloud/appbasis/issues/820) notwendig.
