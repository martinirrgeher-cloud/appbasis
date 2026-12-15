# ULC Linz: eine verbindliche Produktivadresse

Stand: 05.12.2026. Gilt für Betreiber, Trainer, Benutzer, Release- und Abnahmeteams.

## Verbindlicher produktiver Einstieg

**Nur diese Adresse als Lesezeichen, PWA-Installation und Anmeldelink verwenden:**

https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/

Der GitHub-Produktionsworker ist `appbasis-ulc-linz-production`. Seit T18 ist das produktive Release ausschließlich auf **diesem** Cloudflare Worker 100 % live. Die geschützten Release-Workflows T11 bis T18 und die M6-Einrichtung verwenden genau diesen Worker.

## Separater Stage-/Testworker – bewusst öffentlich, aber nicht produktiv

**Nicht** als produktiven Einstieg oder Freigabe-Nachweis verwenden:

https://appbasis-ulc-linz.martin-irrgeher.workers.dev/

Die URL ohne `-production` gehört zum **K04 Stage-/Testworker** (`K04_STAGE_WORKER`). Die Erreichbarkeit mit HTTP 200 ist deshalb für sich genommen **kein zweiter Produktiveinstieg** und kein Grund zur Abschaltung oder Umleitung. Stage muss für Tests erhalten bleiben. Dass ein Passwort dort mit HTTP 401 abgelehnt wird, während es auf Produktion funktioniert, beweist weder einen Fehler des Produktivkontos noch die Gleichheit der Auth-Geheimnisse.

Ein Stage-PASS verlangt unabhängige Cloudflare-GET-Nachweise zu Worker/Origin, Stage-Runtime-Flags, getrennten Hyperdrive-Bindings und tatsächlichem Anwendungsdatenbank-Ziel. Der zuletzt geprüfte Stage-Neon-Hostname passte zur bekannten Preview-Hostfamilie, **der Datenbankname wich jedoch vom gespeicherten Preview-Referenzwert ab** (`HOST_MATCH_DATABASE_DIFFERENT`). Das ist kein Nachweis der korrekten Stage-Datenbank oder ihres Schemas. Auth-Secret-Werte werden aus Sicherheitsgründen nicht ausgelesen und können nicht auf Gleichheit geprüft werden.

**Keinen Reset, keine Konto-Deaktivierung, keinen ungezielten Rollback** bei einem Hostname-Konflikt. Ein erfolgreicher Cloudflare-Deploy auf Worker A beweist niemals die Funktionsfähigkeit von Worker B.

## Dauerhafte Kontrollen

1. **Getrennte Cloudflare-Worker-Basis:** `tooling/ulc-linz-canonical-origin-audit.mjs` vergleicht den tatsächlichen Cloudflare-Account-Subdomain-Eintrag, die beiden Worker-Namen sowie **öffentlich lesend** die Login-/Health-Antworten. Es nutzt nur HTTP GET und niemals Passwörter, Sessions oder schreibende Provider-Methoden.
2. **Automatik:** `.github/workflows/ulc-linz-canonical-origin-audit.yml` läuft bei relevanten Änderungen auf `main`, einmal täglich und bei expliziter manueller Ausführung. **Ein aktiver Stage-Worker ist zulässig**, aber nur bei geprüfter technischer Stage-/Produktionsisolation. Unbekannte oder geteilte Anwendungsdatenbank, fehlende Stage-Flags, falsche Basis-URL oder unvollständige Provider-Nachweise bleiben FAIL. Der echte Testworker wird nicht zur kosmetischen Beseitigung eines Audit-FAIL umgeleitet oder geschlossen.
3. **Release-Fail-Closed:** `tooling/ulc-linz-canonical-origin-audit.test.mjs` stellt die festgelegte Produktivadresse und die Trennung von Cloudflare-Bearer-Token und öffentlichem GET sicher. Ändert sich einer der beiden Worker-Namen, schlagen Verträge fehl. Die schon vorhandenen geschützten Release-Workflows prüfen aktive Cloudflare-Version, Bindings und 100-%-Traffic vor jedem Schreibvorgang. **Keine** generischen Main-Deploys verwenden.
4. **Abnahme-Nachweise:** Jede UI-Abnahme muss **explizit** die vollständige URL mit `-production` (ohne Kennwörter/Tokens) und den GitHub-Workflow-Nachweis festhalten. Browser-Lesezeichen, E-Mail-/Messenger-Anmeldelinks, PWA und Vereinsanleitungen anpassen. Eine gültige Sitzung auf der bisherigen URL ist kein Testnachweis der Produktivversion.
5. **Behandlung des bisherigen Workers:** **Stage ausdrücklich beibehalten, niemals blind überschreiben, deaktivieren oder umleiten.** Der Monitor meldet `ISOLATED_STAGE` nur bei nachweisbar getrenntem physischem Anwendungsdatenbank-Ziel, unterschiedlichen Hyperdrive-IDs für Anwendung und Sicherheitslogs, gültigen Stage-Runtime-Flags und der separaten Stage-Basis-URL. `STAGE_ISOLATION_UNVERIFIED` bleibt rot. `ABSENT`, `DISABLED` und verifizierte Redirects beweisen nur das Fehlen eines zweiten aktiven Einstiegs, nicht die Einsatzbereitschaft der Testumgebung.
6. **Benutzer und Datenschutz:** Kein Passwort-Reset aufgrund eines URL-Fehlers. Vorhandene Browser-Tabs mit laufenden Sitzungen nicht automatisch schließen; Benutzer aktiv über die neue Produktivadresse informieren. PWA/Lesezeichen für produktive Nutzung **neu** auf dem kanonischen Host anlegen.

