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

## Alternativer Direkteinstieg Produktion (Entscheidung 14.12.2026)
Die bisherige Stage-App ist nicht aktuell. Für die VideoLab-Neufunktion kann auf
das Stage-Worker-Deployment verzichtet werden; Sicherheitsprüfungen entfallen
dadurch **nicht**. Keine Freigabe zur tatsächlichen Produktivmutation allein
aus dieser Entscheidung oder aus VL-DB-01 SCHEMA SOURCE GO ableiten.

1. Vollständige aktuelle CI muss PASS sein (Quality Gate, TypeScript, PostgreSQL E2E);
   keine Test-Unterdrückungen zur Umgehung historischer Versionserwartungen.
2. Exaktes produktives Datenbankschema/Neon-Migrationsjournal **read-only**
   prüfen. Unbekannte Drift oder bereits vorhandene VideoLab-Objekte ⇒ STOP.
3. Neue v20-Migration in einer frischen, isolierten PostgreSQL-Umgebung mit
   aktuellem kanonischem Basisschema anwenden; INSERT/UPSERT, Organisationstrennung,
   aktive Mitgliedschaft, Ablauftoken, beide Athleten-Löschmarker und Wiederholung
   der Migration einzeln testen. Keine Stage-App nötig.
4. Vor Prod eine frische, bestätigte Datenbanksicherung mit wiederherstellbarem
   Recovery-Pfad nachweisen. Nur Vorwärtsmigration `0019_...` ausführen;
   keine historische Wiederholung. DB-Migration separat freigeben.
5. ULC-Code kontrolliert via regulären Release-Adapter produktiv setzen und
   ausschließlich die neue API und die vorhandenen Hauptmodule smoke-testen.
   Das Starten/Verbinden von VideoLab erst nach erfolgreichem DB- und API-Check.
6. VideoLab-v13 separat via Cloudflare veröffentlichen. Neu erfassten Lauf an
   einen echten ULC-Testathleten synchronisieren, Splitkorrektur, Löschung,
   Offline-Wiederholung und Statistik prüfen. Keine alten Testläufe importieren.
7. Bei Fehler: neue Integration deaktivieren bzw. ULC-Worker zurückrollen.
   Die additive DB-Migration wird **nicht** durch automatisches DROP zurückgerollt.

Abbruchregeln: rote CI, Schema-Drift, fehlende Sicherung, fehlende Rechte,
falsche Athletenzuordnung, Wiederholungs-Upload oder Auswirkung auf
bestehende ULC-Module ⇒ kein Produktionsrelease.

## Produktionsbefund (read-only, 14.12.2026)
- Die produktive Neon-Datenbank hat **70** öffentliche Tabellen; das historische
  M5-Inventar führt 69. Die einzige zusätzliche Tabelle ist
  `ulc_linz_exercise_option` (Übungskatalog). Keine bestehende Tabelle ändern.
- Die drei neuen VideoLab-Tabellen sind auf Produktion noch nicht vorhanden.
  Nach v20 wären bei unverändertem Bestandsinventar **73** öffentliche Tabellen
  vorhanden. Der lokale Neuinstallations-Test erwartet **72**.
- Die Rolle `ulc_linz_application` besitzt bestehende Tabellenrechte, erbt aber
  keine neuen DML-Rechte aus den vorhandenen Default-Privileges.
  Migration v20 gewährt ihr deshalb ausdrücklich **nur** SELECT/INSERT/UPDATE/
  DELETE auf der Ergebnistabelle, SELECT/INSERT/DELETE auf der Freigabetabelle sowie SELECT/INSERT auf dem unveränderlichen Katalog.
  Es gibt keinen Grant an PUBLIC und keinen generellen Zugriff auf Löschmarker.
- Vor der Produktivmutation Rechte und tatsächlichen Tabellenbestand erneut
  ausschließlich lesend kontrollieren; nach Migration die exakt drei neuen
  Tabellen, DML-Rechte, Löschtrigger und Backup-Leserecht kontrollieren.
- Die bestehende Backup-Rolle `ulc_linz_backup` ist in den Default-Privileges
  der Datenbankinhaberrolle für neue Tabellen mit SELECT vorgesehen. Ob die
  tatsächliche Ausführung diese Rolle korrekt übernimmt, ist gesondert nachzuweisen.
- Das historische 69-Tabellen-Inventar bleibt als historisches Artefakt erhalten;
  für die neuen Messungen ist ein separat nachvollziehbarer Datenschutznachweis nötig.
