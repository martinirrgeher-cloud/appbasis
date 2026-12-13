# B18 – streng geprüfte Source-only-Kette vor dem nächsten Worker-Release

**Stand:** 13.12.2026. **Letzter tatsächlich signierter Live-Worker**: B14.2, Quell-SHA `e323f86a276e83315c9121f21a00b2e4b5635b47`. B16 und B17 sind seitdem nach `main` übernommen worden, haben aber keinen Worker veröffentlicht. Es darf **kein künstlicher Production-Deployment-Receipt** erstellt werden.

## Sicherheitsgrenze

Bislang verlangt der Release-V2-Admission grundsätzlich genau EINEN Squash nach der letzten signierten Live-Baseline. Nach bereits abgeschlossenem B16 und B17 ist der nächste echte App-Release deshalb blockiert. Dieses Paket bereitet **nur einen eng beschränkten einmaligen Nachweis** vor, keine generelle Ausnahme.

Die Quelle bleibt die letzte echte, signierte B14.2-Produktion samt Cloudflare-Version, Hyperdrive-/Auth-/Backup-Gates und GitHub-Deployment-Receipt. Die zugehörigen historischen Source-only-Squashes müssen in exakt dieser Reihenfolge und mit exakt diesen Datei-/Statuslisten geprüft werden:

| Schritt | PR | Main SHA | Art |
|---|---:|---|---|
| 1 | #915 | `127498afa07ae2a8e71f84a005fd126affaa8303` | B16, zwei deaktivierte K04-Workflows und alte CI-Jobs entfernt; CRITICAL |
| 2 | #918 | `62b832767a785e2cab76d054456c1affc8c34e0f` | B17, read-only Aufrufgraph und Source-only-Diagnose |
| 3 | B18 Security-PR | erst nach ausdrücklich freigegebenem Merge | Exakter Release-Admission-/Runner-Brückenvertrag; CRITICAL |
| 4 | künftiger App-PR | erst nach B18 | **Genau ein** separat geprüfter unkritischer ULC-Worker-Quell-Squash; danach separate echte Production-GO |

Für jedes historische Segment: `git diff --name-status` ab unmittelbarem Vorgänger, nur zugelassene `(Status, Pfad)`-Paare, eine GitHub-PR mit exakt zugeordnetem Squash/HEAD, unabhängiger Codex-Review ohne offene Befunde, volle PR-CI inklusive PostgreSQL-E2E und Risk/Source-Policy sowie Main-CI PASS. Kein übersprungener oder fehlgeschlagener Test darf als erfolgreich gelten. Alle neuen/unerwarteten Zwischencommits, direkte Pushes und ein weiteres geschütztes Releasefile = STOP.

Der nachfolgende App-PR muss die **geltenden sicheren App-Pfade** einhalten. Generell geschützte Runtime-Router, Auth/Rollen, Datenbank-Schema, Secrets, Restore, Backup, Retention und zusätzliche Workflows erhalten keine Ausnahme. Auch das Gesamtvorhaben bleibt als `CRITICAL` eingeordnet, der bestehende Production-Workflow läuft weiterhin nur per erstmaligem, explizit freigegebenen `workflow_dispatch` unter `m4-dr`.

**Dieselbe Codebasis erfüllt keine automatisierte Löschfreigabe.** Die B17-Liste enthielt 12 statisch nicht referenzierte Testdateien. Ein pauschaler Löschnachweis ist dadurch nicht erbracht. Die Sicherheitslog-, Retention-, M6-Produktivzugang- und T11-Lifecycle-Tests bleiben bis zur gesonderten Ersatzabdeckungsprüfung. Der `ulc-linz-youth-v14-preview.yml`-Workflow ist weiterhin manuell startbar. Kein Preview-SQL und kein produktiver Worker wird hier gestartet.

## Notwendige Freigaben

1. B18 Quelle vollständig CI-/Policy-/Codex-prüfen; **Änderung der produktiven V2 Admission-Schutzregeln separat zum Source-Merge freigeben.**
2. Main-CI nach Source-Merge PASS. Kein Cloudflare/Neon-Write dadurch.
3. Erst für einen späteren echten App-Worker-Release gesondertes Production-GO (keine stillschweigende Freigabe aus diesem PR).

**Kein allgemeiner unbegrenzter Source-only-Wartungs-Bypass.** Eine dauerhafte, allgemeinere Wartungsfreigabe ist später als eigenständige Sicherheitsfunktion zu spezifizieren, wenn der einmalige Übergang geprüft und signiert ist.
