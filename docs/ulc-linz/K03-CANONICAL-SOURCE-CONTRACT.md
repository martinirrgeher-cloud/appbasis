# ULC K03a – verifizierter Routen- und Quellenvertrag

Stand K03a-Baseline: 11.12.2026 · Commit `bb737fd5a5853ff50021f708acf4628185ae57ca` · Analyse ohne Deployment.

Die nachfolgenden historischen Beschreibungen von Stage-Overlays gelten für diesen **K03a-Baseline-Snapshot**. Den neueren K03b-Quellstand dokumentiert das Fortschrittsprotokoll am Ende.

## Warum dieser Schritt erforderlich ist

Die P04-Messung hatte **keine nachweisbare Beschleunigung** erbracht, weil der
geänderte ältere Kindertraining-Wochenabruf nicht der aktuelle Kids-Session-
Abruf ist. P05 hat mit bedarfsgerechtem Nachladen die Browser-Metrik
`startup.modules` von **5.894,6 ms auf 1.450,3 ms** verbessert
(**−75,4 %, jeweils n=1**). Das ist ein starker Einzelmesswert, keine
verlässliche Aussage über die durchschnittliche Ladezeit.

Nach P05 (Betreiber-Bericht):
- `api.get.kids`: 1 Aufruf; `api.get.kids-session`: 3 Aufrufe,
  1.524,8 ms je Aufruf, davon 1.212,3 ms Server-Handler.
- `api.get.kindertraining-calendar`: 7 Aufrufe, 934,8 ms je Aufruf.
- `api.get.kindertraining-registration`: 1 Aufruf, 403; dies ist
  **nicht automatisch ein Defekt**, sondern muss gegen Rechte geprüft werden.
- `api.get.kindertraining-week`: **0 beobachtete Aufrufe**.
  Dies beweist nur die Nichtnutzung **in genau diesem Durchlauf**.
- Nachladen verursacht weiterhin HTTP-/Runtime-Zeit; Browser-`nav.*`
  misst nur den DOM-Ansichtswechsel und nicht die vollständige Datenanzeige.

## Aktuelle Quell- und Routingzuordnung

| Sicht/Funktion | Quelle und Darstellung | Backend-Zuordnung | Bewertung |
| --- | --- | --- | --- |
| Anwesenheit U12 | `u12-ui.ts` → `ULC_U12_SCRIPT` | `/api/modules/u12[/session]` | Kanonisches gemeinsames Youth-Controller-Verhalten |
| Anwesenheit U14 | `youth-attendance-ui.ts` erzeugt `ULC_U14_SCRIPT` aus U12 | `/api/modules/u14[/session]` → `detailedYouthAreaResponse` | Aktiv, String-Transformation ersetzen |
| Anwesenheit Kindertraining (Kids) | `youth-attendance-ui.ts` erzeugt `ULC_KIDS_SCRIPT` aus U12 | `/api/modules/kids[/session]` → `detailedYouthAreaResponse`; Kalender `/api/modules/kindertraining/calendar` | Aktiv; erhalten |
| Ältere Kindertraining-Wochenmatrix | Eigenes `<section data-app-section="kindertraining">` in `ui.ts` | `/api/modules/kindertraining[/session]` | Noch im HTML eingebaut, **nicht** voreilig löschen |
| P04-Wochenbatch | `tooling/ulc-linz-p04-stage-candidate.mjs` graftet Handler/JS | `/api/modules/kindertraining/sessions` | Nur Stage-Overlay; Nutzung bisher nicht nachgewiesen |
| IRG-/Kinder-Selbstanmeldung | `ui.ts` `bootstrapSelfRegistration` | `/api/modules/kindertraining/registration[/proxy]` | Eigenständige Fachfunktion und Rechte: behalten |
| Planung/Doku | `training-plans-ui.ts`, `training-documentation-ui.ts` | `/api/modules/training-plans`, `/training-documentation` | Autosave/CAS-Schreibpfade: unverändert behalten |

Wichtig: Ein neuer `kids`-Handler darf die bestehende
`kindertraining`-Kalender-/Registrierungs-API nicht pauschal ersetzen.
`u12-ui.ts` wird sowohl für U12 als auch für die aus demselben
Controller erzeugten U14-/Kids-Sichten verwendet; strukturelle
Refaktorierung muss diese drei Views vollständig prüfen.

## Tatsächliche Build- und Release-Abhängigkeit

**Signierte Stage-Buildkette** (aktuell):
`T54/T52/T46 → P01 → P02 → P03 → P04 → P05`.
Die P04-/P05-Funktionen liegen **nicht direkt** im gewöhnlichen
`apps/ulc-linz/worker/index.ts` bzw. `u12-ui.ts` von `main`, sondern
werden erst beim isolierten Stage-Assembler rekonstruiert.

