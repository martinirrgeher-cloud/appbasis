# B08 – Stammdaten in zwei klar abgegrenzte Controller aufteilen

**12.12.2026 · isolierter Source-only-Draft auf B07 HEAD `ba6eed97a9b1ed3dc7732a63c52227f7298a6f26` · NO MERGE / NO DEPLOY.**

## Ziel

Der große `worker/ui.ts`-Monolith vermischt weiterhin organisatorische Stammdatenbearbeitung, Import, Trainerzuordnungen und Formularzustand mit Countdown, Authentifizierung und Navigation. B08 trennt zwei semantisch zusammengehörige Bereiche aus, ohne das Browser-Ausgabeskript zu ändern.

## Gemachte Änderungen

- `worker/masterdata-catalog-controller-script.ts` enthält die bisherigen 45.572 emittierten JS-Zeichen für Masterdata-Anzeige/Filter, Import-Vorschau/-Anwendung, Traineridentität, Kontakt-/Mitgliedschaftsanzeige und zugehörige Validierungen.
- `worker/masterdata-editor-controller-script.ts` enthält die bisherigen 44.964 emittierten JS-Zeichen für Athleten-/Trainer-/Gruppen-Dialoge, Kontaktpersonen-Editoren, Aktivieren/Deaktivieren und Formularschreibpfade.
- Beide Fragmente werden in `ULC_LINZ_APP_SCRIPT` wieder **exakt vor `openCountdownSettings()` und direkt aneinandergrenzend** eingesetzt. Kein neues selbständig ausführendes Browser-Modul, kein veränderter globaler State, keine neue API oder DB-Abfrage.
- `ui.ts` verkleinert sich gegenüber dem B07-HEAD von **317.698 auf 227.439 Quellzeichen** (−90.259). Gegenüber der B06-Baseline ergeben B07+B08 insgesamt **−156.665 Quellzeichen** im zentralen `ui.ts` – andere Dateien übernehmen diese bestehenden Funktionen.
- Der Test-Fingerprint-Helfer für B07/B08 wurde in `test/helpers/controller-script-fingerprint.ts` kanonisiert und die frühere B07-Testsuite darauf umgestellt, statt die Prüflogik zu duplizieren.

## Prüfvertrag

- `test/b08-masterdata-controller-parity.test.ts` pinnt die aus B07 vor dem Verschieben ausgewerteten Laufzeit-JS-Fingerprints/Längen: Katalog `45572 / ec479905e2d1c343`, Editor `44964 / 9fb1161e42aac064`. Gleiche Reihenfolge, exakt ein Vorkommen der Fragmente im App-Skript, gültige JS-Syntax und Fachfunktionen weiterhin vorhanden.
- B07-Fingerprints `30948 / 64e4ef67daf8f7e1` und `35697 / 1e2a62fe707041b8` müssen nach Umstellung auf den gemeinsamen Testhelper unverändert PASS bleiben.
- Vollständige TypeScript-/Vitest-/Chromium-/PostgreSQL-/Build-CI, P01/P05 sowie K03c-Doppel-Bundle-/signierte T54-Parität müssen auf **genau diesem kumulativen B01–B08-HEAD** PASS sein, plus unabhängiger Code-Review.
- Ein Quell-Refactor verringert weder die dynamischen Browser-Runtime-Zeichen noch die Menge der aktiv notwendigen Funktionen. Dies ist ein gezielter Wartbarkeitsgewinn; spätere echte Dead-Code-Eliminierung erfordert B05-Löschbeleg.

## Nicht verändert

- Keine HTTP-/API-/Rechte-/RLS-/Neon-/SQL-/Backup-/Secrets-/Cloudflare-/Stage-/Produktionsänderungen. Historische One-shot-/Restore-/Privacy-/Migrationsreferenzen erhalten.
- Die getrennten U12-/U14-/Kids-Controller, die ältere Irrgeher-Wochenanwesenheit sowie Selbstanmeldung und Kalender bleiben fachlich vollständig aktiv.
- Keine destruktive Dateilöschung: B05 hat weiterhin 0 sicher nachgewiesene Totdateien freigegeben.

## Nächste technische Vereinfachung

Die größte echte Duplikatlast besteht im zur Laufzeit dreifach generierten U12-/U14-/Kids-Editor; die gemeinsame Instanzbildung mit getrennten Zuständen wird nur nach extra Scope-/Autosave-/Audit-/UI-Abnahme durchgeführt. Weniger Dateien oder einfach deaktivierte Featurepfade sind kein Ersatz für diesen Nachweis.