- Die geschützten Laufzeitprüfungen für Übungskatalog, Trainingsblöcke und
  Trainingsdokumentation behalten ihren bisherigen 69/70-Tabellen-Vertrag.
  Zusätzlich akzeptieren sie **nur** ein exakt geprüftes v20-Schema mit
  72 Tabellen (frischer lokaler Aufbau) bzw. 73 (Produktionsbestand mit
  Übungsoptionen). Dabei werden alle drei VideoLab-Tabellen, Indexe, drei aktive
  Trigger und die minimalen App-DML-Rechte geprüft. Die T54-Stage-Grenze
  bleibt exakt 70; T54-Produktion darf 73 nur mit beiden geprüften
  Erweiterungen verwenden.

## Wichtige technische Grenzen
- Aktive Browser/PWA-Sitzung erforderlich: Android garantiert kein Synchronisieren bei vollständig geschlossener PWA.
- Eine Messung identifiziert sich über die stabile Lauf-ID. Revisionsprüfung verhindert das Überschreiben mit älteren Paketen.
- Bei neuem Verbindungsziel startet die Client-Synchronisierung neu. Testdaten werden nicht in die Produktion übernommen.
- Die VideoLab-Originalvideos verbleiben lokal. Auf anderen Geräten zeigt die ULC-Statistik die Messungen, jedoch nicht die Videodatei.
- Nur Berechtigte mit \`athletes:edit\` können eine Schreibfreigabe ausstellen; Leser mit \`athletes:view\` können die Statistik sehen.
- Produktionsdaten, Release-Verträge, Freigaben, Backups und Recovery bleiben unberührt, solange der SQL-Schritt nicht separat genehmigt wurde.

## VL-04 – zentrale Disziplinen und Intervallschemas (Anforderung 14.12.2026)
- Stammdaten in der ULC-App sind die alleinige Autorität für Athleten, Disziplinen und Intervallschemas. Zwei neue Registerkarten Disziplinen / Intervallschemas; Bearbeitung ausschließlich mit bestehendem Athleten-Stammdaten-Bearbeitungsrecht und aktiver Organisationszuordnung.
- Keine Übernahme oder automatische Initialisierung aus lokalen VideoLab-Testdaten, Standardlisten oder früheren Vorlagen. Leerer zentraler Katalog beim Start; Benutzer legt die Einträge selbst an.
- Disziplinen: stabiler Schlüssel, Bezeichnung, aktiv/inaktiv. Intervallschemas: stabiler Schlüssel, Bezeichnung, geordnete frei benennbare Messpunkte; Start und Ziel sind technisch definierte Markentypen; freie Schemas mit leeren Vorgabelisten bleiben möglich. Ein Schema kann für mehrere Disziplinen gelten.
- Vorschlag zur Umsetzung: ein zusätzlicher organisationsgebundener, versionierter Katalog (atomare Revisionen statt weiterer Tabellen pro Entität). Bearbeitung mit CAS gegen die geladene Revision; konkurrierende Änderung sichtbar ablehnen. Alte Revisionen bewahren die damaligen Messdefinitionen. Keine App-seitige Migration alter Daten.
- VideoLab v13 verwendet einen gemeinsamen lesenden Stammdaten-Endpunkt mit Athleten, Disziplinen und Schemas. Neue Messungen tragen stabile Disziplin-/Schema-ID und Katalogrevision; Ergebnisse speichern unveränderliche Bezeichnungs-/Messpunktsnapshots, auch bei Offline-Messung mit älterer gültiger Katalogrevision. Katalog lokal nur lesender Cache pro Organisation; niemals lokale Änderungen hochladen. Bei Organisationswechsel darf kein fremder Katalog oder fremde Warteschlange übernommen werden.
- Messpunkte dürfen weiterhin pro Lauf individuell benannt werden; das zentrale Schema liefert die Vorgabe. Statistik filtert nach stabiler Disziplin-ID; unterscheidet Schema-/Messpunktversionen und zeigt historische Bezeichnungen korrekt an.
- Abnahme: anlegen/ändern/deaktivieren, Mehrfachzuordnung, leere Listen, doppelte Namen, parallele Bearbeitung, Organisationsgrenzen, keine Altimporte, Offline-Cache und neue Messungen, Schemaänderung ohne rückwirkende Ergebnisänderung. Keine Produktion, bevor DB/ACL, Restore, Inventar, Gesamt-CI und neuer Client gemeinsam geprüft sind.
- Status: serverseitiger versionierter Katalog, Stammdaten-Registerkarten, gemeinsamer Leseendpunkt und Ergebnisvalidierung in Source umgesetzt. v13-Client, vollständige CI und Produktivfreigabe ausstehend.
