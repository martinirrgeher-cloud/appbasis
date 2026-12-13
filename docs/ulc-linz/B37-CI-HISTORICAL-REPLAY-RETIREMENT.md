# B37 – B19 Historical-Replay-Rückbau (SOURCE ONLY)

Stand: 13.12.2026. **Kein Deployment, kein Datenbank-/SQL-/Secrets-Write, kein Merge.** Separater PR auf dem zum Start aktuellen `main`.

## Messgrundlage

Im B36-PR-CI-Lauf [#49140315210](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49140315210) dauerte der B19-Block `node --test --test-concurrency=2` etwa **30 Sekunden** für 45 Tests. Hohe Einzeltest-Laufzeiten in diesem Block:

| Historischer Test | Gemessene Einzeltest-Laufzeit |
|---|---:|
| T54 Production Cutover vollständig aus signierten T51/T54-Bäumen neu bauen | 10,9 s |
| T54 T52-Bäume rekonstruieren | 5,4 s |
| T52 Stage-Candidate rekonstruieren | 5,3 s |
| T52 zwei signierte T51-Bäume rekonstruieren | 4,9 s |
| T42 T29/T38 Stage-Source rekonstruieren (zweimal) | je 4,3–4,4 s |
| T43 T29/T38 Stage-Source rekonstruieren | 4,3 s |
| T52 T51/T52 UI-Rekonstruktion (zweimal) | je 4,3–4,7 s |

Einzeltest-Dauern sind nicht additiv; Node fährt bis zu zwei Dateien parallel. Nicht alle langen Tests waren gleich kritisch.

## Änderungen

- Die zwei ausschließlich historische T42/T43 Stage-Rekonstruktionen prüfenden `*.test.mjs`-Dateien werden **gelöscht**, nicht nur aus der CI ausgetragen. Entsprechende B19-Aufrufe entfallen.
- Aus `ulc-linz-t52-stage-only-release.test.mjs` wird nur der obsolete komplette Candidate-Neuaufbau entfernt. Fail-Closed Release-/Provider-Checks bleiben.
- Aus `ulc-linz-t54-production-cutover.test.mjs` wird nur der vollständige historische T51-Brücke/T54-Final-Neuaufbau entfernt. **Schema-/Privilege-Entscheidungsbaum, v3-Client-Update-Abweisung und Rollback-Fences bleiben.**
- Aus `ulc-linz-t54-option-overlay.test.mjs` wird nur die historische vollständige T52-Rekonstruktion entfernt. **Referenzschutz, Optionenänderung, Berechtigungsgrenzen und Source-Patch-Sperren bleiben.**
- In `ulc-linz-t52-individual-sets.test.mjs` bleiben der **gepinnte T52/v3-SQL-Blob-Nachweis** und die TP-02 Snapshot-Dedup-Prüfung. Drei historische Signed-Source-Replays werden entfernt.
- CI-Schritt heißt nun B37; sonst keine Job-IDs, Job-Abhängigkeiten, Credentials, Release-Freigaben, PostgreSQL-, Typecheck-, Browser- oder Build-Gates verändert.

## Risiken, ausdrücklich nicht gleichsetzen

- Ein historischer signierter Worker-Build ist keine Prüfung des aktuellen Laufzeit-Codes. B37 entfernt eine historische Rekonstruktion, **nicht** das Code- oder Datenbankverhalten.
- Der kanonische `main`-Exercise-Catalog-Client und der historische T43-v3-Stage-Client dürfen ohne gesonderte Funktionsabnahme nicht als identisch angenommen werden.
- Die auf GitHub weiterhin abrufbare Git-Historie und die verbleibenden unveränderten Release-/Restore-Fences werden nicht verändert.
- B36 ([#955](https://github.com/martinirrgeher-cloud/appbasis/pull/955)) ist ein **separater noch nicht gemergter PR**. B37 ist unabhängig, auf neuestem Main erstellt. Gesamteinsparungen dürfen erst nach gemeinsamen kontrollierten Merges addiert werden.

## Prüfgates

1. PR-scope PASS; Quality gate PASS; Identity PostgreSQL E2E PASS.
2. Current Release V2 Read-only Policy PASS.
3. Vorher-/Nachher-Messung am B19-Block und Gesamtlauf unter Berücksichtigung der Runner-Schwankung.
4. Bei Referenzen auf entfallene historische Tests nur veraltete Testlisten aktualisieren; keine Freigabe-/Provider-Gates herabsetzen.

## verify:repo

`verify:repo` bleibt in B37 bewusst unangetastet: Die gemessenen etwa 49 Sekunden umfassen unter anderem ca. 700 `verify:apps`-Tests und Migrations-/Adoptionsprüfungen. Der zusätzliche `m3-preview`-Vitest-Smoke ist zwar bereits im Paket-`test`, `tasks-minimal`-Preview-Smoke hingegen nicht. Das komplette Entfernen von `verify:generated-preview-smoke` würde daher aktive Abdeckung verlieren. Eine spätere, eigenständige Konsolidierung sollte erst die jeweilige Abdeckung der `pnpm -r test`-Skripte nachweisen.
