# T28 – reproduzierbarer gemeinsamer App-Quellstand für den nächsten Test-/Produktivrelease

**Stand 06.12.2026 · technischer Quell-Baustein, kein Deployment und keine Produktivfreigabe.**

## Direkt nachgewiesene Ausgangsbasis

Die produktive Cloudflare-Version wurde im [geschützten GET-only-Lauf T26 #47643030739](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47643030739) als signierte T23-Version mit **100 % Traffic** und unveränderten Auth-/Origin-/Hyperdrive-Bindungen bestätigt. Die historische Stage-T22-Quelle ist im bisherigen [T24-Byteparitätsvertrag](../tooling/ulc-linz-stage-production-parity.test.mjs) bis auf **vier genau bezeichnete Stage-only-Zugriffsschutzanpassungen** identisch mit der produktiven T23-Quelle. T25-U14 ist im Test fachlich PASS. Der alte T23-Deploy-Workflow ist absichtlich gesperrt, weil er T19 statt T23 als aktive Basis erwartet.

Der seit [PR #805](https://github.com/martinirrgeher-cloud/appbasis/pull/805) verfügbare T27-Vertrag schützt **Versionen und Traffic** für einen neuen Produktivrelease, wählt aber keinen Quellpatch aus und baut keinen neuen Worker. **Diese Lücke beginnt T28 zu schließen.**

## Was T28 tatsächlich bereitstellt

`tooling/ulc-linz-t28-dual-source-candidate.mjs` baut einen künftigen **einzigen fachlichen UI-Änderungsumfang in Test und Produktion getrennt, aber nachweisbar gleich**:

1. Verlangt ausdrücklich eine in der Fach-PR geprüfte Release-Rezeptur mit **T23-Basis-Release-SHA `0c2325b534c5ebbd5e7581c6bb027baa1c73819d`**, einer neuen SHA (ungleich T23/T19), präziser Feature-Kennung und **mindestens einem**, höchstens vier zulässigen ULC-Worker-UI-Dateipatches. Ein reiner No-op/„beliebiger Main“-Upload ist damit unmöglich.
2. Jeder Patch braucht einen **vorab erwarteten Git-Blob** und einen **nachher erwarteten Git-Blob**, genaue einmalig vorhandene `[alte Zeichenfolge, neue Zeichenfolge]`-Anker sowie eine kurze zulässige Pfadangabe. **Nicht erlaubt:** Backend/Auth/DB, beliebige Core-/Moduldateien, Pfadüberläufe und alle vier Stage-only-Readiness-Dateien. Die tatsächliche Zukunftsänderung muss deshalb fachlich reviewt werden – die Bibliothek erteilt keine pauschale Codefreigabe.
3. Rekonstruiert unabhängig voneinander die **vollständige signierte T23-Produktivquelle** sowie die **historische T22-Stagingquelle**, prüft die komplette Dateiliste und sämtliche Datei-Bytes vor dem Patch. Die **einzigen** Unterschiede müssen die vier ursprünglichen Stage-only-Guards mit ihren unveränderten Vorher-Blobs und Textankern sein.
4. Überträgt denselben exakt SHA-geprüften UI-Patch auf beide getrennte Quellen, prüft die tatsächlichen Nachher-Blobs sowie anschließend erneut die **komplette Byteparität** aller Nicht-Stage-Guard-Dateien. Ein unerwartetes neues Paket/Datei, abweichende Stage-Sicherheitslogik oder geänderter Basisstand führt zu **STOP**.
5. Arbeitet ausschließlich in neu erstellten temporären Git-Worktree-Verzeichnissen. Normalfall: **Git-Worktrees inklusive ihrer Git-Registrierungen (mit **kanonischen realpath-Pfaden**, auch bei symbolisch verlinktem `TMPDIR`)** nach Erfolg und Fehler mit `git worktree remove --force` für ausschließlich diese zwei temporären Pfade entfernen; kein globales `git worktree prune` auf fremden Worktrees. Für einen künftigen **separat freigegebenen** Deploy-Workflow liefert `keepBuild=true` die zwei geprüften temporären Pfade; er muss danach ausdrücklich `cleanupUlcT28DualBuild(...)` ausführen. Die Patch-Ersetzungen verwenden einen **Literal-Callback**, damit auch `$$` und `$&` unverfälscht als Quelltext übernommen werden. Der Output-Metadatensatz enthält `deployApproved=false`, getrennte Workerziele, `databaseMigrations=0` und Hinweise auf separate Provider- und Betreiber-Freigaben.

Die ausführbaren [T28-Negativtests](../tooling/ulc-linz-t28-dual-source-candidate.test.mjs) rekonstruieren wirklich beide historischen Worker-Quellstände in isolierten Testverzeichnissen, wenden **nur im Testbuild** eine synthetische, nach Hash überprüfte CSS-/UI-Klassenänderung an und kontrollieren, dass die vier Stage-Guards separat erhalten bleiben. Sie verweigern Pfadüberläufe, fehlende/doppelte Patchanker, nicht freigegebene UI- oder Auth-Dateien, falsche Vorher-/Nachher-Blobs und eine ungültige Release-Rezeptur. **Der synthetische T28-Testpatch wird nicht ins Repository oder in eine laufende App übernommen.**

## Was weiterhin fehlt, bevor eine neue Funktion tatsächlich ausgeliefert wird

**T28 ist ein geprüfter Source-Assembler, keine fertige Release-Pipeline.** Für die erste nach T23 gewünschte Funktionsänderung gelten weiterhin:

1. Genaue fachliche Funktion mit bestehendem Runtime-Pfad, UI-/Sicherheits-/Autosave-Vertrag; tatsächlichen Code-Patch erstellen und seine geprüften Git-Blobs und erwartete Release-SHA in einer versionierten Rezeptur fixieren. Für reine UI-Funktionen T28 direkt nutzen. **Backend- oder Berechtigungsänderungen brauchen einen eigenen eng abgegrenzten und gesondert sicherheitsgeprüften Quellvertrag** – T28 absichtlich nicht öffnen.
2. Neue **geschützte Stage-Releasekette** (aktuell aktive Stage-T22-Version und ihre Hyperdrive-/Origin-Bindungen vorher lesend verifizieren; revidierten Quellbuild/Workers.dev-Candidate prüfen; ausdrücklicher Stage-Deploy-GO). Danach gezielte mobile **Fachabnahme des neuen Patches**, keine Wiederholung von T25-U14.
3. Neue **geschützte Prod-Releasekette** mit T26-live-GET als Ausgangspunkt und T27-Phasenvertrag, erneutem Main-SHA-/Providerstand kurz vor Trafficwechsel, exakt gleich geprüfter Stage-/Prod-Patch, **gleichbleibenden App-/Securitylog-Hyperdrive-Bindungen**, separatem **Produktiv-GO**, Resume-/Rollback-GO und unabhängiger Nachkontrolle. **Kein generisches `main`-Deploy** und keine Wiederverwendung des historischen T23-Deploys.
4. Erfolg und tatsächliche Betreiberentscheidung mit SHA/PR/CI/Review/Stage-/Prod-Browser-PASS in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) dokumentieren.

## Freigabe und Grenzen

**Status dieses T28-Pakets: OFFLINE SOURCE BUILDER / NO RUNTIME CHANGES.** Ein CI-PASS belegt den Byte- und Patchvertrag für die synthetische Teständerung; es belegt **nicht** das Live-Deployment eines neuen Features oder die Abnahme einer noch nicht ausgewählten Funktion. PR/CI/Merge ändern weder Cloudflare-Versionen und -Traffic noch Neon-/Benutzer-/Secret-/Rollen-/Rechte-/Backupdaten. Erst ein **konkretes neues Feature und jeweils neue ausdrückliche Stage-/Prod-GOs** können zu späteren Veröffentlichungen führen.
