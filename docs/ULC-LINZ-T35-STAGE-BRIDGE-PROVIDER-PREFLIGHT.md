# ULC T35 – Signierte Stage-Brücke mit echten, aber nur lesend geprüften Provider-Bindungen

**Stand 06.12.2026.** Folgepaket auf [T34](./ULC-LINZ-T34-STAGE-BRIDGE-RELEASE-PREPARATION.md); operativer Status ausschließlich in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Die technische T35-Quelle ist ein **READ-ONLY-PREFLIGHT** für ein späteres, gesondert freizugebendes Stage-Bridge-Release. Sie enthält **keinen Upload/Deploy**, keine Datenbankmigration und keinen Secrets-/Rechte-/Traffic-Write.

## Ausgangslage und Schutzentscheidung

- T31 rekonstruiert exakt signierte T22-Stagebasis plus drei erlaubte 69/70-Readiness-Quellen und die Katalogschreibsperre (HTTP 503 bei mutierenden Übungskatalog-Aufrufen). T34 hat das mit bewusst **ungültigen synthetischen** Hyperdrive-IDs kompiliert. Solche IDs dürfen niemals für eine echte Veröffentlichung benutzt werden.
- T33: frischer Stage-Snapshot `snap-holy-dawn-b1qg1v5e` aus Neon Preview `cool-unit-46141580`, Branch `br-delicate-surf-b1eu6ikn`, bis **20.12.2026 23:59 UTC**; isolierter und nicht finalisierter Restore `br-orange-darkness-b15232kp`. Bereits dokumentierte 69-Tabellen-/Trigger-/ACL-/Aggregatprüfung PASS. Dieser Snapshot ist **kein externes, projektunabhängiges DR-Backup**.
- Die T19/T22-Stage- und Produktions-Release-Workflows dürfen NICHT als Shortcut verwendet werden, da sie nicht exakt den T31-Bridge-Quellstand veröffentlichen. Nach den T29-Schema-/Datenänderungen ist ein alter Bridge-Rollback ohne Datenkompatibilitätsprüfung gefährlich.

## Neue automatisierte Stufe

Workflow: `.github/workflows/ulc-linz-t35-stage-bridge-provider-preflight.yml`.

1. In Pull Requests laufen ausschließlich der eigene Policy-Test und die T34-Offline-Verträge. Keine Stage-/Prod-Provider-Credentials, kein Upload.
2. Manueller Aufruf ausschließlich auf dem exakt aktuellen `main` und GitHub Environment `generated-preview-ulc-linz`. Eingaben `confirmation=CHECK-ULC-T35-BRIDGE-READONLY` und `expected_head_sha=<exakte 40-stellige aktuelle Main-SHA>`; nur erster Attempt. Cloudflare- und Stage-DB-Secrets sind ausschließlich im geschützten Stage-Job verfügbar, kein Migrationstoken.
3. Cloudflare GET: Worker `appbasis-ulc-linz` und `appbasis-ulc-linz-production` mit jeweils exakt einer Live-Version auf 100 %, keine eigenen Domains, Stage-Route und Stage-URL unverändert. Verknüpfte Hyperdrive-IDs werden über den bestehenden, nur lesenden Stage-Resolver abgefragt und mit der aktuell live eingesetzten Stage-Worker-Version verglichen. Eine nicht übereinstimmende Zuordnung ist FAIL.
4. PG `REPEATABLE READ, READ ONLY` mit tatsächlicher Stage-Anwendungsrolle: `appbasis_ulc_linz_preview`, ausschließlich Preview-Organisation `ulc-linz-preview` (mindestens eine Gruppe; keine fremden Gruppen; Gruppenzahl ausdrücklich NICHT fest codiert), 69 Tabellen, keine Optionstabelle, drei aktivierte Subject-Fences, vier notwendige UPDATE-ACLs. Außerdem anonymer GET auf Stage HTML/JS mit `TESTVERSION`-Kennzeichnung.
5. Derselbe exakte T31-Bridge-Assembler wie in T34 wird aus signierten Quell-BLOBs ausgeführt. Nur für den **Dry-Run** wird die echte, zuvor unabhängig geprüfte Stage-Konfiguration mit beiden tatsächlich vorhandenen und getrennten Hyperdrive-IDs geschrieben. Keine synthetischen T34-IDs. Typechecks und Wrangler `--dry-run --experimental-provision=false --experimental-auto-create=false`, Cloudflare-Umgebungsvariablen für den Compile-Aufruf explizit entfernt.
6. Auch bei Abbruch wird nur die temporäre, vom T31-Assembler verwaltete Worktree entfernt. Andere Branches/Backups und reale Worker bleiben unverändert.

### Was ein T35-PASS nicht bedeutet

Ein grüner T35-Run beweist ausschließlich, dass die **Signatur-Bridge mit den zu diesem Zeitpunkt aktuell gelesenen Stage-Bindungen** technisch baubar ist und die identitätsgebundenen Staging-/Cloudflare-/Neon-Readbacks bestehen. Er veröffentlicht **keine Version** und aktiviert keine Funktion.

Der separate, manuell unmittelbar vor Upload erneut zu prüfende T33-Provider-Snapshot/Restore-Nachweis gehört nicht zum T35-Workflow (kein Neon-API-Token in diesem Stage-Job; kein ungefragtes neues Secret). Auch ein vollständiger unabhängiger DR-/RPO-/RTO-Nachweis ist separat.

**Nächste Release-Gates:** (a) erneute unmittelbare Provider-/Snapshot-/Traffic-Baseline vor Stage-Brücken-Upload mit eigenem Betreiber-GO und transparenter Akzeptanz der vorübergehenden HTTP-503-Katalog-Schreibsperre, (b) später eigenes Stage-SQL-69→70-GO, (c) Full-T29-Stage-Worker-GO. Die echte Produktion benötigt danach ein eigenes, erneutes GO. Keine rückwirkende Freigabe durch T35-CI oder `CHECK`-Bestätigung.
**Volatiler Live-Befund bei der PR-Prüfung:** Am 06.12. ergab ein gesonderter read-only Neon-Check 5 Stage-Gruppen unter `ulc-linz-preview`, 0 fremde Gruppen. Der ältere historische 4-Gruppen-Stand ist daher keine gültige fest zu pin­nende Release-Annahme. Gruppenanzahl ist nicht im Workflow fest codiert; vor echter Veröffentlichung ist der aktuelle Backup-/Restore-Abgleich erneut zu aktualisieren.
