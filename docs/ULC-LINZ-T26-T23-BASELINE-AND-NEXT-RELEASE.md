# T26 – kontrollierter Beginn der Folge-Releasekette ab T23 (READ ONLY)

**Stand:** 06.12.2026 · [Zentrale Aufgabenliste #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) · Kein Worker-Deploy durch dieses Paket.

## Ausgangslage

- **Produktion:** T23 ist seit [Deploy #47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680) auf einer signierten Cloudflare-Version bei **100 %** dokumentiert und vom Betreiber **4/4 PASS** abgenommen. Freigabe-/Build-Commit war exakt **0c2325b534c5ebbd5e7581c6bb027baa1c73819d**.
- **Testversion:** eigener Worker, eigenes Neon-Projekt, eigene Organisation und Geheimnisse. Die fachlich bereits geprüften T20/T21/T22-Overlays sind im Staging-Quellstand enthalten.
- **T24:** ausgeführte CI-Quellparitätsprüfung erlaubt nur vier Stage-spezifische Readiness-Guards; **keine Daten- oder Versionsgleichheit**.
- **T25:** leere synthetische U14-Gruppe plus Modulzuordnung und neun Kategorien sind in Preview-Neon angelegt; Test-App-Abnahme wurde vom Betreiber **PASS** gemeldet. Keine Änderung der Cloudflare-Workerstände.

## Sicherheitsproblem, das vor neuer Feature-Auslieferung gelöst werden muss

Der bisherige manuelle [T23-Produktivworkflow](../.github/workflows/ulc-linz-t23-bundled-production-release.yml) ist ein **historisch einmaliger** Release: Sein Quell-/Provider-Preflight verlangt **T19 bei 100 %**, was nach dem produktiven T23-Deploy nicht mehr zutrifft. Daher ihn **nicht** für Folgeveröffentlichungen wiederholen, aus T23 nicht mit einem ungeprüften allgemeinen Main-Deploy überschreiben, und Stage-only DB-/Origin-Guards niemals in Prod übertragen. Ein erfolgreiches T24-Offline-Binary-Paar ersetzt keinen neuen T26-Cloudflare-Provider-Readback.

## Jetzt vorbereitet: geschützter T23-Produktiv-Baseline-Check

Workflow: [ULC T26 READ ONLY – T23 Baseline](../.github/workflows/ulc-linz-t26-t23-baseline-readonly.yml), **absichtlich ausschließlich lesend**.

- Zwei Trigger: **Pull Request**, der nur den Offline-Workflow-Vertragstest ausführt, und **manuelles workflow_dispatch**, das nach exaktem aktuellem Main-SHA, erster Ausführung und Confirmation **CHECK-ULC-T26-T23-BASELINE** fragt.
- Sicherheitsumgebung **m4-dr**, geteilter Produktions-Concurrency-Lock und **nur** der Cloudflare-**Read**-Token und bereits bestehende Auth-Geheimnis zum lokalen Ableiten der notwendigen HMAC-Provenienz. Es gibt **keine** Cloudflare-Schreibtoken-, Neon-DB-URL-, Migration-, SQL-, Wrangler-Upload- oder Deploy-Action.
- Frisch berechnete Auth-/Origin-Fingerprints, Cloudflare-**GET** Worker/Script/Version/Deployment. Der bereits unabhängig geprüfte T23-Validator wird ausdrücklich mit **phase=deployed** und fixem T23-Release-SHA **0c2325b534c5ebbd5e7581c6bb027baa1c73819d** verwendet. Er verweigert ungezeichnete/mehrdeutige Versionen, andere Worker/Routen, aufgeteilten Traffic und T19 als aktuell aktiven Stand.
- Frischer GET auf die identifizierte **aktive** Version verifiziert die getrennten Application-/Securitylog-Hyperdrive-Bindings mit dem vorhandenen M6-Vertrag. Öffentlicher **/datenschutz**-GET dient der zusätzlichen Routing-Stichprobe.
- Der Auftrag erzeugt nur einen GitHub-Jobsummary-PASS/FAIL, **keine** neue Cloudflare-Version und **keine** Änderung an Benutzern, Rollen, DB, Secrets oder bestehenden Sessions.
- Der T23-Prüfer setzt zusätzlich das Vorhandensein älterer T18/T19-signierter Versionen in der Cloudflare-Versionliste (100er-Seite) voraus. Falls diese künftig archiviert/rotiert wurden, **STOP** und zuerst einen neu überprüften Nachfolger-Provider-Vertrag entwickeln; weder Assertions lockern noch Schein-PASS melden.

**Nicht behauptet:** Ein bestandenes T26-Read-only-Preflight ist **keine** Freigabe oder vollständig einsatzbereite neue Stage-/Prod-Releasekette; es bestätigt nur die sichere veröffentlichte **Ausgangsversion**.

## Danach: für den ersten neuen Feature-Release erforderlich

1. **Feature-Scope und exakten Quell-Patch auswählen.** T23 mit assembleUlcT23Source() rekonstruieren, zusätzliche UI-/API-Änderungen ausschließlich mit geprüften Git-Blob-Pins und endlichem Patchumfang anwenden. Keine unkontrollierten Änderungen an historischen T19/T20/T21/T22-Dateien.
2. **Stage separat zusammensetzen:** selben vollständigen T23-Featurestand plus ausschließlich die vier bekannten Preview-Bindungs-/Readiness-Guards; App-/DB-/Auth-/Origin-/Rollen-Trennung prüfen, synthetische Testdaten nutzen.
3. **Offline-/PostgreSQL-/TypeScript-/Browser-Regression + Codex-Code-Review am exakten PR-HEAD**, technisch sicherer Main-Merge und CI-PASS. Keine User-Abnahmeschleife für unveränderte T23-Funktionen.
4. **Neuer geschützter Stage-Workflow** mit separatem Stage-Deploy-GO, aktuellem Main-SHA und Provider-Readback; danach nur die tatsächlich neue Funktion in der Test-App abnehmen.
5. **Neuer geschützter Prod-Workflow**: aktuelles **T23 @100 %** und Auth/Origin/Bindings sicher verifizieren, exakt eine vorerst nicht geroutete Version hochladen, Traffic bis unmittelbar nach zweitem unverändertem Baseline-Readback unangetastet lassen; **gesondertes Betreiber-Produktiv-GO** notwendig.
6. **Neuer geschützter Resume-/Rollback-Vertrag**: verifizierte Vorgänger-/Zielversionen, HMAC und Bindings, Provider-Lesestatus und unabhängige GO; niemals pauschal auf T19 zurückschalten oder Produktionsdaten mit Code-Rollback zurücksetzen.
7. **Postdeploy- und Betreiber-Fachabnahme** nur der tatsächlich betroffenen Funktion; sachlich PASS/FAIL und Run-Link in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## Abnahmekriterien für dieses T26-Paket

- PR-CI: Offline-Test beweist **keine** Auto-Trigger, Cloudflare-Schreibtokens, SQL/Neon-Mutationen oder Upload/Deploy-Kommandos; exakte SHA-/Confirm-/Origin-/Binding-/100%-Prüfungen sind verdrahtet.
- Ausführbare Manual-Workflow-Definition im Repo, **noch nicht gestartet**, weil erst eine spätere reale Folgeversion konkretes Provider-Preflight benötigt.
- Kein Worker-, Verkehrs-, Benutzer-, Datenbank- oder Secrets-Write; keine T25-Datenänderung wiederholen.
- Dokumentation/Issue #716 stellen klar: **T25 fachlich fertig, T26 Baseline-Vorbereitung vorbereitet, neuer Feature-Release noch offen**.

**Merksatz:** T26 bestätigt nur lesend die tatsächlich produktive **T23-Ausgangsversion**. Erst ein neuer, explizit abgenommener Stage-/Prod-Workflow darf später neue Funktionen ausliefern.
