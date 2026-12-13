# B33 — ULC Linz: technische Verträge konsolidieren (Source-only)

**Stand:** 13.12.2026 · **Ausgangs-Main:** `002674e5a7f6577ea03a69152e239b370f03a7dd` · **B33 Source-only:** aktuelle Runbooks korrigiert und den aktiven V1/B14.1-Fallback fail-closed stillgelegt. **Keine Release-Freigabe.**

## Geltungsbereich und Quellhierarchie

1. **Echter Provider-Livezustand + signiertes GitHub-Deployment-Receipt** entscheiden über die laufende Produktionsversion; niemals `releases/ulc-linz/current-live.json` oder einen im Text festgehaltenen alten SHA als gegenwärtig verwenden.
2. **Ausführbare, erfolgreich geprüfte aktuelle Operatoren** haben Vorrang vor früheren Entwurfs-/Einmal-Runbooks: `.github/workflows/ulc-linz-production-only-release.yml`, `.github/workflows/ulc-linz-stage-worker-update.yml`, zugehörige aktive Verträge und `appbasis-release-v2-policy.yml`. Die Betriebsanleitung ist `tooling/ULC-LINZ-RELEASE.md`.
3. **Historische Nachweise** (T10/T11, K04/K05, B14–B32, ursprüngliche Git-Objekte, Release-Signaturen, Backup-/Restore-Evidence) werden nicht umdatiert oder stillschweigend neu freigegeben. Ihre anfänglichen `DRAFT`- oder `NO DEPLOY`-Aussagen sind keine aktuelle Betriebsanweisung.
4. Rechtsverbindliche Provider-/Datenschutzentscheidungen werden **nicht** allein aufgrund eines erfolgreichen Deployments als juristisch abgeschlossen umgestellt.

## Befunde mit Maßnahmen und Risiko

