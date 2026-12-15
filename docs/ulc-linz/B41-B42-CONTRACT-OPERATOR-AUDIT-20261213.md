# B41/B42 – operative Verträge aktualisieren, verbliebene Produktionsoperatoren inventarisieren

**Auditzeitpunkt:** 13.12.2026 · **geprüfter GitHub-`main`:** `61e1e7d354b38a4ec2d21bef476c7d65ed9a1fd7` · **Main-CI:** [#49151510995 PASS](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151510995) · **Umfang dieses PR:** ausschließlich Dokumentation. Keine Workflow-Deaktivierung, Provider-/SQL-/Backup-/Datenlöschung, Secrets-/ACL-Änderung, kein Stage- oder Produktivdeployment.

## Source of Truth und aktueller Produktionsstand

1. **Live-Baseline:** Der letzte aus GitHub nachgewiesene erfolgreiche geschützte [Production-only-Run #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) vom 13.12.2026 lief auf `75860f4fc623bbc3040fbe77913338acfa5aaac1`, ein Versuch, alle Preflight-/Build-/Upload-/100%-Traffic-/Receipt-Schritte PASS. Ein neuer direkter Cloudflare-Readback wird durch dieses Audit **nicht** behauptet.
2. **Neu seit Prod:** [B40 #962](https://github.com/martinirrgeher-cloud/appbasis/pull/962) fügt gefilterte, serverseitig gegen den zugelassenen Katalog validierte Excel-Exporte hinzu; [B32.5B #965](https://github.com/martinirrgeher-cloud/appbasis/pull/965) entfernt den alten M6-Releaseassistenten. Beide sind **Source**, nicht der zuletzt nachweislich veröffentlichte Worker. B39 [#961](https://github.com/martinirrgeher-cloud/appbasis/issues/961) fordert Einblatt-/Sechsblatt-Paritäts- und authentifizierten Stage-Nachweis vor neuem Release.
3. **V2-Vertrag:** `tooling/ulc-linz-production-only-release.mjs` liest **dynamisch** das neueste signierte erfolgreiche Live-Deployment und prüft tatsächliche PR/Review-, Main-CI-, Origin-, Binding-, Auth-, Neon70- und K2-Evidenz. B12-B01–B11, TP-01-17+-SHA-Listen und `production-only/current.json` sind Archiv, keine aktuelle Deploy-Basis.
4. **Repo-Status:** `main` hatte beim Readback **keine GitHub-Branch-Protection**. Die Runner-Fences ersetzen keinen unabhängigen Merge-Schutz.
5. **Ausmaß:** `main` enthält **83 Workflowdateien** und **679 Testdateien** (vollständige Git-Tree-Inventur, nicht 83 aktive Providerwrites und nicht 679 redundant getestete Funktionen).

## B42 – verbliebene Operatoren / Disposition

| Operator / Vertrag | Beim Audit beobachteter Zustand | Disposition und zwingende Vorbedingung |
| --- | --- | --- |
| `ulc-linz-production-only-release.yml` | `active`, aktueller geschützter Worker-only-Operator, signierter Run PASS | **BEHALTEN.** Einmal-Dispatch, separate Approval, Pre-/Post-Provider-Writes-Sperren und signierter Receipt bleiben. |
| `ulc-linz-stage-worker-update.yml` | Getrennter Stage-RELEASE/ROLLBACK | **BEHALTEN.** Kein implizites Prod-Write. |
| `m6-ulc-private-production-refresh-deploy.yml` (219 Zeilen) | `active`, kann produktiven Worker mit `m4-dr`-Secrets ändern | **STILLLEGUNGSKANDIDAT HOCH.** Vorher exakten Aufrufpfad, Version-Readback und eventuelle Sonderfunktion zum heutigen Standardoperator vergleichen. |
| `m6-ulc-production-runtime-refresh-config.yml` (253 Zeilen) | `active`, eigener produktiver Runtime-/Versionspfad | **STILLLEGUNGSKANDIDAT HOCH.** Keine neue Build-/Binding-Veröffentlichung darüber erlauben, sobald Ersatz bewiesen ist. |
| `m6-ulc-production-refresh-chain.yml` (539 Zeilen) | `active`, manuell ausgelöste Kette mit untergeordneten M6-Operatoren | **STILLLEGUNGSKANDIDAT HOCH.** Zuerst alle Kindoperatoren und ausstehenden Kettenlaufzustände nachweisen. |
| `m6-ulc-production-pilot-ingress.yml` (242 Zeilen) | `active`, kann öffentlichen workers.dev-Ingress einschalten | **STILLLEGUNGSKANDIDAT HOCH.** Vorher aktuelle Ingressroute und Ausweichabschaltung read-only beweisen. |
| `m6-ulc-production-pilot-ingress-deactivation.yml` (117 Zeilen) | `active`, kann Ingress deaktivieren | **VORLÄUFIG BEHALTEN.** Keine Notabschaltung entfernen, bevor ein aktueller gleichwertiger Ersatz existiert. |
| `ulc-linz-t23-production-rollback.yml` (254 Zeilen) | `active`, auf historische T23/T19 Source-/Versionsbeweise zugeschnitten | **GEFÄHRLICH ALT; NICHT DIREKT LÖSCHEN.** Prüfen, ob ein aktueller rollbackfähiger signierter Vorgänger-Operator vorliegt; anderenfalls zuerst generische und testbare Recovery-Lösung. |
| `m5-ulc-protected-lifecycle-operations.yml` (403 Zeilen) | `active`, enthält produktiven Retention-Modus mit Datenmutation | **BEHALTEN/SEPARATES DATENSCHUTZ-AUDIT.** Kein unbeabsichtigter Ausfall rechtlicher Löschpflichten. |
| `ulc-linz-production-club-admin.yml` und Passwort-Recovery | `active`, explizite Admin-/Reset-Writes | **EIGENE RISIKOPRÜFUNG**, nicht pauschal deaktivieren. Notfall-Zugriff kann erforderlich sein. |
| `ulc-linz-k2-encrypted-backup.yml` | `active`, täglich und manuell; EU-R2-Produktivdatenbackup | **BEHALTEN.** Nachweispflicht für tatsächlichen Backup-Upload/Restore. Name „Entwurf“ korrigieren erst nach Workflow-Risiko-/Triggerabgleich. |
| `m4-free-external-backup.yml` und `m4-r2-backup-evidence.yml` | `active`, eigenständige tägliche M4-Jobs | **APPBASIS-WEIT PRÜFEN**, nicht als ULC-K2-Duplikat behandeln. Deaktivierung nur bei belegtem fehlendem Nutzer/Zweck. |

### Sicherheitslücke: Pfadfilter der Source-Policy

`.github/workflows/ulc-linz-production-only-source-policy.yml` triggert u. a. auf `tooling/ulc-linz-production-only-*.mjs` und `tooling/ulc-linz-release-v2-admission*.mjs`, aber **nicht direkt** auf die vom Production-Runner/Admission importierten `tooling/ulc-linz-v2-reviewed-retirement-bridge.mjs`, `tooling/ulc-linz-release-provenance.mjs`, `tooling/appbasis-release-v2-risk.mjs`, `tooling/ulc-linz-t41-production-evidence.mjs`, `tooling/ulc-linz-t54-production-readiness.mjs`, `tooling/ulc-linz-t45-worker-only-release.mjs` und `tooling/ulc-linz-k04-canonical-release-adapter.mjs`. Dadurch wird **der zusätzliche** Source-Policy-Workflow bei Änderungen dieser Helperpfade nicht garantiert ausgeführt; die normale CI/Risk-Gates bestehen teilweise separat. B42 sollte die vollständige relevante Import-Closure oder einen gepflegten expliziten Pfadfilter mit Negativtests erfassen. Nicht durch Abschalten der Policy „beschleunigen“.

### CI-/Testkonsolidierung – B43 nachweisorientiert

- Die reguläre `ci.yml` enthält weiterhin synthetische P02/P05-Schema-Upgrades und M3-/Preview-Lifecycle-Proben. **Nicht blind löschen:** SQL-/Auth-/Erasure-/Restore-Tests schützen weiterhin reale Daten.
- 679 Testdateien sind ein **Bestandsmaß**, keine bestätigten 679 CI-Aufrufe und kein Nachweis über Redundanz; vor Verschiebungen Code-Aufrufe, Feature-Abdeckung, echte Laufzeit und betroffene Pflichtgate-Namen erfassen.
- Kandidaten für Auslagerung aus der **PR-Standard-CI**: nach belegter Nichtnutzung einzelne historische Versions-/Preview-Rebuilds; Auth, Ownership, DELETE/TRUNCATE, Backup-Restore, Migration, Rechte und aktive Browserregressionen bleiben Blocking Gates.
- Vorher/Nachher nur anhand gleicher Runnerbedingungen und abgeschlossener GitHub-Runs messen; keine Geschwindigkeitsgewinne aus bloßer LOC-Reduktion behaupten.

### Empfohlene Reihenfolge

1. **B41-DOCS**: diese operative Wahrheit + aktuelles Runbook + historische B12/TP-01/B38/B40-Statusabgrenzung. Kein Runtime-Code.
2. **B42-P1**: separat geprüfte Source-Policy-Helperpfade und GitHub-Branch-Protection (ggf. Repo-Admin), um Sicherheitsgates tatsächlich zu verbessern.
3. **B42-P2**: M6-Kette, Deploy-/Config-/Ingress-Operatoren auf letzte Nutzung und Shadow-Write-Pfade untersuchen; nur bei belegtem Ersatz/Notfallpfad gezielt deaktivieren. T23-Rollback erst nach nachweislich aktuellem Wiederherstellungsverfahren. M5/K2 nicht als schnelle Löschziele missbrauchen.
4. **B43**: Test-/CI-Callgraph, Pflichtprüfungen, redundante Fixtures; Zeitmessung und ein gebündeltes Löschpaket.
5. **B44**: tatsächlichen Client-/Worker-Bundle-Graph und Seitennetzwerkzeiten messen; erst dann Laufzeitcode reduzieren.

**NO DEPLOY / NO PROVIDER WRITES / NO MERGE IN DIESEM AUDIT.** Nach jeder parallelen Main-Änderung Source- und Provider-Nachweise erneut prüfen.