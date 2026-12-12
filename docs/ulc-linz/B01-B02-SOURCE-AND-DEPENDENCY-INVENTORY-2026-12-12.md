# ULC Linz – B01/B02: aktive Quellpfade, Abhängigkeiten und Bereinigungskandidaten

**Stand:** 12.12.2026 · **geprüfter Git-Basispunkt:** `d2ed4e2a3210c2caeeb55e18f1c047c2c5ebcfb7` (`main` zum Prüfzeitpunkt).
**Verfahren:** ausschließlich lesender GitHub-Quellcode- und Vertragsabgleich; keine Live-Bundle-/Browser-/Neon-/Cloudflare-Prüfung.
**Scope:** B01 (UI → API → Worker → Runtime), B02 (Code-/Build-/Abhängigkeitsinventur). B04 (Performance) und B05 (ausführbare Referenz-/Bundletests) laufen unabhängig und werden hier **nicht** als PASS behauptet.
**Schutzgrenze:** keine Löschung, kein SQL, kein Provider-/Worker-Deploy, kein Stage-Nachziehen und kein Produktionsrelease. Historische Security-/Lifecycle-/Audit-/Migration-/Recovery-Verträge bleiben erhalten.

## 1. Tatsächlich maßgeblicher Source-/Buildpfad

- **Gleiche kanonische Code-Entrypoint-Quelle für Stage und Production:** `apps/ulc-linz/worker/canonical-protected.ts`. Die Zieltrennung erfolgt in `protectedUlcCanonicalRuntimeOptions` anhand erlaubter Ziel-URL und Umgebung. Der Entry importiert `index.ts`, `postgres.ts` und die **bestehenden produktiven Schutzoptionen** aus `production-protected.ts`; letztere dürfen nicht wegen Namensähnlichkeit gelöscht werden.
- **Request-Dispatcher:** `worker/index.ts`, `createGeneratedWorker().fetch` (Zeilen 169–448). Statische Antworten werden zuerst über `generatedUiResponse()` bedient; Backend-Requests nutzen `runtimeConfiguration` und `createGeneratedPostgresApplicationRuntime`. `/api/health` ist direkt abgefangen; Fallback-Identity-Routen laufen über `createGeneratedApp` in `worker/app.ts`.
- **UI-Container:** `worker/ui.ts` (9.272 Zeilen) bindet HTML, CSS und Script-Strings von fachlichen UI-Modulen in **eine** `ULC_LINZ_APP_SCRIPT`-Vorlage ein. `generatedUiResponse()` (ab Zeile 9193) liefert HTML, Datenschutz, versionierte JS/CSS-Dateien und ungecachte `/app.js`-/`/app.css`-Aliasdateien. Ein im Menü verstecktes Modul ist deshalb nicht automatisch aus dem JS-Bundle ausgeschlossen.
- **Runtime-/DB-Dienste:** `worker/postgres.ts` (1.031 Zeilen) erzeugt unter anderem Identity, Permissions, Stammdaten, Katalog, Blöcke, Pläne, Dokumentation, Kindertraining, Anmeldung, Kalender, U12/U14/Kids, Statistik, Benutzerverwaltung sowie Audit-/Security-Logging. Schema- und Role-Readiness-Guards sind Teil des Laufzeitvertrags.
- **Offline-Buildvertrag:** `tooling/ulc-linz-k03c-canonical-offline-build.mjs` baut mit `wrangler --dry-run` denselben kanonischen Entrypoint für beide Ziele und vergleicht JS-Bundle-Digests; `tooling/ulc-linz-k04-canonical-release-adapter.mjs` fixiert Worker-Identitäten, getrennte Hyperdrives, Origins und Schutzbedingungen. **Dieser Adapter importiert außerdem `P05_REVISION` aus `ulc-linz-p05-stage-candidate.mjs` (Zeile 15): nicht den gesamten P01–P05-Provenienzpfad blind löschen.** Dies ist Quellvertrags-Evidenz, kein in B01/B02 neu durchgeführter Bundle-Test.
- **K05 Production-first:** `tooling/ulc-linz-k05-production-first-contract.mjs` gestattet für den dafür vorgesehenen einmaligen Release nur ausdrücklich freigegebene Git-Dateien nach K04-Basispunkt. Ein neuer B01/B02-Dokumentationsmerge auf `main` könnte diesen Source-Scope verletzen. Deshalb dieses Paket ausschließlich **als nicht gemergter Dokumentations-PR** bis zum Ende des getrennten K05-Gates behandeln.

