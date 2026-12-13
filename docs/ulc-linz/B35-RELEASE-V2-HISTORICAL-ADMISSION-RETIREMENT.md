# B35 – Historische B14–B25-V2-Release-Admission endgültig entfernen

**Stand:** 13.12.2026 · Source-only · **kein Stage- oder Produktivdeployment, keine SQL-/Cloudflare-/Neon-/Secret-/Backup-/ACL-Änderung.**

## Anlass und belegte Grenze

B33 hat den alten B14.1/V1-Fallback stillgelegt, B34 die B26–B31-One-shot-Verträge. Im aktuellen Hauptzweig blieben noch ausführbare **B15-V2-Bootstrap-, B14.2-Recovery-, B16-Retirement-, B18/B20/B21-Source-Bridge- und ANW03/B25-Policy-Recovery-Ausnahmen**. Diese Ausnahmefreigaben vergleichen historische PRs, Hashes, alte fehlgeschlagene Run-IDs und teilweise komplette Dateistatuslisten. Sie sind nach Abschluss der damaligen signierten Veröffentlichungen weder allgemeiner Sicherheitsschutz noch eine Wiederherstellungsfunktion; eine erneute Freigabe über alte Baselines ist unzulässig.

Die historisch dokumentierte letzte erfolgreiche Production-only-Signatur (13.12.2026, [Run 49126433675](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49126433675)) belegt den Quell-SHA `8b93b54a28a746dec07ba7b408f9a4355da3d146`. Der Runner liest bei jeder späteren Freigabe weiterhin **den jeweils neuesten echten, vom GitHub-Bot signierten LIVE-Deployment-Receipt**, einschließlich Status, Run, Jobs, Live-Konfiguration, Backup und Ursprung; dieser SHA wird **niemals aus dieser Datei als Freigabewert übernommen**.

## Entfernt (Source-Code und Test-Fixtures)

- `tooling/ulc-linz-v2-source-chain.mjs`: gesamte veraltete B18/B20/B21/ANW03-Einmalfreigabe-Implementierung.
- `tooling/ulc-linz-v2-source-chain.test.mjs`: ausschließlich auf jene historischen Erfolgs-/Fehlversuche zugeschnittene Freigabetests.
- `tooling/ulc-linz-release-v2-admission.mjs`: alle B14.2/B15/B16-Hash-/PR-/Pfade-Ausnahmen und B18–B25-Bridge-Auswahl. **Keine** neue CRITICAL-Whitelist.
- `tooling/ulc-linz-production-only-release.mjs`: die zugehörigen historischen GitHub-PR-/Review-/Run-Abfragen einschließlich B14.2-Preprovider und B21-Anwesenheits-Recovery.
- `tooling/ulc-linz-release-v2-admission.test.mjs`: positive historische Einmal-Freigabe-Fixtures gestrichen, **negative Replay-/Protected-Path-Tests und aktive Signatur-/Review-/CI-/Provider-Fences behalten und ergänzt**.

## Unverändert sicherheitsrelevant

- Der Runner liest und prüft den **neuesten signierten Production-Receipt** inklusive tatsächlicher GitHub-Deploymentstatus- und Run-Jobs, nicht aus alten B14–B25-Konstanten.
- **Ein** unabhängig begutachteter, vollständig grüner und mit Main-CI belegter Source-Squash nach dem letzten signierten Receipt darf einen **nicht-kritischen**, wirklich ausführbaren App-Change ausliefern.
- Alternativ bleibt ausschließlich die **eng begrenzte Wartungssequenz** aus geprüften, ausschließlich hinzugefügten/geänderten ULC-App-Tests und ULC-Dokumentation mit anschließender sicherer **FAST/STANDARD**-App-Änderung, unter linearer Git-Ancestry, individuellen PR-Gates, unabhängigen HEAD-Reviews und Main-CI.
- **`D`**, Workflows, Release-Tooling, SQL, Auth/Rollen, R2/Backup, Privacy oder andere `CRITICAL`-Pfade erhalten dadurch **keine Freigabe**. Erforderliche Provider-/Stage-/Backup-/Restore-/Traffic-/Source-Fences bleiben.
- Alle bisherigen PRs, Git-Commits, Actions-Run-Belege, historischen Signaturen, freigegebenen Production-Builds und echten Restore-/Rollback-Operatoren bleiben erhalten. Nur die **ausführbaren historischen Ausnahmeprüfer und ihre positiven Replay-Tests** werden gelöscht.
- Die beibehaltene `tooling/ulc-linz-scoped-production-lifecycle.test.mjs` ist weiterhin eine aktive Sicherheitsregression (B25-geschichtlicher Name, aber weiterhin aktuelle Auth-/Cleanup-Prüfung).

## Wichtige Grenze für künftige Releases

Der nach dem letzten signierten Live-Receipt angesammelte Source-Diff enthält bereits Bereinigungen B32–B35, TP-02/03/04 und geschützte Workflow-Löschungen. B35 **autorisiert keinen Release dieses kritischen kumulierten Diffs**. Vor einem neuen Production-GO ist eine neue, eigenständige und unabhängig geprüfte Quellenfreigabe erforderlich, statt den signierten Receipt umzudeuten oder eine historische Whitelist wieder einzubauen.

## Erforderliche Prüfschritte

- PR-CI: PR-Scope, Quality Gate (einschließlich verbliebener V2- und Datenschutz-/T10-Security-Tests), Identity PostgreSQL E2E.
- PR V2-Risikoprüfung, geschützte Production-only-Source-Policy (NO PROVIDER), unabhängiger Review exakt auf letztem PR-Head, keine Findings.
- Nach ausdrücklichem **B35 SOURCE MERGE GO** kontrollierter Merge, Main-CI und Readback; **kein Produktionsdeployment**.

Verfolgung: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Vorläufer: [#950](https://github.com/martinirrgeher-cloud/appbasis/pull/950), [#952](https://github.com/martinirrgeher-cloud/appbasis/pull/952).
