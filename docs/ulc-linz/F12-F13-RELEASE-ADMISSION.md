# F1.2/F1.3 – einmalige Production-Source-Zulassung

Stand 14.12.2026 · **Source-only**, kein Merge/Deployment mit dieser Dokumentation.

## Herkunft

- Letzter signierter Live-Stand: Release [#49169550786](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49169550786), Main `9789e44f6b7e336356347c741438ae45458e9b7c`.
- Exakt nächster Main-Commit: [#980](https://github.com/martinirrgeher-cloud/appbasis/pull/980), `84339673d7702c9c9dd865f7bb952722b3e274e4`, finaler PR-HEAD `e372257c0421875b579416f7363de0fab74d0163`.
- Source-PR-CI #49171401719 **PASS**; Main-CI #49216383097 **PASS**. Exakt neun Frontend-/Testdateien, einschließlich der weiterhin geschützten `worker/ui.ts`. Gesamtrisiko **CRITICAL**.

## Begrenzter Review-Nachtrag

- Independenter Bot-Review ohne Findings bezieht sich auf den vorherigen PR-HEAD `58fd46e120f8972e532201fc85dcfdb5dea65a21`, **nicht** auf den finalen HEAD.
- Ein exakter Compare muss genau einen Nachfolgecommit nachweisen, der ausschließlich zwei bestehende Test-Fixtures (P07 und U12) und eine einzige Hinweistextzeile in `worker/ui.ts` ändert. Das ist eine explizite enge Ausnahme, kein allgemeiner Verzicht auf finalen Review.
- Jeder andere Commit, weiterer Sourcepfad, unklarer Review, fehlender PR-/Main-CI-Gate oder anderer signierter Live-Stand führt zu STOP.

## Produktionszulassung

Nur **ein** neuer Source-Policy-PR mit exakt sechs geprüften Dokumentations-/Prüfdateien darf nach #980 folgen. Dieser benötigt **vollständigen unabhängigen Bot-Review auf exakt seinem finalen HEAD**, vollständige PR-CI, Risk-, geschützte Source-Policy- und neue Main-CI-Prüfung. Das Release darf erst mit ausdrücklichem **F1.2/F1.3 PRODUCTION GO** gestartet werden.

Geschützte V2-Production-Workflow-/HMAC-/Backup-/Hyperdrive-/Provider-/Cloudflare-/Traffic-/Recovery-Grenzen bleiben unverändert. Kein SQL, keine Secrets, keine Provider- oder Workflowänderung. Bei Main- oder Live-Drift erneut STOP; niemals einen alten fehlgeschlagenen Deploy-Run wiederholen.
