# B42-P3 – alte private M6-Refresh-Schreibpfade entfernen

**Entwurf / Source-only – 13.12.2026.** Dieser Commit setzt B42-P2 [PR #971](https://github.com/martinirrgeher-cloud/appbasis/pull/971) voraus und darf erst nach dessen erfolgreicher Review-/CI-Abnahme und Source-Merge isoliert nach main übernommen werden.

Die zwei historischen eigenständigen M6-Operatoren `m6-ulc-production-runtime-refresh-config.yml` und `m6-ulc-private-production-refresh-deploy.yml` bieten alternative produktive Worker-Upload-/100%-Deploy-Einstiegspunkte neben dem aktuellen geschützten `ulc-linz-production-only-release.yml`. Der bestehende [Production-only-Lauf #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) demonstrierte Preflight/Build/Upload/Deploy/Receipt ohne diese M6-Pfade.

**Entfernt (Source):** die zwei alten manuellen Workflow-YAMLs und ihr spezifischer Workflow-Contract-Test. Übrige Tests, die nur diese YAMLs geprüft haben, werden bereinigt; die M5-Remote-Smoke-Trennung von Cloudflare-Read-/Write-Tokens wandert in die erhaltene M6-Pilot-Smoke-Suite. Der ursprüngliche Helper `ulc-linz-m6-private-runtime-refresh.mjs` und sein State-/Binding-Unit-Test bleiben, da aktuelle M5-Smoke-/T23-Rollback-Workflows sie weiter nutzen. Der `verify:apps`-Aufruf wird auf diesen erhaltenen Helper-Test umgestellt.

**Nicht entfernt:** aktueller Production-only-Release mit Main-/Approval-/Version-/Receipt-Gates, Stage-Update, K2 EU-R2 Backup und Restore, M5 Lifecycle/Retention/Smoke, T23 Rollback, M6 Composition-/Post-Deploy-Smoke, öffentliches Pilot-Ingress **inklusive Notabschaltung**. Kein Wechsel am laufenden Cloudflare-Worker, keine Datenbank-, SQL-, Backup-, ACL-, Secret- oder Traffic-Mutation durch diesen PR.

**Merge-Haltepunkt:** vollständige CI und unabhängiger Review auf finalem SHA, P2-Vorgänger-Merge, Vergleich des unveränderten Main-Sicherheits-/Notfallpfads sowie aktuell erreichbares geschütztes Produktions-Rollback im Incidentfall. Der bestehende T23-Rollback ist historisch gebunden und nicht pauschal als generischer Rückfall-Ersatz anzusehen. Bis dieser Restpunkt geklärt ist, bleibt dieser PR bewusst **Draft/NO MERGE**.

**Nachweis:** Das aktive CI verifiziert weiterhin `tooling/ulc-linz-m6-private-runtime-refresh.test.mjs`, `tooling/ulc-linz-m6-pilot-runtime-smoke-workflow.test.mjs`, `tooling/ulc-linz-m6-pilot-lifecycle-contract.test.mjs` und `tooling/ulc-linz-retired-oneoff-production-releases.test.mjs`. Der neue Retirement-Test verbietet verbleibende Workflow-Aufrufe auf die alten Schreiboperatoren.
