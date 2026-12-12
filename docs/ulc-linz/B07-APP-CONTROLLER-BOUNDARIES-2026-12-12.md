# B07 – Controllergrenzen in der ULC-Linz-App (12.12.2026)

**Status: Nur Quellcode-Draft. Kein Merge, keine Stage-/Produktivfreigabe, keine Datenbankänderung.**

## Ausgangslage

Die zentrale `apps/ulc-linz/worker/ui.ts` enthält die gesamte Browser-App als ein zusammengebautes JavaScript-Template, einschließlich komplexer Routinen für Anmeldung, Anwesenheit, Trainingsdoku, Navigation und Stammdaten. B01/B02 und B05 haben ausdrücklich bestätigt, dass viele scheinbar alte Pfade weiterhin für Funktionen, signierte Builds oder Rollback gebraucht werden. Deshalb ist ihre bloße Löschung keine sichere Vereinfachung.

## B07 – tatsächlich umgesetzte Vereinfachung

- Ein zusammenhängender **Selbstanmelde-Controller** von `bootstrapSelfRegistration()` bis unmittelbar vor `bootstrapKindertraining()` liegt jetzt in `worker/self-registration-controller-script.ts`. Enthält Wochenwechsel, Proxy-Anmeldung, Konfliktregeln, Auswahlfenster und zugehörige Datumshelfer. Quelle vor Extraktion: 30.971 Zeichen; tatsächlich emittierte JavaScript-Länge: 30.948.
- Der davon getrennte **Irrgeher-Wochenanwesenheits-Controller** von `bootstrapKindertraining()` bis unmittelbar vor `bootstrapCountdown()` liegt in `worker/irrgeher-weekly-controller-script.ts`. Enthält Gruppen-/Kalenderübersicht, Tagstatus, Speicher-/Konfliktbehandlung und Wochenwechsel; 35.697 JavaScript-Zeichen.
- Die `ui.ts` bindet diese zwei Konstanten an **exakt denselben bisherigen Stellen** in `ULC_LINZ_APP_SCRIPT` ein. Die nachfolgenden gemeinsamen globalen Variablen und Funktionen bleiben dieselben – kein eigenständig geladenes ES-Modul, kein geänderter Browser-Scope, keine neuen HTTP-Abfragen und keine API-Änderung.
- `ui.ts` ist gegenüber dem B06-HEAD um **66.406 Quellzeichen** kleiner. **Die gesamte Codebasis und die ausgelieferte JS-Payload werden dadurch noch nicht kleiner**, denn die Funktionen bleiben fachlich aktiv. Der Mehrwert ist eine klarere Verantwortungsgrenze und weniger Risiko bei künftigen Anpassungen.
- Das bestehende alte Irrgeher-Modul wird **nicht entfernt**: Seine Route `/api/modules/kindertraining/sessions` und der separate neue Kids/U12/U14-Anwesenheitspfad sind weiterhin unterschiedlich und funktional in Verwendung.

## Harte Paritätsprüfungen

- `test/b07-controller-source-parity.test.ts` pinnt die **aus der vorigen B06-Originaldatei ausgewerteten JavaScript-Längen und zwei unabhängigen FNV-32-Prüfwerte** pro Controller: Selbstanmeldung `30948 / 64e4ef67daf8f7e1`, Irrgeher-Woche `35697 / 1e2a62fe707041b8`.
- Der Test bestätigt außerdem, dass beide emittierten Controller exakt einmal im neuen `ULC_LINZ_APP_SCRIPT` aneinandergrenzen, vor `bootstrapCountdown()` und im alten lexikalischen Kontext stehen, das kombinierte Skript syntaktisch gültig bleibt und der frühere Wochen-/CAS-/Proxy-/U12-/U14-/Kids-Code weiterhin vorhanden ist.
- Erwarteter unveränderter Browser-JS-Asset-Hash ist durch exakt gleiche Template-Ausgabe ableitbar; **ein unabhängiger integrierter Build und der vollständige CI-Lauf sind dennoch Pflicht**.
- K03c dual Wrangler Stage/Prod, signierte Quellenparität, P01/P05, TypeScript, Vitest/Node, PostgreSQL, Chromium und unabhängiger Code-/Security-Review auf **exaktem finalen HEAD** erforderlich.

## Nächste Schritte zur echten Reduktion der Komplexität

1. Controller-Auslagerung fachlich absichern und **erst nach separat freigegebenem Source-Merge** die alte große `ui.ts` als Aufgabenstruktur weiter modularisieren. Das ist zunächst Quellordnungs-, noch keine Laufzeitverkleinerung.
2. Danach die mehrfach generierte U12/U14/Kids-JavaScript-Logik (`worker/youth-attendance-ui.ts` setzt `u12-ui.ts` textuell dreimal ein) mit funktionsgleichen, berechtigungssicheren Laufzeitinstanzen prüfen. Deren Zusammenlegung könnte tatsächlich mehrfach ausgelieferten Code reduzieren, birgt aber wegen globalem Zustand und Autosave die deutlich höhere Gefahr.
3. Altcode erst dann gezielt entfernen, wenn das zugehörige Quell-/Build-/Release- und Restaurations-Nichtnutzungsgate dies belegt. B05 gibt aktuell **0 Dateien zur destruktiven Löschung** frei.

**Freigabegrenze:** B01–B06-Draft #897 und eigenständiger B07-Draft; kein Merge/deploy, keine Neon-/Cloudflare-/Roles-/Secrets-/ACL-/Backupänderungen ohne separate Freigaben.
