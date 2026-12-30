# AP26.N1 – Einstieg in den Neuaufbau des Freigabesystems

Stand: 30.12.2026. Geprüfte Ausgangsbasis: `ed9db6e808c73bbb153ef0081e2ed8bf0757a25d` (Main). Dieser Source-Kandidat ändert keine Freigabepolicy und autorisiert keinen Release.

## Ziel und Grenzen

Ein regulärer Release erhält einen unveränderlichen Kandidaten, automatisierte risikogerechte Prüfungen und einen persönlichen Produktionsentscheid. Ein Fehler im Betrieb soll nur die betroffenen Nachweise und Phasen invalidieren. Neue Module und übliche additive Datenbankmigrationen dürfen keine Anpassung des generischen Release-, Backup- oder Restore-Codes erfordern.

Die bisherigen Gates gelten bis zur ausdrücklich freigegebenen Umstellung unverändert. Kein zweiter produktiv mutierender Freigabeweg, kein Provider-/DB-Schreibzugriff, kein neuer Workflow, keine Testlöschung. Der erste kleine Schritt erweitert das bestehende Callgraph-Audit, das über `audit:legacy` bereits im Repository vorhanden ist. Es entsteht kein zusätzliches Gate.

## Befunde aus dem aktuellen Source

| Quelle | Befund | Ziel |
| --- | --- | --- |
| `.github/workflows/ci.yml` | 104 benannte Schritte in drei Jobs, darin Setup, Alternativen, aktuelle und historische Prüfungen. Nicht alle Schritte laufen bei jedem Ereignis. | Gemeinsame schnelle Basis, gezielte Laufzeittests und separate historische Nachweise. |
| Root `package.json` | `verify:repo` bindet Toolchain, Module, Apps, Migration, Adoption, zahlreiche Preview-Verträge, DB-Check und Legacy-Audit zusammen. | ULC-Pflichtpfad und unabhängige Factory-/App-Pfade trennen, gemeinsame Abhängigkeiten weiterhin prüfen. |
| `apps/ulc-linz/package.json` und `vitest.config.ts` | Allgemeine Vitest-Suche und explizite PostgreSQL-Dateiliste. | Reproduzierbare getrennte Runner, keine unbemerkten Skips. Schnelle Tests bevorzugt generell ausführen, sofern Auswahl mehr Aufwand verursacht. |
| `tooling/verify-migration-contract.mjs` | Bereits vorhandener Vertragsprüfer für die Reference-App, u.a. Owner, Root, deklarierte Migrationen und SQL-Inventar. | Wiederverwendbarkeit und bestehende Migrationstools zuerst prüfen; ULC nicht zusätzlich an Reference-Verträge koppeln. |
| Root `db:generate` / `db:check` | Bestehende Identity-Package-Befehle. | Bestehende Migrationstoolchain und Schemaquellen erfassen, keine voreilige zusätzliche Abhängigkeit. |
| `apps/ulc-linz/proposals/athlete-module-access-v28/compatibility-candidate.json` | Bereits deklarierte Migration, ACL- und Tenant-Vorschläge, aber historische Quelle mit 81/82 Tabellen und Candidate-Status. | Historische Migration unverändert erhalten; aktueller Soll-Katalog separat reproduzierbar aus geprüfter Basis + Migrationen. |
| K2-Backup/-Restore und V28-Controller | Versionsspezifische Prüfpfade. | Generische Validierung mit freigegebenem Schema-/Datenvertrag und Backup-Manifest. |
| `tooling/ulc-linz-callgraph-audit.mjs` | Bestehendes statisches, bewusst unvollständiges Reachability-Audit. | Eine erweiterte Inventarausgabe als Grundlage der einmaligen Konsolidierung; kein neuer Testmanager. |

