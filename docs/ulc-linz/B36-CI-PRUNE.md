# B36 – Standard-CI: historische Worker-Replays entfernen

Status: SOURCE-ONLY PR. Kein Merge, kein Stage-/Production-Deploy, keine SQL-/Datenbank- oder Provider-Änderung.

## Messbasis

Abgeschlossener GitHub Actions-Lauf [#7132](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49138288940), 13.12.2026:
- Gesamtlauf ca. 4:53 Minuten.
- Quality gate ca. 4:42 Minuten; Identity PostgreSQL E2E ca. 3:04 Minuten (parallel).
- B32.3 Block (historischer signed-source Replay): ca. 66 Sekunden.
- T48 signed Worker Neuaufbau darin: ca. 20 Sekunden.
- P05 signed Stage Neuaufbau darin: ca. 22 Sekunden.
- K03c historische T54 Stage/Production-Rekonstruktion: weiterer teurer Replay innerhalb B32.3.
- B19 T42–T54: ca. 20 Sekunden (in B36 **noch bewusst nicht entfernt**).

## Änderung

1. Löschung von `tooling/ulc-linz-p05-stage-candidate.test.mjs`: nur obsolete P05 Stage-Worker-Nachstellung samt Test-Install/Typecheck, nicht der aktuelle ULC PostgreSQL-, UI- oder Typecheck-Satz.
2. `ulc-linz-k03c-canonical-parity.test.mjs`: historische T54-Worktrees/Rekonstruktion entfernt. Aktuelle kanonische Sicherheitskontrakte und absichtliche Negativvarianten bleiben als schneller Test erhalten. Name ist aus Gründen der CI-Kontinuität beibehalten, historischer Source-Parity-Claim ist ausdrücklich entfallen.
3. `ulc-linz-t48-filtered-export.test.mjs`: historische T45–T48-Rekonstruktion samt wiederholtem install/typecheck/vitest entfernt. Die direkten Eingabevalidierungs-, TypeScript-Validator- und Fail-Closed-Tests bleiben erhalten.
4. `.github/workflows/ci.yml`: obsolete P05-Dateireferenz entfernt; B36-Block benannt. **Keine** Änderung an Job-IDs, Job-Abhängigkeiten, PostgreSQL-Tests, Berechtigungen oder Release-Workflows.

Netto entfallen vier `node:test`-Tests und ca. 15,5 KB Test-/Workflow-Quelltext (ohne diesen Nachweis).

## Grenzen und Sicherheitsgates

- `pnpm run verify:repo`, `typecheck`, `test`, `build`, die realen PostgreSQL-E2E- und Browser-Smokes bleiben unverändert.
- Aktuelle Release-Sicherheitsprüfungen in B19/B21, Stage-/Production-Checks, K2-Backup- und Restore-Tests bleiben bestehen.
- Separat prüfen: Der kanonische `main`-Worker nutzt beim Übungskatalog-Export derzeit GET ohne Filter-IDs, während die historische T48-Rekonstruktion eine gefilterte POST-Variante testet. Ein grüner B36-PR ist **keine** Aussage über Feature-Parität zum zuletzt signierten Production-Worker. Kein Production-Deploy ohne gesonderte Paritätsprüfung.
- Erfolgsmessung: PR-CI PASS beider bestehender Jobs und Vergleich der Quality-gate-Laufzeit mit dem Referenzlauf. Erwartete Einsparung ist zunächst nur eine Hypothese und wird erst nach PR-CI beziffert.

Nächster, nicht Teil von B36: B19-Rekonstruktionen und die sehr große `verify:repo`-Kette mit Funktions-/Abhängigkeitsbeweis gesondert bereinigen; Sicherheitskontrollen nicht blind überspringen.