**Gewünschte Zielarchitektur:**
1. **Eine kanonische Implementierung** der aktiven Fachlogik unter
   `apps/ulc-linz/worker/`, gespeist durch überprüfte Source-Builds.
2. **Stage und Production** aus dem **selben versionierten Source-Stand**,
   aber mit getrennten, unveränderten Deployment-/DB-/Secrets-Bindungen,
   Rollen und expliziter Produktionsfreigabe.
3. Wo unterschiedliche Funktionen nötig sind (Kids vs. historische
   Wochenmatrix), mit eigenem, eindeutigen Namen und dokumentierten
   Berechtigungsregeln, **nicht mit impliziten Text-Replacements**.
4. Signierte historische Release-Belege und Rückfallmöglichkeit behalten.
   Quell-Overlays erst **nach** reproduzierbarer Paritäts- und Live-Prüfung
   entfernen; keine neue dauerhafte Layer-Kette aufbauen.

## K03 Meilensteine

- **K03a (dieser PR):** Quell-/API-Grenzen als maschinenprüfbaren,
  providerfreien Vertrag verankern. Keine funktionalen Änderungen,
  kein Release, keine neuen Workflows.
- **K03b:** Aus dem **signierten P05 Stage-Worker** eine überprüfbare
  gemeinsame Quellbasis ableiten. Alle relevanten Entry-Points,
  Konfigurationen, AST-/Browser-Verträge und Sicherheitsgates mit der
  tatsächlich veröffentlichten Stage vergleichen. Ohne gesicherte
  Parität kein Ersetzen des bestehenden Buildwegs.
- **K03c:** Kanonischen Build für Test verwenden und
  Stage-Praxisprüfungen (Login/Logout, Kids, U12/U14,
  Kalender-/IRG-Probe, CAS/Autosave, Übungen, Blöcke, Planung,
  Doku) nach separatem Stage-GO abschließen.
- **K03d:** Abgelöste alte UI-/Assemblerpfade und Workflows
  **nach** eindeutigem Nutzungs- und Rollback-Nachweis entfernen,
  nicht durch großflächiges Löschen von „P/T“-Dateien.
  Produktion nur nach **eigenem ausdrücklichem GO** umstellen.

## Abnahme vor dem Entfernen von Code

Die neue Messung bestätigt, dass Kindertraining-Kalender und
`kids-session` tatsächlich genutzt werden. Sie belegt **nicht**, ob
die ältere `kindertraining`-Wochenmatrix anderen Benutzern noch dient.
Daher kein Entfernen dieser Oberfläche, des geteilten Kalenders
oder der 403-Berechtigungsprobe ohne Test.

Querverweise: Issue #864, #509, #716, PR #862 (P04), PR #863 (P05).


## K03b Fortschrittsprotokoll (11.12.2026)

- **#867–#871 gemergt (Source-only):** P05-Quelleninventur, gruppierte anonyme
  Endpunktmetriken, bedarfsgerechtes Laden des gemeinsamen U12-/U14-/Kids-
  Controllers und P03-Workerphasenmessung in regulären Quellmodulen. Der
  historische P01-/T14-Assembler liest seine ursprünglichen geprüften Inhalte
  aus unveränderlichen Git-Commits statt aktuellem `main`.
- **#872 bis zur vollständigen CI offen:** versionierte öffentliche CSS/JS und
  verzögertes Nachladen von Registrierung und Trainingsplanung. Die signierten
  P02-Regressionen bleiben erhalten, ebenso neue Schutztests.
- **#873 (Draft, nicht gemergt):** bisher nur im Stage-Assembler existierender
  P04-Wochenbatch wird als eigenständige GET-Route der gemeinsamen Workerquelle
  implementiert. Die Testabdeckung umfasst ISO-Wochenbegrenzung, gruppen-
  und rollenbezogene Freigabe, unveränderliches Tagesleseverhalten,
  No-Store-Header sowie den Einzelabfrage-Fallback ohne 401/403-Bypass.
- **Kritische Grenze:** Weder der Merge nach `main` noch das Bestehen von CI
  veröffentlicht die Änderungen automatisch in Test oder Produktion. Die
  Rückbau-Freigabe für historische Assembler steht aus. Die frühere Messung
  von null P04-Aufrufen betrifft nur den damaligen Einzeldurchlauf; sie
  beweist keine generelle Nichtverwendung.

Die Hauptquelle ist `apps/ulc-linz/worker/`, aber signierte historische
Releases und ihre SHA-/Berechtigungsprüfungen müssen bis zum vollständigen
Migrationsnachweis erhalten bleiben. Für Entscheidungen und PASS/FAIL siehe
[Issue #864](https://github.com/martinirrgeher-cloud/appbasis/issues/864).