## 2. B01 – UI-/API-/Worker-Funktionspfade

Alle folgenden Pfade sind **in der geprüften Quelle vorhanden und verdrahtet**. Dies ist keine Behauptung, dass jeder Pfad im aktuellen Cloudflare-Live-Worker schon veröffentlicht oder vom Nutzer tatsächlich ausgelöst wurde.

| Bereich/Ansicht | UI-Owner | Worker-API und HTTP-Owner | Runtime/Schutz |
|---|---|---|---|
| Start / Navigation | `ui.ts` (Abschnitte, Bootstrap, `showAppSection`) | `/api/auth/session`, Modul-Bootstrap | Serverseitige Modul-Access-Checks; Menü nur Darstellung |
| Stammdaten / Athleten / Kontakte / Trainer / Gruppen | `ui.ts`, `exercise-catalog-options-ui.ts` | `/api/modules/athletes`, `/api/modules/athletes/masterdata/**`, `/api/modules/athletes/(import-preview|import-apply|export.xlsx|template.xlsx)`; `index.ts` | `athletes-access.ts`, Masterdata-Repository, XLSX-Validierung |
| Benutzer / Rollen / Trainer-Identitäten | `user-admin-ui.ts`, `ui.ts` | `/api/admin/users/**`, `/api/admin/(athlete-users|trainer-users|functionary-users|trainer-identities)`; `index.ts` | `user-admin-access.ts`, `user-admin-accounts.ts`, Provisioning, `security-events.ts` |
| Trainingsanmeldung / Stellvertretung | `ui.ts`, `registration-calendar-ui.ts` | `/api/modules/kindertraining/registration[/proxy]`, `/api/modules/athletes/registration-calendar[/exception]`; `index.ts` | `self-registration-service.ts`, Access, Kalenderrepo, CAS/Revision |
| Ältere wöchentliche Anwesenheitsansicht (`kindertraining`) | `ui.ts` ab Zeile 743 und Wochencontroller | `/api/modules/kindertraining`, `/calendar`, `/session`, `/sessions` | `kindertraining-service.ts`, `kindertraining-access.ts`; eigener Gruppenkontext |
| U12 | `u12-ui.ts` | `/api/modules/u12`, `/session`, `/statistics`; `index.ts` | `u12-service.ts`, `u12-access.ts`, Statistikrepo, Jugendkategorien |
| U14 | `youth-attendance-ui.ts` aus U12-Vorlage | `/api/modules/u14[/session|/statistics]` via `detailedYouthAreaResponse` | `youth-area-service.ts`, `u14-access.ts`, U12-Dienst mit eingeschränktem Modul |
| Kindertraining (neue `kids`-Ansicht) | `youth-attendance-ui.ts` aus U12-Vorlage, Kalenderänderung | `/api/modules/kids[/session|/statistics]` plus `/api/modules/kindertraining/calendar` | `youth-area-service.ts`, eigenständige Gruppenauswahl; gleicher U12-Fachalgorithmus |
| Jugendkategorien | `youth-category-ui.ts` | `/api/modules/youth-categories` | `youth-category-postgres.ts`, Bereichs- und Rechteprüfung |
| Übungskatalog / Optionen / Excel | `exercise-catalog-ui.ts`, `exercise-catalog-options-ui.ts` | `/api/modules/exercise-catalog/**` und `/api/modules/athletes/masterdata/exercise-options` | `exercise-catalog-*-service/runtime/options/import*.ts`; `@appbasis/exercise-catalog` |
| Trainingsblöcke | `training-blocks-ui.ts` | `/api/modules/training-blocks/**` | `training-blocks-service.ts`, `training-blocks-access.ts`, `@appbasis/training-blocks` |
| Trainingsplanung | `training-plans-ui.ts` | `/api/modules/training-plans/**` an `trainingPlansHttpResponse` | `training-plans-service.ts`, `training-plans-access.ts`, `@appbasis/training-plans` |
| Trainingsdokumentation | `training-documentation-ui.ts` | `/api/modules/training-documentation/**` an `trainingDocumentationHttpResponse` | `training-documentation-access/group-scope/production-readiness`, `@appbasis/training-documentation` |
| Nützliches / Countdown | `ui.ts` | `/api/modules/countdown[/plan]` | `countdown-access.ts`, `@appbasis/countdown` |
| Statisch / Login / Logout | `ui.ts`, `app.ts`, `pwa.ts` | `/`, `/datenschutz`, `/assets/ulc-app-*.(js|css)`, `/app.(js|css)`, `/api/auth/**` | Identity HTTP, Cookie-Schutz, Netzwerk-/PWA-/Security-Log |

