# B16 – kontrollierter Rückbau alter Release-Workflows und CI-Altjobs (Welle 1+2)

**Datum:** 12.12.2026 · **Basis:** `e323f86a276e83315c9121f21a00b2e4b5635b47` (B14.2 signiert LIVE in #49033551224, Production Worker `e30ae303-8662-45bc-9c2d-ed3415186e24`, Receipt #8503017707).
**Status:** Source-PR zur Prüfung – weder nach `main` gemergt noch deployed.
Alle Source-Löschungen gelten erst nach getrennt freigegebenem Squash-Merge.

## Ergebnis der Quellprüfung

Die beiden folgenden Workflows besaßen je ausschließlich einen manuellen
`workflow_dispatch`-Trigger und einen Job mit festem `if: ${{ false }}`.
Damit waren sie auf `main` bereits dauerhaft außer Betrieb:

| Entfernte Quelle | Grund |
| --- | --- |
| `.github/workflows/ulc-linz-k04-canonical-production-release.yml` | Fehlgeschlagener alter K04-PROD-Erstversuch; explizit dauerhaft gesperrt. |
| `.github/workflows/ulc-linz-k04-canonical-production-recovery.yml` | Einmalig verbrauchter K04-Recovery-Weg; explizit dauerhaft gesperrt. |

Sie werden auf einem **separaten Source-PR** gelöscht, um alte manuelle
Release-Optionen nicht mehr im GitHub-Actions-Menü anzubieten. Der neue
Regressionstest `tooling/ulc-linz-k04-production-source-policy.test.mjs`
verlangt jetzt ihre **Abwesenheit** und prüft gleichzeitig den aktiven,
manuell geschützten B15.1/V2-Produktivweg, seine Main-/First-Attempt-
und `m4-dr`-Schranken, die aktive Source-/Risk-Policy und den täglich
geplanten verschlüsselten Backup-Workflow.

Der historische K04-Ausführungs- und Contract-Code wird **in Welle 1 nicht
entfernt**: Er wird von älteren Beweis-/Negativtests genutzt und ist Teil
signierter historischer Test- und Release-Referenzen. Andere Testfälle,
die den damaligen Workflow als stringförmiges historisches Ereignis
referenzieren, werden nicht nachträglich umgeschrieben.

## Einmalige Release-V2-Aufnahme – keine zusätzliche Pipeline

`tooling/ulc-linz-release-v2-admission.mjs` erhält eine **einzige** streng
geprüfte Ausnahmeregel für den bereits vorhandenen **PR #915**: nur exakt
**neun Pfade**: zwei `D`-K04-Workflows, eine `M`-CI-Workflow-Datei,
zwei `A`-Dokumentationen und vier `M`-Test-/Admission-Dateien. Der signierte V2-Produktivstand muss exakt `e323f86a276e83315c9121f21a00b2e4b5635b47` sein;
genau ein geprüfter Squash-Commit seit diesem Stand,
vollständige MAIN- und PR-CI, unabhängiger No-Findings-Review, und speziell
auch eine erfolgreiche Production-only-Source-Policy bleiben Pflicht.
Beliebige Workflow-/Tooling-Änderungen, weitere Löschungen, SQL-/Runtime-/
Backup-/Restore-Dateien und mehrere unbestätigte Merges bleiben gesperrt.

Die Risikoklasse dieser Quellenbereinigung bleibt **CRITICAL** und wird
**nicht** zu einer gewöhnlichen App-Änderung herabgestuft. Auch wenn der
Worker-Funktionscode unverändert bleibt, gilt weiterhin der
**bestehende manuelle Production-only-Release** mit gesonderter Benutzer-
freigabe und allen produktiven Nachweisen. Es entsteht keine neue
Release-Pipeline und keine eigenständige automatisch akzeptierte
Wartungs-Baseline.

**Reihenfolge:** zuerst B14.2 separat nach Freigabe auf `main` und in
Produktion signieren, danach PR #915 gegen den neuen `main`-Stand
nochmals vollständig prüfen, nur mit eigenem Source-Merge-GO übernehmen
und anschließend genau einen gesondert freigegebenen geschützten
Produktivlauf verwenden. Ohne diese Reihenfolge darf PR #915 nicht
nach `main` übernommen werden.

## Keine Änderungen an Datenschutz, produktivem Betrieb oder Sicherungen

- Nicht gelöscht: täglicher **K2 EU-R2 verschlüsselter Backup-Workflow**,
  das aktuelle Restore-Verfahren und Aufbewahrungs-/Löschregeln.
- Nicht gelöscht: GitHub Actions-Läufe und -Logs, Git-/Deployment-Historie,
  signierte Receipts, historische Commit-SHAs, gesetzliche/Audit-Nachweise.
- Keine Cloudflare-, Neon-, Datenbank-, Rechte-, Secrets- oder
  produktiven Worker-Änderungen.
- Nicht verändert: `ulc-linz-production-only-release.yml`,
  `ulc-linz-production-only-source-policy.yml`,
  `appbasis-release-v2-policy.yml`.

**Weitere Rückbauwellen** erst nach separatem Aufruf-/Release-Nachweis:
historische Txx-Release-Workflows und reine Wiederholungs-Tests;
danach isolierte Legacy-Preview/Quiesced-Entrypoints; erst zuletzt
das 665-Zeilen-Legacy-Katalog-Repository und alte generische Defaults.
Wiederherstellungsdaten werden nur nach explizitem Nachweis, dass sie
von aktuellen Restore-Anweisungen nicht gebraucht werden, und unter
Beachtung der bestehenden Retention gelöscht.

## Welle 2 im selben PR: nicht mehr erreichbare branchgebundene CI-Jobs

Die bisherige CI enthielt acht T11/T13–T19-Build-Jobs ausschließlich für
historische exakte PR-Branch-Namen sowie drei T11-Kandidatenschritte mit
denselben alten Branch-Filtern. Die aktuellen offenen PRs verwenden diese
Branch-Namen nicht. Die zusätzliche CI-Quelle wurde im selben Paket
854 → 464 Zeilen verkleinert; die beiden weiterhin aktiven Checkout-Jobs,
alle allgemeinen Quality-/PostgreSQL-Testjobs und der vollständige
PR-HEAD-Checkout-Vertrag bleiben bestehen.

Der ausführliche Quell-/Negativnachweis steht in
`docs/ulc-linz/B16-CI-HISTORICAL-BRANCH-JOBS.md`.
