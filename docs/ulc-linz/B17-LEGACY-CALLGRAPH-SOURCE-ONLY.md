# B17 – Statischer Aufrufgraph und Source-only-Wartung (read-only)

**Gültige Basis:** signierter B14.2 Production-Worker, Quell-HEAD nach B16 `127498afa07ae2a8e71f84a005fd126affaa8303` (Main-CI #49035693972 PASS). Die Produktiv-Cloudflare-Version bleibt unverändert.

## Ziel

Die Folgearbeit reduziert historische Tests, Skripte und Workflows, **ohne benutzte Schutzfunktionen zu löschen**. Der B17-Aufrufgraph analysiert alle in Git getrackten Dateien, lesbare JS-/TS-/JSON-/YAML-/Markdown-/SQL-Quellen, bekannte statische Modulimporte, direkte Dateireferenzen sowie mehrere Einstiegspunkte. Er arbeitet ohne Provider-Credentials, SQL oder Netzwerk.

**Wichtig:** Das Ergebnis ist ein konservatives Inventar, keine automatische Löschliste. Jeder noch startbare GitHub-Workflow (auch ein manueller Altworkflow) wird als aktiver Wurzelkandidat behandelt. Package-Scripts, Vitest-Testdateien und Worker-Einstiegspunkte werden ebenfalls als Wurzeln behandelt. Dynamische Importe, `spawn` mit zusammengesetzten Pfaden, Generierung, historische Restore-Tools und manuell verwendete Befehle lassen sich statisch nicht vollständig beweisen. `unreachedTooling` und `unreferencedTooling` bedeuten daher ausschließlich **Prüfbedarf**, nicht 'kann gelöscht werden'. Unlesbare Dateien werden als `unknownContent` ausgewiesen.

## Benutzung / CI-Verhalten

Der bestehende Root-Befehl `pnpm run verify:repo` ruft nun zusätzlich `pnpm run audit:legacy` auf. Dieser führt elf gezielte Offline-Tests durch und schreibt eine begrenzte JSON-Zusammenfassung einschließlich statischer Prüfkandidaten in den CI-Log. Zusätzlich klassifiziert er bei GitHub-CI-Läufen den exakten PR-/Push-Event-Diff auf dem geprüften HEAD (nur diagnostisch, niemals als Freigabe). Es entsteht **kein neuer Workflow**, kein GitHub-Deployment und kein Datenbank-/Providerzugriff.

Für den vollständigen JSON-Auszug: `node tooling/ulc-linz-callgraph-audit.mjs`. Für einen beschränkten Auszug: `pnpm run audit:legacy`. Testdateien werden dadurch nicht aus CI entfernt.

## Source-only-Wartungsprüfung

Vor einer geplanten Source-only-Änderung lässt sich die tatsächliche Dateiliste zweier **exakter SHAs** lesen:

```bash
node tooling/ulc-linz-source-only-maintenance.mjs BASE_SHA HEAD_SHA
```

Nur reine Markdown-Dokumentation und bestimmte Testdateien können `SOURCE_ONLY_CANDIDATE` erhalten. Das Ergebnis schreibt **niemals** einen Production-Release frei, überspringt **niemals** CI/Review und bescheinigt keine unberührte Cloudflare-Version. Selbst bei Test-Löschungen verlangt der Prüfer einen eigenständigen Nachweis gleichwertiger Testabdeckung.

Workflows, Paketskripte, ausführbare Tools, Runtime, Migrationen, Secrets sowie Backup-, Restore-, Produktions-, Datenschutz- und Retention-Surfaces bleiben `PROTECTED_REVIEW` oder `BLOCKED`. Diese Pfade erfordern weiterhin gesonderte Sicherheitsprüfung und die bestehenden Betreiber-Gates. Mit `--require-source-only` kann bei nicht bestandenem Prüfumfang ein Exitcode 1 erzwungen werden.

## Produktions-Release-Kette: offene Sicherheitsgrenze

Der bestehende V2-Produktiv-Preflight leitet seine Baseline ausschließlich aus dem letzten signierten Live-Deployment ab und verlangt grundsätzlich genau **einen** Squash seit dieser Baseline. Nach dem bereits freigegebenen B16-Source-only-Squash ist dies für einen künftigen App-Release noch **nicht** allgemein gelöst. Dieses Paket ändert den produktiven V2-Admission-Code ausdrücklich **nicht**, erstellt keine vorgetäuschten Deployment-Receipts und entfernt keine First-Attempt-Schranken.

Vor dem nächsten echten App-Worker-Release ist ein separat geprüfter **Proof-of-source-chain-Bridge** nötig: alle seit dem letzten signierten Worker entstandenen Source-only-Squashes, ihre exakten Pfad-/Status-Diffs, eigenständige PR-Reviews und grüne PR-/Main-CI sollen lesend verifiziert werden, bevor der eine neue App-Release-Squash zugelassen wird. Kein Downgrade der CRITICAL-Pfade. Ein Source-only-Merge allein erfordert keinen neuen Worker-Upload.

## Rückbauregel / Abnahme

Pro künftiger Löschwelle: Aufrufnachweise von YAML + root/workspace-Scripts + statischem Importgraph; dynamische und manuelle Einstiege prüfen; zugehörige Tests anpassen (nicht pauschal deaktivieren); CI/PG/Browser/Security-PASS und unabhängigen Review; Nettozeilen, CI-Laufzeit und unveränderte Worker-Funktion belegen. Backup-/Restore-Artefakte, signierte History und Echtdaten werden dabei nicht gelöscht.

**Negativnachweise:** Git-Renames werden mit `--find-renames` erkannt und auch bei niedrigem Ähnlichkeitsgrad durch den Ausschluss kombinierter `D`+`A`-Diffs abgefangen. Manuelle Backup-/Restore-/Scheduled-Workflows ohne PR-/Push-Event überspringen ausschließlich die optionale Diff-Diagnose; die bestehenden eigentlichen `verify:repo`-Tests laufen weiterhin. Beide Fälle werden einschließlich realem Git-Rename und gestartetem Node-CLI eigenständig getestet.

**Advisory-Folgepfad:** Ein technisch gültiger Rename führt zu `BLOCKED` als Source-only-Einstufung und lässt die normale CI inklusive nachgelagerter Tests/Build **weiterlaufen**. Nur beschädigte Git-Status-Ausgaben oder manipulierte PR-/Push-Ereignisse stoppen die CI. `--require-source-only` bleibt für ein ausdrücklich angefordertes Source-only-Gate restriktiv.
