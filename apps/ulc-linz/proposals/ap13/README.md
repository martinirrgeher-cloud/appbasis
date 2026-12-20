# AP13 – Migrations- und Releasegrenzen

[Source-Auftrag](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7875819950) für Draft #1021. Die App-Nachweise aus [CI 50530619263](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/50530619263) gelten für die unveränderten App-Dateien von `c410cce0ffef0624c36815126c7315775c84fc78`. Die neuen Releaseverträge brauchen eigene Nachweise.

## Versionsfolge

`ap13OwnerContract` in [der AP13-Policy](../../../../tooling/ulc-linz-production-only-ap13.mjs) bindet das Basisschema mit 53 Migrationen, das Privacy-Inventar, [die Versionsfolge und SQL-Digests](compatibility.json). Die ULC-spezifische Projektion ergänzt die Owner-Historien für eine leere Rekonstruktion auf 56 Einträge. Die gemeinsamen Modulmanifeste bleiben bei Plan v2 und Block v7. ULC v24 und Dokumentation v3 bleiben unverändert. Die Trainingsdaten bleiben vom M5-Export ausgeschlossen. Die 75 inventarisierten Tabellen und die bestehende Übungsoption ergeben 76 Produktionstabellen.

1. Vor einem getrennten DB-GO müssen isolierte Migration, Backup und Restore mit dem exakten Quellstand, Ziel, Rollen und SQL-Digests belegt sein. V7-Lifecycle-Nachweise decken v8 nicht ab.
2. `planAp13Migration` prüft im konsistenten Nur-Lese-Snapshot als Anwendungsrolle den physischen Plan-v3-Stand einschließlich T52-Spalte und validiertem CHECK. Fehlende, teilweise oder bereits abgeschlossene Migrationen stoppen die Planung. **T52 auf diesem Bestand nie erneut ausführen.**
3. Nur nach separater DB-Freigabe sind Plan v4 und anschließend Block v8 als zusammenhängende Owner-Änderung vorgesehen. Bis dahin schreibt der alte Worker nur Altwerte. Kein Mischbetrieb. Kein automatischer Apply und keine Änderung des allgemeinen AP10-Gates.
4. Vor dem Worker-Release prüft `verifyAp13Ready` alle drei JSONB-Spalten, CHECK-Fingerprints, beide aktiven BEFORE-INSERT-Trigger samt Funktionskörper, Owner, Rechte und Backup-Zugriff. Abweichende PostgreSQL-Darstellungen von CHECKs müssen isoliert geklärt werden. Die bisherigen V24-, Calendar-, VideoLab-, Backup- und ACL-Prüfungen bleiben aktiv. Der Worker-Release führt keine Migration aus.
5. Nur ein direkt auf dem signierten AP12-Stand aufbauender Squash von #1021 mit identischem geprüftem Baum und exaktem Diff ist zulässig. CRITICAL, unabhängiges Review des finalen HEAD, PR-Gates, grüne Main-CI und separates Production-GO für die aktuelle Main-SHA bleiben erforderlich.

## Rückfall und Wiederherstellung

Alte flache Revisionen bleiben unverändert. Fehlende Spalten liest der neue Reader als leere Zusatzinformation. Strukturierte Inserts benötigen die neuen Spalten. Die transaktionslokalen Writer-Marker schützen die direkte Folgerevision. Sie verleihen keine Rechte und schützen weder Kopien unter neuer ID noch Dokumentations-JSON.

Nach strukturierten Daten oder bei unbekanntem Schreibstand ist der Rückfall auf alte Worker gesperrt. Schreibzugriff anhalten und kompatiblen Worker per Forward-Fix bereitstellen. Dies gilt auch für `sets-v1` in Doku v3. Keine Spalten entfernen.

Beim isolierten Vollrestore vorhandene Schemaobjekte mit Triggern, Funktionsrechten, historischen Revisionen und bisherigen Overlays erhalten. Keine DDL auf ein bereits vollständig restauriertes Schema anwenden. Vor Freigabe den Katalog erneut prüfen und Schwerpunkte mit gleicher Startposition, Satzdetails, Blockvorgaben, Doku-Quellrevisionen, Löschmarker und Wiederherstellungsabgleiche nachweisen. Der Wegwerfdatenbank-Test `test/ap13.postgres.e2e.test.ts` allein genügt dafür nicht.
