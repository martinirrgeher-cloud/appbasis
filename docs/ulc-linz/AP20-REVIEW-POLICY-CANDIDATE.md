# AP20 – Review-Policy und Freigabeprozess (24.12.2026)

Status dieses Branches: vollständiger Source-Kandidat für unabhängige Policy-Abnahme, **nicht aktiv auf Main**. Basis Main 648e5ea9093e6b362b3e8ef0b30106ef2f9e5cbe. Aktiv erst nach vollständiger CI, unabhängigem Review des exakten finalen HEAD und separatem Merge-GO. Kein Produktions- oder Stage-Deployment durch die Policy selbst.

## Verbindliche Regeln

| Review-Risiko | Unabhängiges Review | Unverändert |
| --- | --- | --- |
| FAST | nein | gezieltes Diff-Review durch Chat, exakte Git-/PR-/Tree-Nachweise, erforderliche CI, vollständige Release-Fences, Fachabnahme |
| STANDARD | nein | wie FAST plus tatsächlich erforderliche Funktions-/Regressions- und Kompatibilitätsprüfungen |
| CRITICAL, gemischt mit CRITICAL oder unklar | ja | unabhängiges Review am exakten finalen HEAD, alle bisherigen Schutz- und gesonderten Betreiber-Gates |

DOC bleibt im bestehenden, eng definierten inerten Dokumentationspfad. Review-Risiko und Deployment-Risiko sind getrennte Entscheidungen; die bestehende Release-Klassifizierung wird nicht herabgestuft. Auch additive SQL-/Migrationsänderungen, Autorisierung, geschützte Runtime, Datenzugriff/-schreiben mit Sicherheitswirkung, Rollen/Rechte, Datenschutz, Backup/Restore, CI-/Release-Policy und Provider-Konfiguration bleiben CRITICAL für Reviews. Neue/unklare ausführbare Komponenten außerhalb des belegten nichtkritischen Pfads bleiben CRITICAL. Die Policy selbst darf sich niemals von ihrem unabhängigen Review befreien.

## Operativer Ablauf nach Aktivierung

1. Chat ermittelt die vollständige tatsächliche Base/HEAD-Dateiliste und regulären Vorher-/Nachher-Blob-SHAs und Modi aus Git; bei neuer Datei sind Vorher-SHA und -Mode null. Keine Renames, Deletes, Symlinks, Submodule, unbekannten Quellen. Bestehende risk-Klassifizierung und Kandidatenpfade anwenden.
2. Chat prüft den vollständigen fachlichen Diff selbst (inklusive Aufrufpfade, Sicherheitsgrenzen, Tests und Risiken). Insbesondere keine Änderung von Auth, Datenzugriff/-schreiben, Schema, Sicherheitskontrollen, Release-Policy oder Testschutz, keine Unsicherheit. Zusätzlich tatsächliche hinzugefügte und entfernte Diff-Zeilen mittels isAp20PatchNoncritical prüfen. Der Token-Veto ist bewusst konservativ und **kein** Beweis semantischer Sicherheit. Bei Unsicherheit oder veto: CRITICAL, kein Review-Verzicht.
3. Erst nach dieser Prüfung erstellt Chat über den verbundenen authentifizierten Owner-Account den strukturierten, für den Betreiber sichtbaren PR-Kommentar vor Merge. `buildAp20AssessmentComment({prNumber,baseSha,headSha,changes,assessment})` aus `tooling/ulc-linz-production-only-ap20.mjs` erzeugt das exakte Format. Assessment enthält ausdrücklich `diffReviewed: true`, `authorizationChanged: false`, `dataAccessChanged: false`, `dataWriteChanged: false`, `schemaChanged: false`, `securityControlsChanged: false`, `releasePolicyChanged: false`, `testProtectionReduced: false`, `uncertainScope: false`. Fehlende Angaben oder abweichende Werte sind nicht zulässig. Keine automatisierte positive Bewertung ohne vollständige fachliche Prüfung. Bei neuem Head neuer Kommentar und erneute gezielte Prüfung; alten Marker nicht bearbeiten.
4. Bestehende PR-Gates erfolgreich und exakte PR-/Main-/Baum-/Nebenwirkungsprüfung vor technischem Squash. Bei nachgewiesener FAST-/STANDARD-Eignung kein Codex und kein unabhängiger Review. Bei einem bereits begonnenen, fehlerhaften oder offenen Review/Finding keine Umdeutung als fehlendes Review. Bei Drift oder unklarer Begutachtung CRITICAL.
5. Der geschützte Release-Runner liest tatsächliche API-Review-/Kommentar-Inventare, überprüft die letzte Owner-Bewertung (Author login, User, OWNER, eindeutige PR-Nummer, unveränderter Zeitstempel vor Merge), exakte Base/Head/Blob-SHAs/Modi, vollständigen PR-vs-Squash-Tree, tatsächliche geänderte Zeilen und die unveränderten PR-/Main-CI-Gates. Er erteilt keine pauschale Releasefreigabe. Ein früherer Prüfkommentar, PR-Body, Label oder mitgeliefertes Repo-Evidence-File ist keine ausreichende Evidenz.
6. In kumulierten Main-Ketten bleiben Identität, Ancestry, exakte Gates und Review je Segment verpflichtend. Ein CRITICAL-Segment wie AP20-Policy selbst benötigt den authentischen unabhängigen Review; ein nachfolgendes AP20-FAST-/STANDARD-Segment kann den gesonderten Scope-Beleg nutzen. Der vorhergehende Main-Baum muss dieselbe eingeführte Policy-Quelldatei bereits enthalten. Keine rückwirkende Befreiung, reine Wartung löst kein Deployment aus, kumulative CRITICAL-Risiken behalten den exakten SHA-GO und sämtliche Schutzgates.
7. Production/Stage-SHA-GO, Datenbank-, Provider-, Rechte-, Secrets-, Löschen-, Restore-/Promotion-Freigaben bleiben separat. Bestehender kanonischer Release-Workflow, keine neuen Workflows. Fachabnahme wie bisher.

