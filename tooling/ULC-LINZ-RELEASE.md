# ULC Linz – verbindlicher Release- und Rollback-Betrieb

**Aktualisiert 15.12.2026 (AP8, Source-only).** Diese Anleitung ersetzt den früher hier beschriebenen gekoppelten Stage→Production-Workflow `ulc-linz-worker-release.yml`. Dessen historischer Freigabeweg wurde in B30 stillgelegt. Ältere T-/K-/B-Runbooks und signierte Nachweise bleiben historische Belege, aber sind **keine aktuellen Startanleitungen**.

## Zwei getrennte dauerhafte Operatoren

| Ziel | GitHub Actions | Wirkung |
| --- | --- | --- |
| Test / Stage | [ULC Linz – Testversion aktualisieren](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-stage-worker-update.yml) | B31: **RELEASE** des geprüften aktuellen Main-Workerstands in Stage oder **ROLLBACK** auf die unmittelbar vorherige signierte, nachweislich kompatible Stage-Version. Keine Production-Änderung. |
| Produktiv | [ULC – Produktivupdate (Production only, geschützt)](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml) | Release-V2: geprüfter aktueller Main-Worker in Production, getrennt von Stage. **Kein implizites Stage-Deployment.** |

Kein Release durch Merge, Push oder diese Dokumentation. Jeder Provider-Write erfordert sein eigenes ausdrückliches Betreiber-GO und die tatsächliche geschützte GitHub-Environment-Freigabe. **Keine Deployments ohne Freigabe.** Nach fehlgeschlagenem Upload oder Trafficwechsel nicht wiederholen: Cloudflare-Liveversion und GitHub-Receipt zuerst lesend abgleichen.

## Produktionsrelease – aktueller Ablauf

1. Fachliche Änderung einschließlich vollständiger relevanter Tests als geprüften PR, unabhängiger Review auf **exaktem letzten PR-HEAD**, grüner PR-CI; technisch kontrollierter Squash-Merge nach `main` und erneute Main-Push-CI.
2. Die bestehende V2-Admission liest den **tatsächlich letzten signierten Produktions-Receipt**, die aktuelle Worker-Version und den gesamten Diff seit diesem SHA. Sie prüft PR-/Review-/CI-Nachweise und Risikostufe. **Kein alter `current.json`-Pin und keine historische Runbook-Version als aktuelle Live-Quelle verwenden.**
3. Erst danach Production-only-Workflow **auf `main`** einmalig starten: `confirmation=ULC-PRODUCTION-ONLY-APPROVED`, geschützte Umgebung `m4-dr`, separater Betreiberentscheid. Vor Cloudflare-Writes: Live-Origin/-Bindings, Auth, Preview-Isolation, mindestens ein frisches signiertes K2-Backup (48 h), Datenbank-/Rollen-/Schema-Lesebereitschaft.
4. Eine neue Worker-Version ohne Traffic hochladen, vor Umschaltung erneut prüfen, dann exakt geprüfte Version zu 100 % auf Production schalten; Readback/HTTP-Smokes und erfolgreichen GitHub-Deployment-Receipt dokumentieren. Praktische Funktionsabnahme separat.
5. Stage bei Bedarf **anschließend** mit eigenem B31-Stage-RELEASE und separater Freigabe spiegeln. Keine produktiven Personen-/Trainingsdaten, Secrets oder Backups in Stage kopieren.

**Keine SQL-Migration, Rechte-/ACL-Änderung, Secret-Rotation, Hyperdrive-/Neon-/R2-Konfigurationsänderung, Datenlöschung oder Restore-Promotion über diesen Worker-only-Release.** Diese Vorgänge benötigen eigene Sicherheits- und Betreiberfreigaben.

## Kumulierte Wartung und geschützte Source-Admission

B32 und die späteren Wartungspakete (B42, TEST-01–07, F1/F2) haben historische Operatoren und Prüfpfade konsolidiert. Die frühere B32-Sperre bezog sich auf den damaligen Quellstand und ist kein aktueller pauschaler Blocker. Der F2-Produktivabschluss ist in [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7749233103) dokumentiert.

Für jeden weiteren Release gilt weiterhin: den tatsächlichen letzten signierten Receipt und Provider-Livezustand lesen, den vollständigen heutigen Main→Live-Diff inklusive Löschungen, PR-Reviews, GitHub-Workflow-Nachweisen und Risikogates gegen die aktuelle V2-Admission prüfen. Bei nicht zugelassenem Diff STOP; keine pauschale Ausnahme, keine Testabschaltung, kein erfundener Live-Pin. Ein früheres F2-GO autorisiert keinen späteren Release.

Den tatsächlichen Main-Branch-Schutz live prüfen; die unabhängigen Source-/CI-/Review-Prüfungen des Release-Runners bleiben erforderlich. Stage ist separat freizugeben und zu verifizieren.

## Historische Belege und Datenschutz

- [B31 Stage-Release/Rollback](../docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md), [B15 Release-V2](../docs/ulc-linz/B15-RELEASE-V2.md), [B32 Retirement](../docs/ulc-linz/B32-LEGACY-PREVIEW-OPERATOR-RETIREMENT.md) und [B33 Vertragsabgleich](../docs/ulc-linz/B33-CONTRACT-CONSOLIDATION.md).
- `releases/ulc-linz/current-live.json` und `releases/ulc-linz/production-only/current.json` enthalten **historische Release-Referenzen**, keine belastbare aktuelle Provider-Live-Aussage.
- Datenschutzinformation: öffentlich unter `/datenschutz` und über die Anmeldeseite verlinkt; **kein automatischer E-Mail-Rundversand**. Für Eltern/Betroffene ohne App-Zugang bleibt eine geeignete gesonderte Information nach DSGVO zu prüfen und nachzuweisen. Historische T02-Entwurfs- und T10-GO-Nachweise bleiben aus Integritätsgründen unverändert; siehe [T11-Statusentscheidung](../docs/ULC-LINZ-T11-LIVE-RELEASE.md).
- GitHub-Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) ist die zentrale technische Übergabe.

**Dieses Runbook bewirkt keine Produktionsfreigabe.** Eine Dokumentationsänderung verändert weder Cloudflare, Neon, PostgreSQL, Backup, Secrets, Rollen noch Runtime.
