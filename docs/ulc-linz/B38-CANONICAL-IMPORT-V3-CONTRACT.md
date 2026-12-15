# B38 – Kanonischen Übungskatalog-Importvertrag v3 herstellen

**Status (B41-Nachtrag 13.12.2026):** B38 [PR #958](https://github.com/martinirrgeher-cloud/appbasis/pull/958) ist nach `main` gemergt und Bestandteil des später erfolgreich veröffentlichten [Production-only-Source-Standes `75860f4`](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49149427283). Die ursprüngliche Zeile „SOURCE ONLY / kein Merge“ war nur der PR-Erstellungsstatus. **Kein separater authentifizierter Browser-Fachtest allein aus dem Release-PASS ableitbar.** Keine B38-spezifischen Datenbank-/Secrets-/Provideränderungen.

## Befund am main (13.12.2026)

- `apps/ulc-linz/worker/exercise-catalog-exchange.ts`: `ULC_EXERCISE_CATALOG_EXCHANGE_VERSION = "appbasis.exercise-catalog.exchange/v3"`.
- `apps/ulc-linz/worker/exercise-catalog-import.ts`: Importpreview-Response enthält `contractVersion: ULC_EXERCISE_CATALOG_EXCHANGE_VERSION` (= v3).
- `apps/ulc-linz/worker/exercise-catalog-ui.ts`: Die Browser-Funktion `isExerciseCatalogImportPreview` akzeptierte ausschließlich v2. Eine erfolgreich erstellte Preview mit v3 wurde deshalb vom Client verworfen.
- Der historische T43-Signed-Stage-Test (in B37 als veraltete Rekonstruktion aus der CI entfernt) dokumentierte diesen Fehlerfall, war aber kein Test des aktiven kanonischen Browser-Scripts.

## Korrektur

- Genau eine Browser-Validatorbedingung auf den aktuellen v3-Vertrag umgestellt; kein weiterer Codepfad geändert.
- Ein Test in der bestehenden `exercise-catalog-ui.test.ts` führt den tatsächlich ausgelieferten Browser-Validator in einem isolierten Node-VM-Kontext aus und prüft gültige v3-Daten, Ablehnung von v2, malformed Rows, falsche `applyAvailable`-Angaben und Token-Format bei `import-apply`.
- Keine direkte Bearbeitung von HTTP-Endpoints, Zugriffsrechten, Export, Datenbank oder Produktionsberechtigungen.

## Freigabe

CI PASS und unabhängige fachliche Bestätigung sind erforderlich. Bis zu einem gesonderten Production-Release bleibt die veröffentlichte App unverändert. Diese Korrektur ist nicht automatisch ein Nachweis der Übungskatalog-Import/Export-Parität zwischen kanonischem Code und historisch signiertem Worker.

Verwandte Testbereinigungen: [B36 PR #955](https://github.com/martinirrgeher-cloud/appbasis/pull/955) und [B37 PR #957](https://github.com/martinirrgeher-cloud/appbasis/pull/957).
