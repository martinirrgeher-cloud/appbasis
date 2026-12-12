# B15 – ULC Linz Release V2 (ein Source-PR, ein geschützter Produktionsstart)

**Status: SOURCE ONLY / REVIEW ERFORDERLICH.** Die Einführung dieses Updates verändert bis zum gesonderten Betreiber-Merge-GO weder main noch Stage, Production, Neon, R2, ACL oder Secrets. Ein Merge ist keine Berechtigung zur Produktion.

## Ausgangspunkt

B14.1 benötigte Source-PR #908, Policy-PRs #909/#911, Manifest-PR #910 und eine separate geschützte Produktionsfreigabe. Der letzte erfolgreiche technische Produktionsrelease ist #49014600557, GitHub-Receipt #8500628294 auf main c30ffade8835b1406abddc499a5c17aa908b9cc2. Die fachliche Abnahme war PASS. Ein eigener Folge-Manifest-PR pro normales UI-/Modul-Update ist unnötige Bürokratie.

## Dauerhafter Ablauf

1. **Ein einziger fachlicher Source-PR:** inkl. Regression/Typecheck, unabhängiger Review auf exakt finalem PR-HEAD; kontrolliert als **ein** Squash-Commit auf main mergen. Eine direkte Push-/Mehr-PR-Sammeländerung seit letztem signierten Release ist nicht zulässig. Keine automatischen Deploys durch Merge.
2. **Automatischer Kandidat:** der unveränderte Pfad \`.github/workflows/ulc-linz-production-only-release.yml\` aktiviert \`ULC_RELEASE_V2_PLAN=1\`. Der Runner liest **ausschließlich** GitHub-bot-signierte letzte Production-Deployment-Evidence im Environment \`ulc-linz-production-only-evidence\`, zugehörigen einmaligen erfolgreichen Run/Job, die aktuelle main-SHA, genau einen gemergten PR und seinen exakten finalen Review-HEAD. Der Git-Diff wird aus den beiden unveränderlichen SHAs ermittelt; **kein manuelles current.json, kein zusätzliches Manifest-PR**.
3. **Prüfung ohne Provider-Write:** vor jedem Schritt aktueller Main-SHA, genau ein Squash-Commit seit letzter signierter Produktion, kein direkt gepushter Commit, bot-signiertes Codex-Review-State ohne Findings auf exakt PR-HEAD, null offene Inline-Befunde, **vollständige erfolgreiche PR-CI auf dem finalen Review-HEAD** (PR scope, Quality Gate, Identity PostgreSQL E2E), erfolgreicher AppBasis-Risiko-Workflow und bei Release-/Toolingänderungen erfolgreiche Production-only-Source-Policy; zusätzlich vollständige Main-CI. Ein grüner Main-Lauf ersetzt ausdrücklich niemals fehlgeschlagene oder ausstehende PR-Checks. Risikoermittlung basiert auf dem tatsächlichen Git-Diff, nicht auf vom Betreiber ausgefüllten Klassifizierungen.
4. **Eine separate Produktionsfreigabe:** bestehender Workflow auf main, Environment \`m4-dr\`, einziges Eingabefeld \`confirmation=ULC-PRODUCTION-ONLY-APPROVED\`. Operator-GO ist nicht durch PR-Merge ersetzt. Offline-Tests, bestehende K04-/B12-Build-/Cloudflare-/Neon70-/4-Hyperdrive-/R2-/Auth-/Backup-/Stage-Isolations-Gates, 100%-Readbacks und signierter Receipt bleiben. **Kein Rerun nach Upload/Teilerfolg.**
5. **Technischer Smoke automatisch, Funktionstest beim Betreiber:** gleicher Workflow prüft zwei stabile Live-Readbacks und 401/403; es folgt die fachliche Abnahme. Stage wird nicht verändert. Ein Stage-Sync braucht eigene Freigabe.

## Zulässige Änderungen und Stopps

Normale V2-Updates erlauben ausschließlich ULC-Worker-/Test-Quellcode, ausgewählte \`modules/{exercise-catalog,athletes,training-blocks,training-plans}/{src,test}\`-Dateien und ULC-Fachdokumentation. Keine SQL-/Migrationsdateien, neue Auth-/Rollen-/Rechte-/ACL-/Secrets-/Workflow-/Release-Dateien, keine Infrastruktur-Bindings. Die zentralen ULC-Entry-Points `worker/app.ts` (Anmelderouten), `worker/index.ts`, `worker/postgres.ts` und `worker/ui.ts` sowie `worker/preview.ts`, `worker/lifecycle.ts`, `worker/retention.ts`, `worker/canonical-protected.ts` und `worker/production-protected.ts` sind auch ohne sicherheitsverdächtigen Dateinamen ausdrücklich ausgeschlossen: deren Änderung benötigt eine eigene Sicherheitsfreigabe. Die konservative V2-Risikoklassifizierung darf bei **CRITICAL** nicht automatisch veröffentlichen. UI-Änderungen sind FAST, Modullogik STANDARD; alle Produktionsreleases behalten das Pflichtbackup innerhalb von 48 Stunden und die bestehenden Readiness-Gates. Gelöschte Dateien klassifiziert die bestehende Risikoanalyse vorsorglich CRITICAL; das Entfernen alter *Funktionen innerhalb vorhandener Dateien* bleibt möglich.

**Einmalige Installation:** Genau auf dem signierten B14.1-Live-Baseline-SHA c30ffade8835b1406abddc499a5c17aa908b9cc2 und nur mit exakt sechs zusammen geprüften Source-/Test-/Dokudateien darf sich V2 einmalig selbst installieren (\`risk=BOOTSTRAP\`). Dies ist **keine generelle Berechtigung** zu künftigem \`.github/\`- oder \`tooling/\`-Drift; PR-CI, unabhängiger Review, geschütztes m4-dr-GO, alle bestehenden Sicherheits- und Live-Gates sind weiterhin Pflicht. Der Bootstrap darf weder Datenbank noch Stage oder Secrets verändern.

**STOP** bei Main-Drift, mehreren Commits seit der signierten Produktivversion, nicht signiertem oder fehlgeschlagenem letztem Deployment, fehlendem/stalem Review, Findings, neuen kritischen Pfaden, Backup >48 h, fehlender Stage-/Neon-/Hyperdrive-/Rollenparität, abweichendem Worker oder unvollständiger CI. Kein automatischer Recovery-Rerun und keine Freigabe via reine PR-Beschreibung.

**Grenze:** Der GitHub-Branch \`main\` ist aktuell nicht GitHub-seitig geschützt; der Release-Runner prüft daher den PR-Bezug, das eine Merge-Commit, Review, Main-CI und das geschützte Environment eigenständig. Branch-Protection ist zusätzlich empfohlen, aber nicht heimlich aktiviert.

## Einführung / Abnahme

- V2-PR nur SOURCE ONLY bis vollständige CI und unabhängiger Sicherheitsreview auf exaktem HEAD.
- Separates **B15 SOURCE MERGE GO** erforderlich; main-CI erneut PASS.
- Erst danach ein gesondertes **B15 PRODUCTION GO** für den schon existierenden geschützten Workflow. Kein alter B14-Rerun.
- Smoke + Fachabnahme PASS; Status in #716/#907. Anschließend B14.2 Übungskatalog.

**Keine neuen dauerhaften Workflow-Kopien, keine alten Release-Manifeste löschen; historische Belege bleiben lesbar.**
**Sicherheitsgrenze bei indirekten Namen:** V2 blockiert zusätzlich Dateien mit Schutzbegriffen im Namen (auch mit Bindestrichen), insbesondere `private-media`, `pilot-training-write-guard`, `user-provisioning`, `write-scope`, `registration-schedule-policy`, `data-export` und `write-actor`. Solche Änderungen erfordern den separaten kritischen Source- und Sicherheitsprozess; die rein fachlichen Katalog-/Planungsdateien bleiben zugelassen.

**Review-Korrekturen:** Alte Inline-Kommentare zu bereits ersetzten PR-Commits bleiben als Auditspur erhalten; dafür wird GitHubs unveränderliche `original_commit_id` verwendet, niemals die bei Diff-Neuzuordnung möglicherweise veränderte `commit_id`; nach einer Korrektur verlangt V2 einen erneut absolvierten Codex-No-Findings-Review zum neuen exakten PR-HEAD. Ein ausstehendes/rotes Pflichtgate kann nicht durch manuelles Merge oder einen grünen Main-Run ersetzt werden.

## B15 einmalige Recovery nach Preflight-FAIL am 12.12.2026

Der freigegebene Production-Lauf [#49020022950](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49020022950) hat **vor dem Upload und vor jeglichem Provider-Write** im Preflight gestoppt. GitHub liefert nach einem Squash-Merge bei erfolgreichen `pull_request`-Workflow-Runs häufig `pull_requests: []`. Die erste V2-Admission verlangte dagegen exakt einen Eintrag. Der Run #49018439494 war `completed/success` für den finalen PR-HEAD; nachträglich wurde nur die nicht dauerhafte Zuordnung in der GitHub-Antwort leer. Die Korrektur nutzt weiterhin den exakten PR-Head-SHA, Branch, Workflow-Pfad, ersten Versuch, erfolgreiche Jobs und deren IDs; die leere Run-Zuordnung ist **nur bei nachweislich vor dem Merge gestartetem Lauf** einer bereits gemergten PR zulässig. Eine falsche, mehrdeutige oder fehlende Run-Identität bleibt STOP.

Da das fehlgeschlagene initiale B15-Release keine neue signierte Production-Evidence erzeugte, entsteht bei dem nächsten kontrollierten Korrektur-Squash genau ein **zweiter** Commit nach der letzten signierten B14.1-Baseline. Dieser Sonderfall ist ausschließlich bei der unveränderten Baseline `c30ffade8835b1406abddc499a5c17aa908b9cc2`, dem exakt ersten B15-Squash `070f051eff3787e3bea1a2bf8170b18e015cc637`, einem zweiten gesondert geprüften Source-PR und genau fünf vorhandenen Policy-/Test-/Dokumentationsdateien zulässig. Der Gesamtdiff seit B14.1 muss weiterhin exakt den sechs ursprünglichen B15-Dateien entsprechen. Ohne diese Kombination ist der übliche **genau-ein-Squash-Commit**-Nachweis Pflicht. Kein neuer dauerhaft separater Releaseworkflow.

Der Produktions-Retry des fehlgeschlagenen Laufs ist ausdrücklich **verboten**. Die Korrektur benötigt erneute Source-Merge- und Production-GO-Freigaben, jeweils auf dem neuen main-Commit. Erst nach allen Pflicht-CI-/Review-/Backup-/Neon-/Cloudflare-Gates darf der geschützte Workflow als **neuer** Erstversuch einmalig gestartet werden. Stage, DB, ACL und Secrets bleiben unverändert.
