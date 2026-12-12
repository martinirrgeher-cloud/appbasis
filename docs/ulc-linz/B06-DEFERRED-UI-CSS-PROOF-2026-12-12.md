# B06 – Unbenutzte Ansichts-Styles bis zur ersten Verwendung aus dem Browser-Startpfad nehmen

**Stand:** 12.12.2026 · isolierter SOURCE-ONLY-Draft auf dem geprüften Integrations-HEAD aus B01–B05. **Nicht gemergt, nicht auf Stage oder Produktion veröffentlicht.**

## Motivation und genaue Wirkung

- Die kanonische UI hat bislang vier Fachbereiche umfassendes CSS bereits im Login-/Start-Stylesheet geliefert. Tatsächlich angezeigt wird zuerst nur Login/Start.
- B06 separiert **vier deterministisch versionierte, unveränderlich gecachte CSS-Assets**: `catalog` (Übungen/Optionen), `training` (Blöcke/Planung/Doku), `users` (Benutzer), `youth` (U12/U14/Kindertraining-Editor). Diese Assets werden ausschließlich beim ersten Öffnen der zugehörigen Ansicht angefordert und je Browserseite wiederverwendet.
- Das initiale `/assets/ulc-app-…css` enthält weiterhin Basislayout, Navigation, Countdown, älteren wöchentlichen Irrgeher-Kindertraining-Controller, Registrierung, Netzwerk-/Umgebungshinweise, Trainingskategorien und kritische Querschnittsstile. **Keine JavaScript-API, Worker-/DB-SQL-Route, Berechtigung und kein Trainingsverhalten wurde entfernt.**
- Versteckte erste Ansichten erhalten bis zum CSS-Load einen kleinen Text-Ladezustand, die eigentliche `navigateAppSection()` und der P07-Hintergrund-Autosave werden **nicht** blockiert. Ladefehler versuchen automatisch das komplette bisherige `/app.css` als `no-store`-Fallback.
- Für bestehende/alte Browser-Tabs bleibt `/app.css` weiterhin vollständig im bisherigen Regelumfang und uncachebar; `/app.js` ebenfalls unverändert in seinem URL-/No-store-Vertrag. Hash und Cachepolitik der neuen statischen CSS-Assets sind vom Nutzer-/API-Datenkontext unabhängig.
- Die Client-JavaScript-Bytegröße und die Größe des **Worker-Bundles** werden damit nicht automatisch kleiner. Diese Maßnahme spart **initial übertragene CSS-Bytes**, reduziert Folge-Downloads bei unveränderten CSS-Chunks und verhindert den Start-Download von Modulen, die der Benutzer nicht öffnet. Spätere JS-Modulaufteilung ist gesondert wegen umfangreicher gemeinsamer Lexical-Scope-/CAS-/Autosave-Abhängigkeiten abzusichern.

## Schutznachweise

- `test/k03b-canonical-versioned-assets.test.ts`: geänderter Vertrag: versionierter Start-CSS-Pfad liefert **Core-CSS**, altes `/app.css` liefert **vollständiges CSS**.
- `test/b06-deferred-view-css.test.ts`: tatsächliche Bytes vor/nach anhand des CSS-Strings; strenge Einsparschranke; vier GET/HEAD-Assets mit Fingerprints, `immutable`, `nosniff`, ohne Cookies; fehlende oder manipulierte URLs/POST gesperrt; Ladeverhalten U12/U14/Kids, Planung und Fallback; unveränderte P07-Navigation und gesamte UI-JavaScript-Syntax.
- Bestehende K03/K04/K05-, U12/U14/Kids-, Trainings-, Chromium-/PG-/Backup-/Rollback-/Auth-/CSS-Vertragsprüfungen müssen gegen **genau diesen kombinierten HEAD** vollständig PASS sein. Unabhängiger Code- und Security-Review auf den letzten Commit, danach gesondertes Quell-Merge-GO; kein stilles Stage/Prod-Update.
- Nach einem später separat freigegebenen Stage-Release gezielt Login/Start, U12, U14, Kids, Irrgeher-Wochenansicht, Kalender, Statistiken, Übungen/Optionen, Blöcke/Planung/Doku, Benutzer und PWA-/alte Browsertabs auch bei langsamem Netz fachlich prüfen. Nur dann Produktions-GO.

## Nicht entfernen

- Die vier historischen alternativen Worker-Entrypoints, P01–P05-/T41-/T52-/T54-SHA-Verträge, Migrations-/Privacy-/Restore-/Erasure-/Rollback- und Operator-Dateien bleiben erhalten, solange Referenz-/Release-Nichtnutzung nicht vollständig nachgewiesen ist.
- Die alte `/api/modules/kindertraining/sessions`-Route bleibt aktiv, da der Irrgeher-Wochencontroller sie noch verwendet. Sie ist nicht durch Kids ersetzt.
- B05s `ENTFERNEN=0` bleibt bis zum separaten Löschbeweis unverändert.
