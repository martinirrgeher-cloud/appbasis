# ULC Linz – T21 Benutzerverwaltung (nur Testversion)

Stand: 06.12.2026 · Zentrale Aufgabenliste: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## Iststand (kein neuer Code dafür)

Die Benutzerverwaltung hat bereits **Statusfilter, Sperren, Entsperren, Reaktivieren, Passwortreset, Rollenvorlagen und Modulrechte**. Es existiert bereits eine exakt auf das technische Konto zugeschnittene **Listen-Ausblendung** im veröffentlichten T18-Quellstand:

- In `tooling/ulc-linz-t18-user-admin-release.mjs` sind die T18-Änderungen an `apps/ulc-linz/worker/user-admin-ui.ts` belegt. Der technische Bootstrap-Nutzer `ulc.production.admin` wird **nur** aus Benutzerliste, Suche, Statusfiltern und Zähler entfernt; das tatsächliche Konto bleibt zur technischen Wiederherstellung bestehen.
- T18-Source `releases/ulc-linz/t18/reviewed-live-user-admin-ui.ts`, Git-Blob `61155b7021b1da87cb918a100d3587b4ccb17485`, ist der **reale Ausgangsstand des rekonstruierten T19/T20-Stage-Workers**. `main` enthält eine andere historische UI-Variante (Blob `3974874187a01f077483094bbb00032ed0c13a35`). Diese nicht austauschen.
- Benutzerkonten- und Rollenänderungen sind **nicht** Teil von T21; weder User-Sperrung noch Löschung oder Rechteentzug wird ausgeführt.

## Neue T21-Verbesserung

Im bestehenden **Modulrechte-Dialog** zeigt ein Statusfeld die Anzahl geänderter, noch nicht gespeicherter Modulberechtigungen. Die Schaltfläche „Speichern“ bleibt bei null Änderungen gesperrt. Durch Auswahl einer vorhandenen Rollenvorlage wird die Anzeige ebenfalls sofort aktualisiert. Gesperrte bzw. rollenbedingt unveränderbare Module bleiben deaktiviert.

Die bestehende T18-Ausblendung des technischen Administrators wird exakt beibehalten, **nicht** durch eine weitere Filterlogik ersetzt. Die bereits abgenommene T20-Trainingsplan→Dokumentations-Übergabe bleibt in der Testversion enthalten.

## Technische Sicherheitsgrenzen

- Der T21-UI-Patch wird ausschließlich in der **isolierten Stage-Worker-Rekonstruktion** auf die **tatsächliche T18-Basis** angewendet. Exakt **8** einmalige Textanker und die vollständigen alten/neuen Git-Datei-Hashes werden validiert. Neuer Ziel-Blob: `a292d29a69a6d0d2bb5f5b639dda12ab1538739a`. Unbekannte oder nicht eindeutige Änderungen führen zum Abbruch.
- Geschützte `main`-Quelldateien `apps/ulc-linz/worker/user-admin-ui.ts` und `apps/ulc-linz/worker/training-documentation-ui.ts` bleiben unverändert. Kein SQL, kein neues Status-API, keine Secrets, keine Login-/Session-Mutation.
- Stage-Workflow `.github/workflows/ulc-linz-t19-protected-stage-release.yml` rekonstruiert T19 + vier Stage-Identitätswächter + T20-Doku-Patch + T21-Rechteanzeige. TypeScript, Vitest, Git-Blob-SHA, Neon-Stage-Preflight und Live-HTML/JavaScript-Smoke müssen PASS sein. Produktionsversion wird vor/nach Stage geprüft.
- Nach PR-CI/Codex/Review, Merge und erfolgreicher Main-CI: **ein** geschützter Stage-`deploy` auf `main`, Bestätigung `DEPLOY-ULC-T21-STAGE`, `expected_head_sha` = aktuelle Main-SHA. Kein separates Preflight nötig.
- **Produktivumgebung bleibt unverändert.** Für eine spätere Produktionsübernahme ist ein getrenntes, auf den echten Provider-Livestand gebundenes Release erforderlich.

## Gezielte Abnahme auf Android

In der Test-App die Benutzerverwaltung öffnen: Das bestehende technische Konto soll weiterhin nicht in der Liste erscheinen. Ein normales Konto (etwa `ulc.admin`) muss weiterhin zugänglich bleiben. Unter „Rechte“ ein editierbares Modul testweise ändern: Hinweis auf **eine ungespeicherte Änderung** prüfen; Änderung **abbrechen**, damit nichts gespeichert wird. Die Schaltfläche „Speichern“ darf ohne Änderung nicht aktiv sein. Vorhandene Rollenvorlagen weiterhin auswählbar. Danach optional T20-Doku-Übergabe und Abmelden als Regression.

Eine grüne CI ist **keine** eigenständige Handy-Fachabnahme. PASS/FAIL und Run-Link in Issue #716 dokumentieren.
