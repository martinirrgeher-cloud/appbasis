# B16 – Welle 2: historische CI-Branch-Jobs entfernen (SOURCE ONLY)

**Ausgangsbasis:** Signierte B14.2-Produktion `e323f86a276e83315c9121f21a00b2e4b5635b47`, Deployment-Run #49033551224, neuer Worker `e30ae303-8662-45bc-9c2d-ed3415186e24`.

## Nachweis / Zweck

Die bisherige `.github/workflows/ci.yml` hat 854 Zeilen, 10 exakte Checkout-Aufrufe und 11 `github.head_ref`-gebundene Bedingungen, davon:
- **acht vollständige Build-Jobs** `t19/t18/t17/t16/t15/t14/t13/t11-isolated-...` ausschließlich für fest verdrahtete, historische PR-Branch-Namen vom 04.–05.12.2026.
- **drei T11-Kandidatenschritte** ausschließlich bei `fix/ulc-t11-documentation-manual-group-scope-20261203`.
- Die GitHub-Live-Inventur vom 12.12.2026 meldete **26 offene PRs**; keiner benutzte die fest verdrahteten Branch-Namen.

Diese zusätzlichen Jobs waren keine periodisch laufenden Qualitätstests und wurden in den erfolgreichen Main-CI-Läufen übersprungen (beispielsweise #49033026776). Sie sind nicht der aktuelle Releasepfad.

## Exakter Code-Rückbau

Nur `.github/workflows/ci.yml`, `tooling/ci-exact-head-contract.test.mjs` und dieses Dokument werden geändert. Es entfallen die acht ausschließlich alten Branches zugeordneten Jobs und drei ebenso branchgebundene T11-Schritte. Der Test für **exakte PR-HEAD-Checkout-SHA** passt seine erwartete Anzahl von 10 auf 2 an und kontrolliert weiterhin für beide aktiven Checkout-Jobs die exakte SHA; zusätzlich erzwingt er die Abwesenheit der entfernten Jobs und bewahrt PR-Scope, Quality, PostgreSQL E2E und alle Basiskommandos.

**Nicht entfernt:** alle universell laufenden T11–T29-Regressionsprüfungen im Quality Gate, PostgreSQL-E2E, Testdaten-/Restore-Sicherheit, Backup, Auth, Rechte, Stage/Prod-Workflow oder Source-/Risk-Policy. Die historisch versionsbezogenen Skripte und Tests bleiben in diesem Paket erhalten, weil andere CI-Aufrufe darauf verweisen.

**Sicherheitsgrenzen:** reiner Source-PR, keine CI-Umgehung, keine Datenbank/Secrets/Rollen/Löschung, kein Cloudflare/Neon/Backup/Restore-Write. `.github/workflows/ci.yml` ist protected-source und darf nur mit vollständigem PR-CI, unabhängigem Review und separatem Sicherheits-Source-Merge-GO in main übernommen werden. **Keine Produktivveröffentlichung** durch das Merge. Ein zukünftiger neuer Wartungs-/Source-Checkpoint statt unnötigem Worker-Reupload bedarf eigener unabhängiger Policy-Prüfung/Freigabe.

**Grenze des Nachweises:** Die 723 Testdateien sind inventarisiert, aber nicht pauschal als überholt klassifiziert. Ein historischer Name belegt keine fehlende fachliche Relevanz. Weitere Txx-Tests werden erst nach kontrolliertem Aufrufgraph, Vergleich aktiver fachlicher Guards und unabhängigen Regressionstests entfernt.
