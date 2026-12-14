# VideoLab VL-01 bis VL-03 – gemeinsame Abnahme

## Umfang
- VideoLab bleibt eine eigenständige installierbare PWA unter \`holy-base-908c.martin-irrgeher.workers.dev\`.
- ULC Linz: \`Nützliches → VideoLab verbinden und öffnen\`, dazu \`Statistik · Zeitmessung\`.
- Verbindung über eine explizit ausgestellte 24-Stunden-Freigabe (nur Athleten-Bearbeitungsrecht). Das Zugriffstoken wird ausschließlich als SHA-256-Digest in PostgreSQL gespeichert.
- VideoLab verwendet eindeutige ULC-Athleten-IDs. Keine doppelte Athletenpflege nach Verbindung.
- Nur NEUE, abgeschlossene Messläufe seit der ersten Verbindung werden synchronisiert. Die alten lokalen Testdaten werden nicht importiert.
- Browser hält unsynchronisierte Messungen lokal und versucht bei Wiederöffnung, beim Speichern und bei erneutem Online-Status erneut zu übertragen.
- Gespeichert werden Zeitpunkt, Disziplin, Splitschema, kumulierte und Abschnittszeiten, Kommentare und Zeitfaktor-berechnete Messwerte. Es werden KEINE Videodateien übertragen.
- Statistik: Datumsspanne, Athlet, Disziplin, vergleichbare Splitschema-Spalten, klappbare Einzelzeiten.

## VL-DB-01 – SCHEMA SOURCE GO (14.12.2026)
- Datenbankvertrag im Source auf Schema v20 erweitert: Manifest, Generator und ULC-Vertrag.
- Neue Migration registriert: `apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql`.
- Source-Freigabe autorisiert **keine** Ausführung auf Neon, kein Merge und kein Deployment.
- Auf bestehender Stage/Produktion dürfen historische Migrationen nicht neu durchlaufen werden; v20 wird ausschließlich über den dafür vorgesehenen kontrollierten Vorwärts-Migrationsprozess aktiviert.

## Release-Reihenfolge (nur nach separater Datenbank- und Deployfreigabe)
1. Schema \`0019_ulc_linz_video_measurements.sql\` gegen isoliertes Stage-Neon ausführen. Datenschutz-Löschung und Backup-Umfang prüfen.
2. ULC-App-Code aus diesem PR in Stage veröffentlichen. Test-Login/ACL und GET/POST/DELETE prüfen.
3. VideoLab-v12-ZIP auf einem separaten Test-Worker (oder nach Freigabe auf dem bestehenden VideoLab-Worker) veröffentlichen.
4. Über Nützliches eine neue Freigabe ausstellen und mit einem NEUEN Messlauf synchronisieren.
5. ULC-Statistik öffnen, Ergebnis nach Athlet/Disziplin filtern, Splitschema vergleichen; danach Split im VideoLab korrigieren und Datenabgleich bestätigen.
6. Verbindung widerrufen/ablaufen lassen und sicherstellen, dass der Zugriff danach verweigert wird.
7. Offline erfassen, App schließen/öffnen, online verbinden und einmalige Synchronisierung prüfen.
8. Athletenlöschung simulieren: ULC-Statistiken dürfen danach keine Daten zeigen. Der Deletion-Trigger muss die Messwerte löschen.
9. Erst nach fachlicher PASS-Abnahme getrennte Freigabe für Produktion.

## Wichtige technische Grenzen
- Aktive Browser/PWA-Sitzung erforderlich: Android garantiert kein Synchronisieren bei vollständig geschlossener PWA.
- Eine Messung identifiziert sich über die stabile Lauf-ID. Revisionsprüfung verhindert das Überschreiben mit älteren Paketen.
- Bei neuem Verbindungsziel startet die Client-Synchronisierung neu. Testdaten werden nicht in die Produktion übernommen.
- Die VideoLab-Originalvideos verbleiben lokal. Auf anderen Geräten zeigt die ULC-Statistik die Messungen, jedoch nicht die Videodatei.
- Nur Berechtigte mit \`athletes:edit\` können eine Schreibfreigabe ausstellen; Leser mit \`athletes:view\` können die Statistik sehen.
- Produktionsdaten, Release-Verträge, Freigaben, Backups und Recovery bleiben unberührt, solange der SQL-Schritt nicht separat genehmigt wurde.
