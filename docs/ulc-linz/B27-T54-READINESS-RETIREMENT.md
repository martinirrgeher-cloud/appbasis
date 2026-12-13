# B27 – T54 Bereitschafts-Altlasten und doppelte Preview-Tests

Stand: 13.12.2026. Nur Quellbereinigung, **kein Merge/Deploy/SQL/Providerzugriff** durch diesen PR.

## Nachweise / Basis

- B26 `main`: `dbadd71fc0626e50fa556992da1c98945f20ab97`; Main-CI [#49101075886](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49101075886) PASS.
- Die ANW-03 Production-only-Veröffentlichung [#49100078421](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49100078421) war vorher erfolgreich und hat einen signierten Produktionsbeleg.
- Der aktuelle V2 Production-only Workflow löst die beiden einmaligen T54 Readiness-Abfragen ab. Die alten Prüfungen erwarteten einen historischen T51/T52/v2-Übergang, nicht den aktuellen Stand.

## Entfernt

1. Zwei manuelle, nur lesende Bereitschafts-Workflows T54 Stage/Production (keine Rollback-Funktion).
2. Den nur vom Stage-Bereitschafts-Workflow benötigten Stage-Readiness-Quelltest und dessen Runner.
3. Doppelte Ausführung von drei Preview-Tests in `verify:ulc-e7b9-preview`: jeweils einmalige Ausführung in `verify:generated-preview-migrations` bleibt.
4. Eine redundante T54-Stage-Readiness-Prüfung in CI.

## Bewusst beibehalten

- Beide T54 Stage-Rollback/Guard-Recovery Operator-Workflows samt ihren Prüfungen; ihre Ablösung wird separat anhand der aktuellen Stage-Recovery-Kette entschieden.
- T54 Production-Readiness-Hilfsmodul und seine funktionalen Sicherheitsregressionen: der K04-Produktionsrunner importiert daraus `assertT54ProductionHyperdriveReadback`. Der Test liest lediglich das nun entfernte Workflow-YAML nicht mehr.
- Aktuelle Release-V2-Policies, T23 Production-Rollback, K2 Backup/Restore und sämtliche PostgreSQL-/Auth-/Permissions-/Modultests.
- Keine Änderung am App-Runtime-Code, SQL, Secrets, Rollen, Worker oder Datenbestand.

## Merge-Gates

- PR Main-Base/Scope verifizieren; CI **Quality gate + Identity PostgreSQL E2E PASS**.
- V2 risk classification PASS und Negativregressionen für entfernte Dateien.
- Keine stillen historischen Operator-Abhängigkeiten; bei FAIL Änderungen korrigieren oder Rückbau stoppen.
- Source-Merge ausschließlich nach eigener Freigabe. Kein Deployment.
