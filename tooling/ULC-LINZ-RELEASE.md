# ULC Linz – verbindlicher Release- und Rollback-Betrieb

**Operativer Stand: 13.12.2026 (B41 Audit, reine Dokumentation).** Diese Anleitung ersetzt den früher hier beschriebenen gekoppelten Stage→Production-Workflow `ulc-linz-worker-release.yml`. Dessen historischer Freigabeweg wurde in B30 stillgelegt. Ältere T-/K-/B-Runbooks und signierte Nachweise bleiben historische Belege, aber sind **keine aktuellen Startanleitungen**.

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

## Aktueller Produktionsstand und nächste Freigabe

Der letzte **erfolgreiche GitHub-Production-only-Lauf** ist [#49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) (13.12.2026), signierter Source `75860f4fc623bbc3040fbe77913338acfa5aaac1`. Preflight, Offline-Build, Worker-Version-Upload, 100%-Traffic-Switch, HTTP-Prüfungen und Receipt-Aufzeichnung waren PASS. Die alte Aussage, B32–B38 warteten noch auf Produktivsetzung, ist damit **überholt**. Für neue Releases dennoch echten Cloudflare-/Neon-Provider-Iststand und das jeweils jüngste signierte LIVE-Receipt read-only verifizieren.

Nach diesem Erfolg wurden B40 [#962](https://github.com/martinirrgeher-cloud/appbasis/pull/962) und B32.5B [#965](https://github.com/martinirrgeher-cloud/appbasis/pull/965) nach `main` gemergt; **noch kein späterer erfolgreicher Production-only-Lauf war zum Zeitpunkt des B41-Audits belegt**. Der aktuelle neue `main`-Stand ist daher nicht mit dem letzten veröffentlichten Produktionsstand gleichzusetzen. B40 verlangt vor einer weiteren Freigabe eine authentifizierte Stage-/Workbook-Fachprüfung: Einblatt vs. kanonischer Sechsblatt-XLSX-Writer (B39 #961). Der V2-Runner muss den tatsächlichen kumulierten Diff inklusive geschütztem `worker/index.ts`, Review/PR-CI/Main-CI und Risiko fail-closed prüfen; keine pauschale SHA-Ausnahme.

`main` war beim B41-Readback weiterhin **nicht durch GitHub-Branch-Protection geschützt**. Repository-Regeln und die fehlenden Source-Policy-Importpfade sind eigene B42-Sicherheitsaufgaben; niemals statt der bestehenden Release-Runner-Sperren abschalten. Historische B12-/TP-01-Quellzulassung und `production-only/current.json` sind keine Ersatzquelle für den neuesten signierten Live-Receipt.

## Historische Belege und Datenschutz

- [B31 Stage-Release/Rollback](../docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md), [B15 Release-V2](../docs/ulc-linz/B15-RELEASE-V2.md), [B32 Retirement](../docs/ulc-linz/B32-LEGACY-PREVIEW-OPERATOR-RETIREMENT.md) und [B33 Vertragsabgleich](../docs/ulc-linz/B33-CONTRACT-CONSOLIDATION.md).
- `releases/ulc-linz/current-live.json` und `releases/ulc-linz/production-only/current.json` enthalten **historische Release-Referenzen**, keine belastbare aktuelle Provider-Live-Aussage.
- Datenschutzinformation: öffentlich unter `/datenschutz` und über die Anmeldeseite verlinkt; **kein automatischer E-Mail-Rundversand**. Für Eltern/Betroffene ohne App-Zugang bleibt eine geeignete gesonderte Information nach DSGVO zu prüfen und nachzuweisen. Historische T02-Entwurfs- und T10-GO-Nachweise bleiben aus Integritätsgründen unverändert; siehe [T11-Statusentscheidung](../docs/ULC-LINZ-T11-LIVE-RELEASE.md).
- GitHub-Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) ist die zentrale technische Übergabe.

**Dieses Runbook bewirkt keine Produktionsfreigabe.** Cloudflare, Neon, PostgreSQL, Backup, Secrets, Rollen und Runtime bleiben durch B33 unverändert.
