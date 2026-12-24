# AP20 – Review-Policy-Kandidat (24.12.2026)

Status: SOURCE CANDIDATE, **nicht aktiv**. Basis Main 648e5ea9093e6b362b3e8ef0b30106ef2f9e5cbe. AP18 Fachabnahme PASS; AP19.2 bleibt separat. Keine Änderung an AGENTS, CI, aktivem Release-Runner, Admission, Workflow, DB oder Provider. Der bisherige Review-Vertrag bleibt bis zur gesonderten Policy-Abnahme in Kraft.

## Ziel und verbindliche Abgrenzung

| Review-Risiko | Unabhängiges Review | Unverändert |
| --- | --- | --- |
| FAST | nein | gezieltes Diff-Review durch Chat, exakte Git-/PR-/Tree-Nachweise, erforderliche CI, vollständige Release-Fences, Fachabnahme |
| STANDARD | nein | wie FAST plus tatsächlich erforderliche Funktions-/Regressions- und Kompatibilitätsprüfungen |
| CRITICAL, gemischt mit CRITICAL oder unklar | ja | unabhängiges Review am exakten finalen HEAD, alle bisherigen Schutz- und gesonderten Betreiber-Gates |

DOC bleibt im bestehenden, eng definierten inerten Dokumentationspfad. Review-Risiko und Deployment-Risiko sind getrennte Entscheidungen; die bestehende Release-Klassifizierung wird nicht herabgestuft. Auch additive SQL-/Migrationsänderungen, Autorisierung, geschützte Runtime, Datenzugriff/-schreiben mit Sicherheitswirkung, Rollen/Rechte, Datenschutz, Backup/Restore, CI-/Release-Policy und Provider-Konfiguration bleiben CRITICAL für Reviews. Neue/unklare ausführbare Komponenten außerhalb des belegten nichtkritischen Pfads bleiben CRITICAL. Die Policy selbst darf sich niemals von ihrem unabhängigen Review befreien.

## Tatsächlicher Konflikt auf Main

- `AGENTS.md` §5: AP17/QА-05-Ausnahmen beschränkt auf layoutOnly bzw. endliche gepinnte Sortiervarianten.
- `tooling/appbasis-release-v2-risk.mjs`: nur Pfad-/SQL-Klassifizierung, kein hinreichender Sicherheitsbeleg für beliebige FAST/STANDARD-Quelländerungen.
- `tooling/ulc-linz-release-v2-admission.mjs`: requiresIndependentReview, reviewOk, direkte Squash-Admission, historisch gepinnte Pfade, keine generelle Review-Befreiung.
- `tooling/ulc-linz-production-only-release.mjs`: Presentation-Evidence nur direkte M-only UI-Squash; lädt echte PR-/CI-/Review-/Git-Evidenz.
- `tooling/ulc-linz-production-only-maintenance.mjs`: kumulierte post-V27-Wartung verlangt exakte Reviews je Segment; reine Wartung ist kein auslieferbarer Worker-Release.

## Vorbereiteter ausführbarer Kandidat

`tooling/ap20-review-policy-candidate.mjs` ist **absichtlich noch nicht im aktiven Runner importiert**. Er kombiniert die bisherige Release-Risikoklasse mit konservativen Quellgrenzen, exakten Base-/Head-SHA, regulären vollständigen Vorher-/Nachher-Blobidentitäten und einem an diesen Bestand gebundenen gezielten Diff-Assessment. Er entscheidet nur über einen Review-Kandidaten, nie über Release-/Merge-/Provider-Autorisierung. Bei fehlender oder negativer Angabe, ungewöhnlichen Modi, unbekannten Pfaden oder Drift fällt er sicher auf CRITICAL zurück. Die frei übergebene Assessment-Struktur allein ist **kein authentischer Vertrauensbeleg**; nicht unmittelbar mit PR-Body, Label oder Operator-Selbsteinstufung verdrahten. Die nächsten Schritte müssen den Herkunftsnachweis und die tatsächliche fachliche Scope-Prüfung definieren. Keine reine Schlüsselwortsuche als Ersatz einer Diff-Prüfung.

Aktuell bewusst enger Kandidatenumfang: normale UI-/Controller-/Domain-/Format-/View-Model-Änderungen in bekannten ULC-/Modulpfaden, passende reguläre Tests; keine Änderung zentraler UI-Bootstrap-/Auth-Runtime und keine sensitive Persistenz. AP21 Hilfe kann in getrennten UI-Modulen vorbereitet werden; eine Änderung des zentralen Worker-UI-Einstiegspunkts bleibt vorerst kritisch. AP19.2 SQL bleibt unabhängig zu prüfen, AP24 Rechte ebenfalls. Unveränderte bestehende AP17-/QA-05-Ausnahmen werden nicht gestrichen.

## Folgeschritte vor Aktivierung (ein finaler kritischer PR)

1. Verbindliche Evidenz für den exakten Chat-Diff-Review festlegen: maschinenlesbarer Scope/Gründe, vollständige Base/Head/Blob-Inventare, überprüfbare Herkunft; kein vom PR selbst behauptetes Trusted-Flag. Geänderte Rechte-/Datenzugriffs-/Schreib-/Security-/Policy-/Testsicherheitsgrenzen als CRITICAL einordnen, unklar = CRITICAL.
2. Bestehenden Source-Policy-Runner, PR-/Main-CI und Merge-Check auf exakte Review-Risikoklasse abgleichen. Nur für nachweislich FAST/STANDARD entfallen unabhängige Reviews. Einwände, angefangene/fehlgeschlagene Codex-Reviews, offene Review-Threads und fehlende/unvollständige Evidenz bleiben blockierend. Alle übrigen Gates unverändert.
3. Direkte und kumulierte Release-Admission verbinden: vollständige Tree- und PR-/Main-CI-Provenienz je Segment, kritische Segmente einschließlich Policy selbst behalten echten unabhängigen Review; historisch gepinnte Ketten unverändert. Kein gesonderter Deployment-Pfad, kein Wegfall von SHA-GO, Backup, Restore, Auth, DB, Origin, Smoke oder Traffic-Schutz.
4. AGENTS, Delivery-Dokumentation und Release-Runbook gemeinsam aktualisieren, keinen widersprüchlichen Text vor Aktivierung mergen. AP20-Tests in vorhandene CI- und Source-Policy-Pfade aufnehmen (keinen neuen Workflow).
5. Negative Integrationsfälle: falsche Einstufung/kritisches Mischpaket; forged/stale Assessment; unbekannte/neue sensitive Komponenten; fehlende CI/Tree/PR-Gates; offene Findings; Policy-Änderung ohne unabhängigen Review; kumulierte Ketten mit nicht geprüften kritischen Segmenten, fehlende Betreiberfreigabe. Bestehende Tests weiter ausführen. Positiv FAST Hilfe/Layout und STANDARD reine Fachlogik ohne unabhängigen Review bei vollständigen sonstigen Belegen.
6. Ein unabhängiger lesender Review des finalen vollständigen CRITICAL-Policy-Heads erst nach gesondertem Codex-GO, nicht je Zwischenstand. Merge/Policy-Aktivierung und Deployment anschließend getrennt freigeben. Kein Review-PASS für Kandidat behaupten.

Lokaler Kandidatentest: sechs Node-Testfälle PASS, einschließlich negativer Drift-/Schutzgrenzfälle. Kein vollständiger Workspace-CI-, Runner-Integrations- oder Live-Nachweis. Dieser Zwischenstand ändert keine geltende Regel.
