# ULC T32 – Staging-Provider-Preflight (READ ONLY)

**Stand 06.12.2026:** Nur Vorbereitung. Kein Stage-/Produktiv-Deploy, kein SQL-Write, kein Cloudflare-Write und keine Änderung an Rollen, Secrets oder Benutzern.

## Zweck und Anbindung

Auf dem gemergten T31-Bridge-Stand 2df0884dd47b1cd5904e4646b3cde6fdfe774681 prüft der neue, eigenständige GitHub-Workflow .github/workflows/ulc-linz-t32-stage-readonly-preflight.yml den aktuellen Stage-Providerzustand, bevor ein späterer Betreiber über ein Deployment entscheidet.

**Modi:** Pull Request = providerfreier Vertragstest. Manuell auf aktuellem main = ausschließlich lesender Cloudflare-/Neon-Preflight. Es gibt keinen Deploy-, Migrate-, Resume- oder Rollback-Modus und keine Migration-/Produktivdatenbank-Secrets.

## Technische Prüfungen bei einem späteren manuellen READ-ONLY-Start

- GitHub-Main-Commit muss mit Operator-Eingabe übereinstimmen, first-attempt, nur refs/heads/main, Bestätigung CHECK-ULC-T32-STAGE-READONLY.
- Bestehendes Environment generated-preview-ulc-linz, Stage-Worker appbasis-ulc-linz und Stage-URL https://appbasis-ulc-linz.martin-irrgeher.workers.dev.
- Ausschließlich bestehende Cloudflare-GET- und App-/Security-Log-Datenbankverbindungen, keine Migration-Credentials. Ziel-DB/Normalbenutzer werden vor jeder Abfrage mit den vorhandenen Stage-only-Prüfern validiert.
- Cloudflare GET auf beide Worker und deren Deployments: getrennte Staging-/Produktionsnamen, genau eine Version zu 100 %, keine eigenständige Domainbindung, kein Preview-Subdomainmodus, lokale Versions-ID-Prüfung. Bestehende isolierte Staging-Hyperdrives werden nur über den ausdrücklich lesenden resolve-GET ermittelt.
- Neon-Readiness ausschließlich in PostgreSQL REPEATABLE READ, READ ONLY: exakte Stage-Datenbank appbasis_ulc_linz_preview, Rolle appbasis_ulc_linz_preview_application, 69 öffentliche Tabellen, noch keine T29-Optionstabelle, drei Schutztrigger und vorhandene UPDATE-Berechtigungen auf beiden alten Katalog- und Parametertabellen. Keine Abfrage personenbezogener Daten.
- Anonymes GET auf Stage-HTML und /app.js verifiziert den bestehenden TESTVERSION-Indikator. Es erfolgt kein Login und kein schreibender API-Aufruf.
- Die T31-Bridge-Quell- und Rollback-Verträge werden auf dem exakten aktuellen main erneut ohne Providerzugriff geprüft.

Der Preflight nutzt Cloudflare-Berechtigungen aus dem vorhandenen Stage-Environment, führt aber ausschließlich GET aus. Der Preflight selbst kann keine Version veröffentlichen.

## Harte verbleibende STOPs

Die read-only Neon-Prüfung vom 06.12.2026 ergab für Projekt cool-unit-46141580, Branch br-delicate-surf-b1eu6ikn:

- Neon API: 0 Snapshots, automatischer Snapshot-Zeitplan leer.
- history_retention_seconds = 21600 (6 Stunden). Ein separates verschlüsseltes R2-Backup wurde hier nicht nachgewiesen; keine negative Aussage über dortige tatsächliche Datenhaltung.
- Vor jeder tatsächlichen Stage-Datenbankmigration: überprüfter, ausreichend langlebiger Sicherungsstand und isolierter Restore mit nachgewiesenem RPO/RTO. Ohne beides bleibt der Schema-GO geblockt. Die reine Cloudflare-Bridge-Veröffentlichung erfordert ihrerseits Versions-/Traffic-/Rollback-Preflight und ein separates Betreiber-GO.
- Dieser erste Preflight verlangt das historische Stage-Schema mit 69 Tabellen; nach Stage-SQL-Umstellung auf 70 muss ein anderer, explizit geprüfter Post-Migration-Check verwendet werden.
- Nach Aktivierung der T31-Brücke werden mutierende Katalog-HTTP-Methoden schon auf 69 Tabellen mit HTTP 503 gesperrt. T29-Katalogschreibrechte werden erst nach dem finalen neuen Worker-Releaseschritt wieder möglich.
- Rückfall von Full-T29 auf den alten Bridge-Worker nach individuellen dynamischen Kategorie-/Parameter-Schreibzugriffen ist nicht automatisch zulässig. Read-only T31-Kompatibilitätsprüfung und zusätzlich nachgewiesene Schreibruhe sind Pflicht; andernfalls nur separat freigegebener Forward-Fix oder isolierter Restore.

**Nächste Schritte:** T32 PR-CI und unabhängiger Review. Danach kontrolliert read-only auf main ausführen und Ergebnisse in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) dokumentieren; danach gesondertes Staging-Bridge-Releasepaket mit explizitem Operator-GO, unabhängigem Backup-/Restore-Nachweis, Version/Traffic-Preflight und geprüftem Abbruch-/Rückfallpfad.

**Keine Freigabe zur Produktion wird aus T32 abgeleitet.**
