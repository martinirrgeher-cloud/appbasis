# AP26.N3 – generische Schema-Evidenz (erster Baustein)

Ziel: Erweiterungen des Datenbankschemas sollen keine neue Versionsverzweigung
im Release-Controller und keine zusätzliche hartcodierte Tabellenzahl erfordern.
Die bestehenden V27/V28-Verträge bleiben vorerst unverändert wirksam.

## Mechanismus

Der neue, rein vergleichende Vertrag verwendet PostgreSQLs Schema-DDL in zwei
Varianten: pg_dump --schema-only --no-owner --no-acl --encoding=UTF8 für die
Struktur und pg_dump --schema-only --encoding=UTF8 zusätzlich mit Eigentümern
und den vom Dump erfassten direkten ACLs. SHA-256 bindet die vollständige Ausgabe;
nur der zufällige äußere psql-Restriction-Key wird konstant ersetzt.
Unbekannte oder unvollständige Restriction-Envelopes werden abgelehnt.
Server-/Clientversionskommentare und Objektdefinitionen bleiben erhalten;
Vergleiche benötigen identische Toolversionen, Optionen und stabilen Schemazustand.
Der Vertrag speichert nur Digests, nicht den möglicherweise sensiblen SQL-Text.

Die isolierte PostgreSQL-Probe verwendet denselben Mechanismus für zwei
aufeinanderfolgende Schemaerweiterungen. Beide werden mit einem vollständigen
Custom-Archive in eine separat erzeugte Testdatenbank wiederhergestellt.
Struktur, Owner-/ACL-DDL und ausgewählte synthetische Daten werden verglichen;
zusätzliche Tabellen und direkte ACL-Abweichungen werden als unterschiedliche
Evidenz erkannt. Der Quellzustand bleibt unverändert.

## Grenzen und nächste Integration

- Kein neuer produktiver Freigabepfad, keine Migration und kein neuer Workflow.
- Der Test erzeugt die Sollwerte aus einer bekannten synthetischen Migration,
  nicht aus einem beobachteten Produktionszustand. Für einen Release muss der
  Sollvertrag unabhängig aus der freigegebenen Migrationskette entstehen.
- Für ULC müssen die noch separat geführten historischen Migrationsoverlays
  in einen vollständigen, überprüfbaren Migrationsnachweis überführt werden.
- Ein Schema-Dump ist kein Nachweis globaler Rollenattribute, Mitgliedschaften,
  effektiver Berechtigungen, Datenbankeinstellungen, Mandantentrennung,
  Datenschutz, Datenintegrität oder Runtime-Verhalten. Diese Prüfungen bleiben
  eigenständig. Zwei getrennte Dumps sind nicht automatisch an denselben
  Snapshot gebunden; eine spätere produktive Erfassung muss dies sicherstellen.
- Der Test verwendet ein vollständiges Archiv einschließlich Owner/ACL.
  Das bestehende K2-Offline-Restore-Verfahren mit --no-owner --no-acl
  stellt diese nicht unverändert wieder her; ein solcher Restore benötigt
  separat geprüfte ACL-Rekonstruktion. Die Probe behauptet keine K2-ACL-Parität.
- Das Ergebnis ist ausdrücklich allowsRelease:false. Historische Nachweise
  werden weder überschrieben noch als neuer Release-Nachweis interpretiert.

Die spätere Integration muss die generische Soll-/Ist-Strukturprüfung,
Migrations- und Restore-Nachweise gemeinsam nutzen und die alten Gate-Pfade
erst nach erfolgreichem Parallelvergleich kontrolliert ablösen.
