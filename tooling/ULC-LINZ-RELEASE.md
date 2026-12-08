# ULC Linz – dauerhafter Ein-Klick-Release (#836)

**Verbindlicher Workflow für künftige Worker-only-Appupdates:**
[`ULC Linz – Update veröffentlichen`](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-worker-release.yml).

## Für den Betreiber

Nach einem geprüften und in `main` übernommenen Funktions-PR:

1. In GitHub Actions **„ULC Linz – Update veröffentlichen“** öffnen.
2. **Run workflow** mit Branch **`main`** starten. **Keine Pflichtfelder, SHA oder Bestätigungscodes eintragen.**
3. Den automatisch durchgeführten **Testversion-PASS** und anschließend den **Produktiv-PASS** beobachten. Eine ggf. erforderliche GitHub-Environment-Freigabe erfolgt als echte GitHub-Freigabe, nicht über einen wertlosen Bestätigungstext.

Der Workflow prüft die **vollständig grüne aktuelle Main-CI**, Version und Herkunft des bisher erfolgreich veröffentlichten Workers, isolierte Testdatenbank/Hyperdrives/Rollen, vorhandene Prod-Datenbank (70 Tabellen), Auth-Schutz, die bestehende frische verschlüsselte K2-R2-Sicherung, unveränderte Secrets und Netzwerkbindungen. Es gibt **keine Datenbankmigration**. Produktiv wird die signierte Version zuerst **ohne Traffic** hochgeladen und erst nach vollständiger Kontrolle auf **100 %** geschaltet.

**Wichtig:** Nach einem Fehler **nicht blind „Re-run“** auslösen. Gerade nach Upload oder Trafficwechsel muss zuerst der Iststand auf Cloudflare und GitHub ausschließlich lesend verglichen werden.

## Für jede zukünftige Appänderung

Die Workflowdatei bleibt immer `.github/workflows/ulc-linz-worker-release.yml`; es werden **keine T50/T51/...-One-shot-Release-Workflows** mehr angelegt.

Ein Feature-PR, der die ULC Worker-Quellen verändert, muss eine **neue signierte Release-Candidate-Komposition** in `tooling/ulc-linz-release-candidate.mjs` hinterlegen und `CANDIDATE_REVISION` erhöhen. Der Adapter baut den aktuellen freigegebenen Quellkandidaten **identisch** für Test und Produktion und versieht die clientseitige Version mit einem nachprüfbaren LIVE-Marker. Reine Änderungen im nicht signierten `apps/ulc-linz`-Ordner ohne Verbindung zur Candidate-Komposition gelten **nicht als neuer Release-Kandidat**. Dies ist eine bewusste Fail-closed-Schranke gegen versehentliche Überschreibung des laufenden Workers.

Die Quelle kann durch neue Review-PRs aus bestehenden signierten Baseline-Overlays zusammengesetzt werden. Änderungen an UI/Modulen dürfen keine bereits funktionierenden Import-, Rechte-, Login-, Hyperdrive-, Staging-/Produktiv-Schutzfunktionen übergehen. Die Tests in `tooling/ulc-linz-permanent-release.test.mjs` und die **providerfreie PR-CI** müssen PASS sein. Erst dann darf in `main` gemergt werden. Der Benutzer startet anschließend **denselben** Actions-Workflow, und der Provider-Release läuft ohne neue YAML-Datei.

## Sicherheitsmechanismen (laufende Freigabe)

- Manueller `workflow_dispatch` **nur** `main`, exakt ein Initialversuch, keine Eingabeparameter und keine automatischen Push-Deployments.
- GitHub `main`-SHA und vollständiger `CI`-Push-PASS; diese Prüfungen werden bei jedem wichtigen Write-Gate wiederholt.
- Beim ersten Lauf nach Aktivierung wird die bereits erfolgreich abgenommene T49-Produktion **einmalig** als Bootstrap anerkannt (T49 Run `48043691908`; Worker `9d4fc3c4-2f2b-47c9-a808-9b689ad8a9f0`). Danach wird der vorherige Releasezustand aus dem **dauerhaften GitHub-Deployment-Protokoll** mit zuletzt erfolgreich veröffentlichten Cloudflare-Worker-Versionen und Commit/Feature-Checksumme ermittelt. Ein neues GitHub-Deployment-Protokoll entsteht **erst nach vollständigem LIVE-PASS beider Umgebungen**.
- Nach einer Teilveröffentlichung mit fehlgeschlagenem Abschluss: **STOP beim nächsten Versuch** durch Abweichung zwischen tatsächlicher Worker-Version und protokollierter erfolgreicher Version, bis ein verantwortlicher Review die Lage geklärt hat.
- Nur echtes Produktiv-`m4-dr`-Environment, getrennt von `generated-preview-ulc-linz`; Production-Job braucht **abgeschlossenen Stage-LIVE-PASS desselben GitHub-Runs**.
- Keine SQL-Schemaänderungen, Benutzerdaten-/Rechteänderungen, R2-Schreibvorgänge oder Secret-Rotation durch diesen Worker-only-Workflow.
- Eine unveränderte Candidate-Revision bzw. (nach dem ersten Release) unveränderte Source-Prüfsumme führt bewusst zu **STOP** statt unnötigem Deployment.

## Grenzen

**Nicht** verwenden für Neon-Migrationen, Datenlöschungen, Secret-/Account-Rotation, Hyperdrive-/R2-Konfigurationswechsel oder Änderungen an der Infrastruktur, die nicht Teil des überprüften Worker-only-Vertrags sind. Solche Maßnahmen benötigen einen **separat freigegebenen Infrastrukturprozess**, nicht heimlich einen allgemeinen App-Release.

Ein **frisches, signiertes K2-Backup** bleibt Voraussetzung. Ist es nicht vorhanden oder älter als die erlaubte Grenze, stoppt der Release mit einer konkreten Meldung; die Sicherung wird nicht stillschweigend simuliert.

Historische T41/T45/T49-One-shot-Workflows sind nur zur Nachvollziehbarkeit der früheren Releases vorhanden und dürfen **nicht erneut ausgeführt** werden.

Fortschritt / Audit: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), Verbesserungsvorgang [#836](https://github.com/martinirrgeher-cloud/appbasis/issues/836).
