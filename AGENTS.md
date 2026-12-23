# AppBasis – verbindliche Entwicklungsregeln

Gilt für Menschen, ChatGPT und Codex, auch nach Chatwechseln und Handoffs. Sicherheits- und Releaseverträge bleiben verbindlich.

## 1. Werkzeugwahl und Kontingent (Betreiberweisung 20.12.2026)

- Maximaler nutzbarer Fortschritt bei minimalem Kontingentverbrauch, ohne Qualitäts- oder Sicherheitsverlust. Diese Regeln haben Vorrang vor entgegenstehenden Delivery- und Autonomieregeln.
- ChatGPT: Planung, Analyse, Projektsteuerung, Implementierung, Tests und Korrekturen innerhalb des freigegebenen Umfangs. Codex ausschließlich für unabhängige, lesende Reviews nach ausdrücklicher Werkzeugfreigabe; keine Implementierung, Korrektur, Commits, Merge oder Deployment durch Codex. Wenn ChatGPT eine Änderung nicht sicher umsetzen kann, STOP und Betreiberentscheidung statt automatischer Übergabe an Codex. Bestehende verpflichtende Review- und Release-Gates bleiben bis zur technisch abgenommenen AP17-Umstellung unverändert.
- Einfachste geeignete Schnittstelle zuerst: GitHub-/Provider-API, bestehende Actions und Nachweise vor Browser oder zusätzlichen Agenten. Routinearbeit mit ressourcenschonendem Modell; höhere Reasoning-Stufen nur bei belegtem Bedarf.
- Kein eigenständiger ressourcenintensiver Moduswechsel oder Handoff. „Weiter“, „GO“ und „PASS“ sind keine pauschale Werkzeugfreigabe. Außerhalb des konkret freigegebenen Umfangs vorab Zweck, günstigere Alternativen und Umfang nennen und Zustimmung einholen.
- Vor größeren Agentenaufträgen Restbudget prüfen, soweit einsehbar; sonst offen benennen. Bei Budgetproblemen teure Arbeit stoppen und kompakt übergeben. Keine Credits, API-Kosten, Plan-Upgrades oder zusätzlichen Dienstleister ohne Zustimmung.
- Keine redundanten Reviews, Polling-Schleifen, dauerhaften Parallelagenten oder doppelten Aufträge. Große Dateien und Logs gezielt lesen; unveränderte PASS-Nachweise wiederverwenden.

## 2. Arbeitsweise und Projektsteuerung

- Zuerst aktive Priorität am Anfang von [CURRENT-GATE.md](CURRENT-GATE.md) lesen. Für ULC sind aktuelle Aufgaben und Abnahmen in [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) maßgeblich; historische Berichte sind keine neuen Aufträge.
- GitHub-Live-State risikogerecht für den betroffenen Scope prüfen; vor Merge/Release vollständig alle dafür erforderlichen Zustände verifizieren. Keine Vollinventur für kleine Dokumentationsänderungen.
- Ein nutzbarer Vertical Slice pro Paket: Ziel, Nicht-Ziele, betroffene Verträge, Abnahmekriterien und nächstes Gate festlegen. Möglichst ein gebündelter PR. Keine Nebenbaustellen; getrennte Stränge nur ohne Konflikte oder Doppelarbeit.
- Selbstständig innerhalb des freigegebenen Paket-, Werkzeug- und Risikoumfangs bis zum echten Betreiber-Gate arbeiten, auch nach FAIL. Keine künstlichen Weiter-Rückfragen, keine unbeauftragte Hintergrundarbeit.
- Vor größeren Änderungen Auswirkungen auf Module, Daten, Rechte, Migrationen und fachliche Entscheidungen prüfen; Verhaltensänderungen oder Widersprüche vor Umsetzung ausdrücklich anzeigen. UI-Designvorschau gemäß vereinbartem Abnahmeprozess.

## 3. Architektur und Entwicklungsstandards

- Fachneutraler kleiner Core; kundenspezifische Logik ausschließlich außerhalb des Core. Modulzugriff nur über öffentliche Verträge. Apps aktivieren nur benötigte Module; Vorlagen und Prozessinstanzen bleiben getrennt. Keine stillen fachlichen Änderungen durch Core-Updates.
- Provider-Abstraktionen nur bei zweitem realem Provider oder konkretem Wechselbedarf. Allgemeine Fähigkeiten zunächst im Vertical Slice beweisen; Realtime, Workflow, Reporting, Search, Files und Notifications sind nicht automatisch Core.
- Mobile First, striktes TypeScript, risikobasierte automatisierte Tests und möglichst ausführbare Architektur-/Qualitätsregeln.

