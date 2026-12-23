# ULC Linz – sparsamer Lieferprozess mit ChatGPT Plus

Gilt zusammen mit [AGENTS.md](../AGENTS.md), [CURRENT-GATE.md](../CURRENT-GATE.md) und dem [kanonischen Release-Runbook](../tooling/ULC-LINZ-RELEASE.md). Die Werkzeug- und Kontingentregeln in AGENTS.md haben Vorrang. Operative Aufgaben, Abnahmen und Nachweislinks ausschließlich in [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716); keine volatilen PR-/CI-/Live-Pins in dieser Anleitung.

## Ein nutzbares Paket, ein technischer Durchlauf

1. **Abgrenzen:** aktuellen Main, letzten signierten Live-Receipt, aktive Priorität, betroffene Verträge und parallele PRs prüfen. Fachliches Ziel, Nicht-Ziele, Risiken und konkrete Abnahmekriterien festlegen. Bei UI-Änderungen die vereinbarte Designvorschau vor Implementierung abnehmen lassen.
2. **Umsetzen:** ChatGPT plant, analysiert und steuert den Scope; einfache Dokumentationsänderungen direkt über GitHub. Notwendige Programmierung gezielt und gebündelt mit Codex im freigegebenen Werkzeugumfang; keine parallelen Agenten für dieselbe Aufgabe.
3. **Vorprüfen:** betroffene Tests, Fehlerpfade, Rechte, Persistenz, Retirement-/Release- und nachgelagerte Vertragsgrenzen prüfen. Erst dann finalen Draft-PR erstellen. Bei FAIL die vollständige Ursache und absehbare Folgefehler gemeinsam korrigieren, nicht blind neu starten.
4. **CI und Review:** erforderliche CI des exakten finalen HEAD abwarten. Für fachliche Code-/SQL-/Auth-/Persistenz-/Datenschutz-/Provider-Änderungen einmal unabhängigen Codex-Review anfordern (Draft ready oder gezielter Review-Auftrag, nicht beides). Re-Review nur nach wesentlicher Korrektur. Reines Markdown ohne Code-/Konfigurationsänderung braucht keinen Codex-Review.
5. **Technische Integration:** exakten HEAD, Main, notwendige CI, Review und offene Findings, Merge-/Push-Nebeneffekte sowie die gesamte kommende Live→Main-Releasezulassung prüfen. Sichere delegierte Squash-Merges ohne weitere Betreiberfrage durchführen, danach Main-Push-CI prüfen. Bei kritischer nicht delegierter Änderung, fehlender Zulassung oder Drift STOP. Mehrere kompatible fachliche Pakete möglichst zusammen veröffentlichen.
6. **Produktiv und fachlich abnehmen:** einen Operator-Start für den geprüften Releasekandidaten; Live-Readback und signierten Receipt kontrollieren. Nur tatsächlich geänderte fachliche Funktionen zur Betreiberabnahme vorlegen, bereits belegte unveränderte PASS-Punkte nicht erneut abfragen. Stage ist eine getrennte Freigabe.

## R5/R6 – Aufwand und Freigaben

| Vorgang | Verbindliche Vorgehensweise |
| --- | --- |
| Analyse / Umsetzung | ChatGPT für Planung und Analyse; Codex für notwendige Implementierung. Browser und höhere Reasoning-Stufen nur gemäß AGENTS.md. |
| Review | Ein unabhängiger Review pro finalem fachlichen PR; erneuter Review nur nach wesentlichem Fix. |
| Technische CI / sichere Merges | Selbstständig prüfen und dokumentieren; kein Betreiber-PASS für Maschinenprüfungen. |
| FAIL | Root Cause und Folgepfade prüfen, Korrekturen bündeln; bei wiederholtem gleichartigem FAIL Prüfstrategie ändern. |
| Budget | Vor größeren Agentenaufträgen tatsächliche Nutzung prüfen, soweit einsehbar; keine erzwungenen Modell-Upgrades, Credits oder API-Kosten. |

