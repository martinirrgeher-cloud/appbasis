# AppBasis – Current Gate

## AKTUELL – 13.12.2026: ULC Linz V2-Produktion, B40/B32.5B und B41/B42-Audit

**Geltung:** Dieser Abschnitt ist der einzige operative Iststands-Einstieg. Die T41/T45- und älteren Gates weiter unten sind **historische Protokolle**, keine aktuellen Arbeitsaufträge. Aktuelle GitHub-/Provider-Nachweise vor jeder Handlung erneut lesen; eingefrorene SHAs in diesem Text sind nur zeitpunktbezogene Prüfnachweise.

- **Letzter in GitHub bestätigter erfolgreicher produktiver Worker-only-Release:** [Run #49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283), Source `75860f4fc623bbc3040fbe77913338acfa5aaac1`, Versuch 1, Preflight/Build/Upload/100%-Traffic-/Receipt-Schritte PASS. Das belegt einen erfolgreichen Release zum Ausführungszeitpunkt, **keinen neuen unabhängigen Cloudflare-Provider-Readback**.
- **Abgelesener `main` zum B41-Audit:** `61e1e7d354b38a4ec2d21bef476c7d65ed9a1fd7` (B32.5B / [PR #965](https://github.com/martinirrgeher-cloud/appbasis/pull/965)); die zugehörige [Main-CI #49151510995](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49151510995) ist PASS. Vorher ist B40 [PR #962](https://github.com/martinirrgeher-cloud/appbasis/pull/962) gemergt. **B40 und B32.5B sind damit nicht durch den zuletzt signierten Produktionsrelease abgedeckt.**
- **Fachliche Restprüfung:** B40 stellt den gefilterten XLSX-Export serverseitig autorisiert wieder her, aber Einblatt-/Sechsblatt-Workbook und authentifizierte Stage-Fachabnahme bleiben gesondert nachzuweisen. Siehe [B39 #961](https://github.com/martinirrgeher-cloud/appbasis/issues/961).
- **Verbindliche Operatoren:** [Production-only](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml), [Stage](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-stage-worker-update.yml), [K2-Backup](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-k2-encrypted-backup.yml) und geschützte Restore-/Datenschutzoperatoren **nach separater Freigabe**. Release-Richtlinie: [tooling/ULC-LINZ-RELEASE.md](tooling/ULC-LINZ-RELEASE.md).
- **Offene technische Risikostellen:** GitHub meldet `main` als **nicht branch-protected**; alte M5/M6-/T23-Produktivoperatoren sind weiterhin startbar und müssen nach Aufruf-/Schreibpfadprüfung sicher abgelöst werden. Die Production-only-Source-Policy erfasst nicht alle direkten Helper-Imports. Details in [B41/B42-Audit](docs/ulc-linz/B41-B42-CONTRACT-OPERATOR-AUDIT-20261213.md).
- **Aktuelle Priorität:** B41 Verträge aktualisieren (DOCS ONLY), dann B42 alte produktive Schreibpfade **nach** sicherem Ablösen stilllegen und CI/Source-Policy vervollständigen. Kein automatischer Merge, Stage-/Produktivrelease, SQL, Neon, R2, Secrets, Rollen, Retention oder Provider-Write aus diesem Audit.

---

## ARCHIV – Stand 08.12.2026: ULC Linz T45 – Excel-Import und damaliger Worker-only-Release

**Wahrheitsstand – technisch und fachlich nachgewiesen:**
- Die **PRODUKTIV-Datenbank** besitzt seit dem T41-Cutover **70 Tabellen**, inklusive dynamischer Übungskatalog-Optionen. Letzter read-only Neon-Readback: 5 Übungen (4 Skip-Übungen + bisherige Testübung), 32 Optionswerte. Dynamische Auswahllisten/Stammdaten-UI vom Betreiber PASS; der kompatibel aus dem unveränderten App-Original-OOXML erzeugte Einblatt-XLSX-Import wurde produktiv angewendet.
- **PROD Worker:** Beim letzten belegten T41-Cutover wurde der FULL-Worker `aad1f8ae-25a1-4dd6-904f-099905d66af2` auf 100 % veröffentlicht; der anschließend verzögert sichtbare Client bestand den unabhängigen Live-HTTP-Test. Vor jeder neuen Freigabe den tatsächlichen Cloudflare-Provider-Iststand erneut prüfen.
- **Quellcode (kein Deploy):** Der in PR [#828](https://github.com/martinirrgeher-cloud/appbasis/pull/828) entwickelte XLSX-Parser unterstützt gültige namespace-präfixierte Excel-XML-Dateien; der T45-Quellbuilder erzeugt die gleiche v3-Importdiagnostik für Stage und Produktion. Ob Code und Prüfungen aktuell im gewählten Branch gültig sind, ist ausschließlich live in GitHub festzustellen.
- **Worker-only-Release-Hilfscode, noch kein ausführbarer Actions-Operator-Workflow:** PR [#829](https://github.com/martinirrgeher-cloud/appbasis/pull/829) liefert die T45-Phasen `preflight/build/upload/deploy/cleanup` für die signierte T41-FULL-70-Tabellen-Quelle sowie Version-, Auth-, Hyperdrive-, Stage- und Traffic-Fences. Die Datei `.github/workflows/ulc-linz-t45-worker-only-source-policy.yml` dient **nur der PR-Offline-Prüfung**, nicht als `workflow_dispatch` für Produktion. Den tatsächlichen GitHub-Main-Stand und alle erforderlichen CI-/Review-Nachweise **vor einer Freigabe live prüfen**, niemals diesem Gate-Text entnehmen.
- **Sicherheits-/Prozessblocker:** Die Erstellung des eigentlichen `m4-dr`-geschützten Produktions-`workflow_dispatch` mit Provider-Secrets wurde durch Sicherheitsprüfungen blockiert und **nicht** umgangen. Für den Operator-Workflow sind eine gesonderte autorisierte Einrichtung sowie eine eigene ausdrückliche **Produktions-Worker-GO-Freigabe** nötig. Ohne dieses Gate nicht deployen und T45 nicht als live abgeschlossen markieren.

**Klares Releaseverfahren statt unnötiger Backup-Test-Wartezeit:** Der vorbereitete T45-Preflight prüft automatisch den **bereits vorhandenen** erfolgreichen, origin-gepinnten K2-EU-R2-Tagesbackup-Upload innerhalb 48 h mit bestehendem T41-Evidenzprüfer sowie die zuvor akzeptierte isolierte Restore-Attestation. Fehlende Evidenz = STOP, aber keine neue Backup-/Restore-Ausführung durch T45, kein neuer SQL-Schritt. Geschützter Worker-only-Release auf Schema 70; keine Benutzer-/Rechte-/Secret-/Hyperdrive-/Ingressänderung; Traffic-Wechsel erst nach separatem Upload-/Binding-Readback.

**ABSOLUTES RETRY-VERBOT:** Den alten T41-Workflow mit der **69→70-SQL-Migration niemals erneut starten**; auch nach einem T45-Teil-Upload oder T45-Traffic-Fail nicht blind rerunnen. Die bisherige Produktionsversion bleibt bis zum separaten GO erhalten.

**Fachliche Restgrenze:** Die ursprünglichen zwei Ähnlichkeits-Verweise in XLSX (A-Skip ↔ B-Skip) wurden für den bereits erfolgten produktiven Import gezielt entfernt, da der Konverter neue Querverweise innerhalb derselben Datei noch nicht zweiphasig auflöst. Nicht als automatisch übernommen behaupten.

**Verbindliche laufende Evidenz:** Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), fachliches T41-Issue [#820](https://github.com/martinirrgeher-cloud/appbasis/issues/820), Quell-Prüfnachweise in PR #828/#829. Volatile CI- und Main-HEAD-Zustände immer live aus GitHub lesen; keine stale Dokumentations-Pins als Provider-Fakten verwenden.

---


## HISTORISCH / ÜBERHOLT (Stand 07.12.2026): ULC Linz T41 – Übungskatalog vollständig abschließen

**T44 aktueller Vorbereitungsschritt:** T41-Produktivkandidat wird nach dem erfolgreichen T43-Stage-Apply um den **exakten v3-Import-Preview-Clientfix** ergänzt; die geschützte T41-Read-only-Stage-Version-Prüfung erwartet künftig den erfolgreich veröffentlichten T43-Main-Build `866ec6d2e9a3505a1326dd28a7179edcdda69c8e`, statt T39. Kein Produktiv-SQL/Worker-Write, solange explizite Operator-/Backup-/Restore-Gates nicht erfüllt sind. Vollständiger Test-Export→Import-Roundtrip noch zu prüfen.


**Verbindliches Backlog:** [T41 #820](https://github.com/martinirrgeher-cloud/appbasis/issues/820), Gesamtfortschritt [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), [T41-Release- und STOP-Betriebsblatt](docs/ULC-LINZ-T41-CATALOG-COMPLETION-AND-PROD-GATE.md).

- **T39 TESTVERSION:** Einblatt-Excel mit Dropdowns und ohne technische IDs technisch und fachlich PASS; isolierte Preview-Datenbank mit **70 Tabellen**. T43 echter XLSX-Import vom Betreiber angewendet; unabhängiger Neon-Readback **3 Updates + 1 Neuanlage**, sechs Gesamtübungen, zwei unberührt. Browser-Export-Roundtrip noch offen.
- **T40 PRODUKTIV:** Nur `PRODUKTIV`-Banner entfernt, Betreiber-Browser-PASS; ansonsten signierter bestehender T23-Worker auf **69-Tabellen-Schema**. **Keine** produktiven dynamischen Katalog-Auswahllisten aus dem T29/T38-Test-Release übernommen.
- **T41 Arbeitsumfang:** Dynamische Kategorien, Unterkategorien, Material-Mehrfachauswahl, Planungsparameter, zentrale Stammdaten-Sammelstelle mit getrennten Rechten und T39-Einblatt-Excel vollständig und sicher nach Produktion überführen; getestete übrige Module unverändert halten.
- **Ein einziges technisches Source-/Release-Paket:** [gemergter PR #821](https://github.com/martinirrgeher-cloud/appbasis/pull/821) umfasst signierte FULL-Quellrekonstruktion, 69/70-kompatible Wartungsbrücke, gepinnte 69→70-SQL-Migration und einen **separat GO-geschützten kombinierten** Produktions-Workflow. PR-/CI-/Review-Livestatus stets direkt aus GitHub prüfen, nicht aus diesem Text ableiten.
- **Nicht delegierte Grenzen:** kein produktives Neon-SQL, Cloudflare-Worker-Upload/-Trafficwechsel, Benutzer-/Rechte-/Secrets-Änderung oder Provideraktion durch allgemeinen `weiter`-Auftrag. Eigene Production-DB- und Worker-Freigabe plus Backup-/Restore-/Version-/Binding-/Secret-HMAC-Gates sind zwingend. Nach SQL-Teilfehler kein automatisches Downgrade oder Workflow-Rerun.
- **Nächster belastbarer Gate:** finaler PR-CI **und** unabhängiger Codex-Review auf exakt HEAD, danach ausschließlich source-only Merge mit Main-Push-CI; erst dann genau ein separater Operator-Dispatch. Bereits abgenommene T39-/T40-Funktionen nicht wiederholen. 

---

## AKTUELL: ULC Linz – T29 Quellcode abgeschlossen, T30 geschützte Backend-Vorprüfung (06.12.2026)

**Aktuelle vollständige Soll-Ist-Inventur:** [ULC-Linz-Iststand Produktion/Test 06.12.2026](docs/ULC-LINZ-ISTSTAND-PROD-TEST-2026-12-06.md). **Einzige operative To-do-Liste:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Regeln: [AGENTS.md](AGENTS.md).

- **PRODUKTIV T23 LIVE / technisch PASS / Betreiber-Fachabnahme 4/4 PASS:** [Release-Workflow #47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680), exakt T19 plus T20/T21/T22, eine Version bei 100 %; kein T23-DB-Write. [Abnahme-Nachweis](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7455728708).
- **TEST T22 LIVE / Fachabnahme PASS:** [Stage-Workflow #47627874112](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47627874112), dieselben T20/T21/T22-UI-Overlays mit **vier Stage-only-Guards**, separater Neon-DB/Rolle und Secrets.
- **T24 Quellparität TECHNISCH PASS, auf main gemergt:** [PR #798](https://github.com/martinirrgeher-cloud/appbasis/pull/798), PR-CI, beide Offline-Proofs und Codex-Review PASS; Squash-Merge `fc8346ba34cde22ec6210d6a496a3ea5652506d0`. Nur Test-/Workflow-Prüfung, kein Worker-/Datenbank-Deploy. Main-CI über tatsächliche Actions prüfen.
- **T25 Preview-Testdaten + mobiler U14-Browsertest FACHLICH PASS / ABGESCHLOSSEN:** [PR #801](https://github.com/martinirrgeher-cloud/appbasis/pull/801) mit PR-CI/Codex PASS, Merge `a74ada06b9de3033cae8fedd4dd707b3dd2b02a5`, **gezielte Preview-Neon-Anlage + unabhängiger SQL-Readback PASS**, [Betreiber-U14-Abnahme PASS](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7456272192). [Betriebs- und Ausführungsdoku](docs/ULC-LINZ-T25-U14-STAGING-FIXTURE.md). Die neue Gruppe bleibt ohne echte Athleten/Trainer; es gibt keinen Grund, die bereits bestandene U14-Abnahme nochmals zu verlangen.
- **T26 vollständig PASS – Cloudflare-Provider-Live-Readback:** Nach PR #803 mit CI/Codex-PASS ist der [manuelle READ-ONLY-Workflow #47643030739](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47643030739) **completed/success**: signierte **T23-Version @ 100 %**, originaler T23-Source-Basispin, aktueller Auth-/Origin-HMAC, unveränderte Prod-Worker-/Routenidentität, zwei Hyperdrive-Bindungen und öffentlicher Datenschutz-GET bestätigt. [Abschlussbeleg #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7456523917). **Kein Provider-/Datenbank-Write**. Der alte T23-Deploy bleibt **nicht wiederverwendbar**, weil er T19 live voraussetzt.
- **T27 CODE-PASS / in main gemergt (kein neuer Release):** [PR #805](https://github.com/martinirrgeher-cloud/appbasis/pull/805) inklusive vollständiger CI/PG-E2E und Codex-Review PASS; Merge `a5f2357c35edbbd4202c464e46de33ba187ba5e4`, [Main-Push-CI #47643871899](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47643871899) **completed/success**. Der [reine Versions-/Traffic-Prüfvertrag](docs/ULC-LINZ-T27-NEXT-PROD-PROVIDER-STATE.md) verlangt **T23 als tatsächlichen Vorgänger** bei preflight/uploaded/deployed/rollback-ready/rolled-back und verweigert falsche HMACs, IDs und Traffic-Splits. **Kein Cloudflare-/Neon-Write**.
- **T29 – Übungskatalog-Auswahllisten (QUELLCODE IN MAIN, KEIN RELEASE):** Kategorien/Unterkategorien/Mehrfachmaterial/Planungsparameter im Katalog ergänzen/umbenennen; eigene Stammdaten-Sammelstelle mit **separaten** `exercise_catalog:edit`- bzw. `athletes:edit`-Berechtigungen, versionierter Excel-v3-Import mit Altversionen und Optionen-Prüfung. **Beide DB-Schemata** (Legacy + geschütztes Standardmodul) werden berücksichtigt. [Betriebsblatt](docs/ULC-LINZ-T29-EXERCISE-OPTIONS-AND-EXCEL.md), die SQL-Migration ist **nur vorbereitet, NICHT ausgeführt**. Neue Backend-/DB-Veröffentlichung erfordert separaten Stage- und Produktiv-GO plus neue T23-basierte gesicherte Backend-Releasekette; T28 ist absichtlich nur UI-only.
- **T30 – aktuelles technisches Arbeitspaket (OFFLINE-KANDIDAT, KEIN DEPLOY):** [T30-Betriebsblatt](docs/ULC-LINZ-T30-BACKEND-CANDIDATE-OFFLINE.md) und eigene providerfreie GitHub-Action sollen **die tatsächlich rekonstruierten** T29-Stage- und Produktionsworker unabhängig TypeScript-/Vitest-prüfen; die Standard-CI für die alte Worktree-Basis allein genügt nicht. Danach ist ein neuer, getrennt geprüfter kombinierter Stage-DB-/Backend-Release mit explizitem Betreiber-GO erforderlich. Alte 69-Tabellen-Worker und neue 70-Tabellen-Migration nie einzeln ausliefern; keine Secrets-/Neon-/Cloudflare-/Traffic-Aktion aus T30 ableiten.
- **T28 aktuell – reproduzierbarer Dual-Source-Release-Kandidat:** [T28-Betriebsblatt](docs/ULC-LINZ-T28-DUAL-SOURCE-RELEASE-BUILDER.md) und Offline-Vertragstest rekonstruieren die gesamte T23-Produktion und T22-Stage **getrennt**, erzwingen genau vier Stage-only-Readiness-Patches und ausschließlich fachlich geprüfte Git-Blob-gepinnte UI-Anpassungen mit identischem Stage-/Prod-Ergebnis. **Dies ist ein Code-/CI-Paket, noch keine ausgesuchte neue UI-Funktion, keine Live-Providerprüfung, kein Deployment und keine GO-Freigabe.** Für reale Auslieferung bleiben geschützte Stage-/Prod-Workflows, Hyperdrive-/Origin-Vergleich, Stage-Fach-PASS und separate Operator-GOs erforderlich.
- **Dokumentations-Warnung:** Die historische Datei releases/ulc-linz/current-live.json ist **kein aktueller Cloudflare-T23-Stand**. Der alte T23-Workflow erwartet T19 LIVE und darf nicht erneut blind für den nächsten Produktivrelease benutzt werden. Nächster Release benötigt frisch rekonstruierte T23-Basis, aktuelle Cloudflare-100%-Prüfung und getrenntes Prod-GO.
- **Korrigierter Neon-Org-Abgleich und T25-Apply:** Stage ist `ulc-linz-preview` (nicht `ulc-linz`)! **Vier Stage-Kalenderregeln** unverändert; **fünf Stage-Gruppen** seit dem ausdrücklich freigegebenen [T25-Staging-SQL-Apply](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7456206711). Neue **Test U14**-Gruppe + Modulmapping `u14` + neun generische U14-Kategorien in Preview bestätigt; keine Test-Athleten/Trainer zugeordnet. **Kindertraining Dienstag/4 Wochen ist in beiden Umgebungen schon gleich.** Keine produktive Datenbank-/Worker-Änderung. Prod-Funktionär `display_name=NULL` gegenüber Stage „Funktionär“ ist kosmetisch (UI zeigt `sourceRole=functionary` bereits korrekt), kein dringender DB-Write. Zwei Prod-only-Admin-Ablauf-Trigger (9 Stage/11 Prod) bleiben absichtliche Betriebsdifferenz. Staff-Proxy-POST-Security, M5-Live-Datenflüsse/Elterninformation, Retention-/Restore-STOP und tägliche Betriebsprüfung separat. Bereits bestandenes T01–T23 nicht wiederholen.

---

## HISTORISCH: ULC Linz – der direkte T10-/T11-/T12-Weg (28.11.2026)

**Einzige operative Aufgabenliste: [GitHub-Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).** Diese Datei verweist auf denselben Abnahmeplan. Alte T-/P-/M-/A-Sprints und alte Prüfblätter unterhalb der Trennlinie sind **Historie**, keine zweite Arbeitsliste.

**Entscheidender Zirkelschluss ist beseitigt:** Ein realer produktiver Dokumentations-POST-201/GET kann nicht vor einem genehmigten Echtbetriebsstart nachgewiesen werden. Er ist deshalb **ein T11-Startnachweis NACH T10-GO und genehmigtem privatem Deploy**, nicht eine zusätzliche Voraussetzung für T10. Die bereits bestandenen lokalen HTTP/PG-Tests sowie der signierte [T06/T08-Remote-Auth-/Rollenentzug-/Cleanup-Test #45260339171](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/45260339171) werden **als Vorstart-PASS** anerkannt. Der Test lieferte bewusst keinen 201/GET (`persistentDocWriteVerified=false`); nicht als gegeben behaupten, nicht künstlich vorziehen.

**T07 – für den genehmigten kleinen Pilot-Betriebsumfang abgeschlossen (27.11.2026):** [Manuelle Einzelfall-Betriebsanweisung](apps/ulc-linz/privacy/T07-LOESCHPRAXIS-BETRIEBSANWEISUNG-20261127.md) fachlich PASS ([PR #735](https://github.com/martinirrgeher-cloud/appbasis/pull/735)); geschützte punktgenaue Session- und zwölf historische Freitext-Feldlöschungen ([#737](https://github.com/martinirrgeher-cloud/appbasis/pull/737), [#738](https://github.com/martinirrgeher-cloud/appbasis/pull/738)) anhand der in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) fortlaufend geführten Code-, PostgreSQL- und Review-Nachweise geprüft; volatile PR-/Main-CI-/Review-Ergebnisse ausschließlich live in GitHub kontrollieren. Ungeklärte JSON-/Trainer-/Actor-/Audit-/Wiederanlagefälle werden einzeln gesperrt und rechtlich/technisch behandelt. **Keine** universelle achtfache Echtdatenlöschung, automatische Retention oder Alt-Restore-Promotion als PASS behaupten. T07 nicht erneut als pauschales T10-Vorstart-Gate eröffnen; maßgeblicher Betreiber-Scope steht in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

### Ein zusammenhängender Lieferweg, keine neuen Mikroprojekte

1. **T06/T08: Vorstartteil abgeschlossen.** Keine erneuten Auth-/Revoke-/Handy-/PG-Tests. Offener legitimer produktiver Dokumentations-201/GET wird verbindlich **in T11** genau einmal ausgeführt und dort abgenommen.
2. **T07 Pilot-Betriebsabnahme PASS; kein neuer Vorstart-Sprint.** Bestehende T07-Owner-/Freitext-/Acht-Owner-Nachweise sowie die manuelle Einzelfall-STOP-Praxis gelten. Bei 0 echten Athleten keine künstliche Live-Erasure. Bis zu individuellem Nachweis sind ungeklärte Actor-/Audit-/JSON-/Re-Insert-Fälle gesperrt; Alt-Restore-Promotion unverändert STOP, private Minderjährigenmedien deaktiviert.
3. **T10 – ausdrückliches Betreiber-GO am 28.11.2026 für den geschützten privaten sechsmoduligen ULC-Scope erklärt.** Der aktuelle eigenständige 69-Tabellen-Entscheid ist nur datensparsam mit einer privaten Akten-Referenz im Repository dokumentiert. Cloudflare-Workers weltweit, Neon Frankfurt, EU-R2-Backup, mögliche Drittland-Supportpfade, Elternkontakte und die T07-Einzelfall-STOPs wurden im T10-GO-Scope ausdrücklich genannt. Die App-spezifischen SHA-gebundenen Privacy-/Lifecycle-Nachweise und `legalApproval=true` werden im gebündelten T10-Integrations-PR technisch abgeprüft; **nur nach finalem CI-/Review-/Main-PASS T10 technisch schließen**. Aktuelle flüchtige SHAs/Tests ausschließlich [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) entnehmen. Die drei globalen Standardmodule für andere Apps bleiben `blocked`, die tatsächlichen 6 Datenfluss-Evidenzfelder bis T11 `open`. Keine Wiederholung abgeschlossener T01–T09-PASS.
4. **T10: Die eine echte Betreiberentscheidung liegt vor.** Das ausdrücklich erteilte GO betrifft ausschließlich die dokumentierte eng begrenzte Vereins-App; die dokumentierte elektronische Erklärung ist keine handschriftliche Signatur oder unabhängig beglaubigte Vertretungsprüfung. Die T10-Readiness-Prüfung belegt nur Code-/Quellenlage, **nicht** die Berechtigung zum Produktivstart.
5. **T11/T12: Kontrollierter privater Deploy und Betrieb.** Erst mit separater expliziter Deploy-/Ingress-/Echtdatenfreigabe; genau die freigegebene SHA verwenden, ersten legitimen Doku-201/GET als T06/T08-Restnachweis, Datenschutzinfo real erreichbar machen, einmalige Mitglieder-/Eltern-/Trainerinformation nach Freigabe versenden; dann schrittweise Freigabe und Übergabe.

**Nicht verhandelbare Grenze:** Kein automatisches Einschalten von `privacy`, `applicationLifecycle`, `legalApproval`, Lösch-, Retention- oder Provideraktivierungen. Kein produktives Deployment, keine produktive Datenänderung oder Restore-Promotion ohne separate Genehmigung. Unkritische technische PR-Merges nach CI/Review sind bereits delegiert, siehe [AGENTS.md](AGENTS.md).

**Arbeitsmodus:** Ein technisch/fachlich kohärentes Paket nach dem anderen; Status (SHA, CI, Codex, PASS/BLOCKED, konkreter Rest) in #716. Bestehende PASS und Betreibererklärungen weder ignorieren noch erneut anfragen.

---

## ARCHIVIERTE frühe Gate-Beschlüsse (nicht erneut starten)

## Archivierter früherer Gate-Kontext (ab 13.11.2026; nicht die aktive Priorität)

Stand: 2026-11-13 (Prioritätsentscheidung; historische nachfolgende ULC-Funktionspläne sind archivierter Kontext)

## Operative ULC-Linz-Priorität ab 13.11.2026

**Aktualisierung 21.11.2026 – delegierte technische Merges:** Der Betreiber hat rein technische PR-Merges nach exakten vollständigen CI-/Review-PASS und Negativprüfung auf produktive Side-Effects allgemein delegiert. Daher keine neue Chat-Freigabe für jeden solchen Merge. **Nicht delegiert**: Cloudflare-Deployment oder Worker-Upload, produktive Daten-/Rollen-/Secrets-Änderung, Löschung, Aufbewahrungs- und Datenschutzentscheidung, Echtdatenstart, Ingress, Providerkosten und jede explizite Freigabe fachlich gesperrter Produktionsverträge. Bei fraglichen Main-Push-Automatiken vorher Betreiberentscheid. In einem Paket arbeiten, kein zusätzlicher Codex/Work-Agent für reine Doku. Nächster technischer Schritt: Produktionsrollen-/Geschütztmodus-Nachweise aus Issue #607 abschließen, anschließend A/B/C-Echtbetriebsblocker gebündelt lösen; kein zweiter Technikpilot.

**Aktiver Auftrag:** [ULC Produktiv-Sprint P00–P05, Issue #607](https://github.com/martinirrgeher-cloud/appbasis/issues/607). Der Betreiber hat entschieden, **alle bereits vorhandenen ULC-Linz-Module** in einen zunächst privat zugänglichen Echtbetrieb überzuführen. **Neue Funktionen, allgemeine UI-Optimierungen und unabhängige alte N-/A-/M-Sprints sind bis zu einer späteren neuen Entscheidung ausgesetzt.**

Der aktuelle Einstieg ist **P00 read-only Produktionsaudit** mit [nachweisbezogener Blocker-Matrix](apps/ulc-linz/PRODUCTION-READINESS-P00.md), danach größere isolierte Sicherheits-/Lifecycle-/Privacy-Drafts P01–P03, Integrations-/Betriebsnachweise P04 und gesonderter Go-live P05. Maßgebliche Produktionsblocker stehen in [Issue #483](https://github.com/martinirrgeher-cloud/appbasis/issues/483). Änderungen an Autorisierung, Retention, Identitätsrollen, Datenbanken, Produktion, Ingress, Restore-Promotion und dem tatsächlichen `blocked`-Produktionsvertrag bleiben **separat freigabepflichtig**; N16 #602 sowie gestapelte Security-Drafts bleiben gesperrt. Autonome Entwicklung ist nur innerhalb der zuvor freigegebenen, nicht sicherheitskritischen Grenzen erlaubt.

**Kollisionsregel:** Der nachfolgende Gate-Text dokumentiert frühere Arbeit. Soweit er A10/A11/UI-Arbeit als nächsten Schritt empfiehlt, widerspricht er der neuesten Betreiberentscheidung und wird **nicht** erneut zur aktiven Aufgabenquelle. Vor jedem technischen Schritt den Live-Stand in GitHub, das Issue #607, #483, #530 und die tatsächlichen CI-/PR-/Deployment-SHAs erneut prüfen. Unveränderte frühere Handy-PASS nicht neu testen.


Diese Datei ist die operative, chatübergreifende Steuerung für den **aktuell zu
liefernden Gate-Scope**. Sie ersetzt keine Roadmap, ADR oder Security-Grenze.
Volatile PR-, CI-, Review- und Branch-Zustände werden ausschließlich live aus
GitHub abgeleitet.

## Aktuelles Ziel

**ULC Linz – funktionale Abnahme und UX-Fertigstellung nach dem abgeschlossenen M6-Plattformentwicklungsmeilenstein (Issue #505).**

Aktive Arbeit konzentriert sich auf **tatsächlich noch offene funktionale Punkte**, nicht auf pauschale Wiederholungen bereits bestandener ULC-Handytests. Die bisherigen Betreiber-PASS gelten weiterhin; ein neuer Code-/CI-Head entwertet sie **nicht automatisch**. Nur direkt betroffene Pfade werden bei Änderungen gezielt erneut abgenommen.

Bereits bestätigte Teilstände: Anmeldung/Anwesenheit als Wochenansicht und separater Voranmeldung (Preview/Acceptance PASS, PR #438); verlustarmes Anwesenheits-Autosave (#460); Trainingsdokumentation v1 (#440); mobile Benutzerverwaltung und Navigation (#469/#470), Rechteprofile aller Benutzer (#477), archivierte Übungen/Kategorien (#472) und Athletenreaktivierung (#474). Mehrere mobile UI-Prüfungen wurden durch den Betreiber am 31.10.2026 mit PASS bestätigt. Die PWA steht im Code (#479), ohne dadurch eine aktuelle Installationsabnahme zu behaupten.

**Aktueller funktionaler Wiedereinstieg:** Nur die wirklich offenen, unabhängigen App-Aufgaben aus Issue #505/#509 bearbeiten. Der erste kompakte Nutzerslice ist **A10 – rollenabhängig vereinfachte Startansicht**: ausschließlich nach bereits serverseitig bestätigter Modulverfügbarkeit nutzbare Funktionskarten anzeigen, rein technisches AppBasis-Badge entfernen, feste Navigation/Abmeldung und bestehende Rechte unverändert lassen. Keine neue Datenbank, kein neuer Rollenvertrag und nur zielgerichtete UI-Regressionen. Danach nach Nutzen **A03 (U12/U14) bzw. A04 (integrierte Anwesenheitsstatistiken)** und weitere gemeinsam priorisierte App-Funktionen bearbeiten, ohne bestätigte Abläufe erneut aufzubauen. U12 besitzt bereits einen Backenddienst; U14 noch nicht.

**Bewusste Trennung:** Neue komplexe Anmelde-/Trainingstage-Erweiterungen aus Issue #509 können auf einem eigenen Draft-Branch mit Schema-/Datenschutz-Gates stehen. Deren fehlende produktive Schema-/Export-/Retention-Freigabe blockiert **nicht** unabhängige schemafreie UI-/Funktionsverbesserungen auf einem frischen Branch von `main`. Unsichere Draft-Schemaänderungen weder in neue App-PRs einbeziehen noch vorzeitig mergen; Preview-/Produktionsmigration erfordert weiterhin eigene Betreiberfreigabe. Die abgeschlossene Funktionärsrolle und die alte mobile-Formatierungs-Vorlage sollen nicht nochmals als offene PRs bearbeitet werden (siehe Issue #505).

**Read-only Befund vom 05.11.2026:** In der isolierten Neon-ULC-Preview
fehlen beide `note`-Spalten aus der bereits auf `main` enthaltenen
App-Schema-v11-Migration `0010_ulc_linz_registration_notes.sql`.
Ein rein migrationsfreier Runtime-Refresh muss deshalb **vor jedem
Provider-Write fail-closed** abbrechen, bis die separate v11-Preview-
Migration ausdrücklich freigegeben, angewendet und geprüft wurde.
CI-PASS für den Workflow allein ist keine Freigabe. Keine stillschweigende
Migration oder Aktivierung der A02.4-Draft-v12-Funktionen.

**ULC Preview-UI-Updates ohne Datenbankänderungen:** Der operative Weg für
reine Frontend-/Runtime-Änderungen ist
`.github/workflows/ulc-linz-e6h-preview-runtime-refresh.yml`
(Anzeigename: „ULC Linz Preview – Aktuelle App aktualisieren“, `main`,
explizites `apply`). Dieser Workflow verwendet den bestehenden
Standardmodul-Worker, **keine Migration, keine R2-Bucket-Anlage**,
verifiziert nach dem Deploy den exakten Git-Head sowie die Startseiten-
und API-Sicherheitsgrenzen. Historische `ulc-linz-d4-preview.yml`-
und `ulc-linz-e7b9-preview.yml`-Deploys sind **keine** generischen
Aktualisierungswege: Sie enthalten jeweils einen veralteten R2-
beziehungsweise Schema-v4-Gate. Weder M6-Produktions-Release-Assistent
noch Produktions-Refresh-Chain für diese isolierte App-Preview verwenden.
Vor einem neuen mutierenden Workflow-Start immer den aktuellen
Betreiberfreigabe-Scope und das aktuelle `main` prüfen.

**Abnahmestatus:** Repo-Code und frühere PASS belegen zahlreiche geprüfte Nutzerabläufe. Das ist keine Behauptung, jeder neue Head sei live ausgeliefert oder alle neuen Funktionen seien abgenommen. Neue oder geänderte Funktionen brauchen nur risikobasierte passende Regressionen. Bestehende Preview-/Produktions-/Testdaten-Mutationsgrenzen gelten unverändert.

**Eigenständiges Sicherheits-Backlog:** Issue #483 bleibt offen; `status=blocked`, alle Datenschutz-/M5-/M6-/Production-/Public-Ingress- und Restore-Promotion-Sperren bleiben unverändert. Sicherheitsrelevante neue UI-/API-Änderungen benötigen weiterhin die regulären Auth-/DB-Tests. Das Backlog #483 ist jedoch **nicht** die aktive tägliche Entwicklungsschleife, solange nicht ausdrücklich eine Produktionsfreigabe beauftragt wird.

## Separates, derzeit zurückgestelltes ULC-Production-Readiness-Backlog (Issue #483)

**ULC M6 – Production-Readiness-Blocker aus Issue #483 sicher schließen.**

Die ursprünglichen neun Evidence-Drifts wurden nach Fach- und Testprüfung
in PRs #484–#486 korrigiert. PRs #487–#488 haben den persönlichen
Trainingsblock-Favoriten-Lifecycle um organisationsgebundene Löschung,
35-Tage-Löschmarker und Schutz vor Wiederanlage erweitert. CI ist dafür
erfolgreich; **weder Trainingsblöcke noch ULC insgesamt sind produktionsreif**.

Abgeschlossener Teilstand: **offline PostgreSQL-Restore-Replay
der Trainingsblock-Favoriten-Löschmarker**, mit read-only Ermittlung
gültiger Löschmarker vom nachweislich neueren autoritativen Stand,
atomarem Replay in einen nicht erreichbaren Restore-Kandidaten, exaktem
Zeitstempelkonfliktschutz, idempotenten Wiederholungen, Mandantentrennung
und echten PostgreSQL-Regressionstests.

Abgeschlossener Teilstand: **read-only Retention-Preflight** für abgelaufene Trainingsblock-Favoriten-Löschmarker (PR #490). Die Ablaufprüfung erkennt verbliebene Favoriten und paginiert, ohne Marker oder Daten zu löschen.

Abgeschlossener Teilstand: **privilegierte, serverseitig autorisierte Favoritenlöschung beim Benutzer-Lifecycle** (PR #491, ohne Aktivierung).

Abgeschlossener Teilstand: **read-only Training-Blocks Usage-Ownership-Bestandsprüfung** (PR #492). Das mandantengetrennte, ausschließlich aggregierte Inventar weist fehlende Referenzen und Freitextrisiken aus.

Abgeschlossener Teilstand: **kanonischer, nur lesender Nachweis für Trainingsblock-Usage zu Athlet** (PR #493). Plan, Element, Organisation und Event-ID werden exakt geprüft; unsichere historische Zuordnung wird verweigert.

Abgeschlossener Teilstand: **persistente, atomare Subject-Attribution für Trainingsblock-Usage im Modul-Owner** (PR #494). Schema v6, transaktionale Event-/Owner-Zuordnung, Löschmarker, konkurrenzsichere Subject-Löschung, reale PostgreSQL-E2E, Datenschutz-/Export-Inventar. Die Modul-Migration ist veröffentlicht, aber in Preview und Produktion **nicht angewendet**.

Abgeschlossener Teilstand: **ULC-seitig vorbereiteter verifizierter Trainingsplan-Writer** (PR #495). Der neue App-Adapter prüft kanonische Plan-/Athleten-Identität, Revision und Event-ID, schreibt auf ausdrückliche Injektion über den atomaren Modul-Weg und fällt bei Ablehnung nicht auf Legacy zurück. Die laufende App injiziert diesen Pfad nicht.

Abgeschlossener Teilstand: **offline Restore-Reconciliation der Training-Blocks-Usage-Subject-Löschmarker** (PR #496). Auch abgelaufene Marker werden vollständig in der neuen Autorität nachgewiesen; ein isolierter Restore-Stand übernimmt sie mit exaktem Konfliktschutz und entfernt nur eindeutig attributierte Nutzungen. Quality und PostgreSQL-E2E PASS; kein Runtime-Caller.

Abgeschlossener Teilstand: **kanonisch autorisierter ULC-Athleten-Lifecycle-Folgeschritt** (PR #497). Erst ein gültiger, organisationsgebundener, nicht abgelaufener Athleten-Stammdaten-Löschmarker (nach zwölfmonatiger Deaktivierung) und aktive Admin-Rechte erlauben getrennte, idempotent erneut aufrufbare Löschschritte im Trainingsplan- und Usage-Modul. Echter PostgreSQL-Teilausfall-/Wiederholungsnachweis vorhanden; kein Runtime-Caller.

Abgeschlossener Teilstand: **privilegierter read-only Athleten-Folgelösch-Preflight** (PR #498). Der ULC-Admin kann innerhalb der gültigen 35-Tage-Stammdaten-Löschmarkerfrist die organisationsgebundenen, rein lesenden Plan-/Training-Blocks-Owner-Marker und verbleibende eindeutig attributierte Datensätze vergleichen. Zustände `source-unverifiable`, `follow-up-pending`, `owner-marker-conflict`, `owner-markers-match` sind diagnostisch, keine appweit-atomare Vollständigkeitsgarantie. Reale PostgreSQL-E2E und Quality PASS, kein Runtime-Caller.

Abgeschlossener Teilstand: **Privacy-/Recovery-Policy-Gate für einen möglichen dauerhaften Athleten-Löschauftrag** (PR #499). Ein reiner Reader markiert offene Owner-Löschschritte ab 7 Tagen vor Ablauf des belegbaren 35-Tage-Markers als dringend; abgelaufene oder widersprüchliche Daten erlauben keinen automatischen Retry. Maschinenlesbare Policy hält längere Subject-ID-Retention und ein nicht owner-atomares App-Ledger ausdrücklich gesperrt.

Abgeschlossener Teilstand: **read-only Trainingsdokumentation-/ULC-Anwesenheits-Privacy-Inventar** (PR #500). Ein organisationsgebundener Reader zählt Dokumentationswurzeln und historische Fremdteilnehmer-Revisionslisten sowie ULC-Anwesenheit, Registrierung und Anmeldehistorie. Einfache Wurzel-Löschung hinterließe in Fremddokumentationen persönliche `participantId`/`displayName`-Einträge; echtes isoliertes PostgreSQL-E2E und Admin-Autorisierungsprüfung PASS.

Abgeschlossener technischer Teilstand (#501/#502): **Trainingsdokumentation v2 – owner-lokale strukturierte Athletenlöschung und Revisions-Redaktion mit gehärteten Trigger-Rechten und Lock-Reihenfolge**. Standardmodul **und ULC-App-Manifeste** führen Schema v2 nur als noch nicht ausgeführte, versionierte Migration. Die ULC-Privacy- und Export-Verträge sind auf 61 Tabellen erweitert und sperren den privaten Löschmarker für normale Exporte; das Runtime-/Provider-Schema bleibt bis zur ausdrücklichen Freigabe unverändert. Eine neue noch nicht angewendete Modulmigration ergänzt für genau `(organization, subject)` einen 35-Tage-Löschmarker. D4-/M5-Vertrags- und Backup-/Restore-Prüfungen erwarten 34 Migrationen sowie explizit nachgewiesene, nicht öffentlich ausführbare Schutzfunktionen. Die AppFactory prüft ihre exakte PL/pgSQL-Implementierung und die PUBLIC-EXECUTE-Sperre am Datenbankkatalog. DB-seitige Trigger sperren markierte Subjects/Teilnehmer in Root- und Revisions-Schreibpfaden und serialisieren mit dem privilegierten Löschpfad über Advisory-Transaktionslocks. Der ausdrücklich **nicht verdrahtete** Modul-Owner-Writer entfernt in einer Transaktion die Dokumente und Revisionen eines gelöschten Root-Subjects sowie alle exakt zuordenbaren Teilnehmer-Einträge aus historischen Revisionen anderer Athleten. Er erhält die übrigen Teilnehmerdaten, Notizen und Reihenfolge, validiert den Marker und den null verbleibenden strukturieren Bestand; Wiederholung idempotent. Echte PostgreSQL-E2E müssen Teilnehmerfremddokumente, historisierte Revisionen, Race-/Wiederanlage-Sperre, Org-Isolation und Marker-Konflikte bestätigen.

Unmittelbarer Folgeslice: **Offline-Restore-Replay der Trainingsdokumentations-Subject-Löschmarker**. Ein vollständiger, read-only Repeatable-Read-Snapshot aller noch vorhandenen Modul-Owner-Marker (auch abgelaufener) wird vor dem ersten Ziel-Write vollständig auf gültige Zeitstempel, exakte 35-Tage-Retention, eindeutige Org/Subject-Identitäten und zukünftige Entscheidungen geprüft. Das strikt offline bleibende Ziel replayt jeden Marker über denselben atomaren Lösch-/Redaktionspfad wie der verifizierte Owner-Delete: org-/subject-gebundene Locks, identische Marker idempotent, widersprüchliche Marker fail-closed, Root samt Revisionen sowie Teilnehmerreferenzen in **allen historischen Fremd-Dokumentationsrevisionen** entfernen, Residual-Check vor Commit. Simuliertes altes Restore und echte isolierte PostgreSQL-E2E einschließlich abgelaufener Marker, Konflikt, Fremdorg und stale Writer dienen als Nachweis. Keine neue Migration, keine App-Runtime oder Restore-Promotion.

Nächster Teilstand (vorbereiteter, nicht aktivierter ULC-Owner-Schritt): **Anwesenheits-/Anmeldehistorien eines nachweislich gelöschten Athleten auf isoliertem, schreibgeschütztem Datenbankstand vollständig entfernen**. Der neue app-eigene Transaktionswriter löscht exakt mandanten-/athletenbezogen die Anwesenheitszeilen, aktuellen Anmeldungen und die gesamte Anmeldungshistorie und validiert danach den Nullbestand. Rollback bei Teilausfall; fremde Teilnehmer und gemeinsame Trainingssessions bleiben erhalten. Der getrennte ULC-App-Koordinator fordert aktive kanonische Adminrechte, einen noch gültigen originalen Athletenlöschmarker und eine ausdrücklich bestätigte externe Schreibsperre vor jeglichem Löschvorgang. Reale PostgreSQL-Tests erfassen Löschung, Mandantentrennung, Wiederholung und Rollback. **Die veröffentlichte ULC-Datenbank v9 erlaubt weiterhin Wiederanlage aus alten Schreibern**: ein gezielter Regressionstest dokumentiert dies. Deshalb ist der Writer nicht live-sicher, kein öffentlicher Caller wird verdrahtet und Produktiv-/Restore-Promotion bleiben blockiert. Der nächste notwendige Slice muss DB-seitige Löschmarker und Schutz aller drei Schreibpfade samt Restore-Replay hinzufügen.

**Weiterhin fehlend:** Die Runtime-Kopplung an das originale kanonische Athletenlöschrecht, beweiskräftige neuere vollständige Autoritäts-Backups, die App-/Owner-übergreifende Restore-Promotion- und Retention-Politik sowie Freitext-, Anmelde- und Anwesenheits-Lifecycle. Ein leeres Marker-Inventar beweist keine historische Löschvollständigkeit; ein Teil-Fehlschlag darf nie als freigegebener Restore gelten.

**Aktivierungsgrenze:** Die Korrektur historischer Revisionen ist eine ausdrücklich begrenzte Datenschutz-Ausnahme vom bisherigen `immutable`-Vertrag und **noch nicht** fachlich für produktive Anwendung freigegeben. App-weite kanonische Autorisierung vor dem Call, Athletes-Owner-Originaltombstone innerhalb seiner 35 Tage, operativ belegte Backup-/Restore-Source-Autorität und Promotion-Politik, dokumentierter Umgang mit unstrukturierten Texten sowie ULC-Anwesenheit/Anmeldehistorien fehlen weiterhin. Keine Preview-/Produktionsmigration, kein aktiver Caller, kein Deployment, kein M6/Ingress.

- Keine Produktions- oder Preview-Migration, kein Deploy und kein Provider-Write
  ohne ausdrückliche Betreiberfreigabe.
- Keine aktivierte App-Lösch-/Restore-/Retention-Runtime und keine stille
  Änderung der bestehenden Favoritenoberfläche.
- Restore-Promotion und Marker-Purge bleiben blockiert, bis die
  appübergreifende M4-/M5-Restore-, Backup- und Autorisierungspolitik belegt ist.
- Production Contracts für `training-blocks` und `ulc-linz` bleiben
  `blocked`; M6-Composition-Gate und Public Ingress werden nicht gestartet.
- Normale PR-CI und echte PostgreSQL-E2E plus Exact-Head-Folgeprüfung sind
  erforderlich; ein grüner Einzeltest ersetzt keine Production-Readiness.
- Nach Abschluss des Slices verbleiben Subject-Scope-App-Integration,
  Retention-Purge, sichere Usage-Ownership, Exercise-Catalog und Doku-Lifecycle
  gemäß Issue #483.

## Vorheriger Gate-Scope: ULC-E7B9

**ULC-E7B9 – Trainingsplanung in der isolierten ULC-Preview abnehmen.**

E7B wird mit einer neuen, exakt an den aktuellen App-/Schema-Stand gebundenen
Preview-Abnahme abgeschlossen. Die vorhandene D4-/E7A-Preview-Infrastruktur
wird wiederverwendet; alte D4- oder E7A-Akzeptanzbelege gelten nicht als
Nachweis für die inzwischen erweiterte Trainingsplanung.

Dieser Gate-Scope ist bewusst zweiphasig:

1. Repository-Vertrag, read-only Inspect und automatisierbarer Acceptance-Smoke
   werden vollständig vorbereitet und durch normale CI geprüft.
2. Preview-Migration, Secret-Synchronisierung, Deployment,
   Preview-Testdaten-/Benutzerwrites und die eigentliche Remote-Abnahme werden
   erst nach **ausdrücklicher Nutzerfreigabe für genau diese isolierten
   Preview-Mutationen** ausgeführt.

Abnahme für diesen Slice:

- Ziel bleibt ausschließlich das geschützte GitHub Environment
  `generated-preview-ulc-linz`, Worker `appbasis-ulc-linz` und die
  dedizierte Datenbank `appbasis_ulc_linz_preview`; Produktionsressourcen
  sind ausgeschlossen;
- ein read-only Preflight klassifiziert Training-Blocks Schema v2 und
  Training-Plans Schema v2 fail-closed als aktuell, migrationsbedürftig oder
  drifted und prüft die bestehenden getrennten Preview-Datenbankrollen;
- Training-Plans-Migrationen werden nur über den Modul-Owner-Vertrag und nur
  bei explizitem `apply=true` aus `main` zugelassen; keine direkte
  Fremdmodul-Schemaänderung;
- der Deploy-Pfad verwendet weiterhin den aktuellen Standardmodul-Runtime-Pfad,
  prüft Bundle/Bindings ohne Auto-Provisioning und benötigt eine getrennte
  explizite Freigabe;
- der Acceptance-Smoke arbeitet ausschließlich über öffentliche App-/HTTP-
  Verträge und verifiziert mindestens Login/Zugriff, Trainingswochenansicht,
  Attendance-Anzeige, manuellen Plan-Autosave, Blockvorlagen-Übernahme,
  unabhängigen Snapshot, Save-back als neue Vorlage und sichtbare
  Nutzungsmetadaten;
- Smoke-Testdaten sind eindeutig preview-spezifisch und werden nicht aus
  Produktionsdaten kopiert;
- Optimistic-Concurrency wird mit einem kontrollierten Konfliktfall geprüft;
- Browser-/HTTP-Requests dürfen weiterhin keinen Organisationsscope
  autorisieren;
- erfolgreiche Abnahme wird an exakten `main`-SHA, Workflow-Run(s),
  App-Definition und die definierte Checkliste gebunden; ältere D4-Belege
  bleiben historisch, können E7B9 aber nicht erfüllen;
- ein fehlgeschlagener oder nur teilweise ausgeführter Preview-Lauf erzeugt
  keinen Acceptance-Beleg;
- Repository-Vorbereitung und read-only Inspect verändern weder Preview noch
  Produktion;
- **ohne ausdrückliche Nutzerfreigabe werden in diesem Gate keine
  Preview-Migration, kein Deployment, kein Secret-/Provider-Write und keine
  Preview-Benutzer-/Testdatenmutation gestartet.**

Bis zu dieser Freigabe arbeitet ChatGPT autonom bis zum grünen
Repository-/Readiness-Gate weiter. Für diesen Abschluss-Slice bleiben gezielte
Tests und vollständige CI die primäre technische Abnahme; ein zusätzlicher
breiter M5-Zyklus ist nicht Teil des Scopes.

## Abgeschlossener Gate-Scope: ULC-E7B8 Nutzungsmetadaten

**ULC-E7B8 – Nutzungsmetadaten bei persistierter Blockvorlagen-Verwendung buchen.**

Nach Übernahme und Save-back wird jetzt der bereits in `training-blocks`
vorhandene append-only Nutzungsledger tatsächlich aus der Trainingsplanung
angeschlossen. Gezählt wird eine erfolgreiche, persistierte Planblock-
Vorkommnis mit Blockvorlagen-Provenienz – nicht das bloße Öffnen oder
Auswählen im Browser.

Abnahme für diesen Slice:

- eine Nutzungsbuchung entsteht erst nach erfolgreicher Persistenz eines
  Planstands mit neuem Planblock-Item und `sourceBlockId`;
- Create, das spätere Hinzufügen einer Blockvorlage per Update sowie eine
  Plankopie mit übernommenen Block-Provenienzen buchen die jeweiligen neuen
  Planblock-Vorkommnisse;
- reine Text-/Parameteränderungen, Umsortierung und weitere Autosaves eines
  bereits bestehenden Planblocks erhöhen die Nutzungszahl nicht;
- dieselbe Blockvorlage darf mehrfach in demselben oder in verschiedenen
  Plänen vorkommen; jede neue persistierte Planblock-Item-Identität zählt
  genau einmal;
- Entfernen und späteres erneutes Einfügen erzeugt wegen neuer Planblock-
  Item-ID eine neue Nutzungsbuchung; der append-only Verlauf wird nicht
  rückwirkend gelöscht;
- `sourceKind` ist `training_plan`, `sourceRef` identifiziert genau
  `planId:itemId`; Browserdaten entscheiden niemals über diese Metadaten;
- Wiederholungen desselben serverseitigen Buchungsversuchs sind über eine
  deterministische Usage-Event-ID idempotent; dafür wird der bestehende
  Usage-Primary-Key genutzt, ohne neue Datenbankmigration;
- das Standardmodul `training-blocks` erhält dafür einen expliziten
  idempotenten Append-Vertrag, während der bestehende normale
  `recordUsage`-Vertrag unverändert bleibt;
- Usage-Metadaten werden erst nach erfolgreichem Planwrite geschrieben. Ein
  Fehler der sekundären Metadatenbuchung darf den bereits gespeicherten Plan
  nicht in einen scheinbar fehlgeschlagenen Zustand versetzen; der
  idempotente Buchungsversuch wird einmal sicher wiederholt und Fehler danach
  ohne Nutzdateninhalt diagnostiziert;
- Archivierung einer Vorlage verhindert weiterhin neue direkte Übernahmen,
  macht aber bereits vorhandene Plan-Provenienz nicht rückwirkend ungültig;
- bestehende Blockübernahme, Save-back, Attendance, Autosave und Optimistic
  Concurrency bleiben unverändert;
- anschließend bleibt als E7B-Abschluss die isolierte Preview-Abnahme offen;
- keine Preview-/Production-Migration, kein Preview-/Production-Deploy und
  kein Provider-/Produktionswrite.

Für diesen normalen Produktslice gilt weiterhin `Codex sparsam`: gezielte
Tests und vollständige CI sind die primäre Abnahme; Codex nur bei echtem
Architektur-/Security-Anlass.

## Abgeschlossener Gate-Scope: ULC-E7B7 Planblock als Vorlage

**ULC-E7B7 – Planblock als neue Blockvorlage speichern.**

Nach der read-only Übernahme von Blockvorlagen schließt dieser Slice den
fachlichen Rückweg aus der Trainingsplanung. Ein bereits gespeicherter
Planblock kann ausdrücklich als **neue** Trainingsblock-Vorlage angelegt
werden. Eine bestehende Quellvorlage wird dabei niemals still aktualisiert
oder überschrieben.

Abnahme für diesen Slice:

- gespeichert wird ausschließlich ein serverseitig gelesener Block aus der
  aktuell gespeicherten Planrevision; der Browser sendet weder
  `organizationId` noch den zu speichernden Blockinhalt;
- der Request benennt nur Plan-ID, Planblock-Item-ID, erwartete Planrevision,
  Ziel-Trainingsgruppe und optional einen Vorlagennamen;
- der Write benötigt gleichzeitig `training-plans:edit` und
  `training-blocks:edit`; beide Autorisierungen müssen dieselbe Organisation
  und denselben Actor ergeben;
- Zielgruppen werden ausschließlich aus aktiven ULC-Trainingsgruppen derselben
  Organisation angeboten und serverseitig erneut validiert;
- Save-back erzeugt immer eine neue Blockidentität mit Revision 1; vorhandene
  `sourceBlockId`/`sourceBlockRevision` des Planblocks werden nicht als
  Update-Ziel verwendet;
- Blockname, Dauer und Blocknotiz werden aus dem gespeicherten Planblock
  übernommen; ein ausdrücklich angegebener neuer Vorlagenname darf nur den
  Namen überschreiben;
- jede Planübung muss eine aktive Katalog-Provenienz besitzen; manuelle
  Übungen ohne `sourceExerciseId` sind für eine wiederverwendbare
  Blockvorlage fail-closed nicht speicherbar;
- Planwerte werden nur dann in Block-Parameter-Overrides zurückgeführt, wenn
  der Katalogschlüssel eindeutig bestimmbar ist: `sets` und `repetitions`
  auf ihre gleichnamigen Parameter, `amount` über genau einen passenden
  numerischen Parameter mit derselben Einheit; bei fehlender oder mehrdeutiger
  Zuordnung wird nicht geraten, sondern mit fachlichem Fehler abgebrochen;
- der Plan-Kommentar einer Übung wird als Block-Übungsnotiz übernommen;
  nicht mehr strukturiert im Plan vorhandene Parameter werden nicht aus
  Freitext zurückgeparst;
- der Editor bietet pro gespeichertem Planblock eine mobile Aktion
  „Als Vorlage speichern“ mit Gruppenwahl; schmutzige, speichernde oder
  konfliktbehaftete Entwürfe dürfen nicht exportiert werden;
- nach erfolgreichem Anlegen wird die neue Vorlage in der laufenden
  Trainingsplanung auswählbar, ohne den aktuellen Planinhalt zu verändern;
- bestehende Attendance-Anzeige, Blockübernahme, Autosave und Optimistic
  Concurrency bleiben unverändert;
- Nutzungsmetadaten der übernommenen Quellvorlage und die isolierte
  Preview-Abnahme bleiben getrennte Folgeslices;
- keine Datenbankmigration, kein Preview-/Production-Deploy und kein
  Provider-/Produktionswrite.

Für diesen normalen Produktslice gilt weiterhin `Codex sparsam`: gezielte
Tests und vollständige CI sind die primäre Abnahme; Codex nur bei echtem
Architektur-/Security-Anlass.

## Abgeschlossener Gate-Scope: ULC-E7B6 Blockvorlagen übernehmen

**ULC-E7B6 – Blockvorlagen in die Trainingsplanung übernehmen.**

Nach der fertigen Anwesenheitsanzeige wird die eigentliche Planbearbeitung
weiter ausgebaut. Dieser Slice verbindet das bereits vorhandene Standardmodul
`training-blocks` read-only mit `training-plans`: Eine Blockvorlage kann in
einen Tagesplan übernommen werden, danach bleibt der Planblock als eigener
Snapshot unabhängig von späteren Änderungen der Vorlage.

Abnahme für diesen Slice:

- die Trainingsplanung kann aktive, für ULC gültige Blockvorlagen serverseitig
  auflisten; Organisation und Berechtigung bleiben ausschließlich
  serverautorisiert;
- der Planeditor bietet einen kompakten Blockvorlagen-Picker statt nur
  manueller Blockanlage;
- bei Übernahme werden Name, Dauer, Notiz, Übungen und Parameterwerte in einen
  neuen Planblock kopiert;
- `sourceBlockId` und die exakt verwendete `sourceBlockRevision` werden nur
  als Provenienz gespeichert;
- spätere Änderungen an der Vorlage verändern einen bereits übernommenen
  Planblock nicht;
- Übungsprovenienz aus der Vorlage bleibt erhalten, ohne den Katalog beim
  normalen Bearbeiten rückwirkend zu erzwingen;
- eine Vorlage darf mehrfach und in mehrere Tage übernommen werden; jeder
  übernommene Planblock erhält eigene Plan-Item-Identitäten;
- bestehender Wocheneditor, Attendance-Filter, Autosave und Optimistic
  Concurrency bleiben unverändert;
- noch kein Rückspeichern eines Planblocks als neue Vorlage in diesem Slice;
- keine Datenbankmigration, kein Preview-/Production-Deploy und kein
  Provider-/Produktionswrite.

Für diesen normalen Produktslice gilt weiterhin `Codex sparsam`: gezielte
Tests und vollständige CI sind die primäre Abnahme; Codex nur bei echtem
Architektur-/Security-Anlass.

## Abgeschlossener Gate-Scope: ULC-E7B5 Anwesenheit

**ULC-E7B5 – Anwesenheitsanzeige und Filter in der Trainingsplanung.**

Nach Abschluss des `training-plans`-Production-Lifecycle-Slices geht die
fachliche Trainingsplanung weiter. Dieser Slice bleibt bewusst read-only in
Bezug auf Anwesenheit: Die Trainingsplanung zeigt die bereits im
`ulc_linz_training_attendance`-Owner vorhandenen Statuswerte an, ändert sie
aber nicht.

Abnahme für diesen Slice:

- der bestehende ULC-Training-Session-Owner liefert eine organisations- und
  athletengebundene Attendance-Leseabfrage für einen Datumsbereich;
- nur nicht abgesagte Trainingseinheiten werden in der Trainingsplanung als
  Anwesenheit gewertet;
- der Wochenendpunkt der Trainingsplanung liefert neben den Plänen die
  Anwesenheitsdaten des ausgewählten aktiven Athleten für exakt dieselbe Woche;
- der Browser akzeptiert nur den neuen expliziten Attendance-Responsevertrag
  und behält Organisationsscope ausschließlich serverseitig;
- jeder Tag zeigt vorhandene Statuswerte kompakt an;
- ein Filter bietet `Alle`, `Anwesend`, `Entschuldigt`, `Abwesend`,
  `Offen` und `Kein Eintrag`;
- bei mehreren Einheiten an einem Tag matcht ein Statusfilter, sobald mindestens
  eine der Einheiten den gewählten Status besitzt;
- der Filter verändert weder Planinhalt noch Attendance und löst keine
  zusätzlichen Schreiboperationen aus;
- bestehender Wocheneditor, Autosave und Optimistic Concurrency bleiben
  unverändert;
- keine Datenbankmigration, kein Preview-/Production-Deploy und kein
  Provider-/Produktionswrite in diesem Slice.

Für diesen normalen Produktslice gilt weiter `Codex sparsam`: CI und gezielte
Tests sind die primäre Abnahme; ein Codex-Review ist nur bei einem echten
Security-/Architektur-Finding notwendig.

## Abgeschlossener Gate-Scope: `training-plans` Production-Lifecycle

**AppFactory / ULC – `training-plans` Production-Lifecycle als erster
modulbezogener Folgeslice nach dem Composition-Gate.**

Das modulare Production Composition Gate ist jetzt die verbindliche
Architekturgrundlage. Der unmittelbar folgende Slice schließt bewusst nur die
modul-lokale Lifecycle-Lücke von `training-plans`; die ULC-App selbst bleibt
weiter fail-closed, bis auch die übrigen ausgewählten Modul- und app-eigenen
Lifecycle-/Privacy-Anforderungen belegt sind.

Abnahme für diesen Slice:

- `training-plans` erhält eine getrennte privilegierte Lifecycle-Grenze für
  die physische Löschung aller Pläne eines Subjects innerhalb exakt einer
  Organisation;
- gelöscht werden Planidentitäten, sämtliche unveränderlichen Revisionen und
  alle darin enthaltenen Items/Notizen/Kommentare; der Vorgang ist idempotent
  und liefert explizite Löschzählungen;
- Autorisierung und Löschentscheidung bleiben beim konsumierenden App-Lifecycle.
  Das Standardmodul persistiert zusätzlich einen minimalen Subject-Löschmarker
  für das etablierte 35-Tage-Restore-Reconciliation-Fenster;
- Create/Update/Purge verwenden dieselbe subject-gebundene PostgreSQL-
  Transaktionssperre. Ein bereits autorisierter, aber erst nach dem Purge
  fortgesetzter Create sieht den Marker und failt geschlossen statt Daten
  wiederherzustellen;
- Schema v2 ergänzt dafür genau eine modul-eigene additive Marker-Migration;
  es entsteht kein Cross-Owner-Foreign-Key;
- der normale `training-plans`-HTTP-/Edit-Pfad exponiert die Lifecycle-
  Operation nicht;
- In-Memory- und PostgreSQL-Evidence müssen Organisationsgrenze, historische
  Revisionen, personenbezogene Freitexte, Idempotenz und Nicht-Betroffenheit
  anderer Subjects/Organisationen beweisen;
- erst mit hash-gepinnter Evidence darf der Modulvertrag
  `modules/training-plans/appbasis.production.json` für `lifecycle` auf
  `verified` und der Modulstatus auf `ready` wechseln;
- `apps/ulc-linz/appbasis.production.json` bleibt in diesem Slice
  ausdrücklich `blocked`; insbesondere Training-Session/Attendance,
  Training-Blocks, Exercise-Catalog sowie app-eigener Lifecycle/Privacy bleiben
  getrennte Folgeslices;
- dieser Repository-Slice veröffentlicht die additive Schema-v2-Migration nur
  im Repository; er führt keine Preview-/Production-Migration, kein Deployment
  und keinen Provider-/Produktionswrite aus.

Wegen der Lifecycle-/Privacy-Relevanz gilt nach vollständiger Exact-Head-CI eine
ChatGPT-Folgepfadprüfung und anschließend genau ein finaler Exact-Head-Codex-
Review vor Merge.

## Abgeschlossener Gate-Scope: modulares Production Composition Gate

**AppFactory / ULC-M6 – modulares Production Composition Gate für die laufende Produktions-Revalidierung.**

Die frühere Kopfzeile zu ULC-E7A6 war nach dem Abschluss der E7A-/E7B-Code-Slices
nicht mehr der reale operative Gate-Stand. E7B3/E7B4 sind auf `main`
abgeschlossen; die anschließende ULC-Produktions-Revalidierung hat gezeigt,
dass das bisherige monolithische M5-`12/12`-Gate Plattform-Baseline und
fachmodulspezifische Produktionsanforderungen unzulässig koppelt. Bei jeder
neuen Modulkomposition würden dadurch auch nicht betroffene Plattformkriterien
und nicht ausgewählte Module erneut zum Release-Blocker.

Der aktuell freigegebene Architektur-Slice korrigiert ausschließlich diese
Gate-Komposition:

- M5 bleibt als historische Plattform-/Security-Evidence erhalten, ist aber
  nicht mehr der obligatorische Gesamtbeweis für jede spätere Moduländerung;
- M6 hält frische Plattform-Livechecks (Private Security Smoke und Protected
  Lifecycle Preflight) getrennt von der App-Komposition;
- jedes Standardmodul besitzt einen eigenen fail-closed
  `appbasis.production.json`-Vertrag;
- eine App bewertet ausschließlich die in `appbasis.app.json` tatsächlich
  ausgewählten Module und ihre Plattformservices;
- ein `verified`-Status benötigt hash-gepinnte Evidence im eigenen
  Modul-/App-Scope; Drift failt geschlossen;
- Modul-/App-Definition, Datenbankowner und Schema-Kompatibilität bleiben
  maschinenlesbar gebunden;
- neue Factory-Apps und -Module werden standardmäßig `blocked` erzeugt und
  müssen ihren Production-Contract ausdrücklich belegen;
- die M6-Kette ersetzt `m5_evidence` durch ein kurzlebiges
  `composition_gate`; Pilot-Ingress und Smoke-Principal akzeptieren nur
  dieses autoritative Gate innerhalb seines 15-Minuten-Fensters;
- Plattform-Prerequisites müssen zusätzlich innerhalb eines begrenzten
  Freshness-Fensters liegen;
- nicht ausgewählte Module dürfen eine App weder blockieren noch autorisieren;
- Änderungen am Composition-/Security-Gate sind nicht safe-resumable und
  verlangen einen frischen Exact-Head-Pfad;
- dieser Code-/Workflow-Slice führt selbst keinerlei Production-DB-, Provider-
  oder Deployment-Mutation aus.

Abnahme für diesen Gate-Slice:

1. vollständige Exact-Head-CI inklusive PostgreSQL-E2E;
2. Regressionstests für Modul-Selektion, Compatibility, Evidence-Drift,
   Prerequisite-Freshness und kurzlebige Gate-Revalidierung vor Writes;
3. ein finaler Exact-Head-Codex-Architecture/Security-Review;
4. bei Finding genau ein gebündelter Fix + Exact-Head-CI + Re-Review;
5. Merge erst ohne offene Major/P1/P2-Findings.

Nach diesem Architektur-Gate werden die derzeit bewusst `blocked` markierten
Lifecycle-/Privacy-Anforderungen der tatsächlich ausgewählten ULC-Module als
eigene modulbezogene Production-Slices geschlossen. Sie werden nicht durch
globale M5-Pins oder Anforderungen nicht ausgewählter Module ersetzt.

## Vorheriger Gate-Scope: ULC-E7A6

**ULC-E7A6 – Trainingsblöcke Paritätsmetadaten und isolierte Preview-Abnahme.**

E7A1–E7A4 sind auf `main` abgeschlossen. E7A5 hat das Standardmodul am
11.10.2026 erfolgreich in die isolierte ULC-Preview migriert und den
Standardmodul-Runtimepfad dort deployed. Die technische v1-Preview-Abnahme ist
damit abgeschlossen.

Der anschließende Alt-App-Paritätsabgleich hat genau einen verbleibenden
E7A-Punkt bestätigt: **persönliche Favoriten und Nutzungsinformationen in der
Trainingsblock-Übersicht**. E7A6 schließt ausschließlich diese Lücke:

- additive `training-blocks`-Schema-v2-Migration mit persönlicher
  Principal-Favoritenzuordnung und generischem Nutzungsledger;
- Favorisieren benötigt nur `training-blocks:view` und verändert keine
  fachlichen Blockinhalte;
- Nutzungsdaten werden in E7A6 nur gespeichert/aggregiert und angezeigt; die
  eigentliche automatische Erfassung aus Trainingsplanung bleibt E7B;
- Übersicht und Editor zeigen Favorit, Nutzungsanzahl und letzten
  Nutzungszeitpunkt;
- bestehende Revisionen, Autosave, Archivierung und Katalogreferenzen bleiben
  unverändert;
- Datenschutz-/Exportinventar klassifiziert beide neuen Tabellen fail-closed.

Der E7A6-Preview-Pfad bleibt dreigeteilt: `inspect` ist read-only,
`migrate` darf ausschließlich die v1→v2-Deltamigration anwenden und
`deploy` ist davon getrennt ausdrücklich freizugeben. Runtime-ACLs werden
nach der Migration erneut reconciled und vor dem Deploy verifiziert.

Verbindliche Architekturgrenzen:

- Trainingsblock = wiederverwendbare Inhaltsvorlage; konkrete
  Trainingseinheit/Anwesenheit bleibt im bestehenden `training-session`-Pfad;
- dieselbe Katalogübung darf mehrfach im Block vorkommen;
- Blockwerte überschreiben Katalog-Standardparameter nur innerhalb des
  jeweiligen Blocks;
- nummerierte unveränderliche Revisionen bleiben fachlicher Inhaltsvertrag;
- Favoriten sind principal-gebundene persönliche Präferenz, nicht Teil einer
  Blockrevision;
- Nutzung ist additive Metadatenhistorie, nicht Teil einer Blockrevision;
- keine Cross-Owner-Foreign-Keys in `identity`, `athletes` oder
  `exercise-catalog`;
- Preview-Migration und Preview-Deployment bleiben getrennte Freigabe-Gates;
- Produktion bleibt ein eigenes späteres Gate.

Der vollständige Alt-App-Zielumfang und die Folgeslices sind in
`docs/ULC-TRAINING-BLOCKS.md` festgehalten.

ULC-E6C ist abgeschlossen und am 03.10.2026 in der isolierten Preview
einschließlich der kompakten Drei-Punkte-Navigation, Filter-Overlay und des
getrennten Übungseditor-Overlays praktisch abgenommen worden. Vor Medien- oder
Intelligence-Ausbau werden jetzt Alt-App-Funktionsumfang,
Factory-Wiederverwendbarkeit und der künftige Modul-/Exchange-Vertrag
verbindlich geklärt.

Der bisherige U12-Pfad wird bewusst geparkt. ULC-E5A ist auf `main`
abgeschlossen, die additive Schema-v7-Migration wurde in Preview erfolgreich
angewandt, der anschließende Deploy war erfolgreich und ein unabhängiger
read-only Check bestätigte danach `current`. Die noch fehlende
U12-Adminzuordnung und U12-Oberfläche werden erst später fortgesetzt.

Der aktuelle Produktfokus ist der **Übungskatalog**. Grundlage ist der
bewährte frühere ULC-Linz-Katalog, nicht ein neuer Funktionsentwurf. Die
Übernahme erfolgt jedoch auf den heutigen AppBasis-Sicherheits- und
Persistenzvertrag.

ULC-E6A und ULC-E6B sind auf `main` abgeschlossen. Schema v8 wurde am
02.10.2026 in die isolierte ULC-Preview migriert; der anschließende Preview-
Deploy auf demselben Main-Head war erfolgreich. Der geschützte Runtime/API-
Vertrag für Übersicht, Detail, Create/Update, Deaktivierung und Favoriten ist
damit in der Preview aktiv.

E6C liefert jetzt die sichtbare, kompakte mobile Oberfläche auf genau diesem
bestehenden Serververtrag. Der Zielumfang und die Folgeslices sind in
`docs/ULC-EXERCISE-CATALOG.md` festgehalten.

Verbindliche E6C-Grenzen:

- Navigation wird nur sichtbar, wenn der geschützte View-Vertrag erfolgreich
  geladen wurde;
- die mobile Hauptnavigation zeigt höchstens drei direkte, berechtigte Bereiche
  (Priorität Start, Training, Übungen); weitere freigeschaltete Bereiche werden
  unter „Mehr“ aufklappbar zusammengefasst;
- View und Edit bleiben getrennt: reine Leser sehen Details und dürfen
  persönliche Favoriten setzen, aber keine Katalogdaten verändern;
- Suche bleibt dauerhaft kompakt sichtbar; die erweiterten Filter für Kategorie,
  Trainingsgruppe, Material, Favorit, Aktiv/Archiv und vorhandenen Link öffnen
  als mobiles Overlay/Bottom-Sheet statt dauerhaft Seitenfläche zu belegen;
- Detail/Anlegen/Bearbeiten öffnen als klar getrenntes Editor-Overlay mit den
  Bereichen Basis, Anleitung, Gruppen und Parameter; Speichern führt zurück zur
  Katalogliste und ungespeicherte Änderungen werden beim Schließen geschützt;
- aktive und archivierte Übungen werden kompakt mobil dargestellt;
- Detail-/Bearbeitungsansicht enthält Stammdaten, geeignete Trainingsgruppen
  und den kanonischen Planungsparametereditor;
- Anlegen, Bearbeiten und Deaktivieren verwenden ausschließlich die bestehenden
  E6B-Endpunkte;
- Client-Requests enthalten niemals `organizationId` oder Actor-IDs;
- kein `innerHTML`, keine Abschwächung der CSP- oder Serverautorisierung;
- Medien-Upload, ähnliche Übungen, Dublettenwarnung und Nutzungsintelligenz
  bleiben E6D/E6E;
- Preview-/Production-Deployment dieses UI-Slices bleibt ein getrenntes,
  ausdrücklich freizugebendes Gate.

## Abgeschlossener Gate-Scope: ULC-E6F4B

E6F4B ist auf `main` abgeschlossen und am 04.10.2026 auf
`f025dc3c556766a47775174b501b927328965439` erfolgreich in die isolierte
ULC-Preview deployed worden. Post-Merge-CI, Worker-Deploy, Audit-Smoke und
Application-DB-Binding waren grün; keine Migration war erforderlich.

Die praktische Abnahme hat zusätzlich den Exchange-Vertrag vereinfacht:
`appbasis.athletes.exchange/v2` verwendet genau ein sichtbares Blatt
`Athleten`. Sichtbar bleiben nur fachliche Felder wie Vorname, Nachname,
Geburtsjahr, Notizen und Trainingsgruppe(n). Trainingsgruppen werden als
Dropdowns aus dem serverautorisierten Gruppenbestand angeboten. Technische
Athleten-ID, Aktivstatus, Vertragskennung und Dropdown-Hilfswerte liegen nur in
ausgeblendeten Spalten; Nutzer müssen weder IDs noch Datensatz-Schlüssel
pflegen. Neue Gruppenzuordnungen werden weiterhin ausschließlich additiv
angelegt, bestehende Historie wird nicht geschlossen oder umgeschrieben.
Excel/DEFLATE-komprimierte XLSX-Dateien werden unterstützt.

Die Sicherheitsgrenzen aus E6F4B bleiben unverändert: Edit-Autorisierung vor
Dateiinspektion, read-only Preview, organisationsgebundener Freshness-Token,
atomarer Compare-and-Update für bestehende Athleten, Writes nur über die
bestehenden Athletes-Verträge und explizite Teilfehlerprotokollierung.

## Abgeschlossener Gate-Scope: ULC-E6F5A

Nach zwei realen Exchange-Verbrauchern wird jetzt ausschließlich die bereits
doppelt vorhandene, fachneutrale Low-Level-XLSX-Writer-Mechanik extrahiert.

Abnahme:

- neues kleines Paket `@appbasis/xlsx`;
- gemeinsam genutzt von `@appbasis/athletes` und dem ULC-Übungskatalog;
- umfasst nur UTF-8-Encoding, XML-1.0-sicheres Escaping,
  Excel-Spaltennamen und deterministisches Stored-ZIP-Packaging für
  OpenXML/XLSX-Bestandteile;
- keinerlei Domain-Header, Match-/Dublettenlogik, Organisation, Berechtigungen,
  Preview/Apply, Persistenz, Token oder UI im Helper;
- die bestehenden Fachverträge bleiben unverändert:
  Athletes `exchange/v2`, Exercise Catalog `exchange/v1`;
- beide bestehenden Consumer-Tests plus eigene Helper-Tests müssen grün sein;
- keine Migration, kein Providerwrite und kein Preview-/Production-Deployment.

E6F5A ist auf `main` abgeschlossen. PR #380 wurde nach grüner Exact-Head-CI
und einem Codex-Review ohne Major Finding gemerged; der Post-Merge-CI auf
`fc906d04d0b7baf0b7c8c96b1e922a5f2ca3ecbb` ist grün. Keine Migration und
kein Deployment waren erforderlich.

## Abgeschlossener Gate-Scope: ULC-E6F5B

Der gemeinsame fail-closed XLSX-Reader ist auf `main` abgeschlossen. PR #382
wurde nach grüner Exact-Head-CI und finalem Codex-Review ohne Major Finding
gemerged; die Post-Merge-CI #3357 auf
`4833cabf56952361586a2668f9e0d9c66ab3e362` ist grün.

`@appbasis/xlsx` übernimmt damit die fachneutrale ZIP32/OpenXML-Leselogik für
Athletes und Übungskatalog einschließlich DEFLATE, Größen-/CRC-/Header-Prüfung,
striktem UTF-8/XML, ZIP64-/Encryption-/Pfad-Abweisung, Shared Strings,
Zelltypen und optionaler Excel-Datumsdekodierung. Domain-, Auth-, Matching-,
Preview-/Apply- und Persistenzregeln verbleiben bei den jeweiligen Consumern.
Keine Migration und kein Deployment waren erforderlich.

## Abgeschlossener Gate-Scope: ULC-E6G-A

Das generische Standardmodul-Fundament `exercise-catalog` ist auf `main`
abgeschlossen. PR #381 wurde nach grüner Exact-Head-CI und finalem Codex-Review
gemerged; die Post-Merge-CI #3351 auf
`a1e55c64f699148890231347e2f14c2b36243a66` ist grün.

E6G-A liefert Modulmanifest, Capabilities, öffentliche konfigurierbare
Domainverträge und ein eigenes generisches Modulschema ohne ULC-/Sprint-Enums.
ULC verwendet weiterhin ausschließlich seine bestehenden
`ulc_linz_exercise_*`-Tabellen; es gab keine Adoption, Datenkopie, Migration
oder Deployment.

## Abgeschlossener Gate-Scope: ULC-E6G-B

Das Standardmodul ist auf `main` als eigenständig konsumierbare
Persistenz-/Service-Domain abgeschlossen. PR #383 wurde nach grüner
Exact-Head-CI und finalem Codex-Review ohne Major Finding gemerged; die
Post-Merge-CI #3373 auf
`e18ef85868ae1ccb8506518788bb98f0646cf258` ist vollständig grün.

E6G-B liefert organisationslokale Übungs-IDs, atomare Partial-Updates,
konsistente `REPEATABLE READ`-Snapshots für mehrteilige Reads,
In-Memory-/PostgreSQL-Repositories, persönliche Favoriten und einen isolierten
ULC-unabhängigen Consumer. Die reale ULC-Runtime und die
`ulc_linz_exercise_*`-Tabellen blieben unverändert.

## Abgeschlossener Gate-Scope: ULC-E6G-C1

Der read-only Schema-/Ownership-Adoptionsvertrag ist auf `main` abgeschlossen.
PR #384 wurde nach grüner Exact-Head-CI und finalem Codex-Re-Review ohne Major
Finding gemerged; die Post-Merge-CI #3376 auf
`93f9d8f2e6756a7dbedb784a0f81b02f6c178e08` ist vollständig grün.

C1 pinnt Source-Owner/-Migration und Zielmodul/-Migrationen, mappt Übungen,
Parameter, Gruppen→Audiences und Identity-Favoriten→Principal-Favoriten und
erzwingt für den späteren Runtime-Cutover zusätzlich
Source-Write-Quiescence plus finale Source→Target-Gleichheit. C1 selbst führt
keinen Datenbankzugriff und keinerlei Mutation aus.

## Abgeschlossener Gate-Scope: ULC-E6G-C2

Der isolierte PostgreSQL-Copy-/Verify-Beweis ist auf `main` abgeschlossen.
PR #385 wurde nach grüner Exact-Head-CI und finalem Codex-Review ohne Major
Finding gemerged; die Post-Merge-CI #3379 auf
`e9016ad42084fcfc02552cd75d0f78b465b18702` ist vollständig grün.

C2 beweist insert-only Copy, Orphan-/Key-Prüfung, exakte Gesamt- und
Organisations-Zeilenzahlen, bidirektionale Feldgleichheit und vollständigen
Rollback ausschließlich auf dediziert benannten `appbasis_e6g_c2_*`-
Testdatenbanken. Der Race-Test hält ausdrücklich fest, dass ein konsistenter
Snapshot noch keine Cutover-Freshness ist; `runtimeCutoverEligible` bleibt
false.

## Abgeschlossener Gate-Scope: ULC-E6G-C3A

Die kanonische Repository-Adoption und read-only Preview-Readiness sind auf
`main` abgeschlossen. PR #386 wurde nach grüner Exact-Head-CI gemerged; die
Post-Merge-CI #3394 auf
`428b5a2647954015bbe6f82f3690e8366dab4370` ist vollständig grün.

ULC deklariert damit `exercise-catalog` als Standardmodul einschließlich
Workspace-Paket und eigenem Datenbankowner. FC6 rekonstruiert aus dem
veröffentlichten Zustand exakt die zwei Zielmigrationen. Der C1-Planner
akzeptiert den exakten veröffentlichten Zielzustand weiterhin fail-closed; der
C3A-Readiness-Plan bindet den nächsten Schritt an
`generated-preview-ulc-linz` / `appbasis_ulc_linz_preview`, ohne Provider-
oder Datenbankzugriff.

## Abgeschlossener Gate-Scope: ULC-E6G-C3B

C3B implementiert und beweist den **preview-gebundenen atomaren
Schema-/Copy-/Verify-Pfad**. Die echte ULC-Preview wird in diesem Repository-
Slice noch nicht verändert. Der spätere reale Apply bleibt bis zu einer
ausdrücklichen Nutzerfreigabe gesperrt.

Abnahme:

- eigener C3B-Executor; C2s auf `isolated-proof` beschränkter Executor wird
  nicht gegen die Preview umgebogen;
- Ziel ist ausschließlich Environment `generated-preview-ulc-linz`,
  Datenbank `appbasis_ulc_linz_preview` und Migration-Principal
  `appbasis_ulc_linz_preview_migration`;
- C3A-Readiness, veröffentlichter FC6-Zielowner und C1-Mapping werden vor jedem
  Apply erneut fail-closed rekonstruiert;
- Source-Relationen, gemappte Spalten, Orphans und doppelte Zielschlüssel werden
  vor dem ersten Schemawrite geprüft;
- alle vier Standardmodul-Zieltabellen müssen vor dem Apply vollständig
  abwesend sein; partielle oder bereits angewandte Zielzustände werden
  abgewiesen;
- die exakt zwei `exercise-catalog`-Migrationen und die anschließende
  insert-only Datenkopie laufen in **einer einzigen `REPEATABLE READ`-
  Transaktion** unter einem dedizierten Advisory Lock;
- nach der Migration werden Zielrelationen, gemappte Spalten und Primary Keys
  gegen den reviewten Vertrag geprüft;
- nach der Kopie müssen Gesamtzeilenzahlen, Zeilenzahlen je Organisation und
  vollständige bidirektionale Feldgleichheit für alle vier Tabellen stimmen;
- jeder Fehler nach Beginn der Zielmigration rollt **Schema und Kopie
  gemeinsam** zurück; ein PostgreSQL-Regressionstest muss diesen Fall
  ausdrücklich beweisen;
- Source-Writes werden in C3B nicht quiesziert. Deshalb bleiben
  `cutoverGuardSatisfied: false` und `runtimeCutoverEligible: false`;
- der echte Preview-Apply ist ausschließlich über einen manuellen,
  main-only `workflow_dispatch` möglich. `apply` ist standardmäßig
  `false`; für den Mutationsjob sind zusätzlich sowohl
  `APPBASIS_APPLY_MIGRATIONS=1` als auch
  `APPBASIS_APPLY_EXERCISE_CATALOG_ADOPTION=1` erforderlich;
- C3B verändert weder Cloudflare/Provider-Konfiguration noch Worker-Runtime,
  Deployment oder Produktion.

Nach grünem C3B-Repository-Gate darf der reale Schema-/Copy-Apply gegen die
bestehende ULC-Preview **nur nach ausdrücklicher Nutzerfreigabe** ausgeführt
werden. Selbst ein erfolgreicher Preview-Apply schaltet die Runtime nicht um.
Der spätere Runtime-Cutover bleibt ein eigenes Gate mit Source-Write-
Quiescence und finaler Source→Target-Gleichheit.

## Abgeschlossener Gate-Scope: ULC-E6G-C3C

Der Guarded Preview-Runtime-Cutover auf das generische Standardmodul ist
abgeschlossen. Source-Writes wurden für den Cutover quiesziert, die finale
Source→Target-Gleichheit unter dem Guard geprüft und die isolierte ULC-Preview
auf den Standardmodul-Runtimepfad umgeschaltet. Produktion blieb unverändert.

## Abgeschlossener Gate-Scope: ULC-E6H

E6H stellt die Funktionsparität zum früheren Übungskatalog auf dem adoptierten
Standardmodul her. Repository, Schema-v4-Upgrade und isolierter Preview-Rollout
sind technisch abgeschlossen.

Abgenommen bzw. automatisiert belegt sind:

- Excel-XML und XLSX im Importpfad;
- konfigurierbare Schwierigkeitsstufen samt Filter;
- ähnliche Übungen und Dubletten-Kandidaten;
- Verwendungsledger;
- mehrere externe Links;
- private Videos bis zum ULC-Limit über den dedizierten EU-R2-Store;
- geschützter Upload, Voll-/Range-Download und Löschen im Live-Preview-Smoke;
- dauerhafter zweiphasiger Löschzustand mit idempotentem Retry bei
  Object-Store- oder Finalisierungsfehlern;
- Standardmodul-Preview-Runtime mit Schema v4;
- vorbereiteter, aber noch nicht aktivierter Produktions-Entrypoint.

Die praktische Produkt-/UI-Sichtung in der isolierten Preview wurde am
10.10.2026 erfolgreich bestätigt. Ein getrennter Produktions-Rollout bleibt
weiterhin ausdrücklich ungeplant und nicht autorisiert.

## Abgeschlossener Gate-Scope: ULC-E6H.1

E6H.1 ergänzt ausschließlich den Nutzerworkflow **„Als Vorlage“** für
bestehende Übungen.

Abnahme:

- die Aktion ist nur für Benutzer mit bestehendem Edit-Recht sichtbar;
- aktive und archivierte bestehende Übungen können als Vorlage dienen;
- Name wird als neue Kopie vorbelegt und direkt zur Bearbeitung fokussiert;
- Kategorie, Unterkategorie, Schwierigkeit, Trainingsziel, Beschreibung,
  Trainerhinweise, typische Fehler, Material, Gruppen, Planungsparameter,
  ähnliche Übungen und externe Links werden in den neuen Entwurf übernommen;
- ID, Aktivstatus des Originals, Favorit, Nutzungsverlauf und private Medien
  werden nicht übernommen;
- die bekannte Dublettenprüfung bleibt aktiv, blendet aber genau die bewusst
  verwendete Ausgangsübung aus ihrer Warnliste aus;
- Speichern verwendet ausschließlich den bestehenden geschützten Create-Pfad;
  kein neuer API-Endpunkt, keine Migration und kein Providerwrite;
- der getrennt freigegebene Preview-Deploy ist abgeschlossen; keine
  Datenbankmigration war erforderlich;
- der dauerhafte Preview-Refresh-Workflow bleibt danach ausschließlich manuell
  und main-only;
- die praktische Produktsichtung wurde am 10.10.2026 erfolgreich bestätigt.

## Abgeschlossener Gate-Scope: ULC-E7A1

E7A1 startet das Standardmodul `training-blocks` ohne ULC-Adoption.

Abnahme:

- kanonisches Modulmanifest `training-blocks` mit View-/Edit-Capabilities;
- eigenes Schema v1 unter dem Modulowner;
- Blockidentität und unveränderliche nummerierte Revisionen sind getrennt;
- eine Revision enthält Name, optionale Audience, optionale Dauer und Notiz;
- sortierte Übungsvorkommen besitzen eigene Item-Identitäten, sodass dieselbe
  Übung mehrfach vorkommen darf;
- Parameter-Overrides sind je Übungsvorkommen geordnet und eindeutig;
- Domainvalidierung spiegelt die Schema-Grenzen;
- keine Foreign Keys oder direkten Writes in andere Module;
- keine Änderung an `apps/ulc-linz/appbasis.app.json`;
- keine ULC-Runtime-/UI-Änderung;
- keine Preview-/Produktionsmigration und kein Providerwrite.

## Abgeschlossener Gate-Scope: ULC-E7A4

E7A4 ist auf `main` abgeschlossen. Der sichtbare Trainingsblock-Vertical-Slice
liefert die geschützte HTTP-Schnittstelle, kompakte mobile Übersicht,
Overlay-Editor, Übungsauswahl aus dem Standard-`exercise-catalog`, mehrfaches
Hinzufügen derselben Übung, mobile Reihenfolgefunktion, Parameter-Overrides,
serielles Autosave mit Konflikt-/Fehlerzuständen sowie Revisionen, Snapshots
und Vergleich.

Der Slice schützt ungespeicherte lokale Änderungen, behandelt parallele
Archivierung und Reloads fail-closed und hält Listen-/Historienzustände bei
konkurrierenden Requests konsistent. E7A4 selbst hat weder Preview-Migration
noch Preview-Deployment oder Produktionsmutation ausgeführt. Der Rollout
gehört ausschließlich zu E7A5.

## Abgeschlossener Gate-Scope: ULC-E7A3

E7A3 ist auf `main` abgeschlossen. ULC deklariert `training-blocks`,
erzwingt View/Edit serverseitig, löst aktive Trainingsgruppen aus `athletes`
auf und validiert Übungsreferenzen sowie Parameter-Overrides gegen den
Standard-`exercise-catalog`. Der Adapter bewahrt Conflict-first-Semantik für
spätere Autosaves; M5-Dateninventar und Exportvertrag klassifizieren die neuen
Tabellen weiterhin fail-closed. PR #409 wurde nach vollständig grüner CI und
finalem Exact-Head-Codex-Review ohne Major Finding gemerged. Es gab keine
Preview-/Produktionsmigration und kein Deployment.

## Abgeschlossener Gate-Scope: ULC-E7A2

E7A2 ist auf `main` abgeschlossen. PR #408 wurde nach vollständiger grüner
CI und einem finalen Exact-Head-Codex-Review ohne Major Finding gemerged.
Der Standardmodul-Service liefert atomare Create-/Update-Operationen,
unveränderliche Revisionen, Optimistic Concurrency einschließlich
Deaktivierungsrennen, Current-/History-Reads, Revisionsvergleich sowie
In-Memory-/PostgreSQL-Parität. Keine ULC-Adoption, Preview-Migration oder
Deployment-Mutation wurde in E7A2 ausgeführt.

## FC4-Abnahme – abgeschlossen

Für den aktuellen Produktpfad ist reproduzierbar und ausführbar belegt:

1. jedes Standardmodul besitzt einen strikten, maschinenlesbaren Modulvertrag;
2. Modul-ID, Paketname und App-Kompatibilität sind eindeutig;
3. Capability-IDs gehören eindeutig dem Modul;
4. optionales Datenbankschema und Migrationen gehören ausschließlich dem Modul;
5. Modulmanifest, reales Workspace-Paket und reale Migrationen können nicht
   unbemerkt auseinanderlaufen;
6. ein Modul kann über einen kanonischen Scaffolder neu erzeugt werden;
7. der Intervall-Countdown wird über diesen Pfad als erstes neues Modul erzeugt;
8. eine neue Test-App kann das Modul über den normalen Generator konsumieren;
9. CI/Tests bestätigen den vollständigen Vertical Slice auf demselben exakten
   Head.

FC4 erzeugt noch **keinen** generischen Produktions-Updater für bestehende Apps.

## Abgeschlossener Gate-Scope: FC5

FC5 liefert den kontrollierten Updatepfad für bestehende Apps:

- vorhandene App und Modulversion lesen;
- Kompatibilität vor jeder Änderung fail-closed prüfen;
- geplante Datei-/Manifest-/Dependency-/Migrationsänderungen deterministisch
  ableiten;
- bestehende fachliche App-Erweiterungen nicht überschreiben;
- Preview/Tests vor Produktionsfreigabe;
- Produktionsmigration, Deployment und Release bleiben getrennte,
  ausdrücklich freizugebende Schritte.

Erster realer Verbraucher ist `ulc-linz` mit dem FC4-Countdown-Modul.

### FC5-A – abgeschlossen

Der rein lesende, deterministische Installationsplan ist für
`ulc-linz + countdown` verifiziert. Er prüft App-/Modulversionen,
Kompatibilität, Paket- und Lockfile-Zustand, Datenbank-Ownership und den
minimalen Write-Satz fail-closed, ohne bestehende Appdateien zu verändern.

### FC5-B – abgeschlossen

Der atomare Executor ist auf isolierten Test-Fixtures verifiziert. Er konsumiert
ausschließlich den FC5-A-Plan, serialisiert App-Registry und Workspace-
Publikation, erkennt Drift vor dem ersten Write, finalisiert den Workspace,
publiziert die Appdefinition zuletzt und rollt behandelte Fehler auf den
Eingangszustand zurück. Datenbank-ownende Module bleiben bis zu einem eigenen
Migrations-Ausführungsvertrag fail-closed.

### FC5-C – erster realer ULC-Verbraucher – abgeschlossen

Der verifizierte persistenzfreie Updatezustand wurde für
`ulc-linz + countdown` hergestellt. Der erlaubte produktneutrale Write-Satz
bleibt exakt:

1. `apps/ulc-linz/appbasis.app.json`
2. `apps/ulc-linz/package.json`
3. `pnpm-lock.yaml`

Bestehende ULC-Runtime-, UI-, Security-, M5-/M6- und Datenbankdateien bleiben
unverändert. Nach dem Update muss der FC5-A-Plan für
`ulc-linz + countdown` deterministisch `already-installed` ohne Writes
liefern. Erst nach vollständiger CI sowie ChatGPT- und Codex-Review folgt das
separate ULC-Preview-Gate; Produktion und produktive Datenbankänderungen bleiben
weiterhin ausdrücklich getrennt.

Wichtig: Die bisherige M5-/M6-Produktionsevidenz ist an den zuvor freigegebenen
modullosen ULC-Stand gebunden. Durch die neue `countdown`-Deklaration muss sie
fail-closed offen bleiben, bis Modulscope, Berechtigungen und Produktionsvertrag
in einem späteren getrennten Gate neu geprüft wurden. FC5-C darf diese
Produktionsevidenz nicht stillschweigend hochstufen oder neu baselinen.

### Countdown D1 – echter Domainvertrag – abgeschlossen

Der Countdown besitzt jetzt einen getesteten persistenzfreien Domainvertrag für
Übungen/Durchgänge, Belastung, Pause, Ansageintervalle, `3, 2, 1, Los`, die
letzten fünf Sekunden und `Fertig`.

### Countdown D2 – ULC Runtime + Berechtigung – abgeschlossen

ULC bindet den Countdown als geschützten Runtime-Verbraucher an. Der Server
ermittelt die Mitgliedschaft selbst anhand der authentifizierten Identity und
verlangt aktive Mitgliedschaft, exakt passende Runtime-Rolle und das bestehende
individuelle Modulrecht `ulc-linz:module:countdown:view`. Fehlerhafte
Membership- und Identity-Zustände bleiben fail-closed und werden auditierbar
abgewiesen.

### Countdown D3 – mobile ULC UI – abgeschlossen

D3 liefert den ersten echten mobilen Countdown-Consumer. Die UI wird statisch
und CSP-sicher aus dem Worker ausgeliefert; Login und App-Shell benötigen keine
Datenbankverbindung. Beim Start erzeugt der geschützte Worker aus den
Benutzereinstellungen über `@appbasis/countdown` den normierten Zeitplan und
die Cues. Der Browser führt ausschließlich diesen Plan aus.

Verbindlicher D3-Umfang:

- mobile-first große Countdown-Anzeige,
- `3, 2, 1, Los` vor der ersten Belastung,
- Belastung rot, Pause grün,
- letzte fünf Sekunden sowie konfigurierte Zwischenansagen,
- Sprachausgabe auf Deutsch/Österreich mit deutschem Fallback,
- Pause stoppt Zeit und Sprachausgabe gemeinsam,
- Weiter setzt exakt an der pausierten Stelle fort,
- Reset setzt Ablauf vollständig zurück,
- Einstellungen werden lokal am Gerät gespeichert,
- Wake-Lock wird während eines laufenden Countdowns best-effort gehalten,
- Zugriff wird vor Nutzung über den D2-Vertrag serverseitig geprüft.

### Countdown D4 – isolierte ULC Preview – abgeschlossen

D4 beweist den aktuellen Countdown-Slice zuerst außerhalb der Produktion. Der
Repository-/Workflow-Vertrag bleibt app-spezifisch und nutzt die bestehende
generische Preview-Infrastruktur, ohne die ULC-Produktionsverträge zu verändern.

Verbindliche D4-Grenzen:

- eigener Preview-Worker `appbasis-ulc-linz`,
- eigene Preview-Datenbank `appbasis_ulc_linz_preview`,
- drei getrennte Datenbank-Principals für Migration-Owner, Application-Runtime
  und Security-Log-Runtime,
- der Migration-Owner wird niemals an den Worker gebunden,
- getrennte Hyperdrives `HYPERDRIVE` und `SECURITY_LOG_HYPERDRIVE` verwenden
  ausschließlich die beiden nicht privilegierten Runtime-Principals,
- alle drei Principals zeigen auf dieselbe dedizierte ULC-Preview-Datenbank,
- der Security-Log-Runtime-Principal besitzt keine Datenbankobjekte, keine
  direkten Grants und keinen effektiven Zugriff außerhalb des vorgesehenen
  Ingest-Pfads; er erbt ausschließlich von der frisch im atomaren
  Preview-Migrationslauf erzeugten NOLOGIN-Rolle
  `appbasis_ulc_linz_preview_security_ingest`,
- die produktionsgleich benannten ULC-Security-Rollen erhalten in der
  Preview-Datenbank keine Security-Log-Rechte; die Preview-Ingest-Gruppe hat
  keine Parent-Rollen und außer dem Security-Log-Runtime-Principal keine
  Cluster-Mitglieder,
- Preview-Mutationen sind main-only und benötigen je Operation eine explizite
  `apply`-Freigabe,
- Reihenfolge: `hyperdrives → migrate → bootstrap → deploy`,
- Deployment-Smokes prüfen UI, Session-Grenze, Application-Datenbank-
  Erreichbarkeit und beweisen zusätzlich, dass die erzeugte anonyme
  Countdown-Ablehnung tatsächlich als neuer Security-Event persistiert wurde,
- Produktion, Produktionsdatenbank und bestehende M5/M6-Evidence bleiben
  unverändert.

Der generische Preview-Access-Bootstrap reicht für D4 noch nicht aus: Er kennt
den ULC-spezifischen D2-Vertrag aus aktiver Mitgliedschaft, exakt einer
ULC-Runtime-Rolle und individuellem Countdown-Recht nicht. Ein D4-Preview-Benutzer
wird deshalb erst in einem getrennten nächsten Schritt nach demselben
serverseitigen Zugriffsvertrag provisioniert.

Providerwrites, Preview-Migration, Worker-Bootstrap, Secret-Synchronisierung und
Preview-Deployment bleiben bis zu einer ausdrücklichen Nutzerfreigabe
ungeändert.

Keine dieser Stufen revalidiert automatisch die alte M5/M6-Production-Evidence.

Die D4-Preview wurde am 26.09.2026 einschließlich des ULC-spezifischen
Preview-Zugangs und der echten Benutzerabnahme erfolgreich abgeschlossen. Die
akzeptierte D4-Evidence bleibt separat und ist Voraussetzung für die
anschließende Production-Revalidation.

### FC5-D – ULC Production Revalidation nach Countdown – abgeschlossen

Nach D4 wurde der bestehende ULC-Produktionspfad für den durch FC5 hinzugefügten
`countdown`-Scope getrennt neu validiert. Das ist kein erneuter
M6-Meilensteinabschluss, sondern die notwendige Revalidation der zuvor durch
FC5-C bewusst geöffneten Production-Evidence.

Erfolgreich und gemeinsam an Head
`bab8b18fd9e88025a6df0ccbffe8c51b972fe4b3` gebunden sind:

1. M5 Production Evidence – Run `36247785054`
2. kontrollierter workers.dev Pilot-Ingress – Run `36248019506`
3. dedizierter Production-Smoke-Principal – Run `36248085829`
4. Post-Deploy-Smoke – Run `36248243012`

Der dauerhafte FC5-Revalidierungsnachweis akzeptiert diese Runs nur zusammen mit
der bereits akzeptierten D4-Preview und nur solange der kanonische
ULC-Production-Runtime-Vertrag gegenüber dem akzeptierten Head unverändert
bleibt. Eine spätere Runtime-Änderung öffnet den Nachweis wieder fail-closed.

Damit ist der erste persistenzfreie FC5-Updatepfad für
`ulc-linz + countdown` Ende-zu-Ende belegt. Datenbank-ownende Module bleiben
außerhalb dieses Abschlusses und weiterhin fail-closed, bis ihr eigener
atomarer Migrations-Ausführungsvertrag existiert.

Die finale organisatorische Produktionsfreigabe bleibt weiterhin ein separater
ausdrücklicher Schritt und wird durch FC5-D nicht autorisiert.

## Abgeschlossener Gate-Scope: FC6

FC6 erweitert den Existing-App-Updater ausschließlich um den fehlenden sicheren
Pfad für datenbank-ownende Standardmodule.

Die verbindliche Spezifikation liegt in
`docs/FC6-DATABASE-MODULE-UPDATER.md`.

### FC6-A – read-only Migration-Delta – abgeschlossen

Als kleinstes erstes Arbeitspaket wird der bestehende
`module-update-plan.mjs` so erweitert, dass ein datenbank-ownendes Zielmodul
einen deterministischen Migrationsdelta-Vertrag erhält.

Abnahme für FC6-A:

- aktuelle Appdefinition und `appbasis.database.json` müssen kanonisch zum
  Ausgangszustand passen;
- alle vorhandenen DB-Owner bleiben unverändert;
- genau der neue Modul-Owner wird aus dem verifizierten Modulmanifest ergänzt;
- Root, Schema-Version und vollständige Migrationen des neuen Owners werden
  explizit im Plan ausgewiesen;
- Änderungen an bestehenden Ownern, Migrationen oder deren Reihenfolge werden
  fail-closed abgewiesen;
- der Planner bleibt vollständig read-only;
- keine Datenbankverbindung, kein Providerwrite, keine Produktionsänderung.

FC6-A ist auf `main` abgeschlossen. Der Planner liefert für ein
datenbank-ownendes Zielmodul genau einen neuen Owner inklusive Root,
Schema-Version und vollständiger Migrationsliste, ohne Repository- oder
Datenbankwrite.

### FC6-B – isolierter inkrementeller Migration-Executor – abgeschlossen

Der FC6-B-Executor konsumiert den FC6-A-Delta-Vertrag entweder unmittelbar
vor der Repository-Publikation oder rekonstruiert denselben Delta nach der
Publikation aus dem kanonischen Target-Manifest. `already-installed` im
Repository behauptet dabei ausdrücklich keinen bereits migrierten
Datenbankzustand. Vor dem ersten Ziel-DDL muss er:

- direkte PostgreSQL-Verbindung, logische Datenbank und Principal explizit
  verifizieren;
- den vorhandenen App-Baselinevertrag anhand aus den bestehenden Migrationen
  abgeleiteter Katalogmarker prüfen;
- bereits oder teilweise vorhandene Zielmodul-Artefakte fail-closed ablehnen;
- alle neuen Modulstatements in einer einzigen PostgreSQL-Transaktion
  ausführen;
- bei jedem Fehler den vollständigen neuen Moduldelta zurückrollen;
- einen Wiederholungslauf ohne Doppelanwendung fail-closed ablehnen;
- konkurrierende Läufe für dieselbe App-/Modulkombination über einen
  transaktionalen Advisory Lock serialisieren.

Der erste E2E-Beweis verwendet eine nicht leere Identity-Baseline und das reale
`tasks`-Modul. Es gibt weiterhin keinen Produktionsworkflow und keinen
Providerwrite.

FC6-B ist auf `main` abgeschlossen. Der Executor verifiziert die bestehende
Baseline und den Ziel-Delta fail-closed, serialisiert konkurrierende Läufe und
führt ausschließlich den neuen Moduldelta transaktional aus.

### FC6-C – Existing-App-Integration – abgeschlossen

Der bestehende Repository-Updater ersetzt jetzt seine frühere harte Sperre für
datenbank-ownende Module durch den bereits bewiesenen FC6-Vertrag.

Abnahme für FC6-C:

- der Write-Satz bleibt vollständig aus dem FC6-A-Plan abgeleitet;
- bei einem DB-Modul wird `appbasis.database.json` auf exakt den kanonischen
  Zielzustand des Plans geschrieben;
- Paket, Lockfile, Datenbankmanifest und Appdefinition bleiben unter den
  bestehenden Publication-Locks und Drift-Prüfungen;
- bei einem Fehler nach DB-Manifest-Publikation wird der vollständige
  Repository-Ausgangszustand einschließlich DB-Manifest wiederhergestellt;
- die Appdefinition bleibt der letzte Repository-Publikationsmarker;
- FC6-C öffnet keinerlei PostgreSQL-Verbindung und führt keine Migration aus;
- eine erfolgreiche Repository-Installation bedeutet nur
  `databaseMigrationDelta required`, niemals „Migration bereits angewendet“.

FC6-C ist auf `main` abgeschlossen. Der Existing-App-Updater kann den
kanonischen Repository-Zielzustand eines datenbank-ownenden Moduls publizieren,
ohne eine ausgeführte Environment-Migration zu behaupten.

### FC6-D – isolierter Existing-App-End-to-End-Beweis – abgeschlossen

Der abschließende FC6-Slice verbindet die bereits getrennt bewiesenen Verträge
in einer isolierten PostgreSQL-Testumgebung mit dem realen `tasks`-Modul.

Abnahme für FC6-D:

- eine bestehende App startet mit nicht leerer Identity-Baseline und bestehenden
  Daten;
- der read-only Planner liefert exakt den neuen Tasks-Owner und verändert das
  Repository nicht;
- der echte Existing-App-Updater publiziert Paket, Lockfile,
  `appbasis.database.json` und zuletzt die Appdefinition;
- der FC6-B-Executor migriert danach ausschließlich den Tasks-Delta;
- bestehende Identity-Daten bleiben unverändert erhalten;
- ein erneuter Repository-Lauf bleibt No-op und ein erneuter DB-Lauf wird
  fail-closed abgewiesen;
- Baseline-Drift nach Repository-Publikation verhindert jedes Target-DDL;
- eine absichtlich fehlschlagende spätere Target-Anweisung rollt den gesamten
  DB-Delta zurück, obwohl der Repository-Zielzustand bereits publiziert ist;
- vollständige CI und Exact-Head-Review bestätigen denselben Head.

Es gibt weiterhin keinen Produktionsworkflow, keinen Providerwrite und keine
Änderung einer realen Produktapp für diesen Nachweis.

FC6-D ist abgeschlossen. Damit ist der datenbank-ownende Existing-App-Pfad
Ende-zu-Ende auf einer isolierten nicht leeren PostgreSQL-Baseline bewiesen:
Planung, Repository-Publikation, inkrementelle Migration, Bestandserhalt,
Rerun-Schutz, Drift-Abweisung und vollständiger DB-Rollback greifen gemeinsam.

## Abgeschlossener Gate-Scope: ULC-E1

ULC-E1 stellt nach Abschluss der Plattform- und Update-Gates wieder den realen
ULC-Linz-Produktfluss in den Vordergrund.

Abnahme für ULC-E1:

- nach erfolgreichem Login erscheint eine echte ULC-Startseite statt direkt der
  Countdown-Ansicht;
- die mobile Hauptnavigation unterscheidet mindestens Start, Countdown und
  Einstellungen;
- der vorhandene Countdown bleibt funktional unverändert und nutzt weiterhin
  ausschließlich den bestehenden serverseitigen D2-Berechtigungsvertrag;
- die Startseite zeigt nur tatsächlich verfügbare Funktionen als bedienbare
  Aktionen und erfindet keine Berechtigung für noch nicht migrierte Altmodule;
- die Vereins-App-Shell ist mobile-first und bleibt statisch/CSP-sicher;
- Login, Passwortwechsel, Health und die bestehende Countdown-E2E-/Security-
  Evidence bleiben durch Tests abgesichert;
- keine Datenbankmigration, kein Providerwrite, kein Preview-/Production-
  Deployment in diesem Slice.

ULC-E1 ist auf `main` abgeschlossen. Die ULC-App besitzt wieder eine
mobile Vereins-App-Shell mit Dashboard; Countdown und Einstellungen bleiben
hinter dem bestehenden serverseitigen Zugriffsschutz.

## Abgeschlossener Gate-Scope: ULC-E2A

E2A legt das Stammdatenfundament als Standardmodul `athletes` an.

Abnahme für ULC-E2A:

- Modulmanifest `athletes` mit sichtbarem Namen **Stammdaten**;
- Capabilities `athletes:view` und `athletes:edit`, passend zum bereits
  vorhandenen ULC-Rollenvertrag;
- eigenes Datenbankschema mit ausschließlich modul-eigenen Tabellen für
  Trainingsgruppen, Athleten, Trainer sowie Gruppenmitgliedschaften;
- jede Stammdatenzeile bleibt explizit organisationsgebunden;
- Athleten-Gruppenzuordnungen besitzen Start/Ende für Historie;
- fachlicher TypeScript-Domänenvertrag validiert Namen, Längen, Jahrgang,
  IDs und zeitliche Zuordnungen fail-closed;
- die Migration bleibt mit dem aktuellen FC6-Executor kompatibel und enthält
  insbesondere keine `REFERENCES`-Abhängigkeit auf fremde oder eigene
  Tabellen;
- Benutzerkonten, Eltern-Kind-Verknüpfungen, Realtime, Edit-Locks,
  Import/Export und trainingsspezifische Einstellungen bleiben außerhalb E2A;
- noch kein Write an `apps/ulc-linz`, keine App-/DB-Migration, kein
  Providerwrite und kein Deployment.

ULC-E2A ist auf `main` abgeschlossen. Modulvertrag, Domainvalidierung und
FC6-kompatible Migration sind vollständig grün.

## Abgeschlossener Gate-Scope: ULC-E2B

Abnahme für ULC-E2B:

- `apps/ulc-linz/appbasis.app.json` deklariert zusätzlich `athletes`;
- `apps/ulc-linz/package.json` und der ULC-Lockfile-Importer enthalten
  `@appbasis/athletes` als Workspace-Abhängigkeit;
- `apps/ulc-linz/appbasis.database.json` ergänzt exakt den Owner
  `athletes`, ohne bestehende Owner zu verändern;
- ein isolierter Vorzustand der realen ULC-App wird durch den echten
  `applyModuleUpdate()` in exakt denselben publizierten Zielzustand gebracht;
- der FC6-Migrationsexecutor akzeptiert die reale strukturelle
  Identity-/Permissions-/ULC-Baseline, ohne die bestehende Security-
  Access-Control-Evidence in einen neuen generischen DDL-Vertrag umzudeuten;
- bestehende Identity- und ULC-Lifecycle-Daten bleiben nach der
  Stammdatenmigration unverändert erhalten;
- alle fünf Stammdatentabellen werden erzeugt und sind auf der isolierten
  PostgreSQL-Baseline nutzbar;
- die ULC-Dateninventur klassifiziert den neuen `athletes`-Owner und alle fünf
  Tabellen; personenbezogene Stammdaten bleiben bei Löschung/Aufbewahrung
  ausdrücklich `fail-closed-pending-lifecycle` und erzeugen keine neue
  Production-Evidence;
- Repository-Rerun bleibt No-op und DB-Rerun wird fail-closed abgewiesen;
- keine Runtime/API/UI-Änderung, kein Preview-/Production-DB-Write, kein
  Providerwrite und kein Deployment.

Markerlose historische Baseline-SQL darf ausschließlich über die unten
beschriebene digest-gepinnte Evidence-Datei zugelassen werden. Der Pin gilt für
die vollständig überprüfte historische Migrationsdatei als unveränderliche
Einheit; es gibt keine heuristische Freigabe einzelner SQL-Formen mehr.
Zielmigrationen ohne Katalogmarker bleiben ausnahmslos fail-closed.

ULC-E2B ist auf `main` abgeschlossen. Installation, bestehender
Datenbestand, fünf Stammdatentabellen, Rerun-Schutz und digest-gepinnte
Baseline-Ausnahme sind auf demselben Exact Head durch CI und Review bestätigt.

## Abgeschlossener Gate-Scope: ULC-E2C

Abnahme für ULC-E2C:

- die reale ULC-Worker-Runtime bindet `athletes` als serverseitigen
  Stammdaten-Consumer ein; es entsteht in diesem Slice noch keine UI;
- die Organisation wird für jeden Stammdatenrequest ausschließlich aus der
  authentifizierten, aktiven ULC-Mitgliedschaft des aktuellen Benutzers
  abgeleitet; ein Client kann keine fremde `organizationId` wählen;
- Lesen verlangt `athletes:view`, jede Mutation `athletes:edit`; die
  bestehende kanonische ULC-Rollen-/Principal-Prüfung bleibt maßgeblich und
  inaktive Mitgliedschaften, Rollen-Drift sowie fehlende/revozierte Rechte
  bleiben fail-closed;
- organisationsweite Stammdaten bleiben für die bestehenden Rollen `athlete`
  und `parent` gesperrt; Admin/Trainer benötigen weiterhin den kanonischen
  Rollen- und Capability-Vertrag;
- jede SQL-Operation ist explizit an die serverseitig ermittelte Organisation
  gebunden; referenzierte Athleten, Trainer und Trainingsgruppen müssen vor
  Mitgliedschaftsänderungen derselben Organisation angehören;
- die API deckt Trainingsgruppen, Athleten, Trainer sowie Athleten- und
  Trainer-Gruppenzuordnungen ab und verwendet die bestehenden
  `@appbasis/athletes`-Domänenvalidatoren statt paralleler Validierungslogik;
- neue Stammdaten-IDs werden serverseitig erzeugt; Clientdaten dürfen keine
  Organisation oder fremde IDs als Ownership-Grenze einschleusen;
- personenbezogene Athleten- und Trainerstammdaten erhalten eine explizite
  Lifecycle-Regel: Deaktivierung setzt den serverseitigen Lifecycle-Zeitpunkt,
  aktive Datensätze werden niemals durch Retention gelöscht und deaktivierte
  Datensätze werden nach 12 Kalendermonaten über einen moduleigenen,
  transaktionalen Retention-Pfad einschließlich ihrer Gruppenzuordnungen
  physisch gelöscht;
- die Lifecycle-Regel darf keine Identity-/Permissions- oder
  `ulc-linz-lifecycle`-Tabellen direkt verändern; Account-Lifecycle und
  Stammdaten-Lifecycle bleiben getrennte Owner-Verträge;
- die ULC-Dateninventur darf Löschung und Retention für Stammdaten erst dann
  als verifiziert markieren, wenn Runtime, Deaktivierung und physische Löschung
  automatisiert bewiesen sind; die übergreifende M5-Lifecycle-Evidence bleibt
  jedoch fail-closed, solange ein nach einem Backup erfolgter Stammdaten-Delete
  beim Restore noch nicht über athletes-eigene Löschmarker reproduzierbar
  wiederholt werden kann;
- die normale Datenexport-Evidence bleibt für personenbezogene Stammdaten
  ausdrücklich fail-closed, weil deren Subject-/Account-Zuordnung und Export
  erst in einem späteren Import/Export-Slice umgesetzt werden;
- keine Preview-/Produktionsmigration, kein Providerwrite, kein Deployment und
  keine Revalidierung alter Production-Evidence in E2C.

E2C-A (serverseitige Organisations-/Capability-Grenze und Read-API),
E2C-B (autorisierte Stammdaten-Mutationen) und E2C-C (Deaktivierung plus
12-Monats-Retention im moduleigenen Repository mit isoliertem PostgreSQL-E2E)
sind implementiert. Die Produktionsaktivierung des Retention-Pfads ist bewusst
noch nicht gebunden, weil E2C keine Produktionsmigration ausführt.

Der finale Codex-Review hat einen echten P1 gefunden: Stammdaten, die nach dem
Backup durch Retention gelöscht wurden, könnten bei einem späteren Restore
wieder erscheinen. E2C erweitert deshalb nicht nachträglich die Restore-
Architektur. Stattdessen bleibt die M5-Lifecycle-/Restore-Evidence ausdrücklich
fail-closed. Das athletes-eigene Delete-Marker-/Restore-Replay wird als
separater unmittelbar folgender Slice abgegrenzt.

Der zulässige Re-Review fand anschließend eine **andere Prüfklasse**:
Deployment-Sequencing. Weil E2C ausdrücklich keine Produktionsmigration
durchführt, darf der bestehende geschützte Produktions-Lifecycle vor dem
Athletes-Schema-Deployment weder Athletes-Tabellen noch neue Grants
voraussetzen. Dieses Finding wird als abgegrenztes E2C-Abschlussarbeitspaket
behandelt: die vorzeitige Produktionsbindung wird auf den bereits deployten
Main-Vertrag zurückgesetzt; die moduleigene Retention-Implementierung und ihre
isolierten PostgreSQL-Beweise bleiben erhalten. Für dieses Arbeitspaket gibt
es keinen weiteren Codex-Patch-Loop; Abschlusskriterium sind ChatGPT
Diff-/Architektur-/Security-Prüfung plus Exact-Head-CI.

ULC-E2C ist auf `main` abgeschlossen. Runtime/API, serverseitige
Organisations-/Capability-Grenzen, Deaktivierung und die moduleigene
12-Monats-Retention sind implementiert und isoliert bewiesen. Produktive
Retention-Aktivierung und Restore-Reconciliation bleiben getrennt.

## Abgeschlossener Gate-Scope: ULC-E2D

Abnahme für ULC-E2D:

- das Modul `athletes` erhält genau eine neue owner-eigene Migration für
  minimale Löschmarker; keine Tabelle eines anderen Owners wird verändert;
- Marker enthalten nur Entitätstyp, Entity-ID, Organisation,
  Abschlusszeitpunkt und `purge_after`; Name, Kontakt-, Jahrgangs- oder
  Notizdaten werden niemals in Löschmarkern gespeichert;
- die Marker-Retention beträgt exakt 35 Tage und bleibt damit innerhalb des
  bestehenden bestätigten Restore-/Backupfensters;
- die physische 12-Monats-Retention schreibt den Löschmarker und löscht
  Stammdaten plus Gruppenzuordnungen in demselben PostgreSQL-Statement;
  Marker-Konflikte oder inkonsistente Zustände bleiben fail-closed;
- ein autoritativer Read-Pfad liefert ausschließlich noch gültige Marker und
  validiert deren Form sowie das exakte 35-Tage-Fenster fail-closed;
- ein Restore-Replay löscht ausschließlich die im Marker bezeichnete
  Athlete-/Trainer-Entität innerhalb derselben Organisation, entfernt deren
  moduleigene Gruppenzuordnungen und persistiert denselben Marker im Restore;
- bestehende exakte Marker sind idempotent; falsche Organisation,
  widersprüchlicher Marker oder Marker+Live-Entity-Kombination blockieren den
  Restore statt zu raten;
- ein isolierter PostgreSQL-E2E-Test beweist mindestens:
  Löschung auf der autoritativen Quelle, Restore einer älteren Kopie,
  Wiederlöschung per Marker, Idempotenz, Organisationsgrenze und
  35-Tage-Ablauf;
- `m5-data-inventory.json` klassifiziert den neuen Marker als
  `minimal-delete-reconciliation-state`; die übergreifende M5-
  Restore-Evidence bleibt bis zur späteren produktiven Migration/Aktivierung
  ausdrücklich fail-closed;
- der bestehende produktive Lifecycle-/Restore-Workflow bleibt in E2D auf dem
  heute deployten Schema gepinnt und darf die neue Athletes-Tabelle noch nicht
  voraussetzen;
- keine Preview-/Produktionsmigration, kein Providerwrite, kein Deployment und
  keine Revalidierung alter Production-Evidence in E2D.

Scope-Freeze für E2D: blockierend sind Datenwiederbelebung nach Restore,
personenbezogene Daten im Löschmarker, Cross-Organization-Delete,
nicht-atomare Marker/Lösch-Sequenzen, Abschwächung des bestehenden
Restore-Fail-closed-Vertrags oder eine vorzeitige Produktionsbindung.
Nicht gate-blockierend bleiben UI, Import/Export, Realtime, Edit-Locks,
Benutzer-/Eltern-Verknüpfungen und die spätere Produktionsmigration.

ULC-E2D ist auf `main` abgeschlossen. Athletes-eigene Löschmarker,
35-Tage-Retention und organisationsgebundenes Restore-Replay sind auf dem
Merge-Commit `7e0c3426146ca8d3b275ed4e0500ed4d64a7a588` durch Pre- und
Post-Merge-CI bestätigt. Eine Produktionsaktivierung wurde nicht durchgeführt.

## Abgeschlossener Gate-Scope: ULC-E3A

Abnahme für ULC-E3A:

- die mobile Hauptnavigation erhält einen Bereich **Stammdaten**, der nur nach
  erfolgreicher serverseitiger `athletes:view`-Prüfung bedienbar wird;
- das Dashboard zeigt Stammdaten als echten verfügbaren Vereinsbereich, ohne
  andere noch nicht migrierte Altmodule vorzutäuschen;
- Stammdaten laden ausschließlich über
  `GET /api/modules/athletes/masterdata`;
- die Oberfläche zeigt Athleten, Trainer und Trainingsgruppen getrennt und
  mobile-first an;
- Athleten, Trainer und Trainingsgruppen können über die bestehenden
  serverseitig geschützten E2C-POST-Routen angelegt werden;
- nach erfolgreicher Mutation wird der aktuelle Organisations-Snapshot neu
  geladen; Clientdaten enthalten keine `organizationId`;
- Rendering personenbezogener Daten erfolgt über DOM-`textContent`/
  Element-Erzeugung, nicht über untrusted `innerHTML`;
- fehlende View-/Edit-Berechtigung, ungültige Eingaben und API-Fehler bleiben
  verständlich sichtbar und umgehen keine Servergrenze;
- Countdown, Login, Passwortwechsel und bestehende App-Shell bleiben
  funktional unverändert;
- noch keine Gruppenzuordnungs-UI, kein Bearbeiten/Deaktivieren bestehender
  Datensätze, keine Preview-/Produktionsmigration, kein Providerwrite und kein
  Deployment.

ULC-E3A wurde zusätzlich auf der isolierten ULC-Preview praktisch bestätigt:
inkrementelle Athletes-Migration, Runtime-ACL-Reconciliation, Worker-Deploy,
UI-Smoke und Datenbank-Binding waren erfolgreich. Produktion blieb unverändert.

## Abgeschlossener Gate-Scope: ULC-E3B

Abnahme für ULC-E3B:

- bestehende Athleten-/Trainer-Gruppenzuordnungen werden aus dem bereits
  organisationsgebundenen Snapshot sichtbar dargestellt;
- neue Athleten-Gruppenzuordnungen nutzen ausschließlich
  `POST /api/modules/athletes/masterdata/athlete-group-memberships`;
- neue Trainer-Gruppenzuordnungen nutzen ausschließlich
  `POST /api/modules/athletes/masterdata/trainer-group-memberships`;
- auswählbar sind clientseitig nur aktive Personen und aktive Gruppen; der
  Server bleibt die autoritative Validierungs- und Organisationsgrenze;
- aktive Athleten/Trainer können ausschließlich über die bestehenden
  organisationsgebundenen Deaktivierungsendpunkte deaktiviert werden;
- Deaktivierung erfordert eine explizite Benutzerbestätigung und lädt danach
  den aktuellen Snapshot neu;
- Clientmutationen enthalten weiterhin keine `organizationId`;
- personenbezogene Werte werden weiterhin ausschließlich über sichere
  DOM-Erzeugung/`textContent` gerendert;
- Login, Countdown und E3A-Anlegen bleiben unverändert funktionsfähig;
- keine neue Datenbankmigration, kein Providerwrite, kein Preview-/Production-
  Deployment in diesem Repository-Slice.

ULC-E3B ist auf `main` abgeschlossen. Die bestehende UI nutzt weiterhin
ausschließlich die bereits autorisierten E2C-Mutationsendpunkte; eine
Preview-Neuauslieferung ist davon getrennt.

## Abgeschlossener Gate-Scope: ULC-E3C

Abnahme für ULC-E3C:

- das Athletes-Modul definiert validierte Update-Inputs für Athleten, Trainer
  und Trainingsgruppen;
- Updates ändern ausschließlich editierbare Fachfelder und niemals ID,
  Organisation oder Lifecycle-Status;
- Repository-Updates wiederholen die Organisationsgrenze in SQL und mutieren
  ausschließlich aktive Datensätze;
- fehlende, inaktive oder organisationsfremde Ziele liefern keinen
  erfolgreichen Updatezustand;
- die ULC-Runtime exponiert die Update-Methoden ausschließlich hinter
  `athletes:edit`;
- Update-Requests verwenden vollständige Feldsätze; unbekannte oder fehlende
  Felder werden fail-closed abgewiesen;
- ID kommt ausschließlich aus dem validierten URL-Pfad; `organizationId`
  bleibt im Browser verboten;
- die bestehende mobile Anlegeoberfläche wird für aktive Datensätze in einen
  Bearbeiten-/Speichern-/Abbrechen-Modus überführt;
- personenbezogene Werte werden weiterhin ausschließlich über DOM-Eigenschaften
  und `textContent` verarbeitet, nicht über untrusted `innerHTML`;
- Gruppenzuordnung, Deaktivierung, Login und Countdown bleiben unverändert
  funktionsfähig;
- keine Datenbankmigration, kein Providerwrite und kein
  Preview-/Production-Deployment in diesem Repository-Slice.

ULC-E3C ist zusätzlich auf der isolierten ULC-Preview mit dem aktuellen
`main`-Commit deployed worden. Post-Merge-CI und Preview-Deploy waren
erfolgreich; eine Datenbankmigration war für E3C nicht erforderlich.

## Abgeschlossener Gate-Scope: ULC-E4A

ULC-E4A ist auf `main` abgeschlossen. Die ULC-App besitzt ein gemeinsames,
app-eigenes Trainingsschema für `kindertraining`, `u12` und `u14`; Domain,
Generator, Manifest und Privacy-Inventur sind synchron. Die isolierte
Preview-Migration besitzt zusätzlich einen eigenen inkrementellen
`training-upgrade`-Pfad. Produktion blieb unverändert.

## Abgeschlossener Gate-Scope: ULC-E4B

ULC-E4B ist auf `main` abgeschlossen. Die Kindertraining-Runtime leitet die
Organisation serverseitig aus der authentifizierten Mitgliedschaft ab,
erzwingt getrennte View-/Edit-Capabilities, erzeugt den datumswirksamen
Teilnehmer-Snapshot über den öffentlichen Athletes-Vertrag und speichert
Trainingseinheit plus vollständige Anwesenheit atomar.

## Abgeschlossener Gate-Scope: ULC-E4C

ULC-E4C ist auf `main` abgeschlossen und praktisch in Preview verifiziert:
Training-Migration und Deploy liefen erfolgreich; der Preview-Smoke bestätigte
die ausgelieferte Kindertraining-Oberfläche, Runtime-Verdrahtung, fail-closed
Authentifizierung und das Application-DB-Binding.

## Abgeschlossener Gate-Scope: ULC-E4D

ULC-E4D ist auf `main` abgeschlossen und in Preview ausgerollt. Der
PostgreSQL-E2E beweist stale-update- und parallel-create-Konflikte fail-closed;
der Preview-Deploy bestätigte die ausgelieferte Kindertraining-Oberfläche,
Runtime-Verdrahtung und das Application-DB-Binding.

## Abgeschlossener Gate-Scope: ULC-E4D.5 Compact UI

ULC-E4D.5 ist auf `main` abgeschlossen, in Preview ausgerollt und praktisch
gesichtet. Die kompakte mobile Darstellung bleibt die aktuelle visuelle
Baseline für die folgenden ULC-Slices.

## Abgeschlossener Gate-Scope: ULC-E4E-A / E4E-A2 Trainer-Identity-Link + Audit

Abnahme für ULC-E4E-A/E4E-A2:

- die bestehende app-eigene `ulc_linz_membership` bleibt der kanonische
  Identity↔ULC-Subject-Vertrag; es wird keine parallele Mapping-Tabelle
  eingeführt;
- für aktive Memberships mit `source_role='trainer'` darf
  `subject_id` auf die zugehörige `appbasis_trainer.id` gesetzt werden;
- der Athletes-Core und sein Trainer-Datenmodell bleiben unverändert;
- nur ein aktiver ULC-Admin der eigenen Organisation darf
  Trainer↔Identity-Verknüpfungen lesen oder ändern;
- die Admin-Grenze wird zusätzlich über den bestehenden kanonischen
  ULC-Rollen-/Permission-Vertrag verifiziert; ein Trainer mit
  `athletes:edit` allein darf keine Benutzerkonten zuordnen;
- der neue Admin-Endpunkt bestimmt die Organisation ausschließlich
  serverseitig aus der eingeloggten Identity; der Browser/Client sendet keine
  `organizationId`;
- gelistet werden ausschließlich aktive, nicht gesperrte Benutzerkonten mit
  aktiver ULC-Trainer-Membership in derselben Organisation;
- eine Verknüpfung darf nur auf einen aktiven Trainer derselben Organisation
  zeigen;
- ein Trainer darf nicht gleichzeitig zwei aktiven Identities zugeordnet
  sein; eine weiterhin aktive Bindung liefert einen expliziten Konflikt;
- eine alte Trainer-Bindung darf beim Re-Link nur dann atomar freigegeben
  werden, wenn das bisherige Benutzerkonto gesperrt/gelöscht oder die
  Membership inaktiv ist; die alte Membership erhält dabei einen
  app-eigenen detachten Subject-Marker statt weiter die Trainer-ID zu halten;
- fehlende/fremde Identity- oder Trainer-Ziele failen geschlossen;
- bestehende Verknüpfungen dürfen idempotent erneut gesetzt werden;
- E4E-A verändert noch nicht die Kindertraining-Gruppensicht und enthält noch
  keine UI für die Zuordnung; diese Wirkung bleibt E4E-B/E4E-C;
- die fachliche Zuordnung verwendet weiterhin ausschließlich den bestehenden
  `subject_id`-Vertrag; E4E-A2 ergänzt jedoch genau eine app-eigene
  Audit-Migration `0005_ulc_linz_trainer_identity_audit.sql`;
- jede erfolgreiche Zuordnung persistiert im selben PostgreSQL-Statement einen
  append-only Auditdatensatz mit authentifiziertem Admin-Principal,
  Organisation, Ziel-Identity, vorherigem Subject und neuem Subject;
- der Preview-Anwendungs-DB-Principal darf auf der Trainer-Identity-Audit-Tabelle
  effektiv nur SELECT/INSERT und auf deren Identity-Sequenz nur USAGE besitzen;
  UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN sowie Sequence-SELECT/UPDATE
  müssen fail-closed ausgeschlossen und automatisiert verifiziert sein;
- das atomare Freigeben einer gesperrten/gelöschten/inaktiven Alt-Bindung
  erzeugt zusätzlich einen eigenen Auditdatensatz für die detach-Änderung;
- ein fehlgeschlagenes oder ungültiges Re-Link darf weder die Alt-Bindung
  verändern noch einen erfolgreichen Auditdatensatz erzeugen;
- PostgreSQL-E2E muss Same-Organization-Link, Readback, Doppelbelegung,
  Fremdorganisation, ungültiges Re-Link ohne Seiteneffekt, deaktivierte Trainer
  und die vollständige Audit-Historie abdecken;
- der Code-Slice führt keinen Preview-/Production-Write und kein Deployment
  aus. Nach Merge ist wegen `0005` zuerst ein separater Preview-`migrate`
  und danach ein Preview-`deploy` erforderlich.

E4E-A/E4E-A2 ist auf `main` abgeschlossen; Migration `0005` und der
anschließende Preview-Deploy wurden erfolgreich ausgeführt.

## Abgeschlossener Gate-Scope: ULC-E4E-B Trainer-Gruppenbegrenzung

ULC-E4E-B ist auf `main` abgeschlossen. Die Kindertraining-Runtime begrenzt
Trainer serverseitig auf ihre persistierten Gruppenzuordnungen; Admins bleiben
organisationsweit berechtigt. Der Code-Slice benötigte keine Migration. Ein
Preview-Deploy bleibt weiterhin eine gesondert freizugebende Mutation.

## Abgeschlossener Gate-Scope: ULC-E4E-C Administrative Trainer-Benutzerzuordnung

Abnahme für ULC-E4E-C:

- die bestehende geschützte API `/api/admin/trainer-identities` bleibt die
  einzige Schreib- und Leseschnittstelle für Trainer↔Benutzer-Zuordnungen;
- die UI wird im bestehenden Stammdaten-Bereich der Trainer ergänzt und führt
  keine neue Navigation oder parallele Administrationslogik ein;
- die Benutzerzuordnung wird erst nach einem ausdrücklichen Klick auf
  „Verwalten“ geladen; normale Logins und das bloße Öffnen der Stammdaten
  erzeugen dadurch keine automatischen Admin-Denials im Security-Log;
- die UI sendet ausschließlich `identityId` und `trainerId`; Organisation,
  Admin-Principal und Berechtigungsumfang bleiben vollständig serverseitig;
- die vom Server gelieferten aktiven Trainer-Benutzer werden mit ihrer
  aktuellen Trainer-Zuordnung angezeigt;
- auswählbar sind nur aktive Trainer aus dem bereits serverautorisierten
  Stammdaten-Snapshot;
- eine bestehende Zuordnung wird bei Auswahl des Benutzerkontos im Formular
  vorausgewählt, sofern der Trainer noch aktiv und sichtbar ist;
- nach erfolgreichem POST wird die serverseitige Liste erneut geladen, damit
  auch atomare stale-detach-/Re-Link-Effekte korrekt dargestellt werden;
- 403, 404, 409 und ungültige Eingaben werden im UI eindeutig behandelt;
  Konflikte dürfen nicht als erfolgreicher Save erscheinen;
- dynamische Benutzer- und Trainerdaten werden ausschließlich über DOM-
  Konstruktion und `textContent` gerendert; keine HTML-Injektion;
- UI-Sichtbarkeit ist keine Sicherheitsgrenze: die bestehende Admin-Prüfung,
  Organisationsbindung, Konfliktlogik und Audit-Persistenz bleiben unverändert
  serverseitig wirksam;
- E4E-C benötigt keine Migration und verändert weder Athletes-Core noch
  Identity-, Membership-, Audit- oder Kindertraining-Datenmodell;
- der Code-PR führt keinen Preview-/Production-Write und kein Deployment aus.
  Eine praktische Sichtung erfolgt erst nach separater Deploy-Freigabe.

## Abgeschlossener Gate-Scope: ULC-E4E-D Trainer-Testkonten und stabile Gruppenzuordnung

ULC-E4E-D beseitigt die beiden Blocker aus der praktischen E4E-Prüfung:
wiederholbare Trainer↔Gruppen-Zuordnungen und administrativ erzeugbare
Trainer-Testkonten.

Abnahme für ULC-E4E-D:

- Trainer↔Gruppen-Zuordnungen bleiben auf aktive Trainer und Gruppen derselben
  Organisation begrenzt und sind bei identischer Wiederholung idempotent;
- ein erfolgreicher Stammdaten-Write darf nicht als fehlgeschlagen erscheinen,
  nur weil das anschließende Neuladen der Liste scheitert;
- das Anlegen eines Trainer-Benutzers erfolgt ausschließlich über den neuen
  geschützten POST-Endpunkt `/api/admin/trainer-users`;
- der Endpunkt verlangt sowohl eine gültige Identity-Session als auch die
  bestehende ULC-Admin-Autorisierung; Organisation, Actor, Runtime-Rolle und
  Berechtigungsumfang werden niemals vom Client übernommen;
- Benutzer werden über den bestehenden Identity-/Better-Auth-
  Provisionierungsvertrag mit temporärem Passwort angelegt; der erste Login
  bleibt durch `mustChangePassword` auf den Passwortwechsel beschränkt;
- der ausgewählte aktive Trainer wird über die bestehende auditierte
  Trainer↔Identity-Bindelogik verknüpft;
- neue Trainer-Testkonten erhalten ausschließlich die Runtime-Rolle
  `ulc-linz:trainer` sowie Kindertraining `view`/`edit`; Admin- oder
  Benutzerverwaltungsrechte werden nicht vergeben;
- vorhandene widersprüchliche Membership-, Trainer- oder Permission-Zustände
  werden nicht still überschrieben, sondern fail-closed als Konflikt behandelt;
- Wiederholungen nach einem Teilfehler müssen auf bereits korrekten
  Zwischenzuständen weiterlaufen können, ohne Berechtigungen zu verbreitern;
- die Benutzeranlage bleibt im bestehenden, erst durch „Verwalten“ geladenen
  Trainer-Adminbereich; es entsteht keine neue Hauptnavigation;
- die bestehende Trainerliste zeigt weiterhin die zugeordneten Gruppen aus dem
  serverautorisierten Stammdaten-Snapshot;
- die neue Identity-Provisionierung speichert Owner, administrativen Actor und
  Reason bereits in der vorbereiteten Identity-Operation; dafür wird die
  additive Identity-Schema-Version 3 mit Migration
  `0002_appbasis_identity_provisioning_audit.sql` benötigt;
- der Code-PR führt weiterhin weder Preview-/Production-Write noch Deployment
  aus. Migration und Deployment bleiben gesonderte Freigabe-Gates.

E4E-D-Preview-Gate nach dem Code-Merge, jeweils auf `main`:

1. Read-only Inspect der dedizierten ULC-Preview (erwartet: fehlende
   `identity`-Schema-v3-Migration oder bereits `current`).
2. Separat und ausdrücklich freigegeben: `migrate` mit `apply=true`;
   bei bestehender E4E-A2-Baseline ausschließlich
   `0002_appbasis_identity_provisioning_audit.sql`, transaktional durch
   den isolierten Preview-Migration-Principal.
3. Read-only Inspect muss anschließend `current` ergeben. Ohne
   diesen Nachweis dürfen `bootstrap` und `deploy` keine Provider-/Runtime-Writes ausführen.
4. Separat und ausdrücklich freigegeben: Preview-`deploy` mit `apply=true`,
   gefolgt von den bestehenden Audit-/Runtime-Smokes.
5. Praktische Abnahme: Admin-Anlage von Trainer A und Trainer B mit
   temporären Zugangsdaten, erzwungener Passwortwechsel, individuelle
   Trainer↔Gruppen-Sicht, Negativfall gruppenfremde Daten und Konflikttest.

Keine Preview-Migration, kein Preview-Deployment und keine
Produktionsmutation werden allein durch diesen Code-PR ausgelöst.

E4E-D ist für den weiteren Produktpfad abgeschlossen: Admin-Anlage von
Trainer A/B, Pflichtpasswortwechsel und getrennte Gruppensicht wurden in der
isolierten Preview bestätigt. Der zusätzlich vorgeschlagene manuelle
Doppelbelegungsversuch wurde nicht als eigener Pass zurückgemeldet; die
serverseitige Doppelbelegungs-/Konfliktlogik und gruppenfremde Scope-Denials
bleiben jedoch automatisiert fail-closed abgedeckt.

## Abgeschlossener Gate-Scope: ULC-E5A U12 Runtime/API

Abnahme für E5A:

- U12 nutzt für Sitzungen und Anwesenheit ausschließlich das bestehende
  app-eigene `ulc_linz_training_session`-/
  `ulc_linz_training_attendance`-Schema mit `module_id='u12'`;
- eine neue app-eigene Migration ergänzt ausschließlich
  `ulc_linz_training_module_group`: pro Organisation genau eine Gruppe je
  `kindertraining`/`u12`/`u14` und eine Gruppe höchstens für ein Modul;
  es entstehen keine Foreign Keys in das Athletes-Modul;
- U12 besitzt eigene Endpunkte `/api/modules/u12` und
  `/api/modules/u12/session`; der Client kann keine Organisation vorgeben;
- View/Edit werden über die bereits vorhandenen
  `ulc-linz:module:u12:view`-/`edit`-Capabilities serverseitig erzwungen;
- Admins bleiben organisationsweit; Trainer werden – sofern sie U12-Rechte
  besitzen – auf ihre persistierten Trainer↔Gruppen-Zuordnungen begrenzt;
- gruppenfremde Ziele liefern keinen Datenhinweis und werden wie beim
  Kindertraining fail-closed behandelt;
- Teilnehmer-Snapshot, Revision-/Konfliktschutz und vollständige
  Anwesenheitsmenge verwenden denselben bewiesenen Trainingsvertrag, bleiben
  aber durch `module_id='u12'` fachlich vom Kindertraining getrennt;
- U12 darf bestehende Kindertraining-Sessions weder lesen noch überschreiben;
- ohne explizite U12-Modul↔Gruppen-Zuordnung liefert U12 keine Trainingsgruppe;
  die Zuordnung selbst wird erst in einem folgenden Admin-Slice beschreibbar;
- bestehende Trainer-Testkonten erhalten in E5A **keine** neuen Rechte;
  Berechtigungsverwaltung und U12-UI bleiben eigene Folgeslices;
- der Code-PR führt keine Preview-/Production-Mutation und kein Deployment aus;
  die isolierte Preview benötigt nach Merge separat die additive Schema-v7-
  Migration, bevor ein späterer U12-Deploy freigegeben werden kann.

## Architektur- und Sicherheitsgrenzen

- Core bleibt fachneutral und klein.
- Fachmodule ändern keine Tabellen anderer Module.
- `createAppSkeleton()` bleibt der Pfad für **neue** Apps und wird nicht als
  Updater für bestehende Apps missbraucht.
- Bis der FC5-Updater reproduzierbar verifiziert ist, werden bestehende
  ULC-Runtime- und M5/M6-Evidence-Verträge nicht nur für einen einzelnen
  Fachslice manuell umgebaut oder neu gepinnt.
- Permissions bleiben serverseitig; UI-Sichtbarkeit ist keine
  Sicherheitsgrenze.
- Keine neue allgemeine Policy-/ABAC-Engine.
- Keine Provider-Abstraktion ohne realen zweiten Bedarf.
- Keine Produktivdeployments, Providerwrites, Secret-Rotationen oder
  produktiven DB-Mutationen ohne ausdrückliche Nutzerfreigabe.

## Scope-Freeze für Review und Implementierung

Ein Finding blockiert den aktuellen ULC-E5A-Pfad, wenn mindestens eines gilt:

- U12 verwendet einen anderen Session-/Attendance-Persistenzpfad als den
  bereits akzeptierten gemeinsamen Trainingskern oder die neue Migration greift
  in Tabellen eines anderen Owners ein;
- U12 kann Kindertraining-/U14-Sessions lesen oder überschreiben;
- Organisation oder Modul-ID werden aus Clientdaten übernommen statt serverseitig
  festgelegt;
- U12 umgeht die kanonische Identity-/Permission-Prüfung;
- ein Trainer kann ohne explizite U12-Capability oder außerhalb seiner
  Trainer↔Gruppen-Zuordnung U12-Daten lesen oder schreiben;
- gruppenfremde Ziele verraten Daten, statt fail-closed zu bleiben;
- der Revision-/Teilnehmer-Snapshot-Vertrag wird gegenüber Kindertraining
  gelockert;
- der Code-PR erweitert bestehende Trainerberechtigungen oder führt Preview-/
  Production-Writes ohne gesonderte Freigabe aus.

Nicht gate-blockierend sind weitere visuelle Feinarbeiten, zusätzliche
Trainer-Berechtigungsprofile, Sondertrainings, Statistik, Import/Export,
Realtime/Edit-Locks und U12/U14.

## E2B-Prozessfinding: Baseline-Ausnahme

Die wiederholten Review-Findings zur heuristischen Erkennung historischer
Access-Control-Blöcke werden nicht weiter mit einer wachsenden SQL-Denylist
behandelt. Die Heuristik ist für E2B verworfen.

Markerlose historische Baseline-Migrationen dürfen nur noch über eine
app-spezifische Evidence-Datei zugelassen werden. Jede Ausnahme bindet exakt
einen bestehenden App-Migrationspfad an den überprüften SHA-256-Inhalt. Die
Ausnahme gilt ausschließlich im Baseline-Katalogvertrag; Zielmigrationen
erhalten keine Ausnahme. Jede Byte-Änderung der gepinnten Migration macht den
FC6-Plan fail-closed und verlangt eine neue ausdrückliche Prüfung.

Für ULC-E2B ist ausschließlich
`apps/ulc-linz/migrations/0003_ulc_linz_security_event_access.sql`
als bereits separat evidenzierte historische Access-Control-Migration gepinnt.
Damit werden keine neuen SQL-Formen anhand unvollständiger Regex-Heuristiken
freigeschaltet.

## Loop-Grenze

Für einen Arbeitspfad gilt:

1. Implementierung
2. vollständige CI
3. ChatGPT Diff-/Architektur-/Security-Prüfung
4. gebündelte Korrektur
5. Exact-Head-CI PASS
6. ein finaler Codex-Review
7. bei echtem Finding: genau ein gebündelter Fix + Exact-Head-CI + ein Re-Review

Kommt danach ein weiteres Finding derselben expandierenden Prüfklasse, wird
nicht blind weitergepatcht. Das Finding wird gegen diesen Gate-Vertrag
klassifiziert und entweder als neues abgegrenztes Arbeitspaket behandelt oder
zurückgestellt.

## Nächste Produktfolge

Der persistenzfreie FC5-Pfad bleibt abgeschlossen:

**FC5 Existing-App-Updater → Countdown D1–D3 → ULC Preview D4 →
ULC Production Revalidation.**

Der FC6-Pfad ist abgeschlossen:

**FC6-A Migration-Delta → FC6-B inkrementeller DB-Executor →
FC6-C Existing-App-Integration → FC6-D isolierter E2E-Beweis.**

Der neue Produktpfad ist:

**ULC-E1 Vereins-App-Shell & Dashboard → ULC-E2A–E2D Stammdaten →
ULC-E3A–E3C Stammdaten-UI/Lifecycle → ULC-E4A gemeinsames Trainingsfundament →
ULC-E4B–E4E-D Kindertraining inkl. Trainer-Identity/Scope-Abnahme →
ULC-E5A U12 Runtime/API.**

Der abgeschlossene FC4-Pfad bleibt die Referenz:
**Modulvertrag → Modul-Scaffolder → Countdown-Modul → Generator-Test-App.**

FC6 verändert keine reale Produktapp nur für einen Testfall. Ein realer
Produktverbraucher folgt erst bei tatsächlichem Bedarf. Produktionsmigration,
Deployment und Release bleiben weiterhin getrennte ausdrückliche Gates.

## Arbeitsstart in jedem neuen Chat / jeder neuen Session

Vor Änderungen gilt überall dieselbe Reihenfolge:

1. `CURRENT-GATE.md` lesen
2. `AGENTS.md` lesen
3. GitHub Live-State vollständig prüfen
4. nur die für den aktuellen Gate-Entscheid relevanten ADRs/Roadmap-Abschnitte
   prüfen
5. kleinstes Arbeitspaket bis zum nächsten echten Gate ausführen

Wenn ein vorgeschlagener Schritt nicht notwendig ist, um den aktuellen
Gate-Slice oder den unmittelbar folgenden Produkt-Vertical-Slice zu erreichen,
wird er zurückgestellt.