## Zusätzliche Cloudflare-Bindings-Diagnose

Zusätzlich zur URL-Verfügbarkeit läuft die **rein lesende** Vergleichsprüfung
`tooling/ulc-linz-legacy-bindings-audit.mjs`: Sie liest die aktiven 100-%-
Deployment-Versionen beider Worker und vergleicht die Cloudflare-Hyperdrive-ID
für Anwendungsdaten und Sicherheitslogs. In öffentlichen GitHub-Logs stehen
ausschließlich **SAME / DIFFERENT / UNKNOWN**, nicht die eigentlichen IDs,
Datenbankadressen oder Geheimnisse.

Der Better-Auth-Secret-Binding-Typ wird nur auf Vorhandensein geprüft. **Die
Secret-Werte sind nicht auslesbar; Gleichheit darf nie behauptet werden**.
Unterschiedliche Hyperdrive-Binding-IDs beweisen zunächst nur getrennte Cloudflare-Konfigurationen, nicht zwingend unterschiedliche physische Neon-Datenbanken. Deshalb vergleicht der Stage-Audit zusätzlich die physischen Anwendungsdatenbank-Origins und verlangt, dass diese nicht identisch sind. Die Trennung der Sicherheitslog-Bindings allein beweist noch keine getrennten physischen Logdatenbanken. Eine Abweichung vom bekannten Preview-Datenbanknamen bleibt als gesonderter fachlicher Prüfpunk dokumentiert.
Ist die Datenbankbindung identisch, sind Runtime-/Auth-/Origin-Unterschiede
gesondert zu untersuchen; dieselbe Bindung ist kein Beweis identischer Passwörter.

## Zu dokumentierende Abnahme

- Cloudflare-Worker mit `-production` auf exakt einer geprüften Version bei 100 %.
- Anmeldung mit bestehendem `ulc.admin` auf der oben genannten kanonischen URL: Betreiber-PASS vom 05.12.2026.
- T18-User-Liste: technisches Systemkonto ausgeblendet und `ulc.admin` / übrige Benutzer weiterhin sichtbar – *separater UI-PASS noch erforderlich*.
- Stage-/Testworker: Name, öffentliche Erreichbarkeit, tatsächliche Anwendungsdatenbank-Trennung und Stage-Flags durch aktuelle Read-only-Inventur nachweisen. Den abweichenden Preview-Datenbanknamen sowie die unbekannte Auth-Secret-Gleichheit nicht als bewiesen ausgeben. **Stage niemals allein wegen HTTP 200 abschalten.**

Historie und zentraler Fortschritt: https://github.com/martinirrgeher-cloud/appbasis/issues/716

## B21 – nachvollziehbarer Audit-Befund (13.12.2026)

- Read-only Cloudflare Origin-Run [#49082796560](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49082796560) bestätigte zwei erreichbare Worker. Die vorherige Klassifikation `SECOND_PUBLIC_ENTRY` berücksichtigte die K04-Stage-Zuordnung nicht.
- Die eigenständige Binding-Prüfung desselben Runs meldete `DIFFERENT` für die Anwendungsdatenbank-Hyperdrive-ID und Sicherheitslog-Hyperdrive-ID, `DIFFERENT_ENDPOINT_OR_DATABASE` für die physischen Anwendungsdatenbanken und `LEGACY` als separate Stage-Basis-URL.
- Für den alten Preview-Host-Fingerprint ergab sich `HOST_MATCH_DATABASE_DIFFERENT`. Die Datenbank-/Schema-Zuordnung bleibt deshalb vor einer Stage-Fachfreigabe gesondert zu bestätigen. Ebenso bleibt Auth-Secret-Gleichheit `UNVERIFIABLE`.
- B21 führt diese vorhandenen read-only Nachweise **in einer Entscheidung** zusammen: `ISOLATED_STAGE` nur bei allen geforderten verifizierbaren Merkmalen, sonst Fail-Closed. Kein produktiver oder Stage-Worker wird verändert.
