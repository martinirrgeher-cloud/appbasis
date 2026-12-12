# B09 – Stateless-Jugendlogik wirklich nur noch einmal ausliefern

**Stand:** 12.12.2026 · isolierter Source-only-Draft auf geprüftem B08-HEAD `9a7aaf6456a4ffda2946de843adda2d67c48fc3b`. **NO MERGE / NO DEPLOY / NO DB-WRITE.**

## Ziel / Architektur

Vor B09 wurde das 95k-Zeichen-U12-JavaScript in `youth-attendance-ui.ts` als U14- und Kindertraining-Variante erzeugt. Das minimierte zwar schon die drei TS-Quellimplementierungen, führte aber weiterhin **dreimal** dieselben Validierungs- und Formatierungsfunktionen im ausgelieferten Browser-Skript aus. Eine komplette Zusammenlegung der zustandsführenden Controller ist wegen getrennter CAS-Autosaves, Gruppenrechten, Kalender- und Element-IDs riskant.

## Tatsächlich implementiert

- `worker/youth-shared-script.ts` ist eine **einzige** JavaScript-Quelle für sechs zustandslose Funktionen. Der Browser erhält sie **einmal vor** den drei separaten U12/U14/Kids-Controllern:
  - `youthSharedValidGroup` prüft die gruppenbezogenen Stammdaten exakt wie bisher.
  - `youthSharedValidSnapshot` prüft Sessions, Trainer, Athleten, Inhalte, Kontaktpersonen und Feldgrenzen; die **modulabhängige** Gruppenprüfung und erlaubten Statuswerte werden explizit als Argumente übergeben, statt den U12-Modulzustand global zu lesen.
  - `youthSharedDialablePhone` behält die strenge Normalisierung von Telefonnummern bei, insbesondere `+43 (0)` und die Ablehnung unbekannter Auslandstrunkregeln.
  - `youthSharedStatisticsCsvValue` bewahrt den bisherigen Schutz vor Tabellenkalkulations-Formelinjektion.
  - `youthSharedDisplayedAttendanceStatus` erhält die unveränderte Anzeige von alten `open`-/`excused`-Werten bis zur expliziten Ja-/Nein-Antwort.
  - `youthSharedStatisticsDefaultRange` bleibt die identische 3-Monats-Filterberechnung.
- Jeder der drei Bereichscontroller besitzt weiterhin nur **kleine, gleichnamige Adapter** an der ursprünglichen Stelle. Ihre bisherigen Eventhandler, Gruppen, Datum, CAS-Revision/Conflict, Auto-Save-Drafts, Statistik-Load-IDs, Kontakte/Overlays und Berechtigungsprüfungen bleiben unverändert und unabhängig.
- Die sechs vorher mehrfach emittierten Funktionskörper umfassten **5.563 Zeichen pro Controller**; sie wurden je durch zusammen **620 Adapterzeichen** ersetzt und einmalig als gemeinsamer Kern ergänzt. Quellbasierte Differenz: 3 × (5.563 − 620) minus Länge des gemeinsamen emittierten Kerns; die exakte **Netto-Browser-JavaScript-Einsparung** wird zusätzlich in der B09-Testsuite nachgewiesen und darf erst nach CI-/Browserprüfungen als bestätigt gelten.

## Schutz und Regression

- `test/b09-youth-shared-pure.test.ts` überprüft genau eine Definition jedes Shared-Helfers im *emittierten* App-Skript, alle drei noch vorhandenen Controller, ihre Reihenfolge und die bisherigen Bootstraps und Autosaves.
- Dieselbe Suite prüft positive und negative Gruppenscopes, Dubletten, unerlaubte Trainingsinhalte, Teilnehmer-/Trainer-/Kontaktschemata, erlaubte Statuscodes, gültige und ungültige Telefonnummern, CSV-Formelinjektionen und die erhaltene Anzeige unbestätigter Statuswerte.
- Die vollständige B01–B08-Regression, U12-/U14-/Kids-Autorisierungs- und Deny-Audit-Tests, PostgreSQL E2E, Chromium UI, K03c-Doppel-Wrangler-Build und signierte T54-Source-Parität, P01/P05 und unabhängiger Review sind auf **exaktem B09-HEAD** erforderlich.
- Das Gesamtziel **ein vollständiger Jugend-Controller als drei explizit zustandsisolierte Instanzen** ist noch nicht umgesetzt. Das erfordert eine geplante zweite B09-Stufe mit separaten Browser-Interleaving-/Race-/Logout-/Group-Scope-/CAS-/Kalender-Negativtests. Keine unsichere Text-`replaceAll`-Factory in Produktion.

## Unverändert / Sperren

- Keine vorhandene Fachfunktion abgeschaltet; weiterhin getrennte U12-/U14-/Kids-Ansichten, ältere Irrgeher-Wochenanmeldung, Training/Planung/Doku, Login und Rechte.
- Keine DB-/SQL-/Rollen-/Secrets-/Neon-/Cloudflare-/Backup-/Cache-/Preview-/Prod-Änderung. `main` und Stage/Production bleiben unverändert.
- B05: weiterhin **0 ohne Beweis löschbare historische Quell- und Restoredateien**. Sie sind nicht identisch mit tatsächlich mehrfach geladenen Runtime-Funktionen.
- Nur ein später separat freigegebener konsolidierter Source-Merge; keine einzelnen B01–B09-PRs sequenziell mergen.
