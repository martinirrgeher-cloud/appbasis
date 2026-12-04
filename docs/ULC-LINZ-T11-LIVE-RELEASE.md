# ULC Linz T11: kontrollierter Live-Pilot-Release (Klasse B/C)

> **Verbindlicher Iststand vom 04.12.2026:** T11-Klasse-B/C-Release ist nach [Run #47416079885](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47416079885) mit 100-%-Live-Readback erfolgreich; die vier Betreiber-Praxistests sind PASS. Die folgende Erst-Release-Anleitung ist **historisch und nicht erneut auszuführen**. Die aktuelle T12-Übergabe, offenen Live-DENY-/Informationspflichten und nächsten Betriebsregeln stehen im Statusanhang am Ende.

Der frühere M6-Refresh-Workflow verlangt einen gesperrten Worker und scheiterte am tatsächlich erreichbaren Pilotbetrieb (Run #47406818129). Dieses neue Paket verändert den bestehenden Pilotzugang ausdrücklich nicht.

## Geprüfter Quellumfang

Der Build startet exakt von der dokumentierten Live-Codebasis `763f1f8e96a78e48f9d4e5a82280587e6f722d7a` und übernimmt die tatsächlich veröffentlichte UI vom Commit `8f1dbb13c71d106a9cc336cc4dbc2f81093354d9`. Darüber werden **ausschließlich 12 einzeln gepinnte Dokumentationsquellen und -Manifestdateien** aus dem PR-763-Main-Commit `3b1b4a16088d60d185e9f89ca226b66c070cbb48` sowie **8 geprüfte Regressionstests** gelegt. Alle Dateinamen und Git-Blob-SHAs sind im unveränderlichen Plan `releases/ulc-linz/bc-live/t11-documentation-20261204.json` belegt. Sonstige Commits oder Rechteänderungen werden nicht pauschal veröffentlicht.

## Durchführung

1. Nach PR-CI-PASS den neuen Workflow `ULC Linz T11 – Existing Live Pilot Scoped Release (B-C)` auf `main` mit `mode=preflight`, `confirmation=CHECK-ULC-T11-LIVE` und `expected_head_sha` des gemergten Main-Commits starten. Das ist vollständig **read-only für Cloudflare**; kein Upload oder Deploy.
2. Exakter Live-Version-Check gegen `releases/ulc-linz/current-live.json` (`6e2c503d-a368-4f0c-8a76-b66098326964`), aktivierte bestehende `workers.dev`-Pilot-URL, Preview-URL AUS, keine Zusatz-Domains/-Routes, 100 % auf einer Version, Auth-/Origin-HMAC und unveränderte getrennte Hyperdrives. Unbekannter Iststand ist STOP.
3. Erst nach dokumentiertem Preflight-PASS und ausdrücklicher neuer Betreiberfreigabe ein separater Run mit `mode=deploy`, `confirmation=DEPLOY-ULC-T11-LIVE`, derselbe aktuelle Main-SHA. Der Upload wechselt keinen Traffic. Vor der Umschaltung werden Cloudflare-Version, Bindings und Main erneut geprüft, danach wird ausschließlich die kontrollierte neue Version zu 100 % aktiviert.
4. T11 Live-Fachabnahme: ohne Trainingsplan eine Dokumentation mit Übungen, Ist-Werten und Notiz anlegen, erneut laden; Gruppen Irrgeher und Kindertraining passend filterbar; unzugeordnete Gruppe und widerrufener Trainerzugang gesperrt; bestehende Trainingsplan-Doku sowie Login/Logout unverändert.

Die **Neon-v3-Migration** wurde bereits am 04.12.2026 auf Produktion ausgeführt und lesend überprüft: Migrations-ID `14e703a4-019d-4c27-91cb-b527a62c4f7d`. Dieser Workflow führt ausdrücklich keine SQL-Migration aus.

**Keine automatische Wiederholung/kein blindes Rollback.** Bei einem Abbruch nach Upload oder Deploy zuerst tatsächliche aktive Version und 100-%-Traffic lesend verifizieren. Rollback nur als separates geprüftes und freigegebenes Umschalten auf exakt die zuvor aktive Worker-Version; Datenbank bleibt vorwärtskompatibel auf v3. Keine Secrets-Rotation, zusätzliche öffentliche Route, private Medienfreigabe oder Alt-Backup-Restore.

---

## T11-Fachabnahme und T12-Betriebsübergabe – Statusanhang

**Stand:** 04.12.2026 (MEZ) · **Zentraler Status:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) · **Ausführliche technische Historie:** [Issue #607](https://github.com/martinirrgeher-cloud/appbasis/issues/607).

**Grenze:** Dieses Blatt ist eine datensparsame Übergabe für den bereits freigegebenen **kleinen privaten ULC-Pilot**, kein neuer Release oder eine neue rechtliche Freigabe. **T11 technischer Release und vier menschliche Fachprüfungen PASS; separater post-release Negativ-Sicherheitstest und nachweisbarer Informationsversand OPEN. T12 Übergabe vorbereitet, noch nicht vollständig geschlossen.** Keine personenbezogenen Testinhalte, Passwörter, Kontaktempfänger oder Datenbank-Zeilenwerte in GitHub.

### 1. Tatsächlich veröffentlichter T11-Scope

- **Code-Freigabe:** [PR #763](https://github.com/martinirrgeher-cloud/appbasis/pull/763) für Dokumentation/planlosen Start und Gruppenscope; [PR #764](https://github.com/martinirrgeher-cloud/appbasis/pull/764) für den nur auf den bisherigen Live-Pilot gerichteten Klasse-B/C-Release; [PR #765](https://github.com/martinirrgeher-cloud/appbasis/pull/765) für sichere Wiederaufnahme einer schon hochgeladenen Version. Kein pauschales Ausrollen aller inzwischen auf `main` vorhandenen Fachcommits.
- **Produktiver Worker-Release:** [manueller Resume-/Deploy-Run #47416079885](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47416079885) **PASS**; exakt `main=7bd70d10c117d969efb12d31ff5a32237e1b121b`; bereits hochgeladene Zielversion auf **100 %** aktiv; Cloudflare-Readback von 100 %-Traffic, unveränderten Routen, Pilot-Ingress, Auth-/Hyperdrive-Bindings und öffentlich lesbarem `/datenschutz` **PASS**. Kein weiterer Upload im Resume. Ursprüngliches Upload-FAIL: [#47413435596](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47413435596), Shell-`RELEASE_ID` vor dem Traffic-Switch; behoben.
- **Produktivschema:** additive Dokumentations-v3-Migration vom 04.12.2026 bereits angewandt und lesend geprüft, siehe [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716); keine DB-Migration während des finalen Worker-Deploys. **Alte Datenbank-Backups niemals als verdeckten Rollback einspielen.**
- **Benutzer-Fachabnahme 04.12.2026 (Betreiber bestätigt vier Tests im Chat):** (1) Gruppe Irrgeher auf zugeordnete Athleten eingeschränkt; (2) Kindertraining wechselt passend die Athletenliste; (3) Dokumentation **ohne vorherigen Plan** mit Übung/Notiz gespeichert und nach erneutem Laden wiedergefunden; (4) bestehender Planfall/Planwerte und Logout geprüft. **PASS als menschliche Praxisabnahme, nicht als separater HTTP-Forensik-/Negativtest.**
- **Künftige Live-Version als eigene Evidence erfassen:** `releases/ulc-linz/current-live.json` enthält noch die **vor T11 gültige** Live-Version `6e2c503d-a368-4f0c-8a76-b66098326964`, die als Basis für T11-Quellherkunft/Prüfung gepinnt bleibt. Sie ist **kein aktueller Iststand nach dem Resume**. Vor jedem nächsten Release aktuelle aktive Worker-Version und exakt 100 %-Traffic erneut beim Provider lesen und einen **neuen geprüften Live-Stand/Releaseplan** erstellen; alten Pin nicht blind überschreiben oder als jetzige Version zitieren. Der heutige Live-Run belegt den Umschaltzustand, nicht eine neue `current-live.json`-Dateirevision.

### 2. Sicherheitsnachweise und exakte offene Grenze

| Kontrolle | Tatsächlicher Beleg | Stand |
| --- | --- | --- |
| Trainer-Gruppensicht auf UI | Vier vom Betreiber bestätigte Live-Praxistests (04.12.) | **PASS** |
| Serverseitiger direkter Zugriff auf fremde Athleten | `training-documentation-http.ts` prüft `canAccessSubject` für GET `/day` und POST `/start`, `/update`, `/refresh-attendance`, `/complete`, `/reopen`. `training-documentation-group-scope.ts` verlangt aktive Gruppenzuordnung. Negative Unit-/DB-Regression in [PR #764-CI #47410917855](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47410917855) und [PR #765-CI #47414562192](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47414562192) | **Code/CI PASS; neuer Live-HTTP-DENY OPEN** |
| Rollenentzug / Session / Fremdorganisation | Vorstart-Remote-HTTP-/synthetischer Cleanup-[Run #45260339171](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/45260339171) PASS; heutiger Live-Code in `training-documentation-write-actor.ts` verweigert fehlende/revozierte Capability, inaktive Mitgliedschaft und Fremdgruppe, Negativtests im Release-Build PASS | **Vorstart/Code PASS; aktueller Live-HTTP-Entzugstest OPEN** |
| Auth-/Bindings-/Ingress/100 % | Tatsächlicher Release-Run [#47416079885](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47416079885) PASS | **PASS** |
| Minderjährigenmedien / alte Kopien | Geschützter Pilot deaktiviert private Medien; **Alt-Restore-Promotion verboten** bis separate acht-Owner-Reconciliation, Quarantäne, aktuelle Löschautorität und Freigabe belegt | **Verbot bleibt aktiv, keine Restore-Promotion-Freigabe** |

**Noch notwendige einmalige Sicherheitsabnahme:** Ein tatsächlich authentifiziertes **nicht** der Gruppe zugeordnetes Testkonto versucht nach T11 auf einen bekannten, berechtigt vorhandenen fremden Athleten-/Tag-Datensatz über den regulären **GET-Day-Endpunkt** zuzugreifen; Response muss ohne Daten **DENY** sein. Ebenso dokumentierte POST-Start-/Änderungsverweigerung nur unter eigens abgesichertem, vorher bestätigtem Testscope, der niemals fremde Daten verändert. Rollenentzug bei eigenem gesonderten Testkonto und Session-/Token-Ungültigkeit nur mit definiertem autorisierten Rückbau. **Keine produktiven Benutzerrechte spontan ändern, keine ungeprüften Test-POSTs, keine persönlichen Identifikatoren in öffentliche Logs.** Bei fehlendem geeigneten Zweitkonto bleibt dieser Nachweis ausdrücklich OPEN; bereits bekannte T08-Tests nicht unnötig wiederholen.

### 3. Betriebliche Rollen und Kommunikationspflichten

| Funktion | Zuständigkeit / Erfüllungsgrad |
| --- | --- |
| Operativer Erstkontakt | In der App veröffentlichter Kontakt `martin.irrgeher@gmail.com`; bisherige Betreiberfreigaben und Issues #716/#607 sind dokumentiert. **Persönliche Backup-/Störungsbereitschaft und Vertretung nicht eigenständig angenommen.** |
| Technische Administration | Gesondertes `ulc.admin`-Konto bereits in der Produktionshistorie nachgewiesen (siehe #716). Vor endgültiger Übergabe aktuelle Administrationsfähigkeit und geregelte Vertretung bestätigen; kein Passwort und kein Reset-Secret dokumentieren |
| Backups | Betreiberfunktion muss tägliche `ulc-linz-k2-encrypted-backup.yml`-Runs und Fehler prüfen; **04.12.2026 [Tagesbackup #47266257510](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47266257510) PASS**, inkl. PostgreSQL-Custom-Dump, AES-GCM, EU-R2-Metadaten-Readback und 30-Tage-Lifecycle. **03.12.2026 tatsächlicher isolierter [Offline-Restore #47204717275](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47204717275) PASS** (69 Tabellen/acht Owner, kein Live-Restore). |
| Information an Betroffene | App-`/datenschutz` im Release-Workflow erreichbar. **Einmalige Information von Trainerinnen/Trainern, Eltern/gesetzlichen Vertretern und gegebenenfalls erwachsenen Nutzern mit freigegebener Endfassung und privatem Versandnachweis noch nicht belegt.** [Vorgehen und Vorlage](../apps/ulc-linz/privacy/T02-INFORMATION-VEROEFFENTLICHUNG-UND-VERSAND.md). Keine Verteiler in GitHub, keine stillschweigende Versendung. |
| Löschung/DSGVO/Datenschutzfälle | [Manuelle T07-Löschpraxis](../apps/ulc-linz/privacy/T07-LOESCHPRAXIS-BETRIEBSANWEISUNG-20261127.md); Erstkontakt über veröffentlichten Vereinskontakt, Einzelfallakte privat; unbekannte Freitext-/Actor-/Audit-Fälle STOP, keine pauschale Löschfreigabe |

### 4. Regelbetrieb, Störung, Recovery und Eskalation

1. **Täglich, spätestens am nächsten Betriebstag:** letzten automatischen K2-Backup-Run auf `success`, verschlüsselten Upload, Metadatenprüfung und geltende 30-Tage-Regel kontrollieren. Fehlgeschlagenen/ausgefallenen Run mit Zeitpunkt, Workflow-Link und Ursache in #716 **ohne vertrauliche Daten** als FAIL dokumentieren. Keine pauschale Aussage `Backups laufen` allein aufgrund aktivem Schedule.
2. **Bei Nutzer-/Dokufehlermeldungen:** Uhrzeit, Gruppe, Modul, Reproduktionsweg und technische Fehlerkategorie **ohne Namen oder Freitext-Inhalte** notieren; Erreichbarkeit/Login, Gruppenwahl, Doku-Speichern/Wiederladen und Logout eingrenzen. Bei Datenintegritätsverdacht keine weiteren produktiven Migrationen oder Fremdrechte-/SQL-Experimente.
3. **Bei unberechtigtem Zugriff, Rollendrift oder Datenschutzvorfall:** beschränkten Zugang über vorhandene **geprüfte** Admin-/Berechtigungsprozesse sperren und den Betreiber informieren; Sitzungsentzug nachprüfen; Schutzlogs vertraulich sichern. Kein spontanes Ausschalten von Sicherheitschecks/Workers.dev oder öffentlicher Testzugang; Datenschutz-Meldepflichten im Einzelfall prüfen.
4. **Bei Produktionsausfall/Restore-Wunsch:** `STOP` für automatische oder manuelle **Alt-Restore-Promotion**. Zuerst lesend aktueller Live-Stand/Backup-Kette/Schutz-/Löschstatus, dann nur genehmigte isolierte writer-gesperrte Quarantäne, acht Owner inkl. Freitext/Medien, neuere Löschquelle, Re-Deletion und eigene Betreiberfreigabe. Das K2-Offline-Restore-PASS vom 03.12. ist **kein** Nachweis für sichere Live-Promotion, definierte RPO/RTO-Ziele oder vollständige Rechte-/Medienwiederherstellung. Runbooks: [Produktions-Backup/Restore](./ULC-LINZ-PRODUCTION-BACKUP-RESTORE.md), [T07-Sicherungsregister](../apps/ulc-linz/privacy/T07-SICHERUNGEN-EXPORTE-RESTORE-20261127.md), [P06-Quarantäne](../apps/ulc-linz/privacy/P06-RESTORE-V19-CHECKLIST.md).
5. **Rollback des Workers:** ausschließlich nach separatem geprüften Betreiberentscheid und frischem Cloudflare-Ist-Readback auf exakt einen zulässigen versionierten Worker-Stand; **keinen Datenbank-Alt-Restore** als kurzfristiges Code-Rollback verwenden. Neon-v3-Schema bleibt vorhanden. Keine ungenehmigten Secrets-, Routen-, Rollen- oder Provideränderungen.

### 5. T12-Abnahmekriterien, keine künstliche Schließung

- [x] T11-Worker-Release, 100%-Readback und `/datenschutz` technisch nachgewiesen ([#47416079885](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47416079885)).
- [x] Vier menschliche Live-Praxistests am 04.12.2026 durch Betreiber als PASS gemeldet.
- [x] Negative Gruppen-/Actor-/Rollen-Code-/CI-Prüfungen sowie älterer signierter Remote-T08-Nachweis zugeordnet und **als unterschiedliche Evidenzstufen** dokumentiert.
- [x] Automatischer 04.12.-Tagesbackup-Nachweis und isolierter 03.12.-Offline-Restore zugeordnet; **Alt-Restore-Promotion STOP**.
- [x] Störungs-/Backup-/Rollback-/Datenschutz-Vorgehen und datensparsamer GitHub-Dokumentationsweg beschrieben.
- [ ] **Live-HTTP-DENY für fremde Gruppe/aktuell widerrufene Rechte** mit tatsächlich unberechtigter Testidentität, dokumentiertem Statuscode und ohne Datenausgabe; sofern nicht möglich ausdrücklich als begrenzter offener Pilot-Risikopunkt entscheiden (nicht mit CI-PASS verwechseln).
- [ ] **Benannte betriebliche Backup-/Störungsvertretung**, Admin-Zugang und Erstmeldung/Fehler-Eskalationsweg als tatsächlich übernommen bestätigen.
- [ ] **Einmalige T02-Information**: finale Fassung + geprüfte Verteiler, tatsächlicher Versand an Trainer/Eltern, Zustell-/Datum-/Anzahlbeleg in privater Vereinsakte. Nicht aus dem GitHub-Draft versenden.
- [ ] **Erste Betriebstage**: echte Nutzung/Fehlerbild/Backup-Tagesstatus und offene fachliche Restpunkte nach 24–72 Stunden prüfen. Heute kann ein mehrtägiger Verlauf nicht als PASS attestiert werden.
- [ ] Nach allen entscheidungsrelevanten Nachweisen **T11/T12-Status in #716 und #607 synchronisieren**; erst dann #716 als abgeschlossen schließen. Kein automatischer Zeitablauf-PASS.

### 6. Fachliches Restbacklog – keine neue Freigabe

Trainingsdokumentation selbst hat den engen 4-Punkte-Praxistest bestanden. Sonstige früher besprochene App-Themen (Performance der Kindertraining-Navigation, Trainingsplanung-Autosave, Statistik-Gruppierung nach Trainer, Rechte-/Rollenvorlagen, Mobile UI, weitere Module) bleiben **eigenständige priorisierbare Verbesserungen**, keine verdeckten Teile des geprüften T11-Code-Deltas. Nur nach konkreter Priorisierung als überprüften, separaten Release ausrollen.

**Stand der Übernahme:** Technischer Live-Pilot läuft nach dem bestätigten T11-Release; **T12 ist teilweise dokumentiert, aber wegen Live-NEGATIVTEST/Information/Verantwortung/Beobachtungszeitraum offen**. Keine Freigabe privater Minderjährigenmedien, keine automatische Retention, keine Alt-Restore-Promotion.
