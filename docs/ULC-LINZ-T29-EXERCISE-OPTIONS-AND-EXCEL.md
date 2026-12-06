# T29 – Dynamische Übungskatalog-Auswahllisten und Excel-v3

**Status 06.12.2026: Source-PR / Migration lediglich vorbereitet. Keine Neon-Schreiboperation, kein App-Deployment, keine neue Betreiberfreigabe.**

## Fachlicher Umfang

- Im Übungskatalog können Berechtigte **Kategorien**, kategoriengebundene **Unterkategorien**, **Materialien** und **Planungsparameter** direkt in der Anwendung anlegen und umbenennen.
- Der Übungseditor verwendet zentral hinterlegte Kategorien und Unterkategorien als Auswahl, Material als **Mehrfachauswahl mit Checkboxen**, Planungsparameter als nachträglich erweiterbare Auswahl einschließlich **Zahl/Text und Einheit**.
- Die selben Listen werden in **Stammdaten → Auswahllisten** gesammelt sichtbar und editierbar, aber nur nach eigenständiger **Stammdaten-View-/Edit-Freigabe**. Ein Trainer mit Berechtigung **Übungskatalog bearbeiten**, jedoch ohne Stammdatenrechte, pflegt die Übungskataloglisten weiterhin über seinen Katalog. Es werden **keine neuen Rollen oder modulübergreifenden Berechtigungsabkürzungen** geschaffen.
- Die zentrale Ansicht startet zunächst mit den vier Übungskataloglisten. Andere bereits vorhandene Listen (z. B. Kindertraining/Anwesenheit-Kategorien) behalten ihre eigenständigen API-/Rechtewege und werden **nicht** ungeprüft über Übungskatalogrechte editierbar gemacht.
- **Umbenennung statt Schlüsselwechsel:** bestehende Kategorie-/Parameter-Keys bleiben unverändert, ebenso vorhandene Übungs-IDs. Da die Altmodelle Subkategorie und Equipment als **Textfelder** speichern, aktualisiert eine Umbenennung diese Bezeichnungen innerhalb derselben Datenbanktransaktion in **beiden** vorhandenen Katalogschemata. Es wird kein Datensatz gelöscht oder automatisch archiviert.

## Technische Datenbankfakten (read-only geprüft)

Beide Neon-Umgebungen enthalten nebeneinander den geschützten Standardmodul-Bestand `appbasis_exercise_catalog_item`/`appbasis_exercise_catalog_parameter` sowie den historischen ULC-Bestand `ulc_linz_exercise_catalog_item`/`ulc_linz_exercise_parameter`. Die Standardmodul-Schlüssel haben bereits Regex-Checks, die Legacy-Keys sind bislang feste Enumeration-Checks. Ein reines neues Dropdown würde an der aktuellen DB-/Servervalidierung scheitern.

Die **nicht ausgeführte** Migration `tooling/ulc-linz-t29-exercise-options-migration.sql` soll:
1. Nur für die streng zugelassenen DB-Namen `appbasis_ulc_linz_preview` oder `neondb` eine organisationsgetrennte Optionstabelle anlegen; `(organization_id,kind,key)` ist stabil, revisionsgebundene Rename-CAS und eindeutige aktive Labels verhindern versehentliche Duplikate.
2. Bestehende Standardkategorien/-parameter sowie alle bereits vorhandenen Subkategorien/Materialien aus **beiden** Katalogbeständen verlustfrei übernehmen; vorhandene Übungen und Zuordnungen unangetastet lassen.
3. Die beiden fixen Legacy-Key-Checks **gezielt** auf das geprüfte benutzerdefinierte Schlüssel-Format erweitern; den normalen App-Rollen nur SELECT/INSERT/UPDATE auf die neue Tabelle geben, ausdrücklich kein DELETE.
4. Nicht automatisch aus Source-/PR-/CI heraus ausgeführt werden. Erst isolierte Staging-Migration mit **separatem STAGING-DB-GO** und Nachweis der Privilegien/Seed-Werte, danach eigener Staging-Worker-Release. Für Produktion später **eigenes PROD-DB-GO** und unabhängige geschützte Worker-Veröffentlichung.

**Wichtig:** T28 schützt nur **UI-only**-Source-Patches. Diese Änderung betrifft **Server/SQL/Excel** und darf deshalb **nicht** durch den vorhandenen T28-UI-only-Auslieferer oder den alten T23-Deploy-Workflow ausgerollt werden. Der neue Backend-/Schema-Releasepfad mit gesonderten Upload/Traffic-/Rollback-Gates muss vor einer Live-Schaltung separat geprüft werden.

## API/Permissions

- `GET/POST /api/modules/exercise-catalog/options`: dieselbe Authentifizierung und **exercise_catalog:view/edit** wie Übungslistenpflege.
- `GET/POST /api/modules/athletes/masterdata/exercise-options`: eigenständige Authentifizierung und **athletes:view/edit** wie Stammdaten. Vor der Datenbankabfrage wird die tatsächliche Ressourcenzugehörigkeit zur aktuellen Organisations-ID überprüft.
- Der Client sendet **keine** fremde organizationId, ActorId, Privilegien oder Modul-Key; alle Ziele werden serverseitig aus dem bewährten Autorisierungsscope hergeleitet.
- Erstellte Einträge bekommen eigene unveränderliche Schlüssel; Umbenennungen nur mit `expectedRevision`. Bereits vergebene Schlüssel und gespeicherte Übungszuordnungen bleiben bei Rename erhalten.
- Keine automatische freie Textergänzung beim Speichern einer Übung; unbekannte Auswahlwerte werden serverseitig verweigert, bis ein Modul-Editor sie explizit in der Liste angelegt hat. Kein aus dem Excel-Import stammender impliziter Options-Write.

## Excel-Import/Export

**Neue XLSX-Version `appbasis.exercise-catalog.exchange/v3`.** Unverändert bleiben die etablierten Blätter `Übungen`, `Gruppen`, `Parameter`, `Erweiterungen`, `Listen`, `Hinweise` sowie die vorhandene strukturierte ID-Verknüpfung. Das Blatt `Listen` bildet nun die aktuell erlaubten **Kategorien, Unterkategorien (mit Elternkategorie), Materialien und Planungsparameter** ab. Die Übungsspalte `Material` enthält weiterhin mehrere durch Semikolon getrennte Werte. Für den Import müssen diese Werte im jeweiligen Organisationskatalog bekannt sein; neue Listenwerte zuerst in der App anlegen.

Import **v1 und v2 bleibt lesbar**. v3 validiert neue Keys gegen den **tatsächlich aktuellen Organisationskatalog**; die vertrauliche Importvorschau enthält keine Schreiboperation. Das Vorschau-Token bindet nun auch die Optionsliste und deren Revisionen, damit ein zwischen Vorschau und Bestätigung umbenanntes Material oder eine Kategorie keine verdeckten Fehlzuordnungen erzeugt.

## Qualität und Gate-Grenzen

Pflichttests: dynamische und alte Optionsvalidierung, Mehrfachmaterial-UI, separate Berechtigung auf beiden Endpunkten, Organisationsscope, CAS-409, SQL-/Migration-Constraints, Rename-Kaskade in beiden Schemas, XLSX-v3-Template und -Import samt Altdateien-/Stale-Token-Schutz, TypeScript und vorhandene PG-/Browser-Regressionsprüfungen. Kein PR-Merge vor exaktem finalen CI-/Codex-PASS. Zusätzlich separate Staging-/Prod-Neon-Migration-/Deploy-Freigaben; kein automatischer SQL-Restore oder Rollback bei Schemafehler.

Operativer Fortschritt: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).