## 4. Daten und Sicherheit

- Core, Module und Fachapp besitzen eigene Schemas/Migrationen; keine direkten Änderungen fremder Modultabellen. Produktion nur über versionierte Migrationen; destruktive Änderungen bevorzugt Expand-Migrate-Contract. Core-/Modul-/Schema-Kompatibilität vor Update-/Distribution maschinenlesbar beschreiben.
- Berechtigungen serverseitig erzwingen; UI-Sichtbarkeit ist keine Sicherheitsgrenze. Permissions V1: Capability-IDs, Rollenbundles, individuelle Grants/Revokes und Data Scopes; keine Policy-DSL/ABAC ohne belegten Bedarf.
- Administrative Recovery: starke eigene Berechtigung, Audit, Reason, Session-Revoke, kurzlebige temporäre Credentials und erzwungener Passwortwechsel. Keine Secrets im Repository; kritische Änderungen auditierbar und freigabegerecht.

## 5. Qualität, CI und Fehlerbehandlung

- AP17-Ziel: normale App-Änderungen mit gezieltem Diff-Review und erforderlicher CI ohne Codex; Auth, Rechte, Datenschutz, SQL/Migrationen, sicherheitsrelevante Persistenz, Backup/Restore, Provider- und Release-Schutz bleiben unabhängig zu prüfen. Unklare Risikoklasse gilt als kritisch. Diese Zielregel aktiviert keine Ausnahme von bestehenden maschinellen Gates. Selbstprüfung ist kein unabhängiges Review.

- Vor externem Lauf statische, lokale und vertragliche Prüfung ausschöpfen: Eingaben/Wertebereiche, Parser, Validatoren, Fehlerpfade, Rechte, Persistenz, DB-Constraints, Runtime, Seiteneffekte und nachgelagerte Verbraucher/Gates entlang des tatsächlichen Pfads.
- Vor Codex/Review klären: Fehler behoben? Welche Schritte werden erstmals erreichbar? Welche Folgefehler sind vorher prüfbar? CI, Evidence und Codex bestätigen Ergebnisse, sie ersetzen keine Ursachenanalyse.
- Reviewauftrag: exakte PR-/HEAD-SHA, Basis, fachlicher Umfang, relevante Verträge und CI-Nachweise; nur belegte Findings mit Schweregrad, Datei/Zeile, Auswirkung und Korrekturempfehlung sowie PASS/FAIL. Keine erneute Implementierung, keine Schreiboperationen und keine redundanten Vollprüfungen. Nach Review-FAIL übernimmt ChatGPT bei der nächsten verfügbaren Interaktion automatisch die Prüfung und gebündelte Korrektur berechtigter Findings innerhalb der bestehenden Freigabe, ergänzt Regressionstests, prüft CI und aktualisiert Nachweise. Keine neue Betreiberfreigabe für solche Korrekturen, außer bei Scope-/Risikoänderung oder separatem Pflichtgate. Erneuter unabhängiger Review auf finalem HEAD gemäß gültigem Gate nur nach ausdrücklicher Codex-Freigabe; keine Selbstabnahme. Keine unbeauftragte Hintergrundausführung.
- Bei FAIL Root Cause und Folgepfade prüfen, sichere Korrekturen bündeln und Regressionen testen. Keine blinden Reruns, Testabschaltung oder Schutzumgehung. Zweiter gleichartiger externer FAIL: stoppen, Prüfstrategie und dauerhafte Absicherung verbessern.
- Bis zur AP17-Abnahme bleibt das bisherige unabhängige Review für Code verpflichtend. Danach entfällt es beim einzelnen Squash nur für technisch nachgewiesene FAST-Layoutänderungen in bestehenden ULC-CSS-Dateien oder statischen *_CSS-Blöcken in Worker-UI-Dateien (gap, row-gap, column-gap, padding, border-radius mit 0–32 px). Vollständiger Baumvergleich, gezieltes Diff-Review, PR- und Main-CI sowie alle Releasefreigaben bleiben Pflicht. Bei Mischänderungen, offenen Findings oder unklarer Einstufung keine Ausnahme. Bestehende Regeln für inerte Dokumentation bleiben erhalten.
- QA-05 (erst nach unabhängiger Policy-Abnahme, Merge und nachgewiesener Releasezulassung aktiv): Der einzelne Squash direkt gegenüber der signierten Live-Basis darf ohne unabhängigen Review erfolgen, wenn das bestehende maschinelle Gate zusätzlich eine ausschließlich aus den hinterlegten endlichen Namenssortier-Varianten bestehende Änderung an den bestehenden Übungskatalog-/Trainingsblock-Listen nachweist. Jeder andere Byte-Unterschied, neue Datei, Mischänderung, unklare Einstufung oder Einwand verlangt weiterhin Review. Kein Befreiungstatbestand für kumulierte Live→Main-Ketten oder die Policy selbst. Normale zusammenhängende Fachlogik in einem PR bündeln und höchstens den finalen HEAD unabhängig prüfen.
- QA-05 kumulierte Quellwartung: nach unabhängiger Abnahme der Policy sind ab verifizierter signierter V27-Linie kritisch geprüfte Wartungssegmente in einem gemeinsamen begrenzten Korridor zulässig (32 vollständige lineare Squashes, stabile benannte Quellpfade, vollständige exakte Tree-/PR-/Review-/Main-CI-Nachweise). Reine Wartung löst kein Deployment aus; kumulativ muss eine zulässige echte App-Änderung vorliegen. Sämtliche separaten Provider-, Datenbank- und SHA-gebundenen Freigaben bleiben verbindlich. Keine pauschale Reviewbefreiung.
- ULC-Review prüft besonders: unbeabsichtigte Änderungen an mobiler Anmeldung/Anwesenheit, Autosave, Rechten oder Trainingsdaten; exakte Bindung von Backup/Restore/DB/Deploy an Quellbranch, DB-Name, Ziel-Endpunkt und Freigabe-Scope.
- Fehlgeschlagene Pflichtprüfungen blockieren Releases. Bestehende Schutzgates nicht abschwächen.

