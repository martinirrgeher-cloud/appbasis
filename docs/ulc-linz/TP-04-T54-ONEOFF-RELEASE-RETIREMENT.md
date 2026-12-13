# TP-04 – historische T54-Einmal-Releaseprogramme vollständig zurückbauen

## Ist-Stand / Grenze (Main `002674e5a7f6577ea03a69152e239b370f03a7dd`)

T52/T54 umfasst rund 305 KB historisches Tooling, aber der aktuelle
Produktiv- und Stage-Release wird ausschließlich über die geschützten
permanenten Worker-Workflows durchgeführt. Die alten T54-One-Shot
Stage-/Production-Workflows sind bereits in früheren B-Paketen entfernt.
Aktuell weiterhin benötigte Programme sind die T54-**Readiness-**,
**Provenance-** und **Cutover-/Rollback-**Verifikationen sowie der
T52-Stage-Kandidaten-Assembler als Offline-Quelle für die T54-Provenance-
und Regressionstests; diese bleiben ausdrücklich erhalten.

## Bereinigung TP-04 (SOURCE ONLY)

Die folgenden sieben historischen Einmal-Release-/Fixture-Einstiege mit
zusammen **75.398 Bytes** werden gelöscht:

- `tooling/ulc-linz-t54-stage-only-release.mjs` (20.387 Bytes)
- `tooling/ulc-linz-t54-stage-only-release.test.mjs` (6.157 Bytes)
- `tooling/ulc-linz-t54-production-release.mjs` (32.319 Bytes)
- `tooling/ulc-linz-t54-production-release.test.mjs` (9.718 Bytes)
- `tooling/ulc-linz-t54-option-offline-check.mjs` (1.704 Bytes)
- `tooling/ulc-linz-t54-production-offline-check.mjs` (3.071 Bytes)
- `tooling/ulc-linz-t54-signed-test-fixtures.mjs` (2.042 Bytes)

Die letzte historische Fixture-Hilfe aus TP-03 verliert mit den zwei
entfernten T54-Stage/Offline-Consumern ihre letzte ausführbare Nutzung;
daher wird auch sie gelöscht. Die drei **aktiven kanonischen T54-Fachtests**
in `apps/ulc-linz/test/k03b-t54-*.test.ts` bleiben unberührt.
Die vormals nur den gelöschten Releaseprogrammen zugeordneten Quelltext-
Tests entfallen aus dem zentralen CI-Aufruf. Die unveränderten
T52/T54-Readiness, Signatur-, Stage-Evidence-, Rollback-, SQL-
und PostgreSQL-Sicherheitsprüfungen laufen weiter.

Der SHA-gepinnte, ausschließlich additive T52-v3-SQL-Test wurde aus dem
gelöschten T54-Release-Test in die weiterhin zentral ausgeführte
`tooling/ulc-linz-t52-individual-sets.test.mjs` übernommen. Ein
neuer Negativtest im zentralen Retirement-Suite liest alle aktuellen
Workflow- und JS-/TS-Konfigurationsquellen ein und lehnt jegliche
Wiedereinführung von Import-/Dateireferenzen auf die gelöschten Tools ab.

## Sicherheit und Freigabe

- Nur Quelltextlöschungen und Offline-Test-/CI-Anpassungen.
- Kein aktiver Worker- oder Modulcode, kein Deployment, keine SQL-Ausführung.
- Kein Schema, keine Berechtigungen, keine Secrets, keine Backups,
  keine geschützten Release-Workflows, keine Traffic-Änderung.
- Historische signierte Git-Objekte und Release-Provenance bleiben unverändert.
- CI, unabhängiger Review und eigenes `TP-04 SOURCE MERGE GO` vor Merge.
- **TP-01 Produktivfreigabe bleibt ausdrücklich separat.** Der vorhandene
  V2-Produktiv-Release-Adapter muss die reale, längere Main-Mergekette
  vor einem späteren Deployment weiterhin gegen einen echten signierten
  Produktionsbaseline-Receipt verifizieren.