## Scope und Implementierung

- `tooling/ulc-linz-production-only-ap20.mjs`: gesonderte konservative Review-Risikobewertung, gebundenes Git-Inventar, authentifizierte Scope-Belege, Patch-Veto. Keine eigene Deployment-Autorisierung.
- `tooling/ulc-linz-production-only-release.mjs`: tatsächliche API-/Git-Nachweise, exakte Policy-Vorgängeridentität, direkte und kumulierte Aufrufpfade, bestehende CI- und Tree-Proofs.
- `tooling/ulc-linz-release-v2-admission.mjs`: zusätzlicher Nachweisweg ausschließlich bei normalem Single-Squash oder bestehenden generischen bzw. post-V27 kumulierten App-Ketten. Historische AP17/QA-05-Ausnahmen, bestehende unabhängige Review-Auswertung, kritische und historische Release-Modi unverändert.
- `tooling/ulc-linz-production-only-maintenance.mjs`: AP20-Dateien nur als unabhängig geprüfte CRITICAL-Quellwartung zugelassen; kumulierter AP20-App-Scope braucht weiterhin vollständiges CI und exaktes SHA-GO.
- Neue Tests in der bestehenden vollständigen Admission-Testaggregation, damit bestehende CI-, Source-Policy- und geschützte Preflight-Tests dieselben Gates ausführen. Keine Änderung der Workflow-Pfadfilter; bestehender `tooling/ulc-linz-production-only-*.mjs`-Filter deckt AP20 ab.

Bewusst konservativer Kandidatenumfang: normale UI-/Controller-/Domain-/Format-/View-Model-Änderungen in bekannten ULC-/Modulpfaden, CSS und passende reguläre Tests. Kein zentraler UI-Bootstrap-/Auth-Runtime-Scope und keine sensitive Persistenz. Unbekannte Pfade bleiben CRITICAL. AP21 Hilfe kann in getrennten UI-Modulen vorbereitet werden; Änderung des zentralen Worker-UI-Einstiegspunkts bleibt vorerst kritisch. AP19.2 SQL bleibt unabhängig zu prüfen, AP24 Rechte ebenfalls. Kein genereller Review-Verzicht für sämtliche nominalen FAST-/STANDARD-Pfade des alten, nur pfadbasierten Release-Klassifikators.

## Prüfung und Freigabe

Neue Positiv-/Negativtests für direkte FAST-/STANDARD-Release-Zulassung, kritische Policy-Einführung und kumulierte noncritical App-Ketten, authentifizierte/zeitgebundene Belege, Drift, Tree/CI, Patch-Veto, Schutzpfade, echte temporäre Git-Squash-/Retained-Ref-Evidenz. Bisherige Tests und Release-Schutz unverändert. Vollständige PR-CI, unabhängiger lesender Review des finalen vollständigen CRITICAL-Policy-Heads erst nach gesondertem Codex-GO, kritischer Merge nur nach separater Betreiberfreigabe. Live-Erstanwendung danach separat verifizieren.