## 6. Freigaben und Releases

- Delegierter technischer Squash-Merge (21.11.2026) nur bei exaktem HEAD/Main, vollständigem erforderlichem CI-PASS, erforderlichem unabhängigem Review auf exakt HEAD ohne wesentliche offene Findings, geprüfter Releasezulassung und nachweislich fehlenden nicht delegierten Merge-/Push-Nebeneffekten. Danach Main-SHA und Push-CI prüfen. Bei Drift, FAIL oder unklaren Nebenwirkungen STOP.
- Separate Betreiberfreigaben bleiben zwingend: Production/Stage-Deployment, Worker-Upload/Traffic, Ingress, Echtdaten, DB/Neon, Rollen/Rechte, Secrets, Provider, kritische Autorisierungs-/Policy-/Retention-Freischaltung, Löschung, Restore/Promotion, neue Kosten und nicht delegierte fachliche Entscheidungen. Keine simulierte Freigabe durch Agenten.
- Ausschließlich den [kanonischen Releasepfad](tooling/ULC-LINZ-RELEASE.md) und gültige Schutzverträge nutzen. Kein automatischer Stage-Abgleich. Vor manueller Aktion einen präzisen Auftrag mit Workflow-Link, Branch, Modus, Bestätigungstext und frisch verifizierter vollständiger Main-SHA liefern; bei Drift erneut prüfen.

## 7. Nachweise und Abschluss

- GitHub ist technische Source of Truth. Agentenmeldungen, lokale Commits und lokale Tests sind kein Remote-Abschlussnachweis. Remote-SHA, PR, erforderliche CI, Review-SHA und offene Findings unabhängig verifizieren.
- Strukturelle Entscheidungen in Projektdateien; volatile PR-/CI-/Review-/Freeze-Zustände live aus GitHub. ULC-Abschluss und Nachweise in #716, technische und fachliche Abnahme getrennt.
- Ein kompakter Paketbericht: Umfang, PR/SHA, CI/Review PASS/FAIL, fachliche Abnahme, Restrisiko, Blocker und nächster echter Betreiberentscheid. Keine Schein-Abnahme bei fehlenden Rechten oder Nachweisen.
- Details: [ULC-Linz-Delivery-Plan](docs/ULC-LINZ-PLUS-DELIVERY.md). Spezifische Sicherheitsverträge bleiben ungekürzt.
