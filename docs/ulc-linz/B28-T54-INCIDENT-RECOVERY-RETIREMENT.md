# B28 – T54-Incident-Rollback und Stage-Recovery zurückbauen

Stand: 13.12.2026. **Quelländerung, kein Deployment, keine Provider-/SQL-Mutation.**

## Befund am B27 Main `5e9dd55a291c9296e5520588fc596dbcb635580a`

1. `ulc-linz-t54-stage-exact-rollback.yml` ist weiterhin manuell dispatchbar, aber der zugehörige Runner akzeptiert ausschließlich die nicht mehr aktuelle Stage-Version `5e7511db-6ca3-4c0c-ae46-7da381264497` und stellt ausschließlich `29f54795-715b-454d-87d5-1a93a87515d9` (T52) wieder her. Zusätzlich bindet er den früheren fehlgeschlagenen Run `48171119307` und verweigert bereits signierte T54-Veröffentlichungen. **Kein allgemeiner Rollback.**
2. `ulc-linz-t54-stage-guard-recovery.yml` kann nur vom signierten T52-Ausgangsstand starten; vor Mutation blockiert es jede bereits vorhandene T54-Stage- oder T54-Guard-Recovery-Signatur. Es baut lediglich den damaligen T54-Fix und kann eine neuere K04-Version nicht wiederherstellen.
3. Die zugehörigen zwei PR-Quell-Policy-Workflows führen ausschließlich Tests dieser alten Operator-Runs aus; sie schützen keinen aktuellen Stage-/Production-Release.
4. Neuere manuelle Stage-Pfade existieren (`ulc-linz-k04-canonical-stage-recovery.yml`, `ulc-linz-k04-stage-fix-release.yml`, `ulc-linz-worker-release.yml`). **Wichtig:** Die K04-Recovery-Pfade sind teilweise selbst incident-spezifisch und stellen *keinen* beliebigen aktuellen Worker-Stand wieder her.

## Maßnahme B28

- Entferne 4 historische Workflow-Dateien (2 manuelle Stage-Operatoren, 2 nur zugehörige Source-Policies).
- Entferne 4 ausschließlich zugehörige Runner-/Testdateien.
- Aktualisiere zentrale Negativregressionen; CI-Prüfung aller verbleibenden Workflow-Dateien auf alte ausführbare Pfade und aller Tooling-Imports.
- Erhalte historische signierte T54-Stage-Guard-Recovery-**Nachweisleser** einschließlich Test: `tooling/ulc-linz-t54-stage-guard-recovery-provenance.mjs`, weil `tooling/ulc-linz-t54-production-readiness.mjs` ihn zur Herkunftsprüfung importiert und aktuelle K04-Tests den Production-Hyperdrive-Nachweis weiterverlangen.
- Behalte aktuellen Production-only V2, K04, K2 Backup/Restore, T23-Production-Rollback und sämtliche PostgreSQL-/Auth-/Modultests.

## Risiko und Folgearbeit

B28 **schafft kein neues generisches Stage-Rollback**. Der derzeitige Standardprozess braucht vor einer solchen Freigabe eine eigene Architektur: exakt signierte vorangehende Worker-Version, kontrollierter Traffic-Switch ohne Upload/SQL, Bindings-/Hyperdrive-Parität, unveränderte Production-Version, Live-API-Smoke, exakte Main-CI-Referenz und Anti-Replay. Das soll als eigenes Design-/Freigabepaket geprüft werden, **kein neuer Workflow auf Verdacht**.

Review-Gates: vollständige PR-CI (Quality Gate + Identity PostgreSQL E2E), Release-V2-Risikoprüfung, separater Source-Check und unabhängiger Review. Source-Merge nur mit gesondertem `B28 SOURCE MERGE GO`.
