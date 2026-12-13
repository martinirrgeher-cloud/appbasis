# B21 – ANW-01/02: einmalige, nachweisgebundene Release-Preflight-Korrektur

**Umfang:** ausschließlich Quellcode, Tests und lesende Release-Policy. **Kein Produktions-Deploy, kein SQL, kein Secret, keine Provider-Mutation, kein neuer Workflow.** Referenz: Issue #716.

## Vorfall / Ursache

Am 13.12.2026 scheiterte der einmalig freigegebene geschützte Produktionslauf [#49092510561](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49092510561) auf `main=f96bbefd4e6f8b346d5a52b8e1e9c7c787c616cd` im **READ-ONLY Production-Preflight**, noch **vor** Build, Worker-Upload, Trafficwechsel oder neuer Deployment-Receipt. Die Fehlermeldung `latest PR must be genuine, reviewed, non-deletion app Worker source` verdeckte den konkreten Grund: die B20-Policy ließ nur allgemein unkritische Dateipfade zu.

Der unabhängig geprüfte und im PR [#923](https://github.com/martinirrgeher-cloud/appbasis/pull/923) gemergte 14-Dateien-Optimierungsstand berührt exakt zwei zentral geschützte Dateien:

- `apps/ulc-linz/worker/index.ts`: Delegation des freigegebenen Wochen-GET auf die requestgebundene, tageweise getrennte Snapshot-Funktion. Die vorhandene Gruppenautorisierung vor dem Aufruf sowie die Behandlung einzelner Tagesfehler bleiben bestehen.
- `apps/ulc-linz/worker/ui.ts`: Verzögertes Laden der Kindertraining-Woche beim tatsächlichen Öffnen. Navigation, selektierte Gruppe und Background-Save bleiben erhalten.

Die beiden Dateien **bleiben dauerhaft in `PROTECTED_RUNTIME`**. Es wird keine allgemeine Policy-Aufweichung eingeführt.

## Enger einmaliger Zulassungspfad

Der neue B21-Preflight akzeptiert nur die unveränderte signierte Ursprungsversion `e323f86a276e83315c9121f21a00b2e4b5635b47` plus **genau sieben** nachfolgende Squash-Merges in dieser Reihenfolge:

1. B16 `127498afa07ae2a8e71f84a005fd126affaa8303` (PR #915).
2. B17 `62b832767a785e2cab76d054456c1affc8c34e0f` (PR #918).
3. B18 `fa2c33676a973a787408617fb3415be5060415bf` (PR #919).
4. B19 `a06382b4652123adfd276ce9b081cbcc342231b2` (PR #920).
5. B20 `03730a7e1bd532f18b878ef6373c1f663e59d301` (PR #921).
6. ANW-01/02 `f96bbefd4e6f8b346d5a52b8e1e9c7c787c616cd` (PR #923, final reviewed HEAD `2148b700e9d6fddb144c3428c5ea67c50f441462`).
7. **Genau ein neuer**, unabhängig reviewter Quell-PR mit exakt den fünf geänderten B21-Policy-/Testdateien und diesem neuen Bericht (nur Policy-Recovery).

Jede historische PR-/Merge-/Main-CI-Identität und der unabhängige Review werden wiederholt lesend über GitHub geprüft. Der sechste Merge muss **alle exakt 14** bereits reviewten Dateipfade und Änderungsarten aufweisen. Der siebte darf keine Anwendung, Workflow, SQL, Berechtigung, Secret oder Provider-Einstellung verändern. Zusätzliche Commits, geänderte Dateien, fremde Branches oder fehlende Reviews führen zu STOP.

Zusätzlich wird der erste fehlgeschlagene Run **#49092510561** mit Workflow-ID, Owner, Main-HEAD, erster Ausführung und sämtlichen relevanten Step-Ergebnissen gegen GitHub geprüft: Offline-Prüfung PASS, Read-only-Preflight FAIL, Build/Upload/Deploy/Receipt SKIPPED. Das ist ein **Nachweis der vorzeitigen Unterbrechung**, kein künstlich nachträglich erzeugter Release-PASS.

## Sicherheitsgrenzen und Folgeprüfungen

Nach erfolgreichem B21-Admission sind weiterhin alle bisherigen Preflight- und Live-Fences verpflichtend: genaue signierte Cloudflare-Vorgängerversion und Traffic, Secrets-Fingerprint, Auth, Bindings/Hyperdrives, Schema-70-/G04-Evidenz, K2-Backup, korrekte Zielendpunkte, überprüfter Source-Build, Upload-Readback und der separate unveränderliche Deploy-Gate. **Keine** dieser späteren Live-Prüfungen kann durch Offline-CI oder diesen Bericht als bestanden gelten.

Eine Quellcodefreigabe erlaubt **keinen** automatischen Release. Der fehlgeschlagene Lauf wird **nie** wiederholt. Ein neuer Produktionslauf darf nur nach unabhängigem CI-/Review-/Main-Push-PASS und eigener expliziter Betreiberfreigabe mit dem bestehenden geschützten Production-only-Workflow ausgelöst werden. Bei einem neuen FAIL sofort stoppen.

Die auf dem Branch laufenden zusätzlichen Negative-Tests decken fremde Commits, fehlende Haupt-/PR-CI, falsche ANW-Quellpfade, nicht überprüfte Schutzdateien, falsche Run-Metadaten, unzulässige Provider-Write-Schritte und zusätzliche Recovery-Dateien ab. Der unveränderte Standardpfad verweigert weiterhin Zugriffe auf `worker/index.ts` und `worker/ui.ts`.

**Leistung:** Erst nach einer gültigen Veröffentlichung sind reale Vorher-/Nachher-p50/p95-Browser- und SQL-Messwerte möglich. Die analytische Reduktion der sieben vollständigen Tages-Stammdaten-Reads auf eine requestlokale Sammelabfrage ist keine Laufzeitmessung.