Explizite Betreiberentscheidungen bleiben erforderlich für fachliche Änderungen außerhalb des Auftrags, kritische Policy-/Autorisierungsfreischaltung, Production-/Stage-Deployment, Upload/Traffic, Ingress, Echtdaten, Datenbank-, Rollen-, Rechte-, Secrets-, Provider-, Lösch-, Retention- und Restore-Mutationen sowie neue Kosten. Keine Freigabe aus einem allgemeinen „weiter“ ableiten. Kein Merge mit unbekannten Seiteneffekten.

## GitHub-CI (R3/R4)

- PR-Scope klassifiziert reine Änderungen an `AGENTS.md`, `CURRENT-GATE.md`, `.github/PULL_REQUEST_TEMPLATE.md` und Markdown unter `docs/`. Umbenennungen, unbekannte/zu große Dateilisten und Fehler führen nicht zur stillen Docs-only-Freigabe. Bei Docs-only werden die beiden schweren PR-Jobs übersprungen; Main-Push-CI bleibt vollständig.
- Für Code-/Konfigurations-/Workflow-PRs bleiben die erforderlichen Jobs bestehen. Nur bei exakter Base-/Head-Ancestry und dem engen R3/R4-UI-M-Pfadkorridor können vier fachfremde PostgreSQL-Suiten innerhalb des PostgreSQL-Jobs entfallen. Unbekannte Pfade, Add/Delete/Rename, geschützte UI-/Auth-/DB-/Workflow-Pfade und Main-Pushes erhalten die vollständige Prüfung. Keine ULC-, Shared-, Security- oder Quality-Gate-Abschwächung.
- Laufzeitgewinn nur anhand realer geeigneter Läufe messen; keine Schätzung als gemessenen PASS ausgeben.

## AP10-A – begrenzte ULC-lokale CI-Prüfung

- Der gemeinsame Klassifizierer in `tooling/ci-ulc-scope.mjs` wird in beiden bestehenden CI-Jobs auf dem exakten PR-HEAD verwendet. Nur ausdrücklich gelistete, bestehende reguläre ULC-UI-/Controllerdateien und passende Testdateien (maximal zwölf M-Pfade, mindestens eine Quelldatei) sind zulässig. Keine Annahme reiner CSS-Änderungen. Add/Delete/Rename, Moduswechsel, unbekannte Pfade, nicht-ancestrale Basen sowie Änderungen an Klassifizierer oder Workflow ergeben Full CI. Kein reduzierter Main-Push.
- Für diesen engen PR-Korridor: alle ULC-Unit-/Integrationstests, alle Shared-Workspace-Tests, alle ULC-/Identity-/Permissions-/Restore-/Shared-PG-Tests, alle Repository-/Security-/AP9-/Browser-/Build-Gates bleiben. Nur vier fachfremde PG-Suiten, fremde App-Unit-Suiten und fremde Typechecks entfallen. ULC-Typecheck umfasst auch die PostgreSQL-Testkonfiguration.
- Die drei bestehenden Jobnamen, exakte HEAD-Prüfung und vollständige Main-CI bleiben. Kein zusätzlicher Workflow, keine Änderung der Release-Risikostufe oder Source-Admission. Kritische Änderungen am CI-Vertrag selbst benötigen weiterhin eine überprüfte Zulassung; eine CI-Erleichterung ist kein Deployment-GO.
- B36 bleibt seriell, da ein Test temporär den Arbeitsbaum verändert. Unabhängige Offline-/Source-Policy-/geschützte Release-Sicherheitsprüfungen bleiben bis zum nachgewiesenen gleichwertigen Evidence-Verfahren getrennt. Keine historisch benannten Tests allein wegen ihres Alters entfernen.
- Zielmessung erst anhand eines tatsächlich geeigneten PRs nach Integration; der CI-Änderungs-PR selbst muss Full CI ausführen. Vergleich Wall-Clock (kritischer Pfad), nicht Summe paralleler Jobs.

