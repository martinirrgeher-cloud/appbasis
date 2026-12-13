# B32 – historische Preview-Operatoren gezielt stilllegen (Source-only)

**Baseline:** `8b93b54a28a746dec07ba7b408f9a4355da3d146` (13.12.2026), B31 Stage Release, signierter K04-Rollback und B31-Wiederherstellung technisch PASS; signierte v3/70-Preview-Prüfung. Das Paket ist **kein Release** und schreibt nichts an Cloudflare, Neon, PostgreSQL, Secrets oder Backups.

## Bereinigung

Die folgenden acht manuellen, funktionsspezifischen Einmal-Operatoren sind durch den aktuellen Stage-only-Operator bzw. die spätere Preview-Generation überholt; ihre historischen GitHub-Runs bleiben lesbar:

- `.github/workflows/ulc-linz-e6g-c3b-preview-adoption.yml`
- `.github/workflows/ulc-linz-e6g-c3c-preview-cutover.yml`
- `.github/workflows/ulc-linz-e6h-preview-parity.yml`
- `.github/workflows/ulc-linz-e7a5-preview.yml`
- `.github/workflows/ulc-linz-e7a6-preview.yml`
- `.github/workflows/ulc-linz-youth-v14-preview.yml`
- `.github/workflows/ulc-linz-youth-v15-preview.yml`
- `.github/workflows/ulc-linz-youth-v16-preview.yml`

Drei ausschließlich auf diese Workflow-Dateien bezogene Tests werden entfernt; fünf gemischte Tests behalten die echten Schema-/Migration-/Drift- und Fail-Closed-Prüfungen, während nur ihre entfallenen YAML-Vertragsassertions gestrichen werden. Zwei obsolete Einträge verschwinden aus `verify:adoption-contracts`. Der bestehende zentrale Retirement-Test verhindert das Wiederauftauchen aller acht Einstiegspunkte und kontrolliert den Erhalt der kritischen Operatoren.

**Bewusst erhalten:** B31 Stage-only Release/Rollback, Production-only Release, K2 Backup und Restore, geschützte Datenschutz-/Löschpfade, die D4-Preview-Bootstrap-/Push-Recovery-Wege, E6H-Preview-Runtime-Refresh und E7B9-Preview-Gesamtrecovery. Alle historisch relevanten Migrations-SQL-, Readiness-, Postgres- und Runtime-Tools bleiben unverändert. Spätere Löschung dieser Pfade nur nach separatem Aufruf- und Wiederherstellungsnachweis; insbesondere eine alte Workflow-Datei nicht mit einer notwendigen SQL-Migration verwechseln.

## Abnahme vor Source-Merge

- Kein aktiver GitHub-Workflow oder Root-/Workspace-Skript ruft die gelöschten Entry-Point-Dateien auf.
- `pnpm run verify:repo` inkl. Adoption-, Preview-Migrations- und Retirement-Verträgen; Quality Gate, Identity PostgreSQL E2E, Release-V2-Risiko, Review.
- Keine Stage-/Production-Deploys, Migrationen oder Provider-Writes; Source-Merge nur nach eigenständigem GO.
- Nettozeilen und entfallene Workflow-Dateien im finalen PR aus GitHub-Diff bestimmen, nicht aus dieser Vorabplanung schätzen.

## Weitere B32-Prüffälle (ausdrücklich **nicht** entfernt)

Alte manuelle T23-, K05-, Logout-/Class-A-Produktionspfade, K04/K05-Source-Policies und P05-PR-Checks: Die letzte signierte Produktion und aktuelle Quellkette müssen gegen ihre verbleibenden CI-/Recovery-Verträge abgeglichen werden, bevor deren Entry-Points stillgelegt werden. D4- und E4E-Einstiegspunkte können zusätzliche Rebuild-/Recovery-Funktionen besitzen. Keine pauschale Löschung aufgrund ihres Datums.

## B32.2 — zweite Bereinigungswelle: alte Production-/Source-Operatoren

**Basis:** erfolgreicher B32-Merge `dc00b2ca3f6f625728e280bb00565a05d0d0c199` mit Main-CI `#49130125372` (PR Scope, Quality und PostgreSQL E2E PASS). Die aktuelle Produktivversion wurde separat über den geschützten Production-only-Workflow `#49126433675` erfolgreich veröffentlicht; der B31-Stage-Release/Rollback/Restore ist technisch PASS. Der alte K05-First-, T23-Bundle-, Class-A- und Logout-Hotfix-Operator hat damit keinen aktuellen Releaseauftrag mehr. Es werden nur neue GitHub-Dispatch-Einstiegspunkte stillgelegt; signierte historische Releases und Git-Commits bleiben intakt.

