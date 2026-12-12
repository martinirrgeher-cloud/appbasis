# B05 – Quellgraph-, Referenz- und Löschschutz (12.12.2026)

**Status: Nur Test-/Dokumentationscode in isoliertem Draft. Kein Merge, kein Release, keine Provider-/Neon-/DB-Mutation.**

## Gegenstand / Ergebnisse
- Basis `main` `d2ed4e2a3210c2caeeb55e18f1c047c2c5ebcfb7`. Die B01/B02-Inventur in Draft PR #892 unterscheidet 89 im untersuchten Standard-Root-Graph erreichbare von 32 nicht über diese sieben Roots erreichten Worker-TS-Dateien. Die 32 sind **keine Löschkandidaten mit Freigabe**.
- Neue automatisierte Testdatei `apps/ulc-linz/test/b05-source-graph-retention.test.ts`: berechnet konservativ den lokalen TypeScript-Importgraph von `canonical-protected.ts` (einschließlich type-only Kanten als *Überapproximation*), sichert aktive `index.ts`-/`ui.ts`-/`postgres.ts`-/U12-/U14-/Kids-/Sicherheits-Imports, prüft die vier alternativen Worker-Entrypoints auf Existenz und getrennte Importwurzel.
- Negative Mutationskontrollen prüfen, dass das Entfernen jedes inventarisierten alten/aktuellen Anwesenheits-UI-, API-, Rechte-, Legacy-Asset- oder Release-Provenienzmarkers die Tests gezielt scheitern lässt. Der alte `/api/modules/kindertraining/sessions`-Wochenpfad und der neue `/api/modules/kids/session`-/U14-Bereich sind nicht austauschbar.
- Externer Quell-Referenzscan über `tooling/`, `.github/workflows/` und `apps/ulc-linz/test/` bestätigt die historischen P05- und T41-Quellverknüpfungen, insbesondere `P05_REVISION` im kanonischen K04-Adapter und `exercise-catalog-single-sheet.ts` im signierten T41-Pfad.
- Die getrennte B04-Produktivmessung in Draft PR #894 ist **Quellvorbereitung, keine Live-Messung**; vorhandene Browserzeiten werden nicht als SQL-Laufzeit interpretiert.

## Einordnung
- Ein TypeScript-Importgraph allein beweist weder, dass ein Cloudflare Worker genau diesen SHA ausführt, noch dass eine Datei in keinem historischen signierten Build, Rollback/Restore-, Operator-, GitHub-Action- oder Browsercache-Vertrag benötigt wird. Die vier alternativen Entrypoints bleiben **NOCH PRÜFEN**.
- Kein `ENTFERNEN`-Pfad ist auf Basis dieses Pakets freigegeben. Keine Produktions-/Preview-Routen, unversionierten `/app.js`-/`/app.css`-Aliase, Datensicherungs-/Privacy-/Migration-/Lösch- oder signierten Quellpfade löschen.
- Beabsichtigte spätere Bereinigung muss den konkreten Verbraucher, die letzte veröffentlichte Bundle-Signatur, alle externen Referenzen, negative Regressionen und einen dokumentierten Rollback belegen. Erst dann eine eng begrenzte eigene Datei-Lösch-PR erstellen.
- B03 Draft PR #893 besitzt seine eigenen U12/U14-Autorisierungs- und Negativtests (finaler Kopf `4547a04a75a9fbb6179c46329ce26f291316a864`). Dieser B05-Draft ist auf `main` gebaut und testet **noch nicht** die kombinierte B03+B04-Änderung. Nach einer später explizit genehmigten Integration ist eine gemeinsame vollständige CI und getrennte Stage-Fachabnahme notwendig.

## Prüfgates
1. App-`typecheck` und vollständige `vitest`-Regression aus der üblichen PR-CI, einschließlich B05-Negativkontrollen.
2. Bereits existierender K03c-Doppel-Wrangler-Build und signierte historische Quellparität auf **exaktem B05-HEAD**; unabhängiger Review.
3. Später: B03-/B04-Branch-Konfliktprüfung, integrierte CI, B05-Quell-/Browser-/PWA-/Rollback-Negativtests und eigenständige Freigaben.

**Kein Merge in den K05 Source-allowlist-Lauf und kein Deployment ohne neue Betreiberfreigabe.**
