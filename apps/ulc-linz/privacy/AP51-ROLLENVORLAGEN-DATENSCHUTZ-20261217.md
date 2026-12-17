# AP5.1 – Fachliche Datenschutzentscheidung für Rollenvorlagen

**17.12.2026 – ausdrückliche Betreiber-Fachfreigabe `AP5.1 DATENSCHUTZ GO`.** Gilt ausschließlich für die organisationsbezogenen Rollenvorlagen und ihren Bearbeiter-/Revisionsbezug. Die frühere T10-Entscheidung wird nicht rückwirkend erweitert. Kein eigenständiger Nachweis der Vertretungsbefugnis oder unterschriebenes Rechtsgutachten; die zuständige Vereinsstelle dokumentiert ihre Entscheidung, Erforderlichkeit, Berechtigung und einzelne Anfragen in der **privaten** Vereinsakte. Keine personenbezogenen Daten oder privaten Akteninhalte im Repository.

| Daten | Beschlossene Regel |
| --- | --- |
| Aktuelle organisationsbezogene Vorlagen | Nur solange für Berechtigungsverwaltung benötigt; keine automatische Löschung der aktuellen Revision. |
| Abgelöste Versionen | Höchstens 12 Monate nach Ablösung, soweit der Nachweiszweck fortbesteht; früher bei berechtigter Löschung/Zweckende. |
| Identifizierbare Bearbeiter | Höchstens 12 Monate nach Ereignis, soweit erforderlich; ggf. früher entfernen, auch in der weiterhin benötigten aktuellen Vorlage. |
| Vorlagenname und Beschreibung | Nur sachliche Funktionsbezeichnungen, keine Namen, persönlichen Notizen, besonderen Datenkategorien. Bei Feststellung unverzüglich im Einzelfall prüfen und entfernen; T07-Wiedervorlage spätestens 90 Tage, nicht als Schonfrist für erforderliche Löschung. |
| EU-R2-Datenbanksicherungen | Unverändert 30 Tage; getrennt verwalten. Keine Promotion älterer Sicherungen ohne Abgleich mit autoritativer aktueller Quelle und privater Löschakte. |

## Manueller Betrieb

- Nur berechtigte Vereinsadministration. Zwecke, Rechtsgrundlage, Betroffenenanfrage, erforderliche Aufbewahrungspflichten, Identität/Organisation und vollständige betroffene Revisionsliste vertraulich prüfen (T07). Vorlagen sind keine Personenrollen; keine Änderung von technischen Rollen, Grants, Revokes oder bestehenden Benutzern.
- Neue Wartung `tooling/ulc-linz-role-profile-retention.mjs`: nutzt ausschließlich bestehende geschützte Owner-Verbindung, exakte V24-Struktur und ACL, keine neuen Rechte. Die App-Rolle bleibt SELECT/INSERT. Kein Scheduler und kein GitHub-Action-Eingabepfad für private Daten.
- Konservative Fristumsetzung: für abgelöste Revisionen beginnt die technische 12-Monats-Obergrenze bereits beim ursprünglichen Erstellungsereignis, damit zwischenzeitlich entfernte Revisionen die Frist nicht verlängern. Keine Löschung ohne bewusste Einzelfall-/Fristenfreigabe; bei notwendigem Beleg oder ungeklärter Ausnahme STOP und private Entscheidung.
- Plan je Organisation mit exakter aktueller Revision, nicht-personenbezogener privater Vorgangskennung, Schaltern für fällige Historie/Bearbeiter, expliziten früheren Revisionsnummern, autoritativ festgestellten Actor-IDs, und ggf. exakt bestimmten Vorlagen-ID/Name/Beschreibung-Ersatzwerten. Kein Namensheuristik-Purge. Frühere betroffene Freitext-Revisionskopien separat vollständig prüfen. Aktueller Freitext wird nur durch eine neue monotone, fachlich unveränderte Revision ersetzt; die alte betroffene Revision wird entfernt. Actor-Maskierung nutzt festen nicht-identifizierenden Systemwert, nicht den ursprünglichen Namen.
- Private Ausführung ausschließlich auf einem berechtigten POSIX-Operatorrechner mit den bereits gesicherten drei Produktionsverbindungen (`ULC_LINZ_PRODUCTION_DATABASE_URL`, `ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL`, `ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL`), niemals im Chat oder GitHub eingeben. Geprüfter unveränderter Main-Stand und private Akte vor Ausführung kontrollieren. Plan in regulärer Datei außerhalb des Repositories, Eigentümer des Operators, Modus 0600. Keine Ausgabe des Plans, keine private Daten in Logs.

Vorschau (READ ONLY): `node tooling/ulc-linz-role-profile-retention.mjs preview /private/plan.json`.

Dateihülle: `{"plan":{"organizationId":"ulc-linz","expectedRevision":1,"privateDecisionRef":"private-case-example","expireHistory":true,"expireActors":true,"deleteRevisions":[],"eraseActorIds":[],"redactions":[]}}`. Nur synthetisches Formbeispiel, keine Ausführungsfreigabe. Ergebnis enthält ausschließlich Zähler, Revision, Digest, keine Actor-IDs/Freitexte. Ergebnis in private Akte übernehmen; bei unerwarteten Kandidaten STOP. Für eine separate genehmigte Bereinigung dieselbe Hülle um `approvedDigest` (exakter Vorschauwert) und `confirmation` (`AP5.1 RETENTION APPLY GO`) ergänzen und erst nach dieser **gesonderten konkreten** Freigabe `apply` ausführen. Jede Änderung des Vorschauzustandes verlangt eine erneute Vorschau/Freigabe. Die Transaktion blockiert konkurrierende Tabellen-Schreibvorgänge nur kurz und prüft Zähler, fortbestehende Revisionen und Nutzdatenintegrität; bei Fehler Rollback.

## Abgrenzung und Nachweise

- V23-K2-Backup 49979526525; Offline-Restores 49987896621 und 50106115183 PASS. Belegen strukturelle Wiederherstellbarkeit, keine ursprüngliche ACL-/Zeilenparität, V24-Sicherung oder Promotionfreigabe.
- Normaler Datenexport schließt den Rollenvorlagenkatalog weiterhin aus. Betroffenenauskunft erfolgt, soweit erforderlich, privat und autoritativ zugeordnet; nicht aus dem normalen Export ableiten. Kein automatischer Freitextdetektor oder Gesamt-Löschvollzug über andere Owner behauptet.
- Nach einer berechtigten Löschung: aktuelle und historische Kopien je Organisation, verbliebene Bezüge, Backup-Horizont, private Akte, nächste Prüfung und Wiederherstellungsschutz dokumentieren. Älteres Backup niemals ohne Abgleich mit aktueller Quelle und privater Löschakte produktiv schalten. Kein automatisierter Restore-Abgleich für diesen neuen Owner-Pfad behauptet.
- Diese Entscheidung und Source-Implementierung genehmigen keine konkrete Datenlöschung, automatische Retention, DDL, Produktionsmigration, Provideränderung oder Produktivsetzung. Technischer Test, unabhängiger Review, konkrete Ausführung und Nachkontrolle bleiben getrennt. Bestehende T07-STOP-Regeln bleiben verbindlich.