Die zweite Welle entfernt folgende sieben historisch gebundenen Einstiegspunkte:

- `.github/workflows/ulc-linz-live-logout-hotfix.yml`
- `.github/workflows/ulc-linz-production-release.yml`
- `.github/workflows/ulc-linz-t23-bundled-production-release.yml`
- `.github/workflows/ulc-linz-t23-production-candidate-offline.yml` (veralteter eigenständiger 46-Dateien-/T19-Rebuild in zusätzlicher PR-CI)
- `.github/workflows/ulc-linz-k05-production-first-release.yml`
- `.github/workflows/ulc-linz-k04-production-source-policy.yml`
- `.github/workflows/ulc-linz-k05-production-first-source-policy.yml`

- Zwei reine YAML-Workflow-Tests entfallen; die tatsächlich weiterhin genutzten Zustands-/Pilotprüfungen in `ulc-linz-live-logout-hotfix.test.mjs` und `ulc-linz-standard-release.test.mjs` bleiben im zentralen Quality Gate.
- `ulc-linz-k05-production-first-source-policy.test.mjs` behält die prüfbaren K05-Vertrags-/Fencing-/Readback-Tests, nicht mehr die Startoberfläche des gelöschten Einmal-Workflows.
- `ulc-linz-t23-production-workflow.test.mjs` prüft weiter den **bewusst erhaltenen** signierten T23-Production-Rollback sowie B31 Stage/aktuellen Production-only-Release, aber keinen historischen T23-Bundle-Upload mehr.
- Der bestehende zentrale Retirement-Test verhindert das Wiederauftauchen aller sechs Entrypoints und schützt den aktuellen Production-only-, Stage-, T23-Rollback- sowie K2-Backup-Operator. Keine neuen Workflow-Dateien.

**Unverändert und sicherheitsrelevant:** aktueller Production-only-Release und Source-Policy, B31 Stage Release/Rollback, T23 Production-Rollback, K2 Backup/Restore, T07-Datenschutz, K04/K05-Quell- und Provenance-Funktionscode, Release-V2-Admission, historische Signaturen, Migrationen, ACL, Neon/Cloudflare-Konfiguration, Backup und Echtdaten. Auch E6H-Preview-Refresh, E7B9-Gesamtrecovery und P05-PR-Checks bleiben.

**Vor Source-Merge erforderlich:** vollgrüne PR-CI inklusive PostgreSQL E2E, Release-V2-Risiko, unabhängiger Review, aktueller `main` ohne Drift und ausdrückliches `B32.2 SOURCE MERGE GO`. Kein Stage-/Produktivdeployment durch diese Quellenänderung. Bei CI-FAIL wird nicht gemergt.

**B32.2 Follow-up:** Der eigenständige historische T23-Offline-Proof (separater PR-Workflow mit T19-Rebuild) wird als siebter entbehrlicher Einstiegspunkt stillgelegt. Die realen T23-Quell-, Rollback- und Stage-/Production-Paritäts-Node-Tests werden ab jetzt im bestehenden zentralen Quality Gate zusammen mit dem erhaltenen Pilot-/Status-Test ausgeführt. Damit geht keine geprüfte Sicherheitsassertion durch Wegfall der separaten CI verloren, und es entsteht kein neuer Workflow.

**B32.2 Review-Fixes:** Die kanonische Originprüfung liest keine entfernte Class-A-YAML mehr, prüft aber weiterhin Production-only-Worker, Runner und Host. Der historische T23-Rollback darf unverändert exakt das gebundene `$RELEASE_SHA:.github/workflows/ulc-linz-t23-bundled-production-release.yml` per `git cat-file -e` kontrollieren; das ist keine Ausführung eines gelöschten Workflow-Entrypoints. Die B19-Retirement-Prüfung lässt nur diese eine präzise signierte Historienprüfung zu, verlangt alle übrigen gelöschten Workflow-Namen abwesend und verhindert ihre Wiedereinführung. Die widersprüchliche B29-Forderung nach dem alten K04-Source-Policy-YAML wurde korrigiert, der K04-Quell-/Signaturschutz im Tooling bleibt.

## B32.3 — vier historische reine PR-Source-Policy-Workflows konsolidieren (NO DEPLOY)

**Basis:** geprüfter `main`-Commit `83cd959da4db70640630aabaae1b77b876b3f999` mit B32.2 Main-CI 3/3 PASS. Nur zusätzliche Actions-Einstiegspunkte werden gestrichen, keine Worker-/App-Runtime und keine SQL-Migration.