## R7 – ein bestehender Produktivoperator

Der [geschützte Production-only-Workflow](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml) bleibt der einzige reguläre Worker-Releasepfad: Branch `main`, ein Eingabefeld `confirmation=ULC-PRODUCTION-ONLY-APPROVED`, geschützte Umgebung `m4-dr`. Vor Übergabe den exakten aktuellen vollständigen Main-SHA, PR-/Main-CI und die kumulierte Zulassung seit dem letzten signierten Live-Receipt prüfen. Kein neuer Operator oder manuelles Versionsfeld.

Die generische V3-Zulassung deckt nur den vertraglich begrenzten, unabhängig geprüften App-/Testbereich ab. Geschützte Änderungen, Löschungen und nicht abgedeckte Dokumentationspfade nicht blind mergen: zuerst die Zulassung des gesamten Kandidaten klären, gegebenenfalls eine separate eng begrenzte kritische Freigabe. Keine wiederverwendbare pauschale Ausnahme aus früheren Erstreleases. Workflow-Start durch den Betreiber, wenn kein verbundener Dispatch-Zugriff verfügbar ist. Keine Stage-Kopie oder Echtdatenübernahme.

## AP10-B – geprüfte Wartung und kritische Übergänge

Der begrenzte Wartungskorridor ist kein Worker-Release für sich. Maximal sieben lineare, einzeln geprüfte Squashes; pro Segment exakter PR-HEAD, PR-Gates, unabhängiger Review, Main-CI, reguläre Blob-Modi und kompletter Reviewed-/Squash-Tree. Nur namentlich erlaubte bestehende CI-Dateien M-only; die bereits geprüfte AP9-Änderung und die einmalige AP10-Policy-Einführung sind an ihre Vorläufer und exakten Pfadinventare gebunden. Geschützte Runtime, neue beliebige Tools, Löschungen, SQL und fremde Workflows bleiben ausgeschlossen. Die Einführung selbst erfordert getrenntes kritisches Source-Merge-GO. Kein Worker-Release ohne abschließende echte nichtkritische App-Änderung. Das bestehende geschützte Eingabefeld für den kumulierten CRITICAL-Release verwendet `ULC-PRODUCTION-ONLY-APPROVED:<exakter Main-SHA>`; ein normaler App-Release behält den bisherigen Wert. Kein zusätzlicher Workflow oder pauschaler Freibrief. Vollständiger kumulativer Diff, tatsächlicher signierter Live-SHA und alle Live-Fences bleiben.

Vor Datenbank-GO: Kompatibilitätsrehearsal der alten und neuen Worker-Quellen auf exaktem isoliertem alten/Ziel-Schema, geschützte HTTP-Routen, unveränderte Privilegien und Rückfallfähigkeit. `assertBoundMigrationEvidence` validiert die Bindung an die beiden Quell-SHAs, SQL-/Schema-Digests, Versionsinkrement, unabhängig verifizierten CI-Run und Artefakt-Digest. Der Operator muss die tatsächlichen Rehearsal-Ergebnisse und Provenienz gesondert verifizieren; der Validator erzeugt keinen Nachweis und erlaubt keine DDL. Im vorhandenen PostgreSQL-CI-Job reproduziert ein isolierter AP10-Regressionstest die tatsächlichen V23-Readiness-Module aus dem signierten Source-SHA gegen die vorherige 75-Tabellen-Struktur mit T29/T54 und gegen die nach V24 migrierte 76-Tabellen-Struktur. Erwartet: Alt-Readiness vorher PASS, danach DENIED, neue Readiness PASS; dies ist ausdrücklich ein Migration-first-STOP, kein GO. Bei neuen Schemaänderungen ruft der bestehende PG-CI-Job zusätzlich den schmalen Readiness-Gate auf: tatsächlich letzten bot-signierten Worker-Receipt per GitHub GET verifizieren, exakt ein neuer ULC-Owner-Migrationsappend mit unveränderten bisherigen SQL-Dateien und Produktions-Overlay, echte isolierte Alt-/Alt-, Alt-/Ziel- und Neu-/Ziel-Readiness. Fehlender Nachweis, fremde Owner, unzulässige Schemaänderung oder inkompatibler Alt-Worker ergeben CI STOP, nicht DB GO. Der Nachweis enthält Quell-SHAs, SQL- und Schemaquellen-Digests und Receipt-ID. Bestehende Security-Metadaten im isolierten Schema werden vor/nach der Migration verglichen; Rollen-/Grant-/Default-ACL-Drift und Änderungen an bestehenden Trigger-/RLS-Schutzmechanismen ergeben STOP. Nach den neuen Readiness-Prüfungen läuft die alte Readiness erneut. Die historische Positivkontrolle ergänzt lokal eine nullable Spalte, die Negativkontrolle erkennt absichtliche ACL-Drift; keine vollständige Produktions-ACL oder HTTP-Rollback-Abnahme. Allgemeine automatisierte Worker-HTTP-Rehearsal-Erzeugung für beliebige Migrationen und geschützte DB-GO-Integration bleiben offen; keine reine Readiness-Prüfung als vollständige Worker-Kompatibilität ausgeben. Bei inkompatiblem alten Worker zuerst die separat geprüfte Worker-first-Brücke. Vorhandene AP5.1-Recovery- und AP9-Gates bleiben.

