# ULC Linz – Freigabeplan für kleine UI-Updates

Der generische Workflow [`ulc-linz-production-release.yml`](../../.github/workflows/ulc-linz-production-release.yml) darf **nur Klasse A** veröffentlichen: die bewusst geprüfte Datei `apps/ulc-linz/worker/ui.ts` und einen expliziten UI-Regressionscheck. Änderungen an Worker-API, Datenbank, Authentifizierung, Rechten oder Secrets benötigen ein anderes Freigabepaket. Nicht auf den regulären Workflow „aufzwingen“.

## Vorlage für den nächsten Releaseplan

**Kein Beispielplan wird automatisch deployfähig angelegt.** Die Datei `releases/ulc-linz/plans/<id>.json` zusammen mit UI-Code und passendem Regressionstest **im selben PR** einreichen:

```json
{
  "schemaVersion": 1,
  "id": "ui-20261201-training-navigation",
  "category": "A",
  "expectedLiveVersionId": "61d53066-3e94-476c-82c5-486165e8a4b8",
  "targetUiBlobSha": "<40-stelliger Git-Blob-Hash von apps/ulc-linz/worker/ui.ts>",
  "testPath": "apps/ulc-linz/test/permission-independent-signout-ui.test.ts",
  "testBlobSha": "<40-stelliger Git-Blob-Hash des oben angegebenen Tests>",
  "purpose": "Beschreibt die konkrete UI-Änderung und die Abnahme"
}
```

Die beiden Datei-Hashes sind mit `git hash-object apps/ulc-linz/worker/ui.ts` und `git hash-object <testPath>` im PR zu bestimmen. Das PR-CI kontrolliert, dass **genau diese beiden Hashes** zum geprüften PR-Code passen. Sie bleiben nach einem Squash-Merge identisch. Der Release-Workflow erstellt einen isolierten Build aus der alten Live-Basis und übernimmt ausschließlich diese geprüfte UI-Datei und den geprüften Test – keine anderen Änderungen aus `main`.

Abgeschlossene Releasepläne bleiben als unveränderliche Historie im Ordner. Das PR-CI prüft ihre unveränderliche Struktur, aber **nur aktuelle Pläne** (deren `expectedLiveVersionId` noch der Live-Version entspricht) gegen die aktuellen UI- und Test-Datei-Hashes. Historische Pläne sind bewusst **nicht mehr deployfähig**; das verhindert Wiederholungen und blockiert die CI nach späteren Updates nicht.

Der Wert `expectedLiveVersionId` muss exakt zum aktuell bestätigten Eintrag in [`current-live.json`](../current-live.json) passen. Vor jedem Release liest der Workflow zusätzlich die *wirklich aktive* Cloudflare-Version aus und blockiert bei Abweichung. Das Quell- und Worker-Manifest gehört zur Freigabe und muss im Review überprüft werden.

## Normale Bedienung

1. UI-Änderung, Regressionstest und zugehörigen Release-Plan **gemeinsam in einem PR** einreichen; beide Datei-Hashes festhalten.
2. PR-CI (inkl. Hashabgleich, Release-Manifest und Workflow-Tests) und Code-Review vollständig PASS, dann mergen.
3. **GitHub Actions → ULC Linz – Production release (class A)** öffnen, Branch `main`, `release_id` auswählen/eingeben.
4. Zum *reinen Vorprüfen*: `preflight`, Bestätigung `CHECK-ULC-RELEASE` – hier wird nichts hochgeladen. Für das tatsächliche Update reicht grundsätzlich **ein** neuer Run mit `deploy`, Bestätigung `DEPLOY-ULC-RELEASE`; die Vorprüfung ist eingebaut.
5. Nach PASS die betroffene Funktion mit Testbenutzer abnehmen, vorherige und neue Worker-Version sowie Run-/CI-Links in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) dokumentieren.
6. Den neuen Live-Stand per separatem PR in `current-live.json` aktualisieren (Version-ID, Workflow-Annotation-SHA, `uiCommitSha` = freigegebener **Main-Merge-Commit**, Erfolgs-Run). Ohne diese verifizierte Aktualisierung kann das nächste Update **nicht** freigegeben werden.

**Kein blindes „Re-run“:** Bei FAIL kann bereits eine neue, noch nicht aktive Version hochgeladen worden sein oder die Live-Version gewechselt haben. Vor jeder neuen Freigabe zuerst den tatsächlichen Cloudflare-Verkehrsstand und beide Version-IDs prüfen. Den alten Worker nur gezielt nach geprüftem Vorzustand manuell zurückschalten; ein Worker-Rollback setzt keine Datenbankänderungen zurück.

## Betriebs-/Sicherheitsgrenzen

- Deployment ausschließlich über die bestehende GitHub-Environment `m4-dr`, mit dem eingeschränkten Cloudflare-Schreib-Token.
- Die freigegebene `current-live.json` kodiert den vorhandenen Produktionscode (Release-Basis + kontrollierter UI-Overlay-Commit), nicht einfach `main`.
- Neue Release-Datei und UI-Test sind im PR-CI zu prüfen. Der Workflow bricht bei geänderten Berechtigungen, Routes, Domains, Hyperdrive-IDs, Auth-Fingerprint oder falscher 100-%-Live-Version ab.
- Die tatsächliche Verkehrsumschaltung ist ausschließlich im Modus `deploy` möglich. Keine automatische DB-Operation.
- Die URL `/datenschutz` wird automatisch geprüft, **nicht** jedoch die vollständige angemeldete Fachfunktion. Dafür gibt es den kurzen Benutzer-Abnahmetest.
- Klasse B/C bekommt später gesonderte Integrations-/Migrations-/Backup-Gates und darf nicht als Klasse A etikettiert werden.
