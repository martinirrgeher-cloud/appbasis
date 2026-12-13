# B34 – Historische V2-Maintenance-Ausnahmen aus aktivem Vertrag entfernen

**Stand:** 13.12.2026 · **Source-only (NO DEPLOY).** Referenz-`main` `002674e5a7f6577ea03a69152e239b370f03a7dd`. Das Paket ist unabhängig vom noch offenen B33-PR #950 und hat **keine** Autorisierung für einen neuen produktiven Worker-Release.

## Problem

Die aktuelle Production-only-Admission hält fünf alte, bereits unter ihren eigenen signierten Baselines abgeschlossene Spezialquellketten als ausführbare Ausnahmen vor: **B26/B27/ANW-04**, **B28/ANW-05A/B29**, **TB-01/B30**, **TB-01-Policy-Recovery** und **B31/B31.1/TB-01C**. Jeder Pfad enthält feste PR-, Commit-, Dateistatus- und First-Attempt-CI-Ausnahmen; der Runner fragt für B27/B29/B30/TB-01C zusätzlich historische Offline-Workflow-Runs ab.

Der **zuletzt unabhängig nachgewiesene erfolgreiche Production-only-Receipt** [#49126433675](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49126433675) stammt vom 13.12.2026 und signiert Quell-SHA `8b93b54a28a746dec07ba7b408f9a4355da3d146`. Die früheren Sonderketten sind keine zulässigen Nachfolger dieses Receipts. Ein **neuer** Release darf seinen Baseline-SHA ausschließlich aus dem jeweils letzten bot-signierten erfolgreichen Provider-Receipt lesen, nicht aus alten B31- oder B26-Pins.

## Umsetzung im PR

| Datei | Gegenstand | Nettozeilen |
| --- | --- | ---: |
| `tooling/ulc-linz-release-v2-admission.mjs` | Fünf historische Maintenance-/Policy-Ausnahmen und alle dazugehörigen B26–B31-Pins entfernt; **generischen Wartungspfad restriktiv beibehalten**. | −399 |
| `tooling/ulc-linz-production-only-release.mjs` | Unerreichbare B27/B29/B30/TB-01C-Sonderabfragen nach alter Permanent-Source-Policy und K03c-Dualbundle entfernt. | −70 |
| `tooling/ulc-linz-release-v2-admission.test.mjs` | Historische positiven Einmalfreigabe-Fixtures/-Tests entfernt; generischen Wartungs- sowie Bootstrap-/B14.2-/B16-/B18–B25-Schutztestbestand erhalten und Negativtest für retired Workflow-Entrypoints ergänzt. | −517 |
| **Summe, nur diese drei Dateien** |  | **−986** |

Die historische Git-Commit-, PR-, Signatur-, T23-/K2-Restore-/Rollback- und Provider-Evidence wird **nicht** gelöscht. `tooling/ulc-linz-v2-source-chain.mjs` und die historisch gebundenen B14/B16/B18–B25-Gates bleiben vorerst **unangetastet**. Das ist eine weitere, separat zu prüfende Bereinigungsstufe.

## Verbleibende gültige V2-Checks

- Kein neuer Live-Receipt, kein neuer Manifest-Pin, keine manuelle Änderung des letzten signierten Produktionsbaseline.
- Nur exakte, linear aneinander anschließende Squash-PRs aus dem vertrauenswürdigen Repo; für **jeden** historischen Zwischenschritt eigene PR-CI, unabhängiger Review auf dem letzten Head, Main-Push-CI.
- Wartungspräfix nur aus geänderten/neu angelegten **nicht-exekutierbaren ULC-Tests und ULC-Dokumentation**, mindestens einer ULC-App-Testdatei je Teil-PR. Kein `D`-Status, keine Workflows, kein Tooling, keine Runtime-, Auth-, Secrets-, SQL-, R2- oder Provider-Änderung.
- Finale Änderung nur als geprüfter **FAST/STANDARD**-App-Commit mit tatsächlich geändertem sicheren Worker-Code; keine reine Doku-/Test-Publikation. Insgesamt maximal sieben Commits und maximal 150 geänderte Dateien, andere kritische Änderungen weiter abgelehnt.
- V2-Runner behält K04/K05-Provider-Fingerprints, isolierte Stage-/Production-Hyperdrives, Backup-/Auth-/Secrets-/Login-/Source-Prüfungen, Build-, Upload-, 100%-Switch-, Readback- und signierte Erfolgsbelege bei.

## Explizite aktuelle Release-Sperre

Der kumulierte **B32/B32.2/B32.3/TP-02/TP-03**-Diff seit dem letzten signierten Produktionsstand enthält gelöschte Workflows und weitere geschützte Tooling-/Training-Änderungen. B34 eröffnet **keinen** allgemeinen Weg für solche kritischen `D`- oder `M`-Änderungen. Eine separate, unabhängig geprüfte Quellenretirement-Policy oder andere zulässige CRITICAL-Freigabe wird vor dem nächsten Produktion-GO benötigt.

## Prüfgates

1. PR-CI mit **PR Scope**, **Quality Gate inkl. V2-Regressionssuite** und **Identity PostgreSQL E2E** auf exaktem finalen PR-HEAD.
2. V2-Risikoprüfung, geschützte Production-only-Source-Policy und unabhängiger Review, ohne Findings.
3. Main gegen Ausgangsstand/Folgemerges prüfen; kein automatischer Merge ohne Source-GO.
4. Ein Source-Merge allein ist **kein Stage- oder Production-GO**. Alle Cloudflare-/Neon-/SQL-/Backup-/ACL-/Secrets-Writes bleiben ausgeschlossen.

Tracking [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), B33-Vorgänger [#950](https://github.com/martinirrgeher-cloud/appbasis/pull/950).