Entfernt werden die alten Source-Checks `ulc-linz-p05-stage-source.yml`, `ulc-linz-t45-worker-only-source-policy.yml`, `ulc-linz-permanent-release-source-policy.yml` und `ulc-linz-k03c-parity-source.yml`. Die vier realen offline Node-Regressionsprüfungen (P05 Stage source, T45 Worker-only, signed permanent release und K03c signed parity) laufen weiterhin im **bestehenden** zentralen Quality Gate. Der B19-Retirement-Test sichert den Rückbau; kein neuer Workflow.

Bewusst erhalten bleiben der vollständige K03c-Wrangler-Bundle-Dry-Run, aktuelle Production-only-Release-/Source-Policy, B31 Stage, signierter T23-Rollback, K2 Backup/Restore, T07-Datenschutz, Origin-Audit und E6H/E7B9 Preview. Die älteren M6-Provider-Bootstrap-/Refresh-Workflows bleiben wegen ihren wechselseitigen Prüf-/Providerabhängigkeiten noch separat zu prüfen.

**Separate Origin-Grenze:** altes `appbasis-ulc-linz` ist weiterhin öffentlich erreichbar und zeigt nach read-only Binding-Audit #49132968446 auf eigenständigen Neon-Preview-Kontext; keine Cloudflare-URL-Umleitung oder Provider-Löschung in B32.3.

**Gates:** finaler PR-HEAD, PR-CI 3/3 inklusive PostgreSQL E2E, V2-Risiko, unabhängiger Review, aktuelles main; ausdrückliches `B32.3 SOURCE MERGE GO` vor jedem Merge. **NO DEPLOY / NO SQL / NO PROVIDER WRITES**.

**B32.3 Review-Korrektur:** Die P05-Quellworkflow-Stilllegung ersetzt die sechs isolierten ULC-Vitest-Aufrufe durch den vorhandenen vollständigen App-Testlauf im zentralen Quality Gate. Zusätzlich bleiben die echten `k03-route-contract`-, `k03b-parity`-, `t45-catalog-import-repair`-, T46/T47/T48/T50/T51-Node-Tests im zentralen Job erhalten; T52-Individual-Sets und T54-Sicherheits-/Provenance-Tests liefen dort bereits. Die gebündelten zwölf Node-Suites laufen ausdrücklich mit `--test-concurrency=1`, um temporäre Git-Worktree-Inventare der Signed-Parity-/Provenance-Prüfungen nicht gegenseitig zu beeinflussen. Die alte P05-Artifakterstellung wird nicht als neue Source-Freigabe wiederbelebt.

## B32.4A — einmalige M6-Worker-Erstellung stilllegen (Source-only)

**Auditbasis:** `main` `002674e5a7f6577ea03a69152e239b370f03a7dd`. Der ehemalige manuell ausführbare Workflow `m6-ulc-production-worker-create.yml` konnte ausschließlich einen **noch nicht existierenden, vollständig geschlossenen/undeployten** Cloudflare-Produktionsworker erstmals anlegen. Er ist keine aktuelle Release-, Backup- oder Rollback-Funktion. Seine Git-Historie und ursprünglichen erfolgreichen Runs bleiben erhalten; nur der neue Dispatch-Einstieg wird entfernt.

Die ausschließlich auf dessen altes YAML gerichtete Datei `ulc-linz-m6-worker-create-pagination-regression.test.mjs` sowie sieben rein YAML-/POST-spezifische Tests aus `ulc-linz-m6-provider-state-preflight-workflow.test.mjs` entfallen. **Die echten** read-only Provider-Preflight-, Cloudflare-Request-Schema-/Fail-Closed-Tests sowie Worker-Create-Plan-/Prewrite-/Hyperdrive-/Ressourcen-/Berechtigungs-/Codex-Regressionsprüfungen bleiben im normalen `verify:apps`. Der bestehende zentrale B19-Retirement-Test sichert den Wegfall und die aktuellen Schutzpfade.

**Wichtigster Befund der Folgeanalyse:** `m6-ulc-production-db-binding.yml` ist **nicht nur** ein historischer Erstinstallationsworkflow: Er kann vorhandene Produktions- und Sicherheitslog-Hyperdrive-Bindings mit genehmigten Zugangsdaten erneut abgleichen. Als möglicher kontrollierter Reparatur-/Credential-Rotation-Operator bleibt er **einschließlich seines YAML-Vertragstests** ausdrücklich erhalten. Es gibt keinen nachgewiesenen gleichwertigen Ersatz durch den aktuellen Production-only-Release. Eine pauschale Löschung wäre Funktionsverlust.