**Wesentliche Unterscheidung:** `worker/youth-area-service.ts` (Zeilen 6–19 und 29–53) sagt ausdrücklich, dass der frühere Kindertraining/Irrgeher-Wochendienst **nicht** durch die neue U12-artige Kids-Anwesenheit ersetzt wird; die Gruppenzuordnungen dürfen nicht still zusammengeführt werden. Beide UI-Abschnitte und die jeweiligen HTTP-Routen sind in `ui.ts` und `index.ts` vorhanden.

## 3. B02 – Abhängigkeits-/Direktreferenz-Inventur

**Mechanisch aus den 7 Einstiegspunkten und anschließend mit den relativen Import-Verweisen sämtlicher 121 Worker-TypeScript-Dateien abgeglichen** `index.ts`, `ui.ts`, `postgres.ts`, `canonical-protected.ts`, `production-protected.ts`, `preview.ts`, `app.ts` und deren expliziten relativen Imports ermittelt:

- 121 `.ts`-Dateien unter `apps/ulc-linz/worker/` (Quelle: GitHub-Dateiliste zum Basispunkt).
- 83 unterschiedliche Dateien sind Einstiegspunkte oder **direkt** von diesen importiert.
- 38 Dateien werden von diesen sieben Dateien **nicht direkt** importiert. **6 davon sind nachweislich transitiv im aktiven Laufzeitgraph eingebunden**: `registration-schedule-policy.ts` (Kalender/Anmeldung), `training-block-usage-ownership.ts` (Plan-Usage), `training-documentation-service.ts` (Doku-HTTP), `training-session-write-actor.ts` und `training-session-write-scope.ts` (Session-Repository/HTTP-Fehler) sowie `user-admin-permission-profiles.ts` (User-Access). **Damit 89 der 121 Worker-TS-Dateien direkt oder transitiv über die sieben untersuchten Wurzeln erreichbar; 32 nicht über diese Wurzeln.** Diese 32 sind **keine Totcode-Menge**: andere Worker-Entrypoints, Operator-/Testpfade, historische und Sicherungsreferenzen bleiben vor B03 zu prüfen. Dynamische Imports, Bundler-Effekte und externe GitHub-Referenzen sind durch diese statische Analyse nicht vollständig belegt.

