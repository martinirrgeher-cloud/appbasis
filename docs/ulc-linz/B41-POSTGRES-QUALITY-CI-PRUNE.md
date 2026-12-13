# B41 – Standard-CI: historische PostgreSQL-/Worker-Replays entfernen

Stand: 13.12.2026. **SOURCE ONLY. NO MERGE. NO STAGE/PRODUCTION DEPLOY. NO DATABASE/SQL/SECRETS/PROVIDER WRITE.**

## Reproduzierbare Basis – erfolgreiche Main-CI

Baseline: [Main-CI #49148863069](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49148863069); später [B40 Main-CI #49150655517](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49150655517) als zusätzlicher Vergleich.
- Im Identity PostgreSQL E2E Job: `pnpm --filter @appbasis/app-ulc-linz test:postgres` **51,5 s**, Vortagsmessung auf nahem Main: **48,1 s**. Enthält **37 Dateien / 172 Tests**, deren SQL-Fail-Closed-Funktionen beibehalten werden.
- Im Quality gate: historischer T29 T23-/Stage-Neuaufbau **6,7–8,4 s**; `verify:repo` **36,4–44,2 s**, `typecheck` **34,7–40,6 s**, gesamtes `pnpm run test` **44,9–52,4 s**. Nicht alle langen Prüfungen sind obsolet.
- Die PostgreSQL-Einzelreplays lagen je bei 1–2 s, historischer G04-v16-Restore bei **6,4–7,1 s**. Einzelzeiten sind innerhalb der Gesamtlaufzeit nicht einfach addierbar.

## Tatsächlich bereinigt

1. **Gelöscht:** `tooling/ulc-linz-t29-dual-feature-source.test.mjs`, das alte T23- und Stage-Signed-Worker-Bäume für T29 rekonstruiert. Die früheren T29-Source-Builder/Manifeste bleiben archiviert, nicht als aktiver Release-Operator. `ulc-linz-retired-oneoff-production-releases.test.mjs` bewacht nun dessen Abwesenheit und den Ausschluss aus CI.
2. **Gelöscht:** `ulc-linz-p02-parity-rehearsal.postgres.test.mjs` (historische 64→66→68 Migration), `ulc-linz-p02-g-synthetic-upgrade.postgres.test.mjs` (alte 51→69 Variante), `ulc-linz-p02-j-fresh-install.postgres.test.mjs` (früher 44-Migration/69-Tabellen-Candidate) und `ulc-linz-p05-first-groups.postgres.test.mjs` (einmalige Erstgruppeneinrichtung). **Aktueller veröffentlichter ULC-Migrationsstand ist v19 mit 48 Migrationen; aktuelle App-Funktionen dürfen nicht von diesen alten einmaligen Kandidaten abhängen.**
3. **Aus zentralem PG-Job entfernt, Datei erhalten:** `ulc-linz-g04-v17-recovery-fixture.postgres.test.mjs`, eine vollständige historische v16-G04-Restore-Rekonstruktion. Kann bei tatsächlicher v16-Restore-Anforderung weiterhin gezielt manuell geprüft werden; der aktuelle v19-Restore-Schutz `p06-fresh-restore-fence-v19`, K2-Integritäts- und G04-Kalender-E2E bleiben aktiv.
4. **PostgreSQL-Testfile-Parallelisierung:** `apps/ulc-linz/package.json` von `--maxWorkers=1` auf **2**. Die 37 aktuell benötigten E2E-Dateien wurden einzeln auf DB-Isolation geprüft: 36 erzeugen zufällig benannte getrennte lokale Datenbanken. Eine P4-Produktionsrollenprüfung erzeugt bewusst `neondb` und globale isolierte Testrollen, nachdem die Existenz anderer DB-/Rollennamen fail-closed abgewiesen wurde; kein anderer Test in dieser ULC-Suite verwendet diese festen Identitäten. Zwei Worker reduzieren den seriellen Overhead ohne Schutztestverluste. Wenn die CI/zweite Wiederholung Racing zeigt, Änderung zurücknehmen und mit 1 Worker weiterarbeiten.

## Bestehende Schutzprüfungen, die NICHT entfernt werden

- `test:identity:e2e`, `@appbasis/permissions test:e2e`, alle **37 ULC SQL-E2E-Testdateien/172 Einzeltests**; tatsächliche v19-Erasure-, Datenschutz-, Cross-Owner-/Tenant-, P4-App-Rollen-, P5 HTTP- und Club-Admin-Recovery-Tests.
- Aktuelle G04-Kalender-E2E, Restore-/K2-Integrität, P24-Favorites und Deadlock-Sicherheit, P02-H SQL-Rechte, Protokollierung und Datenschutz.
- Alle externen `m3`, Trainingspläne, Training-Blocks, Dokumentations- und Unterrichtsverwaltung-E2E; keine Änderungen an PostgreSQL-Service, Migrationen, ACL, Secrets, CI-Job-Namen oder Release-Workflows.
- Quality gate `verify:repo`, `typecheck`, `test`, Chromium-Browser-Smokes, Build, signierte Quell- und Production-Release-Gates bleiben bestehen. Die langen allgemeinen Tests sind **nicht** allein wegen ihrer Zeit inaktiv geschaltet.

## Voraussetzungen zur Freigabe

- [ ] PR-CI: `Quality gate` PASS, `Identity PostgreSQL E2E` PASS, Read-only Release-V2 PASS; gegen Baseline messen.
- [ ] **Zweiter CI-Lauf** bei Parallelisierung zum Ausschluss von Datenbank-/Globalrollen-Races. Wenn Flakiness: `--maxWorkers=1` wiederherstellen, keine Tests zum Grünmachen weglassen.
- [ ] Die Datenbank-/Browser-Funktionalität erst nach einem separat genehmigten Stage-Deployment end-to-end abnehmen.

Keine Wiederherstellung von obsolete B16/B19/B32-Workflows, keine temporären Release-Ausnahmen.

## CI-Messung, erstes Ergebnis (PR #966)

[Erster B41-PR-Lauf #49151337830](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151337830): **PR scope, PostgreSQL E2E, Quality gate und Release-V2 read-only PASS.** Die vollständige ULC-PostgreSQL-Testliste meldet **37 Dateien / 172 Tests PASS** mit zwei Workern.

| Messwert | Baseline Main vor B41 | B41 Lauf 1 |
|---|---:|---:|
| ULC-PostgreSQL-Paket | 43,9 s (ältere Referenz 51,5 s) | **31,9 s** |
| gesamter Identity PostgreSQL E2E Job | ca. 157 s (ältere Referenz 182 s) | **151 s** |
| historische T29-Rekonstruktion | 6,8 s | **entfallen** |
| gesamter Quality gate Job | ca. 193 s | **274 s** |

**Kritische Einordnung:** Der Quality gate ist in Lauf 1 **nicht schneller**. Selbst unveränderte `verify:repo`, `typecheck` und `test`-Schritte liefen 53,2/52,1/68,6 s statt zuvor 35,5/31,8/43,4 s. Das ist keine messbare Verbesserung der Gesamtlaufzeit und darf nicht als solche ausgegeben werden. Ein zweiter frischer PR-CI-Lauf soll klären, wie stark die GitHub-Runner-Streuung ist. B41 verändert die Implementierung dieser drei unveränderten Schritte nicht.

Keine verpflichtenden PostgreSQL-E2E-Testdateien wurden aus dem 172-Test-App-Paket entfernt; nur die vier historischen **separaten** Migration-/Initialisierungsreplays entfallen.

## CI-Messung, zweiter unabhängiger Lauf und Quality-Gate-Parallelisierung

[Zweiter B41-PR-Lauf #49152046467](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152046467): **alle drei CI-Jobs PASS**, inklusive **37 ULC-PostgreSQL-Testdateien / 172 Tests** erneut vollständig erfolgreich. ULC-PostgreSQL-Paket: **26,0 s**, gesamter PostgreSQL-Job **130 s**. Quality gate **216 s** bei deutlich veränderten Runner-Zeiten (Baseline Main 193 s). Typecheck: 39,7 s; Test: 51,8 s – beide unverändert Pflicht.

**Parallelisierung im Quality gate verworfen (FAIL / RECOVERY):** Ein Versuch, `pnpm run typecheck` und `pnpm run test` im selben Runner gleichzeitig auszuführen, ist im [Lauf #49152646838](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49152646838) an einem bestehenden Reference-Test (`reference-demo-bootstrap-bundle.test.ts`, 15-Sekunden-Timeout) gescheitert. `typecheck` selbst war PASS; die gegenseitige Ressourcenkonkurrenz darf nicht durch längere Test-Timeouts oder Test-Ausnahmen verborgen werden. **Die parallele Quality-Gate-Ausführung wurde vollständig zurückgenommen.** `Typecheck` und `Test` laufen wieder als zwei eigenständige sequenzielle Pflichttests. Dieser FAIL ist ein dokumentierter negativer Experimentnachweis, nicht eine Freigabe. Die erfolgreiche PostgreSQL-Parallelisierung (separater Worker-/Job-Rahmen) bleibt bestehen.

**Messpunkt:** Neue frische CI auf dem Rücknahme-Commit muss Quality gate und PostgreSQL vollständig PASS liefern. Für Quality gate wird keine zuverlässige Gesamtzeitersparnis behauptet; der historische T29-Rebuild (ca. 6–8 s) entfällt deterministisch, die normalen Typecheck-/Test-/Browser-Gates bleiben unverändert.

## Abgleich mit B32.6 Main vom 13.12.2026

Source-only Integration auf main `8830125ba6a02aeebaa3cc9d0cd537bf523ce877`: Die bereits auf main freigegebene B32.6-Optimierung wird unverändert übernommen. `pnpm run typecheck` läuft **genau einmal** im bestehenden Identity PostgreSQL E2E Job **nach** den PostgreSQL E2E Tests, nicht mehr im Quality-gate-Job. `pnpm run test` bleibt ein zwingender Quality-gate-Schritt. Alle drei CI-Pflichtjobs, PostgreSQL-Testabdeckung, Source-/Security-Checks, Chromium und Build bleiben erhalten. Die früheren Quality-gate-Messungen gelten für die alte B32.6-unabhängige Jobverteilung und sind nicht direkt mit neuen Messungen vergleichbar.

B32.7 PR #974 enthält eine eigenständige, mit B41 überlappende PostgreSQL-Zwei-Worker-Änderung. Sie darf nicht nach B41 nochmals als separater funktionaler Patch übernommen werden. Für B41 sind finaler CI-PASS nach diesem Abgleich und unabhängige Codex-Review erforderlich.
