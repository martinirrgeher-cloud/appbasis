# T41 – Übungskatalog abschließen: belegter Stand und Produktionsfreigabe-Gate

Stand 07.12.2026 · Tracking [#820](https://github.com/martinirrgeher-cloud/appbasis/issues/820) / [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## Belegte Bestandteile (kein erneuter Funktions-Neubau)

- `apps/ulc-linz/worker/exercise-catalog-options.ts`: optionale Kategorien, kategoriengebundene Unterkategorien, Material, Parameter; Organisationsscope, revisionsgebundene Änderungen und serverseitige Validierung.
- `apps/ulc-linz/worker/exercise-catalog-options-ui.ts`: Katalog- und zentrale Stammdaten-Verwaltungsmaske, Anlegen/Umbenennen.
- `apps/ulc-linz/worker/exercise-catalog-single-sheet.ts`: Einblatt-XLSX ohne technische IDs, menschenlesbare Dropdowns, Vorschau/Import-Brücke.
- `tooling/ulc-linz-t29-exercise-options-migration.sql`: transaktionale neue Optionstabelle sowie gezielte Legacy-Constraint-Anpassungen, Altwertübernahme und Rechte.
- `.github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml`: separater, schutzgeprüfter Stage-Schema-/Worker-Cutover.
- T39 Stage XLSX: [Workflow #47708597138](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47708597138) technisch PASS und durch Betreiber fachlich PASS für Einblatt, Dropdowns, Export/Importvorschau. Tatsächliches `Import anwenden` noch nicht belegt.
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

1. Vor dem ersten Write: exaktes aktuelles `main`-SHA, separater eindeutiger Betreiber-GO mit erwarteter SHA und erster Versuch; aktuelle **Live-**Produktivversion T40 zu 100 % sowie TESTVERSION T39 zu 100 % aus Cloudflare lesen; Ingress/Origin, Auth-Fingerprints, beide Hyperdrive-ID-Bindings, Produktiv-/Stage-Bindings und historische Schutzfunktionen gegen signierte Werte validieren.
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

## Nächster konkreter Coding-Auftrag

Neuen `ulc-linz-t41-catalog-production-release.yml` aus dem **tatsächlich geprüften** T37-Stage-Cutover und T40-Traffic-Fence konstruieren, mit eigenem Worker-Builder und ausschließlich produktionsspezifischen Kontrakten; dazu Policy-/Shell-/Bash-/JQ-Simulationen und Regressionstests im **selben** PR. Erst nach Final-CI und unabhängiger Review eine gesonderte manuelle DB-/Deploy-GO-Freigabe anfordern.