| Datei / Bestand | Befund | B33-Disposition |
| --- | --- | --- |
| `tooling/ULC-LINZ-RELEASE.md` | Früherer Ein-Klick-Workflow `ulc-linz-worker-release.yml` verlangte Stage→Production im selben Lauf; B30 hat den Operator stillgelegt. | **Redaktionell ersetzt:** getrennte aktuelle Stage- und Production-only-Anleitung samt GO-/Rollback-Grenzen. |
| `docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md` | Kopf behauptet noch Entwurf/unabgenommen, obwohl B31 Stage Release, Rollback und Wiederherstellung technisch PASS waren. | **Status nachgetragen**, Entwurfsabschnitt bewusst historisch belassen. |
| `tooling/ulc-linz-release-v2-admission.mjs`, `tooling/ulc-linz-v2-source-chain.mjs`, `tooling/ulc-linz-production-only-release.mjs` | Mehrere historische B14/B18/B20/B21/B26–B31/TB-01C-Sonderketten und starre PR-/SHA-Pins verbleiben im aktiven V2-Gate; neuer B32-Diff mit Löschungen passt nicht in den generischen Wartungszweig. | **Technische Folgestufe erforderlich**, nicht blind entfernen und keine pauschale B33-Freischaltung. Schutz von Live-Receipt, genauem PR-HEAD, independent Review, CI, Kritikalität, Backup, Origin/DB-Isolation bleibt Pflicht. |
| `tooling/ulc-linz-production-only-contract.mjs`, `releases/ulc-linz/production-only/current.json` | Der aktive Produktionsworkflow verwendet `ULC_RELEASE_V2_PLAN=1`. V1/B14.1 war nur noch als ausführbarer historischer Fallback mit gesonderten V1-Tests vorhanden. | **B33 bereinigt:** V1-Validator durch expliziten fail-closed-Stub ersetzt, Runner erzwingt V2 und enthält keine B14.1-Policy-Upgrade-Logik mehr. Original-`current.json` und erste signierte Fixture bleiben **unveränderte historische Belege**, nicht Live-Receipt. |
| `tooling/ulc-linz-k04-production-contract.mjs`, `tooling/ulc-linz-k05-production-first-contract.mjs` | Frühere One-shot-Bezüge sind weiterhin als importierte Signatur-/Bindings-/Originprüfungen in den aktiven Pfaden vorhanden. | **Nur funktionsgenau refaktorieren**, kein Pauschallöschen. |
| `apps/ulc-linz/privacy/T02-APP-DATENSCHUTZINFORMATION-ENTWURF.md` | R2 und Status sagen weiterhin „einmalige E-Mail an Eltern/Trainer“; diese Betreiberanweisung wurde am 05.12.2026 ausdrücklich durch in-App-/Login-Link plus bedarfsgerechte Information Betroffener ohne Zugang ersetzt. | **Als historisch überholten T02-Entwurf behandeln.** Seine Git-Blob-Signatur ist in `appbasis.production.json` gebunden: **nicht nachträglich editieren**. Für den aktuellen Informationsweg gilt der Statusanhang `docs/ULC-LINZ-T11-LIVE-RELEASE.md`. Art.-13/14-Pflichten für Eltern ohne Zugang bleiben gesondert nachzuweisen. |
| `apps/ulc-linz/privacy/t10-current-production-legal-decision.json` | Historische 69-Tabellen-/Pre-T11-/`runtimeActive:false`-Entscheidung wird von `appbasis.production.json` mit exakt signiertem Blob referenziert. | **Unverändert als T10-Scopeentscheidung**, nicht als aktuelle technische Produktionsmeldung lesen; eine neue rechtliche Entscheidung bedarf tatsächlich zuständiger Autorisierung. |
| `apps/ulc-linz/privacy/m5-provider-compliance-inventory.json` | `dataFlows[].evidenceStatus` vielfach `open` aus Pre-T11; Providerbelege tragen `validUntilOrReviewAt: 2026-12-27`. Vertragsannahme/DPA, Subprozessoren und Datenfluss wurden nur begrenzt belegt. | **Nicht künstlich auf `verified` setzen**. Live-Datenfluss read-only neu erfassen, tatsächliche Providerzuständigkeit/rechtliche Abnahme prüfen; spätestens 27.12.2026 Evidenz aktualisieren. |
| `releases/ulc-linz/current-live.json` | Historische T11-Ausgangsversion `6e2c503d-a368-4f0c-8a76-b66098326964`, nicht die heutige Produktionsversion. | **Historische Signaturdatei behalten**, nur eindeutige Vorrangregel, keine stille Mutation. |

## Quelle / aktueller nachgewiesener Release