**Bereits konkret untersuchte indirekte/alternative Gruppen:**
- `lifecycle-service.ts` → `lifecycle.ts`, `scope-persistence.ts`, Training-Subject-History- und Datenschutzpfade; `retention.ts` und `restore-reconciliation.ts` sind geschützte Operator-/Recovery-Bausteine.
- `protected-athlete-erasure-operation.ts` → `t07-identity-owner-follow-up.ts`, `t07-catalog-owner-follow-up.ts`, `t07-exact-session-note-redaction.ts`, `t07-exact-owner-text-redaction.ts`, `t07-eight-owner-reconciliation.ts`, `t07-protected-residual-inspector.ts` sowie Subject-History. **Nicht löschen.**
- `preview-exercise-catalog-runtime.ts` → `preview.ts`, `index.ts`, `postgres.ts` und `exercise-catalog-runtime.ts`; `preview-exercise-catalog-quiesced.ts` und `preview-exercise-catalog-standard.ts` sind alternative Entrypoints, keine Beweise für aktuelle Produktionsnutzung.
- `production-exercise-catalog-standard.ts` ist ein weiterer historischer Entrypoint mit eigenen Production-Optionen. Nicht vom kanonischen Entrypoint direkt importiert; Referenzen aus historischen Workflows/Tests gesondert prüfen.
- `data-export.ts`, `data-export-service.ts`, `data-export-postgres.ts`: Datenschutz-/Export-Verträge, keine aus dem zentralen HTTP-Router unmittelbar sichtbare Export-Route. Kein Löschkandidat ohne Operator- und M5-Vertragsprüfung.
- `training-documentation-service.ts` ist **aktiv transitiv**: `training-documentation-http.ts` importiert den Dienst, dieser `training-plans-service.ts`. Es ist **kein** freier Löschkandidat. Den gemeinsamen `@appbasis/training-documentation`-Pfad daneben nur mit Vertrags-/Regressionstest konsolidieren.
- `exercise-catalog-single-sheet.ts` enthält Excel-Converter/Workbook-Helfer. **Tatsächliche historische Quellverwendung nachgewiesen**: `tooling/ulc-linz-t41-prod-catalog-candidate.mjs:80` liest die Datei und T45/T54 enthalten `exercise-catalog-single-sheet.test.ts` in den Prüfpfaden. Daher **BEHALTEN**; kein freier Löschkandidat.
- `registration-schedule-policy.ts`, `training-session-write-actor.ts`, `training-session-write-scope.ts`, `training-block-usage-ownership.ts` und `user-admin-permission-profiles.ts` sind **über die aktiven Kalender-/Anmelde-, Session-/Schreibschutz-, Plan- und Benutzer-Access-Dateien nachgewiesen transitiv referenziert**; **BEHALTEN**.

### Die 32 außerhalb der sieben Standard-Root-Importgraphen – vollständige Datei-Liste

**4 mögliche alternative Worker-Entrypoints, Einstufung NOCH PRÜFEN (nicht löschen):**
`preview-exercise-catalog-quiesced.ts`, `preview-exercise-catalog-runtime.ts`, `preview-exercise-catalog-standard.ts`, `production-exercise-catalog-standard.ts`.
Bei diesen ist vor einer Entfernung insbesondere nachzusehen, ob ein Build-/Releaseskript, ein früher signierter Blob, eine Rückfallversion oder ein Excel-Vertrag sie verwendet.

**28 Dateien mit ausdrücklicher Erhaltspflicht, Einstufung BEHALTEN (auch wenn sie nicht im Standard-HTTP-Bundle liegen):**
`exercise-catalog-single-sheet.ts` (**historischer T41-XLSX-Quellvertrag**: `tooling/ulc-linz-t41-prod-catalog-candidate.mjs`, Zeile 80; sowie T45/T54-Testpfade),
`athlete-subject-deletion-recovery.ts`,
`data-export-postgres.ts`,
`data-export-service.ts`,
`data-export.ts`,
`lifecycle-service.ts`,
`lifecycle.ts`,
`p3-cross-owner-restore-admission.ts`,
`protected-athlete-erasure-credential-operation.ts`,
`protected-athlete-erasure-operation.ts`,
`protected-lifecycle-credential-operation.ts`,
`protected-lifecycle-operations.ts`,
`restore-reconciliation.ts`,
`retention.ts`,
`t07-catalog-owner-follow-up.ts`,
`t07-eight-owner-reconciliation.ts`,
`t07-exact-owner-text-redaction.ts`,
`t07-exact-session-note-redaction.ts`,
`t07-identity-owner-follow-up.ts`,
`t07-protected-operator-harness.ts`,
`t07-protected-residual-inspector.ts`,
`training-block-erasure-role-readiness.ts`,
`training-block-legacy-rights-cutover.ts`,
`training-subject-history-deletion-postgres.ts`,
`training-subject-history-protected-postgres.ts`,
`training-subject-marked-history-rehearsal.ts`,
`training-subject-privacy-postgres.ts`,
`unstructured-history-readonly.ts`.
Die Einstufung BEHALTEN bedeutet **keine Feststellung aktiver Cloudflare-Nutzung**, sondern konservativen Erhalt expliziter Betriebs-, Quellprovenienz- und Schutzverträge gemäß Betreiberweisung.

