# ULC Linz – T21 Benutzerverwaltung (Testversion)

Stand: 06.12.2026 · Betreiberstatus und laufende Nachweise: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## Bestandsanalyse

Folgende Funktionen sind im aktuellen geschützten ULC-Quellstand **bereits umgesetzt** und dürfen nicht erneut aufgebaut oder versehentlich überschrieben werden:

- Benutzerliste mit Suchfeld und Filtern **Alle / Aktiv / Inaktiv bzw. gesperrt**
- Bestehende Aktionen **Sperren / Entsperren / Reaktivieren** (mit Bestätigung und serverseitiger Berechtigungsprüfung); damit sind **echte Änderungen am Loginstatus** verbunden
- Rollenvorlagen für die jeweils zulässige Quellrolle sowie individuelle, pro Modul beschränkte Rechteverwaltung; technische Administratorrechte bleiben geschützt
- Eigene Rollen für Trainer, Athleten, Funktionäre und Administratoren; Passwortreset und Sitzungsbeendigung über geschützt validierte API
- Bestehender Anmeldung-/Logout- und T20-Plan→Doku-Flow

Es besteht **kein** Bedarf an einer weiteren Backend-Status-API, Datenbankmigration oder parallelem Rollensystem.

## T21 – neue UI-Funktionen ausschließlich auf isolierter Testversion

1. **Technisches Konto nur ausblenden:** In der Benutzerliste ist das Kästchen „Technische Konten anzeigen“ standardmäßig aus. Ausgeblendet wird **ausschließlich** ein Benutzer, dessen Quellrolle `admin` lautet und dessen Anzeigename nach Trimmen genau „ULC Linz Production Technical Admin“ entspricht. Für alle anderen, insbesondere `ulc.admin`, gelten die normalen Filter. Aktiviert man das Kästchen, wird dieser Eintrag wieder sichtbar. **Keine** Änderung am Benutzerkonto, Kennwort, Login, Session, Rollen, Rechten oder Datenbank; rein lokaler Darstellungsfilter.
2. **Rechteänderungen klar sichtbar:** Im Dialog „Modulrechte“ wird die Anzahl geänderter Module vor dem Speichern eingeblendet. „Speichern“ ist bei null Änderungen gesperrt und bei tatsächlich geänderten, editierbaren Modulen aktiv. Bei einer serverseitig unveränderbaren Berechtigung bleibt das Modul deaktiviert; die vorhandene CAS-/Rollenprüfung und API bleiben unverändert.
3. **T20 bleibt enthalten:** Die bereits bestandene planlose Dokumentation, Gruppenfilter und die abgesicherte Plan→Doku-Übergabe sind in der Testversion weiter vorhanden.

## Technische Sicherheitsgrenzen

- Der in T11 und T19 historisch fest gepinnte Quellstand `apps/ulc-linz/worker/user-admin-ui.ts` wird **nicht** auf `main` verändert. Der T21-UI-Patch wird ausschließlich bei Rekonstruktion des **isolierten Stage-Worker-Builds** eingefügt.
- Ein altes und ein neues Git-Blob-SHA sind für genau diese Datei fest hinterlegt. Exakt **13** überprüfte Textanker müssen einmalig vorkommen, danach muss der komplette neue Git-Blob-SHA exakt stimmen. Bei Abweichung **fail closed**. Die vier bestehenden Stage-Identity/DB-Guards sowie der T20-Doku-Patch bleiben unverändert.
- CI: vollständiger PR-Qualitäts-/PostgreSQL-Test, geschützter Stage-Offline-Build, Codex-Review des exakten PR-Heads; im Stage-Workflow nochmals Typecheck, ULC-UI-Vitest, DB-Rollen-Preflight und Live-HTML/JS-Smoketest.
- Geschützter Stage-Deploy läuft über den bestehenden manuellen Workflow `.github/workflows/ulc-linz-t19-protected-stage-release.yml`, **ein** Lauf mit `mode=deploy`, `confirmation=DEPLOY-ULC-T21-STAGE` und der **nach PR-Merge aktuellen** `main`-SHA. Preflight und Produktionsversions-Gegenkontrolle sind darin enthalten.
- **Kein Produktiv-Deployment.** Ein späteres Produktivupdate ist ein separates Release mit frischem Cloudflare-Live-Readback und unabhängig geprüfter produktiver Quellableitung, nicht bloß ein Umschalten des Test-Workers.

## Geplante Handyabnahme

- Auf Test-URL einloggen, Benutzerverwaltung öffnen: technisches Konto zunächst **nicht in der Liste**, bei „Technische Konten anzeigen“ sichtbar, ohne Benutzerstatusänderung
- `ulc.admin` und andere relevante normale Konten weiterhin sichtbar, Suche und Aktiv/Inaktiv-Filter funktionieren
- Modulrechte öffnen, ein zulässiges Modul probeweise ändern: Anzeige der ungespeicherten Änderung; Änderung **abbrechen** und kontrollieren, dass keine Berechtigung gespeichert wurde. Für diese T21-UI-Abnahme ist **keine produktive Rollenänderung** nötig
- Trainigsplanung/Trainingsdokumentation als minimale T20-Regression, Logout normal verwendbar

Eine erfolgreiche Code-/Stage-CI wird nicht als tatsächliche Fachabnahme umetikettiert. Fortschritt und konkreter Run-Link gehören in GitHub-Issue #716.