- GitHub Production-only-Run [#49126433675](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49126433675) war am 13.12.2026 auf SHA `8b93b54a28a746dec07ba7b408f9a4355da3d146` erfolgreich (einziger erster Dispatch-Versuch).
- Der geprüfte Main `002674e5a7f6577ea03a69152e239b370f03a7dd` liegt danach; darin sind B32-Workflowstilllegungen und weitere Trainingsplan-/Teständerungen enthalten. **Ein erfolgreiches Release für diesen kumulierten Stand ist nicht belegt.**
- Origin-Audit [#49132968446](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49132968446) meldete ein weiter öffentlich erreichbares altes `appbasis-ulc-linz`-Preview-Origin; das Audit ist kein Lösch- oder Umleitungsauftrag. Stage- und Production-Datenbanken müssen weiterhin getrennt bleiben.

## In B33 umgesetzt

- V1/B14.1-Fallback im produktiven Runner `tooling/ulc-linz-production-only-release.mjs` entfernt. `readPlan()` prüft jetzt ausdrücklich `ULC_RELEASE_V2_PLAN=1` und verlangt einen erfolgreichen automatischen V2-Plan; fehlendes Flag bedeutet STOP vor jedem Provider-Write.
- Im reinen `tooling/ulc-linz-production-only-contract.mjs` einmalige B14-Quell-/Policy-Pins entfernt und den alten `assertPermanentPlan()`-Export **als ablehnenden Stub** behalten, damit ein unbekannter Altaufruf nicht unbemerkt akzeptiert wird.
- Tests `ulc-linz-production-only-contract.test.mjs` und `ulc-linz-production-only-workflow.test.mjs` behalten alle signierten Live-, Bindings-, Source- und Restore-Sicherheitsprüfungen, ersetzen aber die obsoleten V1-Freigabetests durch **negative V1-Replay- und V2-Pflichttests**.
- **Nur diese vier Dateien:** ursprünglich 1.969 Zeilen, danach 1.675 Zeilen (**294 Nettozeilen weniger**, davon 175 in aktivem Runner/Vertrag und 119 in den Tests). Die Werte sind ein lokaler Quellzeilenvergleich; die abschließende PR-GitHub-Diffstatistik ist maßgeblich.
- Die komplexen historischen Source-Chains innerhalb `ulc-linz-release-v2-admission.mjs` sind **noch nicht entfernt**: sie erfordern separaten Callgraph-, Sicherheits- und aktuellen Baseline-Nachweis. **B33 erweitert ihre Freigabewirkung nicht.**

## B33 Folgeschritt: V2-Quellvertrag technisch verkleinern

Vor einem erneuten Produktivlauf:

1. Vom **letzten tatsächlich signierten** Production-SHA bis zum **aktuell frisch gelesenen** Main-SHA PRs, Merge-Ancestry, exakte Dateistatus (einschließlich `D`), Bot-/Review-/CI-/Risk-Nachweise **vollständig read-only** prüfen. Parallel laufende B32-/TP-Pakete nicht mit festen vorherigen Commit-Zahlen verwechseln.
2. Den neuen allgemeinen Pfad für **sichere, überprüfte Source-only-Wartung** ohne One-shot-PR-Listen spezifizieren. Ausgeschlossene Bereiche: App-Runtime-/Auth-/ACL-/DB-/Provider-/Secrets-/Backup-Mutation, produktive Workflows sowie unbewiesen entbehrliche Restore-/Migrationstools. Für gelöschte Workflow-Entrypoints zusätzlich Aufrufgraph, CI-Ersatztest und Retirement-Negativtest beweisen.
3. Negative Tests für gefälschte PRs und Receipts, fehlgeschlagenes CI, unvollständiges Review, direkten Push, Rebase-/Main-Drift, fremde Datenbank, unerlaubte Workflowlöschung sowie leeren oder rein kosmetischen Release erhalten. Gesamt-Diff als **CRITICAL** einstufen; keine automatische Herabstufung durch Einzelsquashes.
4. Erst nach geprüfter technischer Migration mit CI und Review historisch ungenutzte B14–B31-Once-only-Validatoren entfernen; vorher keine alten Prüfungen deaktivieren. **Nie signierte Git-/Deploy-Historie, Migrationen oder K2-Restore-Evidence löschen.**

**Status dieses Pakets:** B33 hat den V1/B14.1-Runtime-Fallback entfernt, aber die allgemeine V2-Maintenance-/Retirement-Admission **nicht erweitert**. Ohne gesonderten erfolgreichen kumulierten Main→Live-Audit ist das nächste Production-GO weiterhin **STOP**. Keine Annahme eines Deploy-PASS allein durch das Bestehen von Doku-/Unit-Tests.

## Datenschutz und Betrieb

Die geltende Betreiberentscheidung lautet: zugängliche Datenschutzhinweise über Anmeldeansicht und `/datenschutz`, **kein einmaliger E-Mail-Massenversand**. Für Personen ohne App-Konto sind Informationspflichten bei Datenaufnahme/Erstkontakt gesondert umzusetzen. Kein Ändern der belegten T02/T10-Git-Blobs, keine falsche neue juristische Freigabe und keine Speicherung personenbezogener Empfängerlisten im Repository.

**B33 ist Source-only.** Die Codeänderung deaktiviert ausschließlich einen veralteten Freigabeweg, nicht die signierten V2-Prüfungen. Cloudflare, Neon, PostgreSQL, Secrets, Rechte, Backups, gespeicherte Daten und laufender Worker bleiben unverändert.