Der frühere lokale CI-Nachweis (Main-CI #7669, Run 52827504070) ergab im ULC-Vitest-Lauf 1.849 Fälle einschließlich 100 Skips in rund 42 Sekunden. Die Testzahl und Namen sind keine Belege für überflüssige Prüfungen. Aktueller Vollbestand und tatsächliche Auswahl müssen auf dem vollständigen Repository erneut erfasst werden.

## Verwendung des Inventars

```sh
node tooling/ulc-linz-callgraph-audit.mjs --inventory > ap26-inventory.json
```

Der vorhandene Summary-Modus gibt zusätzlich aggregierte Inventarzahlen aus. Die vollständige optionale Ausgabe identifiziert Test-/Spec-Dateien, statische Pfadnennungen in Workflows und Package-Scripts, SQL-Migrationskandidaten, ungeklärte Nennungen und fehlende Quellen. Revision und Zustand des getrackten Worktrees werden mitgeliefert. Für reproduzierbare Entscheidungen sauberer Checkout des geprüften Commits. Eine Pfadnennung ist kein Ausführungsbeweis; fehlende Nennung kann automatisches Discovery oder einen indirekten Aufruf bedeuten. Dateinamen erkennen nur Kandidaten. Alle einzelnen Dispositionen beginnen mit UNREVIEWED. Die Ausgabe enthält keine produktiven Daten, Secrets oder Freigabeberechtigung.

## Dispositionsgruppen für die folgende Untersuchung

| Kandidat im CI-Workflow | Vorläufige Behandlung | Unverändert nachzuweisendes Ziel |
| --- | --- | --- |
| AP24 historische Bundle-Reproduktion, Übergangs-HTTP-Matrix und Source-Replay | Archivieren/mit generischem Kandidaten- und Release-Test ersetzen nach belegtem Cutover | Artefaktidentität, Kompatibilität, Tenant und ACL, Review-Herkunft |
| AP10 historische V24-Inkompatibilität und einmalige Approval-Probe | Historische Migrationen erhalten; historische Einzelereignisse aus Standard-CI herauslösen nach Äquivalenz | sichere Migration, eingeschränkter Executor, Rollback/Kompatibilität |
| B19, T23, T27, Class-A-Pläne | Alte Zustands-/Formatbelege archivieren, aktuelle Schutzregeln weiter prüfen | Providerziel, keine unerlaubten Deployments, Rollback, signierte Evidenz |
| U12 Preview v12 bis G-04 v17 | Separaten Preview-/Migrationsscope prüfen | aktuelle Datenintegrität, Preview-Isolation |
| P02-J 66/69 und ULC-E2B v16/v18 | historische Übergangstests prüfen, aktuelle Invarianten übernehmen | Datenschutz, Moduleignerschaft, sichere Updates |
| P2-E/P2-F, P03-D/P03-E, P3-D und P24 | Beibehalten bzw. in dauerhafte fachliche Sicherheitsprüfungen konsolidieren | Ownership, ACL, Erasure, Stale writes, Mandantenschutz |
| K2/M5/M4 und private Medien | Generischer Recovery-Vertrag; Offline-/reale Restore-Regressionsprüfungen | verschlüsselte vollständige Daten, Isolation, Rechte, keine Restore-Promotion |
| Tasks, Unterrichtsverwaltung, M3-Preview, Factory | in eigenen Testbereich verschieben, gemeinsame Dependencies weiterhin prüfen | Tests der tatsächlichen Verbraucher |
| Browser-Suite | behalten und sinnvoll auslösen | Mobile/PWA/Offline, Anwesenheit, Planung und Stammdaten |

Keine dieser Zeilen ist eine Löschfreigabe. Vor einer Entfernung müssen konkrete aktive Assertions und aufrufende Pfade einem erhaltenen oder gleichwertigen Test zugeordnet sein. Tests auf aktuelle Sicherheitsinvarianten bleiben auch bei historischer Benennung erhalten.

## Architekturentscheidungen für die Umsetzung

- Bestehendes GitHub-/Cloudflare-/Neon-Setup und pnpm/Node/Vitest nutzen. Keine neue Plattform oder dauerhafte eigene Testverwaltung. Vor Migrationstool-Auswahl bestehende SQL-/Drizzle-/Manifest-Mechanismen vergleichen.
- Build once; unveränderlichen Kandidaten, geprüften Tree, aktuelle Produktionsbasis und tatsächlich aktives Artefakt binden. Anwendung, Schema und Release-Code als getrennte Identitäten behandeln, im selben Repository soweit möglich. Änderungen an Main dürfen einen unveränderten Kandidaten nicht pauschal invalidieren; neue Live-Basis und neue Sicherheits-/Konfigurationsbedingungen müssen geprüft werden.
- Schnelle allgemeine Tests weiterlaufen lassen, wenn ihre Auswahl mehr Komplexität verursacht als der Lauf. Kritische Änderung verlangt unabhängigen Review erst nach technischer Vorprüfung. Klassifikation konservativ, bei unklarer Wirkung breiter testen.
- Generische additive, gestufte oder destruktive Migration mit geprüfter Soll-Referenz, unveränderlichen Migrationen, minimalen Rollen, atomarer Ledger-Aktualisierung wo möglich, Tenant-/Datenschutzinvarianten, Kompatibilität und begrenzter Sperrwirkung. Keine automatische Ableitung des Solls vom beobachteten Live-Schema. V28-Bootstrap einmalig prüfen; keine Wiederholung alter SQL-Operationen in Produktion. Keine Tabellenzahl als hartcodierte generische Freigabe.
- Betriebssicherungen vom Code-only Release entkoppeln. Aktuelle Recovery-Evidenz muss verwendbar sein. Bei DB-Mutationen automatisierter frischer Checkpoint und isolierter Rehearsal, bei destruktivem Vorhaben expliziter separater Betreiberentscheid. RPO/RTO und Aktualitätsfenster vor Aktivierung anhand Betrieb und tatsächlicher Anforderungen festlegen.
- Produktiver Probelauf mit exakt denselben read-only Vorbedingungen vor dem persönlichen GO, kurzer Recheck veränderlicher Bedingungen vor Mutationen. Bei Fehlern phasenbezogene Wiederaufnahme aus beobachtetem Zustand, keine blinden Wiederholungen von DB-/Traffic-Writes.
- Alte Browser/PWA/API-Versionen, Offline-Warteschlange und laufende Sessions bei neuen schreibenden Funktionen berücksichtigen. Feature Flags gezielt verwenden, serverseitig kontrollieren und nach Einführung entfernen. Hotfix aus verifiziertem Live-Stand ohne unfertige Änderungen, gleicher Controller und risikogerechte Gates.
- Normale Bedienung über GitHub-Summary und geschützte Freigabe, abhängig von den tatsächlich verfügbaren GitHub-Funktionen. Keine Freigabe per frei formulierter Kommentarzeile und keine neue UI als Pflichtprojekt. Keine Änderung der geltenden Authentifizierungsregeln in N1.

## Reihenfolge und Abnahme

1. **N1** – aktueller Vollbestand, Dispositionen sowie vorhandene Migrations- und Freigabefähigkeiten. Dieses erste Source-Paket liefert Inventarfunktion und konkrete Ausgangsanalyse; die Vollauswertung aller aktiven Assertions und die GitHub-Approval-Fähigkeiten bleiben offen.
2. **N2** – Tests konsolidieren, ein nachvollziehbarer Pflichtstatus; Schattenvergleich einmalig mit Altverfahren. Alte Gates bis zum Äquivalenznachweis behalten.
3. **N3** – Schema-/Migrations- und Backup-/Restore-Vertrag vereinheitlichen, vollständige isolated PG-Probe mit zwei aufeinanderfolgenden anonymen additiven Erweiterungen, zusätzlicher Spalte und negativer Drift/ACL/Teilinstallation. Derselbe generische Mechanismus muss ohne Anpassung funktionieren.
4. **N4** – geschützter generischer Release-Plan, unveränderliche Kandidaten, Produktionsprobelauf und Wiederaufnahme; keine unautorisierte Mutation.
5. **N5** – Hotfix und optional Feature Flags im selben Mechanismus. Keine permanenten Zusatzgates.
6. **N6** – kontrollierter einmaliger Cutover mit realer Freigabe und Pilot. Alte mutierende Einstiege deaktivieren, überholte Prüfungen nur nach konkreter Äquivalenz entfernen; historische Belege archivieren.

Messen: tatsächliche Laufzeit pro Klasse, manuelle Schritte, Wiederanlauf nach Fehlern und Erweiterbarkeit. Sollwerte sind keine bereits nachgewiesenen Zeiten. Ziel ist eine persönliche Produktionsfreigabe im normalen Ablauf und keine manuellen SHA-/CMD-/Review-Format-Eingaben. Bis zur unabhängigen Policy-Abnahme, den geltenden CI- und Merge-Gates und ausdrücklicher Aktivierung bleibt der bisherige geschützte Prozess maßgeblich.
