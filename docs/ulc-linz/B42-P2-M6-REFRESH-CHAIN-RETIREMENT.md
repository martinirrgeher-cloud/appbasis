# B42-P2 – M6 Production Refresh Chain rückbauen

**Source-only**, 13.12.2026 · Base `870872369653ffaa7aa61b39fe67c4959508c7ec`. Keine Ausführung/Deaktivierung eines Live-Providers, keine Secrets-/Backup-/DB-/ACL-/Neon-/Cloudflare-Änderung, kein Stage-/Produktivrelease.

Der alte M6-Pilot-Orchestrator `.github/workflows/m6-ulc-production-refresh-chain.yml` (539 Zeilen) kann über `workflow_dispatch` mehrere M5/M6-Unteroperatoren nacheinander anstoßen. Er ist **nicht** der aktuelle Production-only- oder Stage-Operator. Der geschützte [Production-only-Lauf #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) hat unabhängig davon erfolgreich mit signiertem Receipt und 100%-Trafficwechsel gearbeitet.

**Quellaufrufnachweis:** Alle zum Basiscommit vorhandenen 82 GitHub-Workflowdateien wurden auf den konkreten Chain-YAML-Pfad geprüft: kein fremder Workflow ruft ihn auf. Der aktuelle globale Actions-In-progress-Readback enthielt keinen Chain-Lauf. Die historischen GitHub-Runs selbst werden nicht gelöscht.

**Rückbau:** nur die 539-zeilige Chain-YAML, vier ausschließlich Chain-spezifische Offline-Replaytests und ihren CI-Aufruf entfernen. Der gemischte M6-Pilot-/Smoke-Test behält die positiven Sicherheitsprüfungen für den noch aktiven Einzeloperator, Auth-Origin und Post-Deploy-Smoke. Der Composition-Gate-Test prüft **weiterhin real per jq** sowohl gültige Standalone- als auch historische Chain-Preflight-Receipts gegen den weiterhin aktiven Gate-Filter und verweigert Retention/falsche Pfade. Ein bestehender Retirement-Test sichert die Abwesenheit des alten Orchestrators und die Erhaltung kritischer Operatoren ab.

**Unverändert:** aktueller Production-only-Release, Stage-RELEASE/ROLLBACK, eigener M6-Pilot-Ingress inklusive Notabschaltung, M5-Datenschutz-/Retention-Operator, T23-Rollback, EU-R2-K2-Backup. Die alten M6-Refresh-Config-/Deploy-Schreibpfade werden erst in B42-P3 nach individueller Ersatzprüfung bewertet. Kein funktionaler App-Code geändert.

**Gate:** vollständige PR-CI, PostgreSQL, Risiko, unabhängiger Review und Prüfung gegen den zwischenzeitlich neuesten `main` vor einem Source-Merge. Kein Deploy aus dem Source-PR.