## R8 – kompakter Abschluss aus vorhandener Evidence

Nach erfolgreichem Lauf die vorhandenen GitHub-Jobs, Recovery-Journal und signierten Deployment-Receipt zum exakten SHA lesen. In #716 **einen** Abschluss pro Paket dokumentieren:

- Paket, fachlicher Umfang, PR-/Main-SHA und CI-/Review-Nachweise.
- Produktiv-Run/Receipt, alte und neue Worker-Version, Backup-Nachweis, Readback/Smoke, Stage-/DB-/Rollen-/Secrets-Nebenwirkungen (nur tatsächlich belegte Werte).
- Fachabnahme PASS/FAIL/offen, bestätigte Prüfpunkte, verbleibende Messungen/Risiken, nächster echter Betreiberentscheid.

Vorhandene maschinenlesbare Evidence wiederverwenden, nicht den Signatur- oder Recovery-Nachweis neu erzeugen. Der Chat dokumentiert den Abschluss nach Abruf der Nachweise; kein autonomer Hintergrundagent, kein zusätzlicher Notification-Workflow. Keine technische Abnahme als fachliche Abnahme ausgeben.

## Ressourcen- und Nachweisgrenzen

ChatGPT-/Codex-Kontingente sind dynamisch; keine garantierten Aufgabenmengen oder automatisch messbaren Verbrauchseinsparungen. GitHub Actions sind getrennte Ressourcen. Vor größeren Aufträgen Restkontingent prüfen, soweit einsehbar; sonst offen benennen. Keine stündlichen Agentenschleifen. Der bestehende Codex-Notify-Workflow meldet Bot-Aktivität, startet aber keinen Review; keine doppelte Review-Anforderung und keine Änderung externer Review-Einstellungen ohne tatsächlichen Zugriff.


## QA-03 – risikogerechte technische Freigabe (Source-Kandidat)

