# T23 – Gemeinsamer geschützter Produktivrelease T20–T22 (Vorbereitung)

> **HISTORISCHER AUSFÜHRUNGSPLAN – seit 06.12.2026 überholt:** T23 ist tatsächlich per [Workflow #47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680) auf 100 % Produktivtraffic veröffentlicht und vom Betreiber **4/4 PASS** abgenommen. Die folgenden „noch kein GO / noch keine CI / nur Vorbereitung“-Zeilen dokumentieren den damaligen Vorbereitungszeitpunkt, **nicht** den aktuellen Iststand. Aktueller [Test-/Produktivabgleich](ULC-LINZ-ISTSTAND-PROD-TEST-2026-12-06.md) und [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). **Keinesfalls T23 erneut deployen:** der T23-Preflight erwartet die nicht mehr aktive T19-Version bei 100 %; für Folgereleases neuer, explizit freigegebener Workflow nötig.

Stand: 06.12.2026 · [Zentraler Stand #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## 1. Nachgewiesener Ausgangsstand und offene Live-Prüfung

- T19-Produktivbanner: [geschützter Release-Preflight #47565565814](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47565565814) und [Produktiv-Deploy #47565704590](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47565704590) am 05.12. **PASS**, laut Cloudflare-Version-Readback exakt T19 @ 100 %. Historische, mit dem authentifizierten Cloudflare-Provider signierte Git-SHA: `95c2d9bfdba0ef79683f084acd30498e62cf2211`.
- Nachfolgend ist [T22 Stage-Workflow #47627874112](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47627874112) am 06.12. **PASS**, einschließlich expliziter Prüfung, dass die Produktiv-Cloudflare-Version durch den Stage-Deploy **nicht** verändert wurde. Das ist **kein Beweis**, dass sich die aktive Produktivversion später nie verändert; dafür gibt es einen neuen Provider-Preflight.
- Neon-Read-only-Abfrage am 06.12. auf **Projekt `bold-dew-01343606`**, Hauptbranch `production` (`br-muddy-heart-b1vtydvc`), Datenbank `neondb`: `current_database()=neondb`, **69 öffentliche Tabellen**, Tabellen für Trainingsdokumentation, Revisionen und Trainingsblöcke vorhanden, Rolle `ulc_linz_application` vorhanden. Gelesen wurde über die Eigentümerrolle; das beweist **nicht** selbst die aktuell in Cloudflare aktive Hyperdrive-Bindung oder die Anwendungstabellenrechte. Diese werden im geschützten Provider-Workflow geprüft. Keine SQL-Mutation.
- Im privaten TEST-Worker sind T20/T21/T22 bereits technisch und fachlich gezielt abgenommen (siehe Issue #716). Seine separate Preview-Datenbank, Secrets und die vier Stage-only-Freigabewächter dürfen **nicht** nach PROD gelangen.

## 2. Exakter T23-Quellumfang

Ausgangspunkt ist **nicht** der aktuelle Main-Worker, sondern die mit T19 belegte historische produktive Quelle: `assembleUlcT19Source()` (46 historisch gepinnte Worker-Dateien und Begleitdateien).

Darauf ausschließlich drei unveränderte und in Stage geprüfte UI-Patches anwenden:

| Funktion | Geprüfter T19-Blob | Erwarteter geprüfter Ziel-Blob |
| --- | --- | --- |
| T20 Übergabe Plan → Dokumentation (Busy/Rollen-/Gruppenkontext, tatsächliches Day-GET-Resultat) | `154cdf739ba4077c6a3bccd88af988fea948902e` | `d21ce04b835654343407696f2f5480a43ce3c499` |
| T21 ungespeicherte Rechteänderungen im Dialog (T18-Root-Ausblendung bleibt) | `61155b7021b1da87cb918a100d3587b4ccb17485` | `a292d29a69a6d0d2bb5f5b639dda12ab1538739a` |
| T22 Trainingsblöcke: Gruppe/Kategorie direkt sichtbar, Status einklappbar | `b34e21553ed032bf1acb896829d64bd77bbf0f14` | `627b9676e7728005b00dd86b20ba6a0cbcbc813a` |

`tooling/ulc-linz-t23-production-release.mjs` validiert die drei Original-Blobs, genau **14** eindeutig vorkommende UI-Textstellen, drei vollständige Ergebnis-Blobs und die unveränderte produktive SQL-Readiness-Quelldatei `9002bfa03485014a548de3a76e3249f822a7d860`. Falsche Ausgangsversion, zusätzliche/fehlende Patchstellen oder Stage-only-Freigaben werden **fail closed** verweigert.

**Verboten:** unkontrolliertes `main` → `wrangler deploy`, Stage-Quellpaket nach Prod kopieren, Datenbanken umhängen, Migrationen, Secrets ändern, Produktionsbenutzer bearbeiten, generischer Release ohne Version-Readback.

## 3. Geschützter Freigabepfad – noch KEINE Freigabe zur Produktion erteilt

Manueller [T23 Production Release](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-t23-bundled-production-release.yml). Dieselbe GitHub-Environment `m4-dr`, Auth-/Neon-/Hyperdrive-/Routen-Fingerprints und Concurrency-Lock wie der tatsächlich erfolgreich durchgeführte T19-Release.

1. **Vorbereitung auf PR:** isolierter Full-Source-Build, 3/3 Patches mit SHA, Typecheck, ULC-Regression, vollständige Repo-Quality-/PostgreSQL-CI, unabhängiger Codex-Code-Review des exakten PR-Heads; danach ausschließlich Release-Code/Workflows/Doku mergefähig. Kein Worker-Deploy durch Merge.
2. **Read-only Cloudflare-Preflight:** auf aktuellem `main`, `mode=preflight`, `confirmation=CHECK-ULC-T23-BUNDLE`, `expected_head_sha`=aktuelle vollständige Main-SHA. Prüft original T19 @ exakt 100 %, vollständige HMAC-Release-Provenienz, bestehende Routen, aktuelle Produktionsversion und bindende Auth-/Hyperdrive-/Origin-Konfiguration. Der Preflight darf **keine Version hochladen** und **keinen Traffic verändern**.
3. **Produktiv-GO separat:** **erst nach ausdrücklichem Betreiber-GO** in diesem Chat und PASS des Provider-Preflights, kein automatisches Deployment. Danach `mode=deploy`, `confirmation=DEPLOY-ULC-T23-BUNDLE`, gleiche aktuelle Main-SHA sofern unverändert. Rekonstruktion aus T19 plus nur UI; neue Version zunächst ohne Trafficwechsel hochladen; exakte Bindings und unveränderte aktive T19-Version verifizieren; dann einmalig auf 100 % deployen; Cloudflare-Provider- und öffentliche HTML/JS/Privacy/API-Gates verpflichtend. Bei jedem Drift abbrechen.
4. **Falls Upload erfolgreich, Trafficwechsel aber noch nicht durchgeführt:** `mode=resume` mit `RESUME-ULC-T23-BUNDLE` ausschließlich nach Untersuchung und mit gesonderter Freigabe. Der Workflow sucht exakt **eine** mit unveränderten Fingerprints signierte Kandidatenversion, kontrolliert unveränderten T19-Livestand und Bindings und schaltet erst dann um. Kein zweiter Upload.
5. **Nach Prod-Deploy:** Kanonische [Produktiv-App](https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/) mit normalem Admin in realem Browser prüfen: Login, **PRODUKTIV**-Banner, T20 Plan→Doku/Autosave, T21 Modulrechte nur ändern+abbrechen, T22 Gruppen-/Kategoriefilter, Abmelden ohne Modulrechte, datensparsame `/datenschutz`-Anzeige. Nur diese gezielte Abnahme als PASS/FAIL dokumentieren, keine breitere Compliance-Abnahme behaupten.

## 4. Rückfallweg – separat freigabepflichtig

Ein eigenständiger manueller [T23 Production Rollback](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-t23-production-rollback.yml) steht bereit, **nicht** automatisch aktiviert. Bedienung ausschließlich nach separatem Betreiber-GO: `expected_head_sha` = aktuelle Main-SHA, `release_sha` = tatsächlich deployte T23-Main-SHA, `confirmation=ROLLBACK-ULC-T23-BUNDLE`.

Der Rückfallworkflow verifiziert mit Cloudflare vorab, dass **genau die signierte T23-Version bei 100 %** aktiv ist und die ursprüngliche signierte T19-Version noch verfügbar ist; er liest beide Versionen und ihre **identischen Anwendung-/Security-Log-Hyperdrive-Bindings** und muss bei fremder Version, Versionssplit oder Routenänderung **abbrechen**. Kurz vor dem Wechsel prüft er den aktiven Providerstand nochmals. Danach schaltet er ausschließlich die schon existierende T19-Version via `wrangler versions deploy <T19-Version>@100%` wieder frei. Er installiert **keinen neuen Worker**, erstellt kein Backup, ändert keine Benutzer, Secrets oder Daten. Der nachgelagerte Provider-/Login-HTML-/Datenschutz-/API-Check muss PASS sein; authentifizierter Login ist danach separat zu prüfen.

Ein Rollback schaltet **nur Code/Cloudflare-Version** zurück. Es löscht keine von Nutzern zwischenzeitlich gespeicherten Daten. Da T23 keine SQL-Migration und keine neuen Tabellen mitbringt, ist dieses Versionsrollback als vorrangiger Rückfallweg vorgesehen. Bei einem Produktionsproblem vor Durchführung der separaten Freigabe keine Eigenaktion ausführen und keine Schutzprüfung umgehen.

**Stand:** Release-Code und Workflow müssen noch CI/Review/Preflight durchlaufen. Kein T23-Prod-GO aus „mach das“ ableiten: Der Auftrag lautet *vorbereiten und absichern*, nicht sofort veröffentlichen.
