# T11 – technische Kandidatenprüfung, 04.12.2026

**Umfang:** ULC Linz, geschützter privater Pilot mit sechs Modulen. PR #763. Dieser Bericht ist **kein** neues T10-, DSGVO-, Neon- oder Cloudflare-Produktiv-GO.

## Geprüfte Schutzstellen

- **HTTP:** Identität und View/Edit-Fähigkeit werden serverseitig ermittelt. Subjektfilter gilt für GET-Modul-/Tagesansicht, POST-Start sowie Update, Anwesenheitsimport, Abschluss und Wiederöffnung. Benutzerseitige Gruppen-IDs begründen keine Zugriffsrechte. Private JSON-Antworten tragen No-Store.
- **Gruppe:** Für Trainer nur aktuell aktive zugeordnete Gruppen; Athleten nur bei gültiger aktueller Gruppenzuordnung. Erneute SQL-Prüfung bei direkten Tages- und Mutations-URLs. Admin/Funktionär bleiben getrennte Rollen; Eltern werden nicht automatisch freigeschaltet.
- **Schreiben:** Ein authentifizierter Actor wird in derselben PostgreSQL-Transaktion wie INSERT/Revision unter Principal-/Mitgliedschafts-/Rollen-/Rechte-/Gruppenlocks nachgeprüft. Entzug oder nicht zugeordneter Athlet blockiert. Historischer Schutz vor Datensatzwiederbelebung bleibt.
- **Ohne Plan:** Neue additive Migration v3 erlaubt ausschließlich beide NULL-Plan-Provenienzfelder gemeinsam; vorhandene geplante Dokumentation behält Planreferenz. Kein Platzhalterplan und keine Tabellenlöschung.
- **T10 unverändert:** Historischer Quellcode-Nachweis bleibt unverändert im Repo archiviert. Neue T11-Kandidatenpins umfassen 16 technische Dateien und 9 Tests, einschließlich echten PostgreSQL-Entzugstests. Standardmodule bleiben ohne eigene allgemeine Produktionsfreigabe.
- **Offen:** Produktive Neon-Rollen- und Migrationsfreigabe, DB-Ziel/Schema-Iststand, vollständiger Produktiv-Release-Check, Betreiber-Test POST/201 + persistenter GET, Fremdgruppen-Negativtest am Live-Server, T02-Kommunikationsbeleg und Betriebsübergabe T12. Kein privater Medienzugriff und keine automatische Alt-Restore-Freigabe.

## Statusentscheidung

**Kandidat für weiteren Review technisch eingrenzbar**, aber **kein Produktiv-GO**. Die alte T10-SHA-Prüfung darf nach Codeänderungen noch **FAIL** bleiben, bis eine separate ausdrücklich bestätigte T11-Produktivfreigabe und eine revisionssichere Gate-Umstellung erfolgt. Die neue Kandidatenprüfung gibt `deploymentAuthorized=false` und `productionMigrationAuthorized=false` zurück. Alle produktiven Daten und Secrets unverändert.
