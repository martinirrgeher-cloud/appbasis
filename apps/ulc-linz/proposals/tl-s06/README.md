# TL-S06 · TimingLab ↔ ULC v1

[Auftrag](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7882108116) · [synthetischer Austausch](fixtures.json) · [Schema-Kompatibilität](compatibility.json)

## Betriebsgrenze

Der normale Worker beantwortet alle TimingLab-Routen mit 503. Nur ein isoliert erzeugter Worker mit explizit übergebenem Test-Backend kann sie bedienen. Kein Environment-Schalter, keine aktive Migration, keine Rollenänderung. Die externe Datei TimingLab_UI_V0.4.html war im Arbeitsbereich nicht vorhanden. Deren Anbindung im separaten Testworker und der Test mit der echten Oberfläche stehen aus. Die ULC-Seite enthält den Einstieg unter Nützliches, den Widerruf und die gemeinsame Statistik.

Die Betreiberentscheidung muss die exakten HTTPS-Origins, zulässige Rollen, gruppenbezogene Leserechte, Veröffentlichung, Rechtsgrundlage und Athletenfreigabe, Lösch- und Aufbewahrungsregeln einschließlich Offline-Speicher festlegen. Fehlt diese Policy, bleibt die Schnittstelle gesperrt. Weder VideoLab-Opt-in noch fremde Gruppenrollen erlauben TimingLab. Hardwareherkunft, Manipulationsschutz und Sicherheitsabnahme bleiben TL-S07 vorbehalten. Angaben des Clients beweisen keine physische Messung.

## Transport und Sitzung

Alle Pfade beginnen mit `/api/modules/timinglab`. JSON in UTF-8, POST mit `Content-Type: application/json`, höchstens 262144 Bytes. Keine Queryparameter. Keine Zugangsdaten in URL, Referrer, Storage, Telemetrie oder Logs. Antworten haben `Cache-Control: no-store`. Die Origins in den Beispielen sind ausschließlich synthetisch.

1. ULC öffnet beim Klick ein leeres Fenster und ruft POST `/link` mit `{}` und authentifizierter ULC-Sitzung auf. Die Antwort entspricht `link`. Der Token ist ein einmalig ausgegebener, zehn Minuten nutzbarer Zufallswert mit Präfix `tl1_` und 64 Hexzeichen. `expires` ist Unixzeit in Millisekunden. Erneutes Verbinden ersetzt die alte Freigabe.
2. ULC lädt die konfigurierte App-Origin ohne Parameter. Das Kindfenster schickt `handshake` als postMessage an die exakt konfigurierte ULC-Origin. ULC prüft Fenster, Origin und Audience und sendet einmal das Link-Objekt mit zusätzlichem Feld `type = timinglab-grant`. Die App prüft ihrerseits opener, Origin, Audience, eigene appOrigin und Ablauf. Keine Wildcards. Token nur im Arbeitsspeicher. Nach 30 Sekunden beendet ULC das Warten.
3. Die App verwendet ausschließlich die konfigurierte ULC-Origin mit `credentials: omit` und `Authorization: Bearer <token>`. OPTIONS ist nur für die jeweilige Methode mit Authorization und Content-Type erlaubt. Externe Requests mit Cookie und interne Requests mit Bearer werden abgewiesen. Die VideoLab-Origin ist ausgeschlossen.
4. GET `/masterdata` liefert `masterdata`. Stabile IDs, aktive Gruppen und Athleten, aktuelle Mehrfachzuordnungen und der aktive Katalog stammen aus dem öffentlichen Athleten-Snapshot und `listCatalog`. Leere disciplineIds gelten für alle aktiven Disziplinen. Vor Veröffentlichung aktuelle Zuordnung, Revision und canPublish prüfen. Der Server validiert unabhängig.
5. POST `/revoke` von der App oder POST `/unlink` aus ULC mit `{}` liefert `{"revoked":true}`. Sitzung beenden, sperren oder wechseln entzieht den Zugriff über die aktuelle Bindung. Bei Fehlern Token und sichtbare Daten verwerfen. Ein fehlgeschlagener Widerruf ist kein bestätigter Widerruf.

## Manueller Trainingsabschluss

POST `/publish` entspricht `publish`. Der Nutzer wählt 1–25 Versuche aus und bestätigt den Abschluss. Datum als lokaler Vereinstag YYYY-MM-DD, höchstens heute. IDs bestehen aus 1–120 ASCII-Buchstaben, Ziffern, Minus oder Unterstrich. Pro Versuch lokal eine zufällige, personenunabhängige ID vergeben und auch nach einem Timeout beibehalten. Organisation, Gruppe, Athlet und Disziplin sind Pflicht. Die Mitgliedschaft muss heute und am Messtag gelten. Aktuelle positive Katalogrevision, aktives Intervallschema und optional aktives Distanzschema müssen zur Disziplin passen. Beide Notizen sind Pflichtstrings mit jeweils höchstens 1000 UTF-16-Codeeinheiten, leer zulässig.

