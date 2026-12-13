# B32.5C – historisches M3-Readiness-Wrapper-Retirement

**Befund am Ausgangsstand:** `main` `61e1e7d354b38a4ec2d21bef476c7d65ed9a1fd7`, 83 YAML-Workflows. Der nur manuell auslösbare `m3-preview-execution-readiness.yml`-Preflight wurde laut GitHub-Actions-`workflow_dispatch`-Inventar im Zeitraum August–Dezember 2026 **einmal am 16.08.2026** aufgerufen. Er führte eine reine Bestands-/Credentials-Prüfung durch und stellte weder Datenbankmigration, Worker-Deploy noch Restore bereit.

## Konkrete Bereinigung

- Retire den alten eigenständigen Readiness-Eintrittspunkt und sein ausschließlich dazu gehörendes Kombinationsskript sowie zwei eigene Testdateien. `ci.yml` behält stattdessen einen **dauerhaften fail-closed Retirement-/Schutztest**.
- Die spezifischen Root-Admin-, Smoke-Principal-, Hyperdrive-, Worker- und Deploy-/Acceptance-Prüfungen laufen bereits über `verify:generated-preview-deploy` als Teil von `verify:repo`; diese fachlichen/technischen Vertrags- und Credential-Tests bleiben **unverändert**.
- Acht separat manuell freizugebende M3-Preview-Operatoren bleiben erhalten: Datenbankmigration, Hyperdrive/Worker/Initialversion-Erstanlage, Root-/Smoke-Admin-Erstellung, Deploy und Post-Deploy-Acceptance. Insbesondere bleibt der **Post-Deploy-Smoke-Wiederanlauf ohne erneuten Provider-Deploy** möglich.
- Dies ist eine **AppBasis-M3-Test-/Demo-Preview**, kein ULC-Produktivservice. Eine pauschale Löschung der 22 M3-/Generated-/Reference-Workflows würde Plattform-/Neuinstallationsfähigkeiten entfernen und ist nicht belegt.

## Grenzen & Nutzen

- Erwartet: **83 → 82** Workflow-Dateien, kein neues Runner-Job, ein manueller Alt-Operator weniger. Exakte Nettozeilen erst nach PR-Diff zählen.
- **CI-Beschleunigung:** gering bzw. nicht nachgewiesen; die entfernten Prüfungen waren wenige kurze Tests und der Preflight selbst lief nicht auf jedem PR. Kein messbarer Produktions-Performance-Effekt.
- **M4 bleibt geschützt:** M4-R2-Backup-Evidence sowie externe M4-Backups liefen am 13.12. tatsächlich; K2 ist eine separate ULC-Produktions-Backupkette. Keine dieser Schutzketten ändern.
- **M6 bleibt geschützt:** aktuelle signierte Production-only-Release-/Stage-Update-/T23-Rollback-Kette sowie M6-Recovery-Operatoren bleiben unangetastet.
- Keine SQL-, Provider-, Cloudflare-, Neon-, R2-, ACL-, Geheimnis-, Deployment-, Daten- oder Produktivmutation. Nur Source-Änderung; Source-Merge erst nach finalem PR-CI/Review und Main-Driftcheck.

**Nächste Auditfrage:** historische M3-/Generated-/Reference-Workflows nach belegtem Neuaufbau- und Plattformbedarf getrennt bewerten; danach kritischen Pfad der Quality-Gate-/PostgreSQL-CI anhand der Schrittzeiten optimieren. Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).