- **DOC / niedrig:** nur bereits zugelassene inerte Prozessdokumentation oder nach bestehendem AP17-Vertrag exakt nachgewiesene FAST-Layoutänderungen. Kein manueller Codex-Auftrag, wenn das bestehende maschinelle Gate den Verzicht tatsächlich zulässt; exakte Diff-/Tree- und Einwandprüfung bleiben. Main-Kurzprüfung zunächst ausschließlich bei M-only unveränderten regulären Dateimodi der zwei bestehenden inerten Dokumentationspfade. Sie weist den direkten Vorgänger und dessen vollständig erfolgreiche Push-CI einschließlich Quality und PostgreSQL auf demselben SHA nach. Fehlende, alte, übersprungene oder nicht eindeutig zuordenbare Nachweise bedeuten volle CI.
- **STANDARD / mittel:** gebündelte Umsetzung, gezielte lokale Tests und erforderliche PR-/Main-CI. Unabhängiger Review weiterhin verpflichtend, solange der technische Zulassungsvertrag keine überprüfbare Ausnahme kennt; keine pauschale Pfad- oder Risikolabel-Ausnahme.
- **CRITICAL / hoch oder unklar:** verpflichtender unabhängiger Review und vollständige CI. Auth, Rechte, Datenschutz, Persistenz, SQL, Provider, Backup/Restore, CI-/Release-/Policy-Änderungen niemals selbst freistellen.
- **Ein Arbeitsauftrag statt Zwischen-GOs:** Eine ausdrückliche Paketfreigabe für Source bis Merge umfasst die delegierten technischen Schritte nach allen gültigen Gates. Nur tatsächliche Betreiberentscheidungen, fehlende ausdrücklich freigegebene Werkzeuge, Review-Findings außerhalb des Scopes oder fehlende Nachweise unterbrechen den Ablauf. Ein Source-GO allein umfasst keinen Merge; Codex/zusätzliche Worker bleiben immer gesondert freizugeben. Kein erneuter manueller Review oder CI-Rerun bei identischem erfolgreichem HEAD und unveränderten Voraussetzungen.
- **Aktivierung:** erst nach unabhängiger Abnahme und Merge dieser kritischen CI-Änderung. Keine neue Releasezulassung, kein Deployment, keine Migration. Für spätere FAST-/STANDARD-Kurzprüfungen müssen exakte Tree-/CI-Äquivalenz, Basisdrift, unabhängige Reviewpflicht und kumulierte Live→Main-Zulassung separat nachgewiesen werden; bis dahin unverändert.


## QA-04 – normale Funktionsänderungen: exakte Compiler-Nachweise (Source-Kandidat)

- Ein zusammenhängendes normales Funktionspaket möglichst in einem PR bündeln: gezielte lokale Prüfungen, bestehende PR-CI, ein unabhängiger Review auf dem endgültigen HEAD soweit das Gate ihn verlangt, technischer Squash und Main-CI. Keine Einzelreviews für Zwischenstände; Codex nur nach ausdrücklichem Betreiber-GO.
- Main-CI wiederverwendet ausschließlich die deterministische TypeScript-Prüfung eines vollständig erfolgreichen PR-Laufs, wenn der direkte Squash-Parent exakt dem PR-Base entspricht, die komplette PR-HEAD-Tree-ID exakt der Main-Tree-ID entspricht, die PR-/Run-/Job-/Step-Evidenz authentisch und vor Merge vollständig erfolgreich ist und ausschließlich die expliziten normalen Funktionspfade (M-only reguläre Blobs) betroffen sind. Die Workspace-Manifeste müssen die reinen `tsc --noEmit`-Kommandos ohne Lifecycle-Hooks bestätigen. Volle PR-Typecheck-Evidenz ersetzt den identischen Main-Schritt; bei ULC-lokaler Evidenz werden alle übrigen Workspace-Pakete weiterhin in Main typgeprüft.
- Kein Verzicht auf Build, Workspace-Tests, PostgreSQL, Chromium, Sicherheits-, Release- und Source-Policy-Prüfung. Bei unklarer Zuordnung, neuen Dateien, gemischten Pfaden, Shifts der Base/Tree-ID, wiederholtem/übersprungenem Lauf, fehlendem Evidence-Output oder API-Fehler Standard-CI. Keine zusätzlichen Workflows oder Jobs. Keine neue Codex-Ausnahme für normale Codeänderungen; die technische Produktionszulassung verlangt weiterhin den bestehenden unabhängigen Review. Die Laufzeitersparnis erst anhand eines tatsächlich berechtigten Funktions-PRs nach Aktivierung messen.
