# ULC Linz T20 – schlanker, geschützter Änderungs- und Testablauf

Stand: 06.12.2026. Zentrale Betriebs-/Freigabedokumentation: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Die Test-App ist **nicht** der Produktivbetrieb.

## Arbeitsweise pro Paket

1. **Ein abgegrenzter Funktionsumfang auf einem Feature-Branch.** Quelle, betroffene Module, bestehende Funktionen und Testfälle vorab prüfen; kein blindes Neuimplementieren. Produktionscode nicht durch einen generischen `main`-Deploy ausrollen.
2. **PR und automatische Prüfung:** Quality-Gate + PostgreSQL-E2E + protected Stage-Offline-Build + Byte-Pin-Regressionsprüfungen. Codex-Review ohne offene Befunde. **Erst nach PASS** nach `main` übernehmen. Keine Produktionsdatenbank- oder Benutzeränderungen.
3. **Ein geschützter Stage-Workflow-Aufruf** nach erfolgreicher `main`-CI: `.github/workflows/ulc-linz-t19-protected-stage-release.yml`, Branch `main`, `mode=deploy`, `confirmation=DEPLOY-ULC-T19-STAGE`, `expected_head_sha` = aktuelle exakte `main`-SHA. **Kein separater preflight-Lauf nötig:** `deploy` prüft DB/Rolle, Secrets-Länge, Worker-Identität, zwei Stage-Hyperdrives, den bisher aktiven Produktionsstand, Quelle/Hash-Manifeste, TypeScript und Tests, bevor genau der Test-Worker aktualisiert wird. Bei Fehler vor dem Upload wird nichts hochgeladen. Die HTTP-Prüfung danach ist verpflichtend; ein grüner Upload allein ist noch kein vollständiges PASS.
4. **Mobile Fachabnahme** auf `https://appbasis-ulc-linz.martin-irrgeher.workers.dev/`: TESTVERSION, Auth, rollenabhängige Ansichten, geänderter Workflow, Save/Reload und Logout. PASS/FAIL mit GitHub-Actions-Link in Issue #716. Bei Browser-FAIL nur den tatsächlich fehlgeschlagenen Bereich korrigieren.
5. **Separate Produktivfreigabe.** Zuerst frischen Cloudflare-Provider-Readback und freigegebenen exakten Produktiv-Release-Quellstand bestimmen. **Nie** die geschützte Staging-Konfiguration, den Vorschau-DB-Branch oder einen generischen Build für Produktion nutzen. Produktiv-Deployment, Datenmigration, Rollenwechsel, Rollback oder Löschungen brauchen eigene Prüf- und Freigabegrenzen.

## Was T20 gezielt ändert

- Die bestehende Trainingsplanung hat bereits Auto-Save (850 ms Debounce, CAS-Revision, Offline-Entwurf, Leave-Flush); die Trainingsdokumentation hat bereits Gruppenfilter und planlose Dokumentation. Diese Funktionen werden **nicht neu entwickelt**.
- Die Übergabe aus einem Plan in die Dokumentation meldet keinen falschen Erfolg bei einem noch laufenden GET/Save, einer nicht autorisierten Athletenwahl oder einem gescheiterten Day-Load.
- Der Stage-Build ist bewusst **nicht** identisch mit der zufälligen aktuellen `main`-App: Er rekonstruiert T19, legt vier isolierte, byte-geprüfte Stage-Zugriffswächter an und übernimmt **exakt eine** zusätzlich geprüfte T20-Dokumentations-UI-Datei. Sowohl historische Basis als auch die neue Datei werden per Git-Blob-SHA gesperrt. Unbekannte oder veränderte Dateien stoppen den Build. Dadurch kann eine neue Änderung auf `main` nicht stillschweigend mit einer alten Testversion verwechselt werden.
- `mode=verify` kontrolliert einen bereits veröffentlichten Test-Worker **rein lesend**, ohne einen erfolgreichen Upload nur wegen eines fehlgeschlagenen Smoke-Checks zu wiederholen.

## Explizite Grenzen

- Der einmalige manuelle Stage-Start ist derzeit erforderlich, weil der verfügbare GitHub-Zugang aus dem Chat keinen `workflow_dispatch` ausführen kann. Er bündelt **Preflight + Deployment + Readback** in *einem* Lauf. Ein späterer automatischer Stage-Start darf erst nach erneuter Risiko-/Rechteprüfung aktiviert werden, damit nicht jedes fachfremde `main`-Update einen alten Worker-Build überschreibt.
- GitHub CI/Code-Review ersetzt nicht die Bedienprüfung auf Android. Keine Aussage über Live-Rechteentzug, Daten-Wiederherstellung oder sämtliche DSGVO-Rechte aus diesem Paket ableiten.
- Produktions-Worker, produktive Neon-Daten, Secrets und Cloudflare-Routen bleiben im T20-Feature-PR unverändert.
