# ULC Linz: eine verbindliche Produktivadresse

Stand: AP9 – aktualisierter Source-Vertrag. Gilt für Betreiber, Trainer, Benutzer, Release- und Abnahmeteams.

## Verbindlicher produktiver Einstieg

**Nur diese Adresse als Lesezeichen, PWA-Installation und Anmeldelink verwenden:**

https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/

Der GitHub-Produktionsworker ist `appbasis-ulc-linz-production`. Seit T18 ist das produktive Release ausschließlich auf **diesem** Cloudflare Worker 100 % live. Die geschützten Release-Workflows T11 bis T18 und die M6-Einrichtung verwenden genau diesen Worker.

## Verwechslungsquelle / bisherige Adresse

**Nicht** als produktiven Einstieg oder Freigabe-Nachweis verwenden:

https://appbasis-ulc-linz.martin-irrgeher.workers.dev/

Die URL ohne `-production` ist **ein anderer workers.dev-Hostname**. Sie war in älteren Bedienhinweisen und in tatsächlichen Browser-Sitzungen im Umlauf. Dass ein Passwort dort mit HTTP 401 abgelehnt wird, während es auf dem Produktionsworker funktioniert, beweist **nicht**, dass das Passwort falsch oder das Konto gesperrt ist. Der alte Worker muss zuerst anhand seiner eigenen Provider- und Auth-/DB-Bindings **nur lesend** identifiziert werden.

**Keinen Reset, keine Konto-Deaktivierung, keinen ungezielten Rollback** bei einem solchen Hostname-Konflikt. Ein erfolgreicher Cloudflare-Deploy auf Worker A beweist niemals die Funktionsfähigkeit von Worker B.

## Dauerhafte Kontrollen

1. **Getrennte Cloudflare-Worker-Basis:** `tooling/ulc-linz-canonical-origin-audit.mjs` vergleicht den tatsächlichen Cloudflare-Account-Subdomain-Eintrag, die beiden Worker-Namen sowie **öffentlich lesend** die Login-/Health-Antworten. Es nutzt nur HTTP GET und niemals Passwörter, Sessions oder schreibende Provider-Methoden.
2. **Automatik:** `.github/workflows/ulc-linz-canonical-origin-audit.yml` läuft bei relevanten Änderungen auf `main`, einmal täglich und bei expliziter manueller Ausführung. **Die bewusst getrennte Stage-App darf erreichbar bleiben.** PASS erfordert zusätzlich den exakten Stage-Runtime-, Rollen-, Datenbank- und Hyperdrive-Nachweis. Jede unbekannte zweite App bleibt FAIL.
3. **Release-Fail-Closed:** `tooling/ulc-linz-canonical-origin-audit.test.mjs` stellt die festgelegte Produktivadresse und die Trennung von Cloudflare-Bearer-Token und öffentlichem GET sicher. Ändert sich einer der beiden Worker-Namen, schlagen Verträge fehl. Die schon vorhandenen geschützten Release-Workflows prüfen aktive Cloudflare-Version, Bindings und 100-%-Traffic vor jedem Schreibvorgang. **Keine** generischen Main-Deploys verwenden.
4. **Abnahme-Nachweise:** Jede UI-Abnahme muss **explizit** die vollständige URL mit `-production` (ohne Kennwörter/Tokens) und den GitHub-Workflow-Nachweis festhalten. Browser-Lesezeichen, E-Mail-/Messenger-Anmeldelinks, PWA und Vereinsanleitungen anpassen. Eine gültige Sitzung auf der bisherigen URL ist kein Testnachweis der Produktivversion.
5. **Behandlung des bisherigen Workers:** **Niemals blind überschreiben, deaktivieren oder umleiten.** Vorher Provider-Inventar, Bindings, laufende Sitzungen und tatsächliche Nutzung nur lesend klären; speziell eine mögliche andere Datenbank/Authentifizierung ist ein STOP. Eine spätere Umstellung der alten `workers.dev`-Adresse muss gesondert reversible und freigegeben sein. Der aktuelle Betriebsmonitor erwartet die getrennte Stage-App: `VERIFIED_STAGE_ENTRY` erfordert nachgewiesene physische Isolation; unbekannte oder nicht erreichbare Stage bleibt FAIL. Historische ABSENT/DISABLED/REDIRECT-Bewertungen allein sind kein aktueller Stage-PASS.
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
Unterschiedliche Hyperdrive-Binding-IDs beweisen zunächst nur getrennte Cloudflare-Konfigurationen, nicht zwingend unterschiedliche physische Neon-Datenbanken. AP9 prüft zusätzlich die vier tatsächlichen Hyperdrive-Ziele, Produktions- und Stage-Datenbanknamen, Rollen, deaktiviertes Caching, erwartete Runtime und eine unveränderte aktive Version. Secret-Gleichheit bleibt unverifizierbar. Kein Abschalten der Stage.
Ist die Datenbankbindung identisch, sind Runtime-/Auth-/Origin-Unterschiede
gesondert zu untersuchen; dieselbe Bindung ist kein Beweis identischer Passwörter.

## Zu dokumentierende Abnahme

- Cloudflare-Worker mit `-production` auf exakt einer geprüften Version bei 100 %.
- Anmeldung mit bestehendem `ulc.admin` auf der oben genannten kanonischen URL: Betreiber-PASS vom 05.12.2026.
- T18-User-Liste: technisches Systemkonto ausgeblendet und `ulc.admin` / übrige Benutzer weiterhin sichtbar – *separater UI-PASS noch erforderlich*.
- Historischer Worker: Name, öffentliche Erreichbarkeit, Bindings-/Nutzungszuordnung und künftige sichere Maßnahme anhand der automatisierten Read-only-Inventur nachweisen. **Nicht als erledigt erklären**, solange dieser Punkt nicht geprüft und umgesetzt ist.

Historie und zentraler Fortschritt: https://github.com/martinirrgeher-cloud/appbasis/issues/716