Weitere geschützte Operatoren bleiben: aktueller Production-only-Release, B31 Stage, signierter T23 Rollback, K2 Backup/Restore, T07-Datenschutz, Origin-Audit, M6 read-only Provider-Preflight, Ingress-Deaktivierung. Die anderen sechs ursprünglich geprüften M6 Setup-/Refresh-Einstiegspunkte werden nicht angetastet; ihre gemeinsame Concurrency-Sperre bleibt wirksam.

**Betriebsgrenze:** Ein vollständiger Wiederaufbau eines nicht vorhandenen Produktionsworkers benötigt einen neuen separat genehmigten Recovery-Plan, nicht einen beliebigen historischen M6-Erststart. Keine SQL-/Cloudflare-/Neon-/Secrets-/ACL-/Backup-/Trafficwrites oder Worker-Uploads durch diese Source-Bereinigung. Vor Merge CI inkl. PostgreSQL E2E, V2-Risiko, unabhängigen Review exakt auf HEAD und Main-Driftprüfung.

## B32.4B – historische erste private Produktionskonfiguration/Erstdeploy entfernen (NO DEPLOY)

**Abgrenzung:** `m6-ulc-production-runtime-config.yml` akzeptiert ausschließlich einen *geschlossenen/ungepublizierten* Worker mit **null Deployments**. `m6-ulc-private-production-deploy.yml` verlangt ebenfalls einen geschlossenen Worker, null bereits bestehende Deployments und ein einziges zuvor konfiguriertes, undeploytes historisches `ulc-linz-production-runtime-v1`-Release. Der heutige Live-Produktionsworker wurde bereits ausgerollt; diese alten beiden separaten Setup-Actions können weder normale Updates durchführen noch eine produktive Version sicher wiederherstellen. Deshalb nur die beiden Erststart-Dispatch-Einstiegspunkte entfernen; die originale Git-Historie bleibt unverändert zugänglich.

**Testmigration ohne Verlust echter Guards:** Der auf historischen YAMLs basierende `ulc-linz-m6-private-production-deploy-workflow.test.mjs` entfällt vollständig. Der gemischte `ulc-linz-m6-production-runtime-config-workflow.test.mjs` wird als `ulc-linz-m6-runtime-refresh-workflows.test.mjs` fortgeführt: **alle fünf** realen privaten Refresh-, Auth-/Cloudflare-Token- und M5-Security-Smoke-Prüfungen bleiben über das bestehende `verify:apps` aktiv, nur sechs obsolete Erstkonfigurations-Assertions fallen weg. `ulc-linz-m6-pilot-lifecycle-contract.test.mjs` prüft weiterhin die abgeleitete workers.dev-Origin, SHA-/HMAC-Verträge, M6 Composition-/Ingress-Gates und die private Refresh-Binding-Weitergabe **gegen die überlebenden** Quellpfade statt gegen gelöschte Setup-YAMLs. B19-Retirement-Vertrag deckt fehlende Einstiegspunkte, Quellreferenzen und die unveränderten geschützten Workflows ab.

**Unverändert geschützt:** aktueller Production-only-Release mit Source Policy, Stage-Release, T23 Production-Rollback, K2 Backup/Restore, T07-Datenschutz, Origin-Audit, M6 read-only Provider-Preflight, `m6-ulc-production-db-binding.yml` mit wiederholbarer Hyperdrive-/Credentials-Wartung und die gemeinsame `m6-ulc-production-runtime-config`-Sperre. Die verbleibende M6-Private-Refresh-Konfiguration, private Refresh-Deploy, 8-stufige Refresh-Chain, Composition-/Pilot-Ingress-/Smoke-Sicherheitskette bleiben **in B32.4B bewusst** unverändert und werden erst nach integrierter Child-Dispatch-/Evidence-/Recovery-Abgrenzung erneut geprüft.

**Risiko-/Freigabegrenze:** Ein neuer Aufbau eines völlig fehlenden Workers oder einer alten V1-Startkonfiguration benötigt einen separat genehmigten Recovery-Plan; diese Erststart-Operatoren waren **kein** aktueller Disaster-Recovery-Pfad. Keine neue Workflow-Datei oder produktive Runtime, keine Datenbank-/Secrets-/Neon-/Cloudflare-/Ingress-/Backup-/ACL-Mutation und kein Stage-/Production-Deploy durch diese reine Quellbereinigung. Vor Merge finaler CI-PASS, PostgreSQL E2E, V2-Risiko, unabhängiger Review und frische Main-Prüfung; separates `B32.4B SOURCE MERGE GO`.