Messstrecke courseMm und tatsächliche kumulative distanceMm in ganzzahligen Millimetern, maximal 100000000. Die letzte tatsächliche Distanz darf kürzer als die Messstrecke sein. Zeit in ganzzahligen Millisekunden, elapsedMs höchstens 86400000. Ab Start (0,0) steigen Entfernung und Zeit strikt. sectionMs ist die Differenz zur vorherigen kumulativen Zeit. 1–99 Messpunkte einschließlich Ziel. Bei benannten Messpunkten ist die Zahl der Kataloglabels verbindlich, leere Labels erlauben freie Messpunkte.

HTTP 200 enthält je Eintrag in Eingabereihenfolge id (ungültige ID als null) und status.

| status | Bedeutung und Verhalten |
|---|---|
| created | Dauerhaft übernommen, lokal quittieren |
| duplicate | Inhalt identisch, bereits übernommen, lokal quittieren |
| conflict | ID durch anderen Inhalt belegt, kein Überschreiben |
| denied | Keine zulässige Zuordnung oder Löschsperre |
| catalog | Katalog neu laden und Zuordnung manuell prüfen |
| invalid | Format, Werte, Messmethode oder Zuordnung ungültig |

HTTP 400 steht für einen fehlerhaften Umschlag, 403 für gesperrten Zugriff und 503 für fehlendes Backend oder abgebrochene Verarbeitung. Ohne bestätigte Antwort keine lokale Quittierung. Nach Verbindungsabbruch ausschließlich manuell mit unveränderten IDs wiederholen. Bereits gespeicherte identische Versuche werden auch nach Katalogwechsel erst nach aktueller Rechte- und Zuordnungsprüfung quittiert. Neue Inhalte erfordern die aktuelle Revision.

`worker/timinglab-queue.ts` ist der Clientbaustein für die ausstehende HTML-Anbindung. Im isolierten Test sessionStorage verwenden. Die aktive Partition kommt vom Server und muss pro Sitzung und Mandant eindeutig sein. Nur lokal zugeordnete Lichtschrankenversuche vormerken. Simulation, Test, Gast und unzugeordnete Messungen bleiben außerhalb der Upload-Warteschlange. Pro Gruppe getrennt speichern. Beim Wechsel die alte Warteschlange schließen, bei Logout, Widerruf oder Löschung die betroffenen lokalen Partitionen entfernen. Keine Hintergrundsendung oder automatische Wiederholung. Eine neue Sitzung erhält keinen Zugriff auf die alte Warteschlange.

## Statistik und Persistenz

ULC ruft per POST `/statistics` mit `range` die Ergebnisse `statistics` ab. Beide Tage sind eingeschlossen. Über 2000 Zeilen muss der Zeitraum verkürzt werden. Die bestehende Statistikansicht zeigt die getrennten Methoden VideoLab und Lichtschranke. Die VideoLab-Routen, Daten, Auswahl und Löschregeln bleiben unverändert. POST `/delete` mit `delete` entfernt den Versuch nach Bestätigung und liefert `{"deleted":true}`. Die ID bleibt organisationsgebunden gegen Wiederanlage gesperrt. Das Ergebnis enthält weder Athlet noch Notizen im Sperrdatensatz.

Der isolierte Adapter bindet `Sources` und `timingTransaction` an dieselbe serialisierbare Transaktion. `resolve` muss die laufende Sitzung anhand des serverseitigen Sitzungsdigests, aktive Identität, Organisation, Tagesdatum, explizite TimingLab-Gruppen und zulässige Athleten bei jedem Aufruf frisch auflösen. Keine Klartext-Sitzungen in TimingLab speichern. Die gemeinsame Statistik verlangt zusätzlich den bestehenden Dienst videoLabStatisticsAccess, Lesen für Anzeige und zusätzlich Bearbeiten für Veröffentlichung und Löschen. Keine direkten Zugriffe auf fremde Modultabellen.

`timinglab-v1.sql` ist ein additiver Entwurf, ausschließlich in eingebettetem PostgreSQL getestet. Vor jeder Live-Nutzung sind Eigentümermigration und Rechte, Löschintegration über eraseTimingAthlete, Ablaufbereinigung, Backup/Restore, Kompatibilität und geschützte CRITICAL-Zulassung separat zu prüfen und freizugeben. Kein Live- oder Stage-Lauf in TL-S06.
