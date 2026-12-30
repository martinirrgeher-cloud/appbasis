# AP26.N2 – Automatische PostgreSQL-Testauswahl

Ausgangsbasis: `1a0f0c1df629530bade53b91b67eaa1c2c687bfc`. Main CI 52842894547 (Quality gate 163580856807; Identity PostgreSQL E2E 163580856767).

## Problem und Änderung

Die manuelle Dateiliste in `apps/ulc-linz/package.json` enthält 41 Tests. Das Quality-Gate hat 46 Dateien mit dem Suffix `.postgres.e2e.test.ts` im allgemeinen Vitest-Lauf entdeckt. Der PostgreSQL-Job hat die 41 regulären Dateien erfolgreich ausgeführt (201 bestandene, zwei übersprungene Tests). Zusätzliche historische bzw. anders konfigurierte Prüfungen laufen weiterhin in ihren bestehenden Schritten.

Der reguläre PostgreSQL-Befehl verwendet eine eigene Vitest-Konfiguration, die alle herkömmlich benannten Tests automatisch findet. Die fünf bekannten Spezialdateien bleiben exakt ausgeschlossen:

| Datei | Bestehender Prüfpfad |
| --- | --- |
| athlete-v28-functional.postgres.e2e.test.ts | K2 V28 isolierte Funktionsprobe mit eigener ULC_V28_FUNCTIONAL_DATABASE_URL |
| athlete-v28-operational.postgres.e2e.test.ts | K2 V28 isolierte Restore-HTTP-Probe mit eigener ULC_V28_OPERATION_DATABASE_URL |
| registration-calendar.postgres.e2e.test.ts | G-04 separater serieller CI-Schritt |
| restored-production.postgres.e2e.test.ts | geschützter Restore-Nachweis mit zusätzlichen DB-/Evidence-Bindungen |
| restored-production-export.postgres.e2e.test.ts | geschützter Restore-Export-Nachweis mit Evidence-Bindung |

Die Dateiauswahl vor dem Wechsel wurde tatsächlich aus den beiden bestehenden CI-Logs rekonstruiert: 46 entdeckte Dateien minus exakt fünf Spezialdateien entspricht der bisherigen expliziten Liste mit 41 regulären Dateien. Neue reguläre Tests unter `test/` benötigen künftig keine manuelle Änderung des Paket-Scripts; auch die PostgreSQL-TypeScript-Konfiguration erfasst Unterverzeichnisse. Neu eingeführte Spezialtests mit anderen Rollen, DB-Zielen oder anderen Voraussetzungen müssen einen explizit geprüften Spezialpfad erhalten; sie gehören nicht ungeprüft in die generische Suite.

Die reguläre Konfiguration scheitert bei fehlender DATABASE_URL oder null gefundenen Tests. Damit wird ein vollständig übersprungener Lauf allein wegen fehlender DB-Verbindung nicht als Erfolg gemeldet. Die bestehende Verifikation der isolierten DB-Bindung und alle Test-Guards bleiben maßgeblich; die Konfiguration autorisiert keine auswärtigen oder produktiven DB-Zugriffe.

## Erhaltene Prüfungen

- Der allgemeine Vitest-Befehl bleibt unverändert. AP14 und AP15 enthalten auch in PostgreSQL-Dateien eigenständige Offline-Assertions, die sonst unbeabsichtigt ausgegliedert würden. Ein pauschaler Ausschluss ist daher verfrüht.
- Bestehende CI-Spezialschritte, Migrations-/Restore-Tests, historische und aktuelle Assertions sowie maxWorkers=2 bleiben erhalten.
- Keine Workflow-, Provider-, Schema-, Anwendungs-, Freigabe- oder Rechteänderung. Keine Testlöschung.
- Der neue CI-Lauf muss dieselben 41 regulären Testdateien erfolgreich ausführen und die bestehenden Spezialpfade wie zuvor ausführen. Vergleich anhand des tatsächlichen Logs; eine erfolgreiche CI allein belegt die Gleichheit nicht. Das weitere Konsolidieren der gemischten Offline-/PostgreSQL-Prüfungen ist ein nachgelagerter Schritt.

## Nachweisgrenze

Der abgeglichene Ausgangsbestand stammt aus dem erfolgreichen Main-CI-Log, nicht aus einem neuen vollständigen lokalen Vitest-Lauf. Die neue Konfiguration und tatsächliche Testauswahl werden im PR-CI geprüft. Kein produktives Deployment erforderlich.

## Korrektur des historischen P03-E Testvertrags

Im ersten PR-CI 52844328835 war die PostgreSQL-Ausführung bereits erfolgreich: 41 reguläre Dateien, 201 bestandene und zwei übersprungene Tests, erfolgreiche V28-Rehearsal und acht Kalender-Tests. Der Quality-Gate stoppte an einem historischen Textvergleich, der den wortwörtlichen P03-E-Dateinamen in `package.json` verlangte. Der reguläre Runner und dieser Test nutzen nun dieselbe kleine reine Auswahlfunktion. Die P03-E Assertion prüft die tatsächliche Dateiauswahl und weiterhin die Anbindung des Paket-Scripts; sämtliche anderen Sicherheits- und Erasure-Assertions bleiben erhalten. Eine Fixture prüft neue verschachtelte Tests, ausgeschlossene Spezialdateien, leere Auswahl und unsichere Dateinamen. Die nachfolgenden explizit aufgerufenen Tooling-Tests wurden auf weitere solche direkten Script-Pins geprüft; keine weiteren Treffer. Der neue CI-Lauf muss die tatsächliche Ausführungsäquivalenz erneut bestätigen.
