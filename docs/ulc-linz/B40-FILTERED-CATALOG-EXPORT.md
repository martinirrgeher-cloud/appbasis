# B40 – Gefilterten Übungskatalog-Export wiederherstellen

**Status (B41-Nachtrag 13.12.2026):** B40 [PR #962](https://github.com/martinirrgeher-cloud/appbasis/pull/962) ist **nach `main` gemergt**, mit [Main-CI #49150655517 PASS](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49150655517). B40 ist **noch nicht** im zuletzt signierten [Production-only-Release #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) enthalten. Kein B40-spezifisches Stage-/Produktivdeployment, keine SQL-/Datenbank-/Secrets-Mutation durch den PR; die Einblatt-/Sechsblatt-Fachabnahme (B39 #961) bleibt offen.

## Warum

Der aktuelle Katalog-Client filtert die sichtbare Liste mit `exerciseCatalogFilteredItems()` (Suchtext, Kategorie, Schwierigkeit, Gruppe, Material, Favoriten, Status, Video). Der Exportbutton rief aber stets `GET /api/modules/exercise-catalog/export.xlsx` auf, ohne die Filterauswahl zu übernehmen. Auch der bestehende Exporthandler hatte nur GET und schrieb alle katalogweiten Übungen in die Excel-Datei. Deshalb war die frühere „Export gefiltert PASS“-Abnahme nicht durch die aktuelle kanonische Source abgedeckt.

## Neuer Vertrag

- **Exportbutton**: listet die gerade sichtbaren Übungs-IDs aus exakt derselben Filterfunktion wie die Anzeige auf und sendet `POST /api/modules/exercise-catalog/export.xlsx` mit `Content-Type: application/json` und `{"itemIds":[...]}`. Eine leere Auswahl erstellt eine Excel-Datei ohne Übungszeilen.
- **Server**: verwendet den *bestehenden* Identity- und `view`-Access-Gate, bevor die POST-Body gelesen wird. Maximal 5000 IDs und 256 KiB UTF-8/JSON, genau ein Feld `itemIds`, keine Duplikate, Strings ohne Leerzeichenrand und maximal 128 Zeichen. Ein fremder/veralteter Übungs-ID-Wert wird abgewiesen, nie aus der Client-Payload ersetzt. Nach Berechtigungsprüfung bezieht der Server einen **frischen autorisierten Organisationskatalog** und filtert nur dessen Items.
- **Abwärtskompatibilität**: bestehender vollständiger GET-Export und die GET-Importvorlage bleiben unverändert. `POST /template.xlsx` bleibt 405; ungültiges POST /export.xlsx 400. Beide Varianten verwenden den unveränderten XLSX-Writer, dessen sechs Reiter sowie die bestehenden Rechtemerkmale.
- **Nur lesend**: keine Datenbank-Mutation, keine Änderung an Import-Apply/CAS-Token, Berechtigungsmatrix oder Export-Workbookformat.

## Tests

- `exercise-catalog-filtered-export.test.ts`: validierte Request-Größe/JSON, Negativfälle, Fremd-IDs, leere und gemischte Filterauswahl.
- `worker.test.ts`: echte Worker-HTTP-Routen mit bestehendem Identity-Testservice, nur ausgewählte XLSX-Daten, bestehender GET vollständig, Fehler/Autorisierung, keine Create-Mutation.
- `exercise-catalog-ui.test.ts`: dieselben sichtbaren IDs wie in der Listenanzeige, POST für Export und GET für Importvorlage.

## Releasegrenzen

Der Quellcode enthält einen früheren **v3-Sechsblatt-Workbook-Writer**; außerdem existiert `exercise-catalog-single-sheet.ts`, der derzeit **nicht** vom kanonischen Exportendpoint verwendet wird. B40 ändert **nicht** gleichzeitig das Exportformat auf ein Blatt. Diese in B39 sichtbar gewordene Format-/Source-Paritätsfrage muss vor dem Release ebenfalls ausdrücklich geprüft werden, statt stillschweigend einen historischen Worker-Stand zu unterstellen.

B39: https://github.com/martinirrgeher-cloud/appbasis/issues/961

**Nicht bereit zum Produktivrelease**, bis dieser Source-PR seine CI bestanden hat, mit Stage authentifiziert geprüft wurde und die geschützte Release-V2-Quellzulassung separat freigegeben ist.
