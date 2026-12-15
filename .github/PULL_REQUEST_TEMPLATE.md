## Ziel / nutzbarer Slice

- Fachliches Ziel und Abnahmekriterien:
- Betroffene Pfade / Verträge:
- Nicht-Ziele / unverändertes Verhalten:

## Vorprüfung

- [ ] Aktive Priorität, Main, letzter signierter Live-Receipt und parallele PRs geprüft
- [ ] Rechte/Persistenz/Datenschutz/Provider und Folgepfade geprüft oder nicht betroffen
- [ ] Relevante Tests und Retirement-/Release-Zulassung geprüft; bei UI die vereinbarte Designfreigabe dokumentiert

## Technische Evidence

- Gezielte Tests:
- Exakter PR-HEAD / CI-Nachweis:
- Unabhängiger Review: erforderlich / reine Dokumentation / ausstehend; exakter HEAD und Findings:
- Merge-/Push-Nebeneffekte und kumulierte Live→Main-Zulassung:
- Fachabnahme (nur verändertes Verhalten):

## Freigabe und Abschluss

Sichere delegierte technische Merges nach vollständigen Gates ohne weitere Einzelrückfrage. Kritische Policy-/Rechteänderungen, Production-/Stage-Deploy, Echtdaten-/DB-/Secrets-/Provider-/Lösch-/Restore-Mutationen und neue Kosten bleiben separat genehmigungspflichtig.

- Nächste tatsächliche Betreiberentscheidung / Blocker:
- Abschluss in #716: PR-/SHA, CI/Review, bei Release Run/Receipt und bestätigte Fachabnahme, Restrisiko.

ChatGPT setzt direkt um, soweit möglich; Codex nur bei Bedarf für die Umsetzung und einmal zur finalen unabhängigen Codeprüfung. Kein paralleler Agent für denselben Scope, kein Review pro Commit, kein blinder Workflow-Rerun.
