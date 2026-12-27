# AP26.2 – Prüfinventar / Schutzziele (erste Erhebung)

Basis: CI-Definition `.github/workflows/ci.yml` auf
`30def488c967630af593b29ce349608278de7bc4`, [CI #7587](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/52074065116).
Das ist ein historischer Laufbefund, **kein aktueller Freigabenachweis**.
109 gemeldete Steps einschließlich Setup und Cleanup: 95 erfolgreich,
1 fehlgeschlagen, 13 übersprungen. Step-Anzahl ist nicht Test-Anzahl.
Keine Änderung an Workflow, Scope-Filter oder Pflichtgates.

## Stabile Schutzziele (Arbeitsinventar)

| ID | Schutzziel | Phase / Nachweisquelle | Risikoklasse |
| --- | --- | --- | --- |
| SCOPE | Exakter, zulässiger PR-Scope | PR scope; Quality + PG Scope-Klassifizierung | kritisch |
| BUILD | Typen, Toolchain, Build, Whitespace | Quality: Typecheck-Alternativen, Verify repository and toolchain, Build, Check Git whitespace errors | technisch |
| AUTH | Identität, Rollen, tatsächliche SQL-Berechtigungen | PG: identity, identity-v3 audit, permissions, P02-H ACL; ULC-Lifecycle PG; offline B37/Release-Guards | kritisch |
| TENANT | Mandanten-/Subjektgrenzen, Schreibfences und Löschung | PG: ULC lifecycle, P03-D, P24, P02-F; Quality: P03-D, P03-E, P02-J | kritisch |
| DB-MIG | Schema, Ownership, Migration und Kompatibilität | PG: AP10/10.6, lifecycle rehearsal, P02-F, G-04, FC6-D, E2B; Quality: P2-E, P2-F, P02-J, lifecycle/Preview/U12/youth/G-04 | kritisch |
| PRIV-SRC | Datenschutzvertrag, Export, rechtliche Scope-Grenze | Quality: M6, P02 pilot, P3-D, P02-J, T10/ M5-Inventar, encrypted offline media | kritisch |
| PROVIDER-LIVE | Gültige app-/accountgebundene Belege | separater aktueller T10-CLI; Zuordnung zur verbindlichen Admission noch offen | kritisch |
| RESTORE | Backup/Restore, ACL, Snapshot, Integrität, Quarantäne | PG: legacy dump option, K2 69-table, M5 snapshot/backup ACL/portable restore; Quality: B32.5, M5 preflight/authority, K2 plan/workflow/media, M4 | kritisch |
| RELEASE | Signierter Kandidat, Herkunft, Rollen, GO/STOP, Rollback | Quality: T23/B19/B21/B37/B36/T27, canonical origin, class-A; separater Risk/Admission-Pfad | kritisch |
| FUNCTION | Modul-/App-Fachfunktion einschließlich nicht-ULC | PG: tasks, generated tasks runtime, standard modules, exercise adoption, Unterrichtsverwaltung, m3-preview; Quality: workspace test oder scoped alternative, Browser, Preview bootstrap | fachlich |
| OPERATOR | Tatsächliche Betreiberfreigabe und unabhängiger Review, falls erforderlich | bestehende verbindliche Review-/Admission-Verträge; kein CI-Ersatz | kritisch |

Die Gruppen sind bewusst überlappend (ein Test kann mehrere Schutzziele
belegen), keine neuen oder ersetzenden Required Checks. Verantwortliche:
AppBasis-Betreiber für Freigaben; technische Pflegezuordnung noch festzulegen.
AP24/V28 separat aufnehmen; dieser Lauf enthält nicht den V28-Kandidaten.

## Konkrete Konsolidierungskandidaten

| Kandidat | Beurteilung |
| --- | --- |
| T10 / M5 Receipt-Metadaten | Zwei unabhängige Implementierungen derselben Validitätslogik; AP26.1 Nachtrag nutzt einen gemeinsamen Validator. M5 prüft Struktur, T10 aktuelle Gültigkeit. |
| Voller vs. eingeschränkter Workspace-Test/Typecheck | Gegenseitige Scope-Alternativen, keine doppelte Ausführung; behalten. |
| ULC PG-Suite / AP10 V24 Rehearsal | Gleiche Testdatei, aber gezielter Test und abweichender Schalter AP10_V24_READINESS_REHEARSAL=1; kein Äquivalenznachweis, behalten. |
| B21 / Source-Policy | Wiederholte Vertragstests in unterschiedlichen Workflows/Triggern; Abdeckung je Trigger nachweisen, bevor etwas entfernt wird. |
| Historische Preview-/Release-/Restore-Tests | Historische Namen allein sind kein Beleg für Redundanz; Schutzinvariante, tatsächlicher Testinhalt und Negativfälle vergleichen. |

## Ergebnisdarstellung / Auswertungsregeln

Ein künftiger strukturierter Nachweis enthält: checkId, protectionIds,
candidateSha, workflowRunId, jobId, stepName, scope, evaluatedAtUtc,
status (PASS/FAIL/BLOCKED/NOT_APPLICABLE/STALE), reasonCodes,
evidenceRef, ggf. expiresAtUtc. Pflicht und Anwendbarkeit leiten sich aus
dem überprüften Vertrag ab, nicht aus einem historischen erfolgreichen Lauf.

- `skipped` nach FAIL ist BLOCKED/nicht ausgeführt, nicht PASS.
- `skipped` durch nachweislich exklusive Scope-Alternative ist
  NOT_APPLICABLE; die zutreffende Alternative muss laufen.
- Nicht eindeutig zugeordnete, fehlende oder abgelaufene Pflichtnachweise
  sperren die betreffende Freigabe. Technische Regressionen sind separat.
- Keine automatische Releasefreigabe aus den hier inventarisierten CI-Steps.

Nächster Schritt: Soll-/Ist-Abgleich bis auf Testdatei und Schutzziel,
insbesondere Canonical Release Admission (aktuelle Provider-Evidenz),
DB-Rechte/Migration, Tenant-Fence und Backup/Restore. Äquivalente Aufrufe
erst danach konsolidieren; keine Sicherheitschecks auf bloße Existenz reduzieren.
