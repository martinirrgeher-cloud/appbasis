# ULC Linz – Standard für produktive Updates

**Stand:** 30. November 2026  
**Betriebsdokumentation / letzte Abnahmen:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)  
**Ziel:** Regelmäßige, reproduzierbare Änderungen an einer bereits laufenden Vereins-App; **keine erneute Erstinbetriebnahme für jeden UI-Fix**.

## 1. Nachgewiesener produktiver Ausgangsstand

| Nachweis | Stand |
| --- | --- |
| Cloudflare Worker | `appbasis-ulc-linz-production` |
| Aktive workers.dev-Adresse | `https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/` |
| Stand des letzten technisch nachgewiesenen Deploys | 30.11.2026, [Actions #46494353435](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/46494353435), PASS |
| Worker-Version nach Upload und 100-%-Deploy | `61d53066-3e94-476c-82c5-486165e8a4b8` |
| GitHub-SHA der ausführenden Release-Orchestrierung | `0b6178ab093a749de863e874d01745656fec7bc5` |
| Tatsächliche **Quellzusammensetzung** des Live-Workers | Releasebasis `763f1f8e96a78e48f9d4e5a82280587e6f722d7a` plus ausschließlich `apps/ulc-linz/worker/ui.ts` aus dem geprüften Logout-Fix `5d219117dc20b8f2f3f90e771db4fdf41ba58ec1` |
| Fachliche Abnahme | Betreiber am 30.11.2026: Abmeldung ohne Modulrechte und Reload **PASS**; separater maschineller 401-API-Readback nicht nachgewiesen |

**Kritische Unterscheidung:** Die Release-Annotation `0b6178...` bezeichnet den **Workflow-Commit**, **nicht** einen unverändert aus diesem Commit erstellten Worker. Der Live-Worker ist eine geprüfte Kombination aus Basis plus UI-Patch. Daher darf eine neue Pipeline **nicht** alle Dateien des aktuellen `main` stillschweigend als „bereits produktiv“ voraussetzen oder ohne Scopefreigabe bauen. Schon vor diesem Fix gab es weitere, noch nicht als Paket deployte Commits.

Diese Tabelle bezeichnet den letzten belegten Zustand und ersetzt keine lesende Cloudflare-Preflight-Prüfung beim **nächsten** Release.

## 2. Standardweg – immer dieselbe Abfolge

1. **Änderungspaket als PR** mit benanntem Zweck, betroffenen Dateien und Kategorie (A/B/C) bilden. Keine unbeteiligten Features oder noch nicht abgenommenen Änderungen hineinziehen.
2. **Automatisches CI**: statische Prüfungen, tatsächlich aufrufbare Release-Preflight-/Package-Tests, Typecheck, Build, relevante Modul- und Regressionstests. **Codex-Code-Review** ohne offene Findings. CI nur auf dem **exakten PR-Head** als Freigabe behandeln.
3. **Nach Merge** den exakten `main`-Commit prüfen. Nicht irgendeinen alten, erfolgreich geprüften Commit annehmen. Release-Freigabe an **Ziel-SHA plus vereinbarten Quell-Scope** binden.
4. **Live-Preflight nur lesend**: erwartete produktive Worker-Version, derzeit **100 % auf genau einer Version**, workers.dev-Zugang bleibt aktiv, keine neuen Preview-URLs/Domains/Routes, unveränderte Auth-Fingerprints und Hyperdrive-Bindings. Quell-Provenienz und zulässige Release-Dateien verifizieren. Bei Konflikt **STOP**.
5. **Einmal bauen** – aus explizit geprüfter und reproduzierbarer Quellbasis; angegebene Änderungen isoliert anwenden. Ungeprüfte `main`-Änderungen nicht implizit aufnehmen.
6. **Version hochladen, zunächst nicht aktivieren**. Für Cloudflare-`GET` den Lese-Token `CLOUDFLARE_API_TOKEN`; ausschließlich für Wrangler-`versions upload` und `versions deploy` das geschützte Schreib-Secret `CLOUDFLARE_API_WRITE_TOKEN` pro Prozess in `CLOUDFLARE_API_TOKEN` übergeben. Niemals Tokenwerte protokollieren.
7. **Nach Upload erneut lesend prüfen:** Live-Version/Traffic unverändert, neue Version eindeutig, Bindings und Ingress identisch. Danach noch einmal Ziel-`main`-/Freigabe-SHA prüfen.
8. **Version gezielt aktivieren**: genau die geprüfte neue Worker-Version auf 100 %; kein Umschalten der Worker-URL, keine Preview-Aktivierung.
9. **Technische Nachkontrolle:** tatsächlich aktive Version/Traffic 100 %, Auth- und Datenbank-Bindings sowie Routen unverändert, `/datenschutz` erreichbar, für relevante Funktionen passende Smoke-Tests. Der öffentliche HTTP-Check alleine beweist **keinen Login-/Logout-PASS**.
10. **Fachliche Kurzabnahme + Doku:** betroffene Funktion mit geeigneten Testbenutzern prüfen und in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) festhalten: PR, freigegebenes Ziel-SHA, Live-Versions-ID vor/nach Release, CI-Run, Deploy-Run, Ergebnis des technischen und fachlichen Tests, konkrete Rollback-Version und ggf. offene Prüfungen.