**Gesamt:** 4 + 28 = **32**. Nicht zu verwechseln mit den sechs nachträglich als transitiv aktiv nachgewiesenen Dateien; diese gehören zu den **89** erreichten Worker-Dateien.

## 4. Kandidatenliste: ENTFERNEN / BEHALTEN / NOCH PRÜFEN

| Kandidat | Einstufung B01/B02 | Verbindliche Begründung / Bedingung |
|---|---|---|
| `worker/canonical-protected.ts`, `index.ts`, `postgres.ts`, `ui.ts` | **BEHALTEN** | Kanonischer Root, HTTP-/Runtime-/UI-Owner |
| `worker/production-protected.ts` | **BEHALTEN** | Vom kanonischen Root für fail-closed Produktionsmodus importiert |
| `worker/u12-ui.ts` und `youth-attendance-ui.ts` | **BEHALTEN** | Eine U12-Basis plus U14/Kids-Transformationen; aktiv in `ui.ts` zusammengesetzt |
| `/api/modules/kindertraining/sessions` und Wochencontroller in `ui.ts` | **BEHALTEN, später konsolidieren prüfen** | Route direkt vom alten Wochencontroller aufgerufen; eigene wöchentliche Gruppenansicht noch verdrahtet |
| `/api/modules/kids/**` und `/api/modules/u14/**` | **BEHALTEN** | Eigenständige Abschnitte und explizite neue Bereichs-/Gruppenscopes |
| `/app.js`, `/app.css` unversionierte Aliase | **NOCH PRÜFEN** | Aktuell weiterhin im HTTP-Server; nur nach Client-, Service-Worker-, Cache- und Ref-Test entfernen |
| `app.ts` zweite `/api/health`-Route | **NOCH PRÜFEN** | `index.ts` fängt die normale Root-Route vorher ab; Hono-Modul kann aber separat getestet/benutzt werden |
| `preview-exercise-catalog-*.ts`, `production-exercise-catalog-standard.ts` | **NOCH PRÜFEN** | Alternative historische Worker-Einstiege; zuerst alle Release-/Rollback-/Testreferenzen inventarisieren |
| `exercise-catalog-single-sheet.ts` | **BEHALTEN** | T41-Candidate liest den Source ausdrücklich (`tooling/ulc-linz-t41-prod-catalog-candidate.mjs:80`); T45/T54-Regressionsprüfungen nennen den XLSX-Test |
| `training-documentation-service.ts`, `registration-schedule-policy.ts`, `training-session-write-(actor|scope).ts`, `training-block-usage-ownership.ts`, `user-admin-permission-profiles.ts` | **BEHALTEN** | Über Doku-HTTP, Kalender/Anmeldung, Session-Schreibschutz, Plan-Usage und Benutzer-Access transitiv im Laufzeitgraph nachgewiesen |
| `data-export-*.ts` | **NOCH PRÜFEN** | Nicht vom aktiven Standard-HTTP-Root erreichbar; Privacy-/Operator-/M5-Kontrakte erhalten |
| Alte `tooling/ulc-linz-p01..p05-stage-candidate.mjs` | **NOCH PRÜFEN** | In aktuellen K04-/K05-Guards und signierter Provenienz teils ausdrücklich referenziert; historisch ≠ entbehrlich |
| Alte einmalige Actions-/T41-/T52-/T54-/K04-Workflows | **BEHALTEN, alte mutierende Pfade gesperrt lassen** | Historischer signierter Security-/Migration-/Release-Nachweis; niemals blind re-dispatchen |
| `worker/lifecycle*.ts`, `retention.ts`, `restore-reconciliation.ts`, `protected-*erasure*.ts`, `t07-*.ts`, `training-subject-*.ts` | **BEHALTEN** | Löschschutz, Datenschutz, Restore/Re-Deletion, Audit-Herkunft; nicht mit Fachdatenschutz verwechseln |
| Migrationen, Privacy-/Erasure-/Backuphistorie, SHA-Signaturen und Rollen-/Auth-Verträge | **BEHALTEN** | Betriebs-, Vertrags-, Nachweis- und Wiederherstellungsschutz |

