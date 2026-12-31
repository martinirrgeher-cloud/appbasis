# AP26.N3 – tatsächliche ULC-Migrationsquellen und isolierter Schema-Replay

**Source-only / shadow.** Keine neue produktive Admission, kein SQL-Operator,
kein Release, keine Änderung der bisherigen Gates. Der neue Vertrag liefert
ausschließlich Testevidenz; `allowsRelease:false`.

## Historischer Ausgangspunkt

Der Referenzstand e5589233377f8f626d38d3ed9b65bad7dc921422 enthält
53 registrierte SQL-Migrationen (acht Owner) und acht produktiv relevante
historische Overlay-Quellen: T29, T52, beide AP13-Migrationen, AP14,
AP15, V27, V28. Der neue geordnete Manifest-Prefix bindet alle 61
Dateien bytegenau mit SHA-256 und ist zusätzlich als Ganzes verankert.
Die V27-Tabellenidentität aus der bestehenden Registry wurde unabhängig um
das exakt eine in V28 deklarierte Objekt ergänzt (82 Tabellen); die
sortierte Identität am historischen Übergang wird geprüft, nicht nur die Zahl.

Die SQL-Reihenfolge ist ein **struktureller Neuaufbau**, keine Imitation
der historischen produktiven Ausführungszeitpunkte. T29 wird nur in der
exakten DDL-Teilprojektion (Tabelle, Index, zwei CHECK-Anpassungen) angewandt;
die produktive Datenbanknamensprüfung, Backfills und Rollenvergabe werden
nicht ausgeführt. AP14 ist eine Berechtigungsdatenmigration ohne DDL und
wird als gebundene Quelle, nicht als ausgeführter DDL-Schritt erfasst.
T52 verwendet den von AP13 angegebenen physischen Vorgänger, nicht dessen
alternative Proposal-Kopie. Die übrigen SQL-Quellen werden in einzelnen
Transaktionen auf einer neu angelegten lokalen CI-Datenbank ausgeführt.

## Erweiterung ohne versionsspezifische Prüfcode-Änderung

Neue registrierte Migrationen an das Replay-Manifest anhängen,
mit Owner, relativem Pfad, SHA-256 der exakten Bytes und mode=sql.
Der Owner-Vertrag muss dieselbe geordnete Liste enthalten. Der Loader
verweigert fehlende, fremde, doppelte, umsortierte oder geänderte historische
Quellen und neue nicht registrierte SQL-Sondermodi. Bei einem neuen Owner
wird seine geordnete Migrationsliste ebenfalls abgeglichen. Der historische
Baseline-Check bleibt auf dem Übergang nach den 61 Quellen; spätere
Migrationen können die aktuelle Objektzahl ändern, ohne dass dieser Test
angepasst werden muss.

## Prüfung und Grenzen

Die bestehende PostgreSQL-18-CI führt die isolierte Probe aus: Neuaufbau,
historische Tabellenidentität, vollständiges Archiv in eine zweite lokale DB
zurückspielen, DDL-/Owner-/ACL-Parität prüfen und zusätzliche Tabelle sowie
ACL-Abweichung als Drift erkennen. CI #7678 hat den historischen Neuaufbau
(82 exakte Namen) bestanden; die beiden einfachen Dump-Digests nach Restore
waren jedoch unterschiedlich. Der allgemeine bisherige Dump-Vertrag bleibt
unverändert. Für diesen komplexeren Replay wird das vollständige native
Schema-Archivverzeichnis deterministisch nach Objektbeschreibung geordnet;
alle Einträge bleiben erhalten, mehrdeutige Einträge führen zu STOP.
pg_restore rendert daraus SQL ohne Datenbankziel, niemals einen ausgeführten
Restore. Die generierte SQL wird weiterhin bytegenau verglichen (nur der
zufällige äußere Restriction-Key bleibt normalisiert). Raw- und geordnete
Dumps liefern begrenzte Abweichungsdiagnostik ausschließlich für die
isolierten Testschemas. Ob die ursprüngliche Abweichung ausschließlich auf
Objektreihenfolge beruht, muss der neue CI-Lauf noch nachweisen. Beide DBs werden anschließend
gelöscht. Das ist keine echte K2-Rückspielprobe, keine Produktionsevidenz,
kein Beleg vollständiger produktiver Migrationen, effektiver Rechte,
globaler Rollen, Tenant-/Erasure- oder DML-Parität. Die vorhandenen
separaten Tests und Zulassungsgates bleiben bestehen.

Nächster Baustein: unabhängige Soll-Identität für aktuellen Kandidaten,
Migrations- und Datenverantwortungsvertrag, danach read-only Shadow-Vergleich
mit aktueller Runtime/Backup/Restore. Vor jeder produktiven Aktivierung
unabhängiger Review und gesonderte Betreiberentscheidung.