**Niemals nach einem FAIL blind „Re-run“ drücken.** Nach einem Fehler beim Upload kann eine neue Version existieren, ohne dass Traffic gewechselt wurde; nach einem Fehler beim letzten Smoke kann bereits 100 % Traffic auf dem neuen Worker liegen. Erst den aktuellen Zustand bestimmen und dann ausdrücklich über Wiederaufnahme/Rollback entscheiden.

## 3. Änderungsklassen und erforderliche Freigaben

| Kategorie | Beispiele | Zusatzprüfung |
| --- | --- | --- |
| **A: reine UI/Anzeige** | Layout, Navigation, Logout-Schaltfläche ohne API-/Rechteänderung | PR-CI, UI-/Regressionscheck, Cloudflare-Readback, kurzer Fachtest. Kein T01–T12-Vollprogramm. |
| **B: Worker/API-Logik** | Datenspeichern, Auth-Session-Handling, Schreibwege, Performance | A plus auf betroffene Endpunkte zugeschnittene Auth-/HTTP-/DB-Integrationstests und Rückwärtskompatibilität. |
| **C: DB-Schema, Rechte, Secrets, Löschung, Datenschutz/Backup** | Migration, Rechtewechsel, Tokenrotation, Löschregel, neue Datenhaltung | Getrenntes explizites Gate mit Backup-/Restore-/Migration-/DSGVO-Nachweis und Rollback-/Vorwärts-Recovery-Plan. Kein automatischer 100-%-Deploy allein auf Grundlage einer A-Freigabe. |

Produktive Benutzerdaten **niemals** für Regressionstests verändern oder Rechte von echten Benutzern zum Testen entziehen. Für sicherheitsrelevante Tests eigene isolierte Testidentitäten verwenden.

## 4. Schutzprinzipien für den wiederverwendbaren Workflow

Das bereits erfolgreiche `.github/workflows/ulc-linz-live-logout-hotfix.yml` dient **nur als geprüfte technische Vorlage**. Es ist an `#747`, `HOTFIX_SHA`, `PREVIOUS_SHA` und eine einzelne UI-Datei gebunden und **nicht** der spätere Standardworkflow.

Ein künftiger Workflow `ulc-linz-production-release.yml` muss vor Produktivnutzung:
- den aktuellen **wirklichen** Cloudflare-Version- und Quell-Provenienz-Stand sicher mit der freigegebenen Quellbasis abgleichen;
- die gewünschten Release-Dateien/Änderungen explizit begrenzen, wobei Kategorie C standardmäßig blockiert bleibt;
- auf den geprüften **exakten Ziel-SHA** und einen einzigen aktiven Produktiv-Worker pinnen;
- Version-Upload / Aktivierung / Nachkontrolle wie in Abschnitt 2 atomar-orchestriert und **fail-closed** ausführen;
- dieselben Testskripte bereits im verpflichtenden PR-CI ausführen;
- die vorige Worker-Version als **Rücksprungziel** erfassen (Rollback betrifft nur Worker-Code, keine DB-Migration);
- Betriebsergebnisse und relevante Versions-IDs in #716 nachvollziehbar hinterlegen.

**Umsetzungsstatus:** Ein wiederverwendbarer Workflow für **Klasse-A-UI-Updates** ist als `.github/workflows/ulc-linz-production-release.yml` angelegt. Er verwendet das dokumentierte Live-Quellmanifest in `releases/ulc-linz/current-live.json` und eine eigene, geprüfte Releaseplandatei unter `releases/ulc-linz/plans/`. Er bietet `preflight` (keine Provider-Mutation) und `deploy` (prüfen, hochladen, 100 % kontrolliert umschalten und nachprüfen). Bis zu vollständig grünem CI/Code-Review und einem **separat freigegebenen ersten echten Standardrelease** darf er nicht als vollständig produktionsbewährt bezeichnet werden. Der frühere One-time-Logout-Workflow bleibt unangetastet und darf nicht für andere Features zweckentfremdet werden. Für Klasse B/C sind zusätzliche technische Gates nötig.

## 5. Bedienablauf nach Einführung

Für normale Kategorie-A-Updates besteht die Bedienung aus: UI-Änderung, Regressionstest und Plan mit geprüften UI-/Test-Blob-Hashes **in einem PR** abnehmen → einen **„ULC Linz – Production release (class A)“**-Workflow für den freigegebenen Releaseplan auf `main` starten (`deploy` und Bestätigung `DEPLOY-ULC-RELEASE`) → PASS/FAIL und betroffene Funktion bestätigen → nach Erfolg `current-live.json` samt belegter Worker-Version für das nächste Release nachführen. Details und Vorlagen: [Releaseplan-Anleitung](../releases/ulc-linz/plans/README.md).

Keine 8er-Erstinbetriebnahmekette, keine manuellen Secretänderungen und keine neuen Einmal-Workflows je kleiner Anpassung. Sobald ein Release fehlgeschlagen ist, sind Folgeaktionen bewusst gestoppt, bis der Live-Stand geprüft wurde.
