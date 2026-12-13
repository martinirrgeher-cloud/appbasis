# ANW-03 – einmalige Quellfreigabe zur geschützten Produktionsveröffentlichung

**Stand: 13.12.2026 · SOURCE ONLY / NO DEPLOY.**

## Warum die vorhandene V2-Produktionsfreigabe derzeit stoppen würde

Der letzte **durch GitHub Actions signierte** Production-only-Release ist laut ANW/B21-Projektnachweis auf `d4fd6e478e92878cd8133148a112390249373c68` zurückzuführen. Das reale aktuelle signierte Live-Receipt bleibt **vor jeder Freigabe online read-only zu verifizieren**; ein historischer SHA ist keine Ersatzbestätigung für Cloudflare, Auth, Neon oder das Backup.

Von dieser möglichen signierten Basis aus sind exakt zwei PR-Squashes nach `main` gelangt:

| Reihenfolge | PR | Main-Merge-SHA | Inhalt |
| --- | --- | --- | --- |
| 1 | [#924](https://github.com/martinirrgeher-cloud/appbasis/pull/924) | `869cc3e59e5912d70b1ed28e8427d752024479cd` | B21–B25: 40 Änderungen, darunter **33 Löschungen** historischer Workflows/Tests, keine produktiven Provider-Aufrufe |
| 2 | [#926](https://github.com/martinirrgeher-cloud/appbasis/pull/926) | `d5a460cfea56c89808c8b619255b33f3f1553a3e` | ANW-03: 5 Browser-/Testdateien, 2→1 autorisierter Kalender-GET beim Kids-Einstieg und Vermeidung identischer No-op-Autosaves |

Die V2-Zulassung akzeptiert normale Worker-Updates mit **nur einem** unabhängig geprüften Merge seit dem signierten Release. Das kumulierte Diff enthält aus #924 workflow- und toolbezogene Löschungen und bleibt daher **CRITICAL**. Ein bloßer grüner ANW-03-PR oder ein erfolgreicher Main-Push ersetzt den Review der historischen Löschungen nicht.

## Sicheres, enges einmaliges Vorgehen

Die **bestehenden** Quellen `ulc-linz-v2-source-chain.mjs`, `ulc-linz-release-v2-admission.mjs` und `ulc-linz-production-only-release.mjs` erhalten eine zusätzliche **einmalige Freigabekette**, keine neue Release-Workflowdatei und keine Abschaltung alter Schutzprüfungen.

- Zulässige Reihenfolge: **exakt** signierter Ursprung `d4fd6...` → #924 `869cc...` → #926 `d5a460...` → **ein** eigenständig per CI und Codex geprüfter, rein quellbezogener Policy-PR.
- Jedes der zwei historischen PRs wird erneut anhand der **exakt gepinnten** GitHub-PR-Nummer, ursprünglichen finalen HEAD-SHA, vorherigen Base-SHA, Merge-SHA, aller Dateipfade **und Änderungsarten**, unabhängigen Reviewergebnisse, Pflicht-CI inklusive PostgreSQL sowie erfolgreicher Push-CI auf dessen Merge-SHA verifiziert.
- Der Policy-PR darf **nur die sechs genau festgelegten Quelldateien** betreffen (diese Dokumentation, drei Release-Vertragsdateien, zwei dazugehörige Tests). Kein neuer Workflow, keine Änderung an Auth/Secrets, SQL/Schema, Daten, Cloudflare/Neon, Retention oder Traffic.
- Ein zusätzlich eingefügter Commit (z. B. ein parallel vorgezogener anderer Bereinigungs-PR), anderes Diff, veralteter Review, rote oder fehlende CI, ältere/falsche Produktionssignatur, unzureichendes aktuelles Backup, geänderte Worker-Bindings oder Main-Drift führt **STOP** statt automatischem Rerun.
- Die kumulierte Risiko-Klassifikation bleibt **CRITICAL**. Das bestehende geschützte GitHub-`m4-dr`-Environment, einmalige Operatorfreigabe, read-only Provider-/Neon-/K2-Prüfungen, exakte signierte Worker-Bindings, separater Upload ohne Traffic und 100%-Traffic-Gate bleiben vollständig aktiv.

## Nächster Betreiber-Gate

Erst **nach** grüner PR-/Main-CI, unabhängigem Review und erneuter Prüfung der unveränderten signierten Live-Basis den bereits existierenden GitHub Actions Workflow **ULC – Produktivupdate (Production only, geschützt)** auf `main` nutzen:

[ULC Production-only Release](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml)

Bestätigungscode: `ULC-PRODUCTION-ONLY-APPROVED`. **Dieser Text ist keine Freigabe**, sondern dokumentiert den schon bestehenden Operator-Vertrag. Keine manuelle Ausführung, kein Re-Run und kein Trafficwechsel ohne explizites Produktions-GO.

Nach einem erfolgreichen, separat freigegebenen Release: durch den Betreiber fachlich Anwesenheiten prüfen und die gleichen Browseraktionen erneut messen. Bisherige Produktivwerte: `api.get.kindertraining-calendar` 9 GET bei Ø 626 ms und `api.write.kids-session` 2 POST bei Ø 1877,6 ms; echte notwendige POSTs werden durch ANW-03 **nicht** automatisch schneller. Stand/Nachweise zentral in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).
