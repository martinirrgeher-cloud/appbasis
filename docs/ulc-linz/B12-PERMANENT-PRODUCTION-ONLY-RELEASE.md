# B12 – Dauerhafter Production-only-Release für ULC Linz

**Status (B41, 13.12.2026):** Dieser Vertrag beschreibt die **historische Einrichtung** des heute aktiven geschützten Operators. Der Operator lief mit [#49149427283](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283) auf Source `75860f4fc623bbc3040fbe77913338acfa5aaac1` erfolgreich. Die B01–B11-Tabellen, alten Run-IDs und GO-Bedingungen unten sind Archivmaterial, **keine offenen Freigaben**. Aktueller Ablauf: [tooling/ULC-LINZ-RELEASE.md](../../tooling/ULC-LINZ-RELEASE.md).

## Zielbild

Ein **einziger** geschützter, dauerhafter Produktionsworkflow:
.github/workflows/ulc-linz-production-only-release.yml

Kein Nachbauen historischer K04-/K05-One-shot-Workflows je Funktion. Keine gleichzeitige Testveröffentlichung. Ein einziges sichtbares Eingabefeld confirmation; GitHub verwendet die aktuelle exakte Main-SHA.

**Heutige V2-Source of Truth:** Der Release-Runner leitet den letzten produktiven Source-Stand dynamisch aus dem tatsächlich signierten GitHub-Deployment-Receipt und aktuellen Provider-Readbacks ab. `releases/ulc-linz/production-only/current.json` und `tooling/fixtures/ulc-linz-production-only-first-release.json` sind **historische Referenzen/Tests**, kein manuell pro Release zu aktualisierendes Live-Manifest. Die frühere manuelle Manifestanweisung wurde durch B33/B35 entfernt. Fehlende Receipt-, PR-/Review-, CI- oder Binding-Evidenz bleibt STOP.

## ARCHIV: B01–B11 – erster Releaseplan (kein aktueller Operatorauftrag)

- **Bisheriger K05-Produktivstand:** Source-SHA d2ed4e2a3210c2caeeb55e18f1c047c2c5ebcfb7, Worker-Version c55e2b67-f1a8-4ce2-a4be-bc958f46cfcc, ursprünglicher K05-Run #48960206345 und GitHub Deployment Receipt #8493427173. Der erfolgreiche K05-Workflow ist verbraucht und darf nicht erneut gestartet werden.
- **Geprüfter neuer B01–B11-Stand:** Squash auf Main b64eff8ba4d9a92797e7862432b55397f47c68c1 aus PR #902, Review-HEAD 7193833367ff22eb43f70ef84090160908fef68a.
- **Exakt 47 überprüfte Source-/Test-/Dokumentationspfade** im Manifest. Der Runner vergleicht den tatsächlichen Git-Diff und die Blobs pro Datei mit diesen unveränderlichen Commit-Identitäten.
- Die eigene B12-PR darf ausschließlich Releaseprogramm/Tests/Workflow/Runbook/Manifest hinzufügen. Ein zusätzlicher Runtime-/SQL-/Auth-/Secrets-/ACL-Diff stoppt den Release.
- **Bestehende Haupt-CI:** #48978943610 PASS; K03c-Source-Parität #48978943672 PASS. Nach B12-Merge muss die neue Main-CI auf dem neuen exakten SHA ebenfalls PASS sein.

## Sicherheitsmodell

1. **Nur manueller Workflow-Dispatch** auf Main, geschützte Umgebung m4-dr, Bestätigung ULC-PRODUCTION-ONLY-APPROVED. Laufversuch 1. Ein zweiter Start desselben Main-Commits ist verboten, auch bei vorangegangenem Teil-Upload/FAIL.
2. **READ ONLY:** bisherige signierte 100-%-Production-Version, erfolgreiche Run- und Deployment-Receipt-Historie, Produktions-URL, Canary und Bindings. Keine alleinige Verifikation anhand eines spoofbaren Build-Markers.
3. **READ ONLY:** aktueller Main-Commit, ursprünglicher Code-Review-PR/Squash, 47 erwartete Diff-Pfade und ihre Git-Blobs, erfolgreiche vollständige Main-CI. Vor Upload und Trafficwechsel erneut prüfen.
4. **READ ONLY:** tatsächlich hochgeladenes verschlüsseltes EU-R2-K2-Produktivbackup unter 48 Stunden, Cloudflare Stage/Production, vier unterschiedliche Hyperdrives, Stage/Prod **Neon-DB-/Rollen-/Origin-Isolation**, G04-Kalender und 70-Tabellen-/Berechtigungsabgleich. Kein SQL-Schreiben.
5. **OFFLINE:** TypeScript und B09/B10/B11/Kids-Regressionen, identischer kanonischer Worker in Stage- und Production-Wrangler-Dry-Runs mit exakt gleichem JS-Digest; **kein Stage-Upload**.
6. **Production-only:** eine neue Worker-Version ohne Trafficwechsel hochladen. Bindings, Auth-Secret, Hyperdrives und URL bleiben – abgesehen von der geprüften Build-SHA – unverändert. Kein Eingriff in Routings oder Domains.
7. **Production-only:** Unmittelbar vor Umschaltung erneut Main/Version/Origins/Source prüfen. Nur die geprüfte neue Version einmalig auf 100 % setzen. Zwei vollständige Live-Canary-, /app.js-, 401/403-, Kalender-/Kids-, Trainingsplanung- und Katalog-Checks bei unverändertem Stage-Zustand. B11-Altcode muss im neuen Browser-JS fehlen; neue Jugend-Hilfsfunktion muss vorhanden sein.
8. **Nach Erfolg:** Signierter Production-Receipt mit Quell-SHA, alter und neuer Worker-Version, Backup-Run, Bundle-Digest und null Datenbank-/Rollen-/Secrets-/Stage-Änderungen. Vor private Runner-Cleanup wird auch bei FAIL ein bereinigtes Recovery-Journal (nur unkritische IDs/Hashes/Status) für 30 Tage als GitHub-Artefakt gespeichert. **Kein Rerun oder automatischer Rollback.**

## Spätere Änderungen

Neuen App-Code zuerst unabhängig reviewen und als Source-only-Merge mit Main-CI übernehmen. Dann das einzige Release-Manifest mit dem neuen Source-Review-PR/-HEAD, dem vollständigen erwarteten Diff zur zuletzt signierten Produktivversion und dem neuen freizugebenden Baseline-Receipt aktualisieren. Dieser Manifest-PR benötigt ebenfalls CI/Review/Main-CI. **Der permanente Workflow bleibt unverändert.**

Schema-, Auth-, Rollen- oder Secret-Änderungen brauchen einen separaten Sicherheits-/Migrationsplan; dieses normale Production-only-Verfahren blockiert sie bewusst.

## Betreiberaktion erst nach B12-Freigabe

Voraussetzung: B12-Draft CI/Review PASS, kontrollierter Source-Merge, neue Main-CI PASS und aktueller Live-Preflight ohne Drift. Anschließend [GitHub Actions – ULC Produktivupdate](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml) öffnen, Run workflow auf main, confirmation exakt ULC-PRODUCTION-ONLY-APPROVED eingeben, **einmal** starten und ggf. Umgebung m4-dr genehmigen.

Der derzeitige GitHub-Connector im Chat stellt keinen neuen workflow_dispatch bereit. Kein Umgehen über Push-Trigger, andere Workflowdateien, einen alten K04/K05-Rerun oder Secrets-/Routenänderung.

**Fachabnahme nach technischem PASS:** Login/Logout und Rechte, U12/U14/Kindertraining-Anwesenheit inkl. Tageswechsel/Speichern/Reload, Trainingsplanung, Blöcke und Übungskatalog, echte Vorher/Nachher-Browsermetriken. Stage-Spiegelung nur später mit separatem GO und ohne produktive Personendaten.

**Tracking:** GitHub-Issue #716 und #890. Kein Deployment, keine Datenbank-, Provider-, ACL-, Secrets- oder Stage-Mutation allein durch diese Source-PR.