**ENTFERNEN: derzeit 0 belastbar freigegebene Dateien.** Das ist kein Scheitern der Inventur, sondern die korrekte Trennung zwischen **Verdachtskandidat** und **bewiesener Nichtverwendung**. B05 muss den Bundle-/Referenzbeleg ergänzen, bevor B03 destruktiv wird.

## 5. Nachzuweisende Punkte und B03-Handoff

1. **B02 offener Endbeleg:** Der *relative statische Importgraph aller 121 Worker-TS-Dateien* wurde gelesen und 83 direkte plus 6 transitive Runtime-Verbindungen ermittelt. **Nicht vollständig** sind externe Referenzen aus `tooling/`, `.github/workflows/`, Tests, Operator-/Recovery-Einstiegen und die tatsächliche Bundler-Reachability (B05). Die übrigen 32 sind deshalb noch keine Löschfreigabe.
2. **B05 erforderlich:** referenzbasierte Negativtests (kein genutzter Import, API, Operator-Rollback, Test oder signierter Blob nutzt den Kandidaten), produktive Bundle-/Routen-/Berechtigungs-Regression und Nachweis, dass alter Browser-/PWA-Cache nicht von entfernten Aliases abhängt.
3. **Konsolidierungsziel B03:** `ui.ts`-/`index.ts`-Monolithen in klare Fach-Owner zerlegen, `youth-attendance-ui.ts`-Stringtransformationen nur kontrolliert ersetzen, aktive U12/U14/Kids-Verträge unverändert erhalten. Den alten Wochencontroller nur nach belegter Funktionsablösung und getrennten Gruppenmodellen entfernen.
4. **Release-Fence:** B01/B02-Dokumentation nicht auf `main` mergen, bevor K05 Production-first Source-Allowlist, einmaliger GO und mögliche parallele B04/B05-Branches abgeglichen sind. Kein CI-/Review-PASS allein autorisiert einen Worker-Upload.
5. **Status:** B01 Funktionspfade **quellseitig aufgenommen**; B02 **121 lokale Worker-TS-Dateien und statische Imports geprüft** (89 in sieben Root-Graphen, 32 außerhalb). Externe Tooling-/Workflow-/Testverwendung und echte Bundle-Nichtnutzung **noch offen**; B03 und jeder Codeabtrag **STOP**.

**Fundstellen:** [worker/index.ts](../../apps/ulc-linz/worker/index.ts), [worker/ui.ts](../../apps/ulc-linz/worker/ui.ts), [worker/postgres.ts](../../apps/ulc-linz/worker/postgres.ts), [worker/youth-area-service.ts](../../apps/ulc-linz/worker/youth-area-service.ts), [worker/youth-attendance-ui.ts](../../apps/ulc-linz/worker/youth-attendance-ui.ts), [K05-Releasevertrag](../../tooling/ulc-linz-k05-production-first-contract.mjs), [Bereinigungs-Issue #864](https://github.com/martinirrgeher-cloud/appbasis/issues/864), [K05-Issue #890](https://github.com/martinirrgeher-cloud/appbasis/issues/890).
