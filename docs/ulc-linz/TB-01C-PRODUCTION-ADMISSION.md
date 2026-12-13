# TB-01C – geschützte Produktionszulassung nach B31/B31.1

Stand: 13.12.2026. **SOURCE ONLY; kein Deployment, kein Provider-/SQL-/Rechte-/Secrets-Write.**

## Anlass und tatsächliche Quellkette

Letzte erfolgreiche signierte Production-only Worker-Ausführung: GitHub Actions
[`49120792735`](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49120792735),
Source `7023f2f2a95b00fdb9b4ad757e2282f0df049f3f`. Seitdem exakt:

1. B31 Stage-only canonical release/rollback, PR #937, Squash `56d534ef5d4d060bfdca6bdf7a35c098355a21b1`.
2. B31.1 Stage-only bootstrap correction, PR #941, Squash `d62cfe4f665cf5134a8f7c8eaa0c6d6bb5e11585`.
3. TB-01C gemeinsame Kategorienamen in Trainingsblöcken, PR #940, Squash `935c4a15cabe7c6d7ea88ee52ed292805a04e23f`.

Die Kette wird **nicht** allein aufgrund der Commit-Anzahl oder eines aktuellen Main-CI-PASS zugelassen: Reihenfolge, Squash-Parentage, ursprüngliche PR-Identität, exakte historische Dateipfade/-Operationen, PR-Head, abgeschlossene PR-Checks, Code-Review und Main-Push-CI müssen vollständig nachgewiesen sein. Für den TB-01C-PR wird darüber hinaus der bereits erfolgreiche **historische T50 Source-Policy-Prüflauf** sowie der K03c-Dual-Bundle-Dry-Run am exakten PR-Head geprüft.

## Enger einmaliger Policy-Bridge-Vertrag

Nur **ein weiterer** geprüfter Quell-PR unmittelbar nach TB-01C ist zulässig. Er darf ausschließlich folgende Dateien verändern:

- `tooling/ulc-linz-production-only-release.mjs`
- `tooling/ulc-linz-release-v2-admission.mjs`
- `tooling/ulc-linz-release-v2-admission.test.mjs`
- dieses Betriebsblatt

Jede abweichende Vorgänger-SHA, zusätzliche Merge-Stufe, Änderung an anderen Workflows, eine gelöschte Prüfung, fehlender Reviewer, CI-FAIL oder ein anderer signierter Produktionsvorgänger führt zu **STOP**. Keine generelle Ausnahme für `.github/workflows`, `tooling`, Auth/Privacy, Datenbank oder Produktionslaufzeit.

## Übergabe und Betriebsgrenze

Nach vollständigem PR-/Main-CI/Code-Review-PASS darf ausschließlich der getrennt geschützte Workflow
[`ulc-linz-production-only-release.yml`](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml)
auf dem **dann frisch geprüften** Main-HEAD mit `ULC-PRODUCTION-ONLY-APPROVED` gestartet werden. Kein Rerun eines historischen Deployments. Der Operator-Workflow verifiziert **zur Laufzeit** die aktuell signierte Cloudflare-Produktion, Backup, Auth/HMAC, Neon70/ACL, Stage-Isolierung, Produktionsbindung, Quellparität und First-Attempt-Schutz vor Providerzugriff.

Fachabnahme nach erfolgreichem Release: Kategoriefilter zeigt `Drills` statt `x_...`, Auswahl/Blockeditor funktionieren; bestehende Trainingsblöcke bleiben ihren unveränderten Kategorie-IDs zugeordnet. Stage-Synchronisation ist getrennt.
