# ULC Linz – verbindlicher Iststand, Test-/Produktivabgleich und Arbeitsregeln

**Stand:** 06.12.2026 (Momentaufnahme des Audits) · **Repository:** [martinirrgeher-cloud/appbasis](https://github.com/martinirrgeher-cloud/appbasis) · **Zentrale Aufgabenliste:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) · **Staging-Auftrag:** [Issue #787](https://github.com/martinirrgeher-cloud/appbasis/issues/787)

> **Leseanweisung:** Diese Momentaufnahme ersetzt widersprüchliche historische Starttexte aus CURRENT-GATE.md und älteren Issues **für die hier ausdrücklich geprüften Bereiche**. Sie ersetzt nicht die aktuellste GitHub-PR-/CI-Anzeige, einen frischen Cloudflare-Provider-Readback oder eine gesonderte Freigabe. Bereits bestandene Betreiber-PASS werden nicht ohne konkreten Regressionsbefund wiederholt.

## Nachtrag 06.12.2026 – T25 nach ausdrücklicher Staging-Datenfreigabe tatsächlich angewendet

Die Abschnitte unterhalb dieser Aktualisierung bleiben als **frühere Momentaufnahme vor dem T25-Anlagevorgang** erhalten. Nach [abgenommenem PR #801](https://github.com/martinirrgeher-cloud/appbasis/pull/801) mit vollständiger [PR-CI #47640277256](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47640277256) PASS, exaktem Codex-Code-Review ohne Findings und sicherem Main-Merge `a74ada06b9de3033cae8fedd4dd707b3dd2b02a5` hat der Betreiber ausdrücklich **nur** die isolierte U14-Staging-Datenänderung freigegeben. Der atomare versionierte SQL-Block wurde einmalig in `appbasis_ulc_linz_preview` als Preview-Anwendungsrolle ausgeführt. Echter SQL-Readback bestätigt **5 Stage-Trainingsgruppen**, **2 Stage-Nachwuchsmodulzuordnungen** und **9 aktive U14-Kategorien** (vorher 4/1/0); neue synthetische **Test U14**, Modul `u14`, keine Athleten- oder Trainerzuordnung. Die vier vorhandenen Preview-Kalenderregeln bleiben unverändert.

**Produktiv** bleibt bei **4 Gruppen, 3 Modulzuordnungen, 9 U14-Kategorien und 1 Kalenderregel** im gesonderten SQL-Readback; keine Produktiv-DB- oder Worker-Mutation. Ein **authentifizierter U14-Test-App-Browsercheck** steht noch aus. Alle Details und Sicherheitsgrenzen stehen im [T25-Betriebsblatt](ULC-LINZ-T25-U14-STAGING-FIXTURE.md) und im [T25-Apply-PASS-Kommentar in #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7456206711). **Folgereleases bleiben vom T23-Basispin abhängig**; T25 ist eine Datenfixture und kein Staging-Worker-Code-Update.

---

## 1. Management-Zusammenfassung und Statuslegende

**T23 ist technisch und fachlich ABGESCHLOSSEN.** Die echte Produktion läuft nach dem [geschützten Deploy #47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680) auf **genau einer T23-Version mit 100 % Traffic**. Die vier vereinbarten echten Browserprüfungen (Login/Logout, Plan→Doku samt Speichern/Wiederladen, Pending-Modulrechte mit Abbrechen, Blockgruppen-/Kategoriefilter) wurden vom Betreiber als **4/4 PASS** bestätigt, [Abschluss in #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7455728708). **Keine T23-Datenbankmigration**, keine Änderung an echten Rollen/Benutzern, Secrets oder Routen.

**Die getrennte Testversion läuft auf dem freigegebenen T22-Stand**, [Staging-Deploy #47627874112](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47627874112) PASS und gezielte Betreiberabnahme PASS. Ihr fachlicher Quellstand enthält dieselben drei geprüften T20/T21/T22-UI-Dateien wie T23-Produktion. Unterschiedlich bleiben die vier ausdrücklich zugelassenen Staging-Readiness-/Origin-Anpassungen, Datenbank, Konten, Secrets und Hyperdrives. **Quellparität ist keine Gleichheit von Datensätzen, Benutzerrechten oder Provider-Konfiguration.**

**T24 ist nach Freigabe zur technischen Fortsetzung abgeschlossen:** [PR #798](https://github.com/martinirrgeher-cloud/appbasis/pull/798) hat den ausführbaren Byte-für-Byte-Quellvergleich und das Offline-CI-Gate mit vollständiger PR-CI **PASS**, beiden Stage-/Prod-Offline-PASS und Codex-Review ohne Findings erhalten. **Sicherer Squash-Merge `fc8346ba34cde22ec6210d6a496a3ea5652506d0`** auf `main` am 06.12.2026; kein Worker-/Neon-Deployment. Die separate Main-Push-CI wird über die tatsächlichen [GitHub-Läufe](https://github.com/martinirrgeher-cloud/appbasis/actions) nachvollzogen. Ein früherer T24-Offline-FAIL wegen unterschiedlicher Worktree-`.git`-Verweise wurde eng begrenzt korrigiert.

**Legende:** LIVE = durch letzten geschützten Provider-Workflow und Browserbeleg bestätigt; STAGE = geschützter Test-Worker und/oder Handytest; CODE = im Repository/isolierten Build nachgewiesen, aber nicht eigenständig live abgenommen; DATEN = read-only direkt in Neon nachgewiesen; OFFEN = fehlende Implementierung, fehlender Nachweis oder bewusster Betreiberentscheid; GESPERRT = nicht ohne separate Genehmigung oder Sicherheitsnachweis zulässig.

## 2. Zwei Umgebungen: Identität, veröffentlichte Quelle, Datenbank

| Merkmal | PRODUKTIV | TEST / STAGING |
| --- | --- | --- |
| App-URL | https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev/ | https://appbasis-ulc-linz.martin-irrgeher.workers.dev/ |
| Cloudflare Worker | appbasis-ulc-linz-production | appbasis-ulc-linz |
| Letzter nachgewiesener Release | T23, 06.12., 100 % | T22, 06.12., geschütztes Stage-Deploy PASS |
| GitHub Actions | [#47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680) | [#47627874112](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47627874112) |
| Signierter Build-/Release-Commit | 0c2325b534c5ebbd5e7581c6bb027baa1c73819d | 24e4ab6e4742183e0b3b229c478e8f5c4f1bbe6b |
| Tatsächliche Codegrundlage | Historisch gepinnter T19-Worker plus exakt T20/T21/T22 | Historisch gepinnter T19-Worker plus exakt T20/T21/T22 und vier Stage-only-Guards |
| Neon-Projekt | appbasis-ulc-linz-production / bold-dew-01343606 | appbasis-ulc-linz-preview / cool-unit-46141580 |
| Branch | production / br-muddy-heart-b1vtydvc | main / br-delicate-surf-b1eu6ikn |
| Datenbank | neondb | appbasis_ulc_linz_preview |
| SQL-Anwendungsrolle | ulc_linz_application | appbasis_ulc_linz_preview_application |
| Neon-Region | aws-eu-central-1 (Frankfurt) | aws-eu-central-1 (Frankfurt) |
| Kennzeichnung | PRODUKTIV | TESTVERSION / Separate Testumgebung |
| Daten und Konten | reale, berechtigte Vereinsdaten | strikt getrennte Testdaten und Testkonten |
| Private Minderjährigenmedien | NICHT freigegeben | NICHT als unkontrollierte Testdaten zulässig |

**Korrektur zum Erst-Audit (ebenfalls 06.12.2026):** Der erste Neon-Vergleich filterte die Staging-Tabellen fälschlich mit der Produktiv-Organisationskennung `ulc-linz`. Neue **organisationsübergreifende, rein lesende** Direktabfragen belegen vier Stage-Trainingsgruppen und vier Stage-Kalenderregeln unter `ulc-linz-preview`. Die ursprünglichen Aussagen „Staging hat 0 Kalenderregeln“ und „Kindertraining-Testregel fehlt“ sind **falsch und ausdrücklich zurückgezogen**. Veröffentlichtes T24 ist ein Quell-Code-Gate, kein Konfigurations- oder Stage-Stammdaten-Synchronisierer.

**Wichtig:** Der Stand von GitHub-main (beim Audit **0c2325b534c5ebbd5e7581c6bb027baa1c73819d**) ist **nicht** identisch mit der ungefiltert deployten Main-Worker-Quellstruktur. Beide Veröffentlichungswege bauen aus historischen, SHA-gepinnten Quellen und geprüften Overlays. Ein allgemeines Main-Deploy wäre unzulässig.

Die Cloudflare-Provenienz stammt aus erfolgreich ausgeführten authentifizierten Actions mit Provider-Readback und HTTP-Smokes. Für dieses Dokument wurde **kein zusätzlicher unmittelbarer Cloudflare-API-Readback** durchgeführt; öffentliche Browser-Abrufe über den hier verfügbaren Webzugang waren nicht möglich. Die Nutzerabnahme stammt aus dem Chat. Nicht behaupten, Providerzustand, Benutzer-Sessions und Datenverkehr wären damit rund um die Uhr unabhängig überwacht.

## 3. Geprüfte Quellparität und bewusst unterschiedliche Ausführungsumgebung

**Gleicher fachlicher UI-Stand:** auf T19 liegen drei hashgeprüfte und vom Betreiber zuerst in Stage getestete Overlays:

| Gate | Inhalt | geprüfter resultierender Git-Blob |
| --- | --- | --- |
| T20 | Plan→Dokumentation: Busy-/Rollen-/Gruppenkontrolle und echtes Day-GET-Resultat | d21ce04b835654343407696f2f5480a43ce3c499 |
| T21 | Benutzerrechte: ungespeicherte Änderung sichtbar, Speichern bei 0 Änderungen gesperrt; technisches Konto weiter verborgen | a292d29a69a6d0d2bb5f5b639dda12ab1538739a |
| T22 | Blockfilter: Gruppe und Kategorie direkt sichtbar, Status einklappbar | 627b9676e7728005b00dd86b20ba6a0cbcbc813a |

Die Stage-Quelle verändert gegenüber Produktiv bewusst genau vier weitere Dateien ausschließlich für kontrollierte Preview-DB-/Rollen-/Origin-/Readiness-Prüfungen: Katalog, Trainingsblöcke, Trainingsdokumentation, Trainingskalender-Aktivierung. **Diese vier Stage-only-Anpassungen dürfen nicht nach Produktion kopiert werden.** PR #798 vergleicht den rekonstruierten gesamten Quellbaum und erlaubt außer dem eindeutigen Worktree-.git-Metadatenverweis nur diese vier SHA-/Anker-geprüften Abweichungen. Die Offline-CI des PR ist bereits PASS, der Merge bleibt auf ausdrücklichen Wunsch während des Dokumentations-Zwischenschritts **OFFEN**.

**Nicht belegt:** bytegenauer Vergleich unmittelbar vom aktuell laufenden Cloudflare-Worker-Binary beider Umgebungen, inhaltliche Gleichheit der Test-/Echtdaten, Gleichheit individueller Konten/Grants/Sessions oder vollständige unabhängige Secret-Fingerprint-Parität. Unterschiedliche Providerbindung und getrennte Datenbanken sind nachgewiesen; Secretwerte selbst lassen sich über die Cloudflare-Lese-API nicht direkt einsehen. Die geschützten Workflows überprüfen vor jedem Schreibweg ihre spezifischen Freigabe- und Binding-Verträge.

## 4. Neon-Direktvergleich am 06.12.2026 (ausschließlich lesend)

Beide Hauptdatenbanken wurden **als tatsächliche unterschiedliche Anwendungsrollen** abgefragt; keine SQL-Schreiboperation, keine Ausgabe persönlicher Datensätze:

| Befund | TEST | PRODUKTIV | Einordnung |
| --- | ---: | ---: | --- |
| Öffentliche Basistabellen (pg_catalog) | 69 | 69 | übereinstimmende Tabellennamen |
| Effektive Privilegien über alle 69 Tabellen (SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER) | 69/69 gleich | 69/69 gleich | PASS in diesen geprüften ACL-Dimensionen; keine Aussage über individuelle Benutzerrechte |
| Nichtinterne Trigger | 9 | 11 | gezielt verschieden |
| Trainingssessions (Datensatzanzahl) | 22 | 2 | getrennte Test-/Echtdaten; kein Abgleichauftrag |
| Traineranwesenheit (Datensatzanzahl) | 1 | 2 | getrennte Datensätze |
| Dokumentationen (Datensatzanzahl) | 2 | 2 | zufällig gleiche Anzahl, nicht gleiche Inhalte |
| Athleten (Datensatzanzahl) | 6 | 9 | keine Produktionsdaten nach Test kopieren |
| Trainer (Datensatzanzahl) | 3 | 2 | getrennte Stammdaten |
| Trainingskalender-Regeln (jeweilige korrekte Organisation) | **4** | **1** | Stage nutzt `ulc-linz-preview`; Kindertraining-Regel fachlich gleich |
| ULC-Systemrollen | 5 aktiv | 5 aktiv | technische Rollensätze vorhanden |

**Gezielter Trigger-Unterschied:** Nur Produktion hat die administrativen Ablauf-Trigger **account / ulc_linz_club_admin_credential_expiry** und **session / ulc_linz_club_admin_session_expiry** (im Zusammenhang mit Produktions-Admin-Recovery). Alle neun übrigen Triggernamen stimmen überein. Das ist **keine generelle Datenbankschema-Fehlfunktion**, aber eine Abweichung für realistische Tests von Admin-Recovery und Session-Ablauf. Nicht ungeprüft auf Stage kopieren.

**Trainingskalender – korrigierter Befund:** Stage verwendet die **Organisation `ulc-linz-preview`**, nicht `ulc-linz`. Bei erneuter organisationskorrekter Abfrage gibt es in Stage **vier gespeicherte Regeln**, eine je vorhandener Testgruppe; Produktion (`ulc-linz`) hat eine Regel. **Kindertraining ist fachlich gleich**: `weekdays_mask=2` (Dienstag), vier Wochen Vorlauf, kein Deadline-Feld und `late_mode=allow`. **Keine neue Kindertraining-Testregel erstellen.** Die übrigen Stage-Regeln sind bewusste synthetische Testkonfigurationen, keine fehlende Übernahme aus Prod. Die ursprüngliche 0-Aussage war ein **Audit-Abfragefehler** und ist zurückgezogen. Stage hat eine U12-Testgruppe, aber **keine eigene U14-Gruppe**; bevor U14-spezifische Änderungen dort abgenommen werden, fehlt eine isolierte synthetische Testgruppe.

**Funktionär:** Beide Datenbanken haben die aktive Systemrolle **ulc-linz:functionary**. Stage hat **display_name=Funktionär**, Produktion **display_name=NULL**; dies ist eine **Metadatenabweichung**, keine fehlende Rolle. Das veröffentlichte Benutzerverwaltungs-UI löst die sichtbare Rollenbezeichnung schon statisch aus `sourceRole=functionary` zu **„Funktionär“** auf; daher aus dem NULL-Feld **keinen ungeprüften sichtbaren Funktionsfehler ableiten**. Rechtevergabe, Benutzerlisten und Rollenvorlagen bleiben unverändert. Eine DB-Änderung wäre rein kosmetisch und benötigt bei Bedarf eine eigene Betreiberfreigabe.

**Neon-Branches:** Preview-Projekt: 10 aktive/archivierte Einträge, 1 Default-main und 9 weitere Test-/Recovery-/Probe-Branches. Produktion: 4 Einträge, 1 Default-production plus 3 gesonderte Recovery-/Test-Branches. Produktiver Default ist **protected=false**; Neon Free-Plan/Upgrade ist eine getrennte Kosten-/Risikofrage. Zwei Recovery-Testbranches haben die zuvor genehmigte TTL **19.12.2026 23:00 UTC**, der verbleibende übergeordnete Backup-Branch hat noch keine TTL wegen Kind-Abhängigkeit. Ein **einmaliger**, eng freigegebener Parent-TTL-Nachholschritt für den 20.12. ist separat geplant; **noch nicht ausgeführt**. Kein Branch oder Snapshot wurde durch diesen Audit gelöscht.

## 5. Funktionsinventar: Iststand in beiden Apps

Die Angaben nennen den nachgewiesenen **Implementierungs- und Abnahmeumfang**; „Code vorhanden“ wird nicht ohne echten Bedientest zu einem vollständigen Live-PASS umetikettiert.

| Funktion | TEST / STAGE | PRODUKTIV | Rest / Nachweisgrenze |
| --- | --- | --- | --- |
| Login, normaler Admin, Logout auch ohne Modulrecht | Stage-Fachtests dokumentiert | T23 Betreiber 4/4 inkl. Login/Logout PASS | kein Langzeit-Sessionmonitoring |
| Rechte- und Benutzerverwaltung, Rollenprofile | T21 Fachtest PASS | T21 über T23 veröffentlicht, Bedientest PASS | nicht sämtliche Rollen-/Revoke-Races live geprüft |
| Technisches Konto in Liste ausblenden | seit T18, T21 Stage PASS | T18/T23 vorhanden, T23 Anzeige unverändert | Konto **nicht** deaktiviert/gelöscht; nur UI-Verbergen |
| Ungespeicherte Modulrechte / Abbrechen ohne Save | T21 PASS | T23 PASS | kein echter Prod-Rollenentzug bei diesem Test |
| Funktionär-Rolle | aktive Systemrolle; Anzeigename gesetzt | aktive Systemrolle; Anzeigename NULL | Anzeigeparität herstellen/prüfen; effektive Rollen-Capabilities getrennt prüfen |
| Athleten/Trainer/Gruppen/Kontakte | vorhandenes Stammdatenmodul | vorhanden; Anwesenheits-Info-Overlay zuvor PASS | keine vollständige Stammdaten-/Notfallkette neu abgenommen |
| Anwesenheit Kindertraining, U12, U14; Mobile-Ausrichtung/ⓘ/⚙ | T22 Runtime auf gemeinsamer Basis; **Teststammdaten ohne U14-Gruppe** | T16-Fachabnahme 4/4 PASS, T23 bewahrt Basis | U14-spezifische Stage-Abnahme benötigt synthetische U14-Gruppe; keine Prod-Daten kopieren |
| Separate Traineranwesenheit | Code/DB vorhanden (historisch PR #540) | Code/DB vorhanden, Datensätze existieren | vollständige aktuelle Trainer-UI-Abnahme nicht separat belegt |
| Selbstanmeldung/IRG, Wochenlogik | vorhandener und historisch getesteter Scope | vorhandene geprüfte Basis | Trainer-/Admin-Stellvertretungs-POST bleibt gesondert GESPERRT |
| Trainingskalender, Wochentage, Ausnahmen | **4** Testkalenderregeln, darunter Kindertraining Dienstag+4 Wochen | **1** Regel, Kindertraining Dienstag+4 Wochen; Browser-Fachprüfung vorliegend | Kalenderregel Kindertraining bereits fachlich gleich; übrige Regeln sind separate Testdaten |
| Trainingsplanung: Gruppen-/Tagesplanung | vorhanden | vorhanden | keine komplette Planungsneuentwicklung |
| Trainingsplanung: Auto-Save/Revision/Konflikt | N07 implementiert; T20 Stage Save PASS | T20 in T23, Benutzer-Test PASS | Offline-Entwurf kein allgemeiner Offline-Cache |
| Plan→Trainingsdokumentation / Fehler beim Day-GET | T20 PASS | T23 PASS | bei künftigen Änderungen Busy-/CAS-Folgepfad prüfen |
| Planlose Trainingsdokumentation, Gruppenscope | vorhandene Tests PASS | T11 und T23 relevante Pfade PASS | Live-Revoke/POST-DENY für fremde Gruppe nicht als PASS behaupten |
| Trainingsblöcke: Gruppe, „Generell gültig“, Kategorie, Status, Reset | T22 3/3 PASS | T23 PASS | Funktion war teils schon vorher vorhanden; T22 änderte hauptsächlich Platzierung |
| Übungskatalog / Klonen / Favoriten / Archiv / Import-Export | historisch implementiert und getestet | Teil der geschützten sechs Module | private, erkennbare Minderjährigenmedien weiter NICHT freigeben |
| Nachwuchs-/Anwesenheits-/Trainerstatistik und CSV | N05-Fachtest und ältere Features dokumentiert | gemeinsame Codebasis, keine neue Detailfachabnahme T23 | alte #509-Aussage „Statistik fehlt“ ist überholt; Aggregationsdetails gezielt prüfen |
| Trainingstage/Notfallkontakt-Direktfunktion | ältere PRs #553–#571 implementiert | gemeinsamer Source-Scope | aktuelle PWA-/Geräte-Praxistests nicht vollständig neu geführt |
| PWA Standalone | Code/Manifest vorhanden | Code/Manifest vorhanden | absichtlich network-only; keine bestätigte aktuelle Offline-Installationsabnahme |
| Trainingsort/Sondertraining mit durchgehender Bedienung | fachlicher Restpunkt, kein eigener neuer PASS | eigener neuer PASS nicht nachgewiesen | vorhandene Kalenderausnahmen und Notizen zuerst nutzen, kein zweites System |
| Trainer/Admin meldet **andere Athleten** stellvertretend an | bestehender Athleten-Proxy, Staff-Write nicht sicher freigegeben | kein freigegebener eigener Staff-POST | **CODE/SECURITY BLOCKED**: Actor-/Gruppen-/Transaktions-/Audit-Gate |
| Vollständige historische Löschung / Restore / Retention | Schutzcode/Proben vorhanden | nur begrenzte T07-Praxis freigegeben | universelle Löschung, automatische Retention, Alt-Restore weiterhin GESPERRT |

**Wichtige Korrektur gegenüber alten Backlogs:** Traineranwesenheit (PR #540), Nachwuchsstatistiken (PRs #534/#547/#549), konfigurierbare Trainingstage (PRs #554–#571), Notfallkontakt (PR #553) und sicheres Plan-Auto-Save (PR #590) **wurden bereits entwickelt**; nicht aufgrund eines alten Issues neu implementieren. Ob sämtliche Randfälle im **aktuellen Produktivbetrieb** fachlich abgenommen sind, ist eine andere Frage. Historische Nachweise [#572](https://github.com/martinirrgeher-cloud/appbasis/issues/572), [#591](https://github.com/martinirrgeher-cloud/appbasis/issues/591), [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## 6. Offene Punkte nach Ursache und Priorität

### P0 – Release-Sicherheit und verbindliche Bestandsdokumentation

1. **T24 Quellparitätsgate – CODE-MERGE PASS.** [PR #798](https://github.com/martinirrgeher-cloud/appbasis/pull/798), isolierte Stage-/Prod-Proofs, vollständige PR-CI und Codex-Review PASS; nach ausdrücklicher Fortsetzung im Chat als `fc8346ba34cde22ec6210d6a496a3ea5652506d0` sicher auf `main` gemergt. **Keine Cloudflare-/Neon-/User-/Secret-Änderung und kein T24-Produktivdeploy.** Dies ist ein automatisches **Quellparitätsgate**, kein Beweis identischer Live-Konfiguration oder Testdaten.
2. **Folge-Release-Kette ab T23 bauen – noch OFFEN.** Der T23-Workflow ist bewusst **einmalig**: Sein Preflight verlangt **T19 aktiv zu 100 %**. Nach dem erfolgreichen T23-Deploy ist das nicht mehr wahr. Er darf **nicht unverändert** für T24/T25 erneut als Deploymentpfad verwendet werden. Nächste Releases benötigen frischen T23-Provider-Basispin, explizite neue UI-Overlays, eine neue geschützte Preflight-/Deploy-/Rollback-Kette und erneute Stage-Fachabnahme.
3. **Zentrale Dokumentationsdrift beseitigen.** CURRENT-GATE.md, ältere Releaseanleitungen und current-live.json dürfen nicht als heutiger Cloudflare-Iststand interpretiert werden. Diese Akte und der jeweils neueste #716-Nachweis führen; historische Dateien nicht blind überschreiben, solange ältere Replay-/Rollback-Skripte darauf gepinnt sind.
4. **T23 laufenden Betrieb beobachten**: T23-Deploy und 4/4 Browserprüfungen PASS sind kein Nachweis dauerhafter Verfügbarkeit, aller Login-Revoke-Races oder sämtlicher Verarbeitungswege. Keine alten T11/T12-Gates wieder öffnen, sondern laufende betriebliche Stichproben dokumentieren.

### P1 – Funktionale Stage-/Produktivabweichungen, gezielt korrigierbar

5. **Stage-Testgruppen für künftige U14-Abnahme:** Stage hat vier Gruppen unter `ulc-linz-preview`: Kindertraining, „Test U12 Montag“, Gruppe Irrgeher und „Preview Selbstanmeldung“. **Eine U14-Testgruppe fehlt**, während Produktion U14 besitzt. Falls künftige U14-Features systematisch geprüft werden sollen, ausschließlich **synthetische U14-Teststammdaten** nach gesondertem Stage-Datenwrite-GO anlegen. **Die Kalenderregel Kindertraining ist schon vorhanden und benötigt keinen Write.**
6. **Funktionär-Anzeigename:** Stage „Funktionär“, Prod NULL; vorhandenes UI zeigt für `sourceRole=functionary` unabhängig vom DB-Anzeigenamen korrekt „Funktionär“. **Kein dringlicher Funktionsfix** und kein unnötiger Prod-Write; Anzeigenamen nur bei explizitem Metadaten-Bereinigungsauftrag korrigieren.
7. **Zwei zusätzliche produktive Admin-Ablauf-Trigger:** klären, ob der Stage-Test von Passwort-Recovery/Session-Verfall eine eigene synthetische Entsprechung braucht; Produktionsschutz nicht automatisch nachbauen oder abschalten.
8. **Effektive Anwendungsrechte/Fach-Rollenzuordnung:** Tabellen-ACL 69/69 gleich, aber **individuelle Grants, Mitgliedschaften, Sessionzustände und Test-Identitäten** sind nicht gleich und sollen es auch nicht sein. Wenn ein Berechtigungsfehler in Stage/Prod auftritt, Scope-/Principal-Daten separat prüfen.

### P1/P2 – fachlicher Ausbau bzw. optionale Sicherheits-Nachprüfung

9. **Trainer-/Admin-Stellvertretungsanmeldung (N01/N09/N16):** fehlender sicherer Actor-/Gruppen-/Transaktions-POST bleibt SECURITY-BLOCKED; vorhandene Athleten-Stellvertretung nicht lockern. Erst nach echter atomarer PG-E2E und Security-Review gesondert freigeben.
10. **Trainingsort / Sondertraining / Trainerlisten-UX (N11):** mit existierenden Kalenderausnahmen, Traineranwesenheit, Sessionnotizen und Gruppenrechten abgleichen; nur verbleibende Lücken als begrenzten mobilen Slice definieren.
11. **Live-Rechteentzug/Session-Invalidierung, fremde Doku-POST-Verweigerung:** T11 im vereinbarten Teilumfang geschlossen; diese zusätzlichen hochriskanten Negativtests nur in kontrolliertem Testscope, **keine spontanen Änderungen an realen Benutzerrechten**.
12. **Performance und Konflikt-/Netzfehlermeldungen:** bisherige N07-/N10-PASS respektieren. Etwaige langsame Gruppenwechsel (historisch ca. 3–4 s) und uneindeutige Speicherzustände erst messen, dann gezielt verbessern. PWA network-only bewahren.
13. **Funktionale Vollständigkeit von Statistik, CSV-Export und Traineranwesenheit:** ältere PASS gelten, aber kein gesonderter gesamter Fach-End-to-End-Nachweis für alle Gruppen in T23. Bei neuen Anforderungen gezielte Datums-/Mehrfachzuordnungs-/CSV-Sicherheitstests, keine Neuentwicklung auf Verdacht.

### Laufende Datenschutz-/Betriebsaufgaben – nicht als neue Go-live-Sperre auslegen

14. **Betroffene ohne App-Zugang** (z. B. Eltern/Kontaktpersonen): tatsächlichen Hinweis im bestehenden Aufnahme-/Erstkontaktprozess geeignet dokumentieren. Betreiber wünscht **keinen E-Mail-Erstversand/Massenversand**; Login-Link und öffentliches /datenschutz gelten für App-Nutzer, ersetzen nicht automatisch Art.-13/14-Information für Nichtnutzer.
15. **Sechs Datenflüsse in M5-Inventar:** Provider-Baseline ist verified, aber sechs Einträge in apps/ulc-linz/privacy/m5-provider-compliance-inventory.json stehen **evidenceStatus=open** (User→Cloudflare, Cloudflare→Neon Fachpersistenz, Cloudflare→Neon Securitylog, Control-Plane→Cloudflare, Control-Plane→Neon, Neon-Backup/Recovery). Heutige Live-Nachweise zuordnen und Nachweisgrenzen konkretisieren; nicht durch bloße UI-PASS alle auf verified setzen.
16. **DPA/Vertrags-/Subprozessorbelege:** inventarisierte Standard-DPA und dokumentierte Betreiberentscheidung bestehen; ohne kontospezifischen Vertragsschluss-/Sonderbedingungen-Nachweis keine zusätzliche rechtliche Garantie behaupten. Neon Frankfurt, EU-R2-Präfix und globales Cloudflare-/Support-Transfer-Risiko getrennt dokumentieren.
17. **Retention/Erasure/Restore:** 35-Tage-Source-Marker und 30-Tage-R2-Bucket-Lifecycle sind nicht automatisch alle Recovery-/Exporthorizonte. Automatische Retention **nicht aktiviert**, Alt-Restore-Promotion **STOP**, private Minderjährigenmedien **AUS**. Individuelle Löschfälle nur nach T07-Anweisung. Test-/Recovery-Neon-Branches nur nach ausdrücklich begrenzten Entscheidungen befristen/löschen.
18. **Backups/Betrieb:** Drei verschlüsselte tägliche EU-R2-Backup-Runs vom 03., 04. und 05.12. je PASS; isolierter echter Offline-Restore am 03.12. PASS. Ein Backup-Run vom **06.12. wurde in diesem Audit nicht separat bestätigt**. Täglicher Betriebscheck bleibt erforderlich; kein pauschales RPO/RTO-Versprechen.
19. **Kontinuität:** Betreiber hat ausdrücklich keine operative Stellvertretung vorgesehen. Risiko verzögerter Störungsbehandlung ist dokumentiert; nicht erneut als vergessenen Abnahmeblocker aufrollen.

## 7. Dokumentation: Abweichungen und verbindliche Lesereihenfolge

| Quelle | Tatsächlicher Dokumentationsfehler / Hinweis | Richtige Behandlung |
| --- | --- | --- |
| [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) | Kopf zeigt noch T11/T12-Stand 05.12.; 295+ historische Kommentare | neueste belegte T23-Abnahme und dieses Snapshot-Dokument als aktueller Einstieg |
| [CURRENT-GATE.md](../CURRENT-GATE.md) | „Aktuell T10/T11/T12“, Datum 28.11.; lange Archivhistorie | Kopf/Link korrigieren, alte Freigaben als Historie bewahren |
| [T23-Bundled-Release-Anleitung](ULC-LINZ-T23-BUNDLED-PRODUCTION-RELEASE.md) | weiterhin „Vorbereitung“, „noch keine Freigabe“, „CI/Preflight ausständig“ | Ausführungsanleitung historisch; T23 ist tatsächlich live/4/4 abgenommen |
| [T20-Updateflow](ULC-LINZ-T20-UPDATEFLOW.md) | Beispiel nennt noch Bestätigung **DEPLOY-ULC-T19-STAGE**; aktueller Stage-Workflow heißt T22 und verlangt **DEPLOY-ULC-T22-STAGE** | alte Inputs nie blind kopieren; jeweils echte Workflow-Choice-/Bestätigung lesen |
| [current-live.json](../releases/ulc-linz/current-live.json) | historischer T11-Pin **6e2c503d... / 8f1dbb...**, nicht aktuelle T23-Cloudflare-Version | als Herkunfts-/Rekonstruktionsanker erhalten, **nie** als aktuellen Provider-100%-Iststand ausgeben |
| [Issue #787](https://github.com/martinirrgeher-cloud/appbasis/issues/787) | Hauptbeschreibung noch T19-Staging-Soll, enthält historische Preview-Schema-Differenzen | T22 ist Stage-LIVE; neue Schema-/ACL-Direktabfrage verwenden |
| [Issues #505](https://github.com/martinirrgeher-cloud/appbasis/issues/505), [#509](https://github.com/martinirrgeher-cloud/appbasis/issues/509), [#539](https://github.com/martinirrgeher-cloud/appbasis/issues/539), [#589](https://github.com/martinirrgeher-cloud/appbasis/issues/589) | alte Aussagen wie „Statistik fehlt“, „Traineranwesenheit nur geplant“, „Auto-Save fehlt“, „Funktionär nicht aktiviert“ | erledigte Implementierungen nicht doppeln; offene Unterpunkte nach aktueller DB/Worker/Abnahme bewerten |
| [appbasis.production.json](../apps/ulc-linz/appbasis.production.json) | steht tatsächlich **status=ready**, crossCutting applicationLifecycle/privacy/dataExport verified; alte Issues behaupten blocked | T10-Repository-Vertragsready vom 28.11. von echtem T23-Worker-Deploy und unerledigten Datenschutz-Einzelnachweisen unterscheiden |
| [t10-current-production-legal-decision.json](../apps/ulc-linz/privacy/t10-current-production-legal-decision.json) | T10-Beschluss **legalApproval=true**, aber historische Einzelangaben wie runtimeActive=false / T11DeploymentAuthorized=false | genau den T10-Scope vom 28.11. lesen; seitdem erteilte separate T11/T23-Go-Live-/Deploy-GOs über neuere Belege nachweisen, alte JSON-Felder nicht als heutige Betriebsanzeige missverstehen |
| [M5-Provider-Inventar](../apps/ulc-linz/privacy/m5-provider-compliance-inventory.json) | sechs Live-Flow-Belege weiterhin open trotz tatsächlicher Nutzung | nicht ungeprüft auf PASS schalten; vorhandene Actions-/Neon-Belege datensparsam zuordnen |
| [AGENTS.md](../AGENTS.md) | neue autonome Arbeitsregel seit PR #796 bereits verbindlich | unverändert anwenden, kein neuer Prozess-PR nötig |

**Dokumentationshierarchie:** (1) tatsächlicher aktueller GitHub-PR-/CI-Zustand und signierter aktueller Provider-Readback für flüchtige Fakten, (2) neuester präziser Fortschrittsbeleg in #716, (3) dieses datierte Audit für die Bestandsaufnahme, (4) AGENTS.md für dauerhafte Regeln, (5) historische Issues/Release-Runs nur als Herkunftsbeleg. Keine neue parallele To-do-Liste aufbauen; Restarbeiten in #716 bündeln.

## 8. Verbindlich vereinbarte Arbeitsweise (AGENTS.md und Betreiberentscheidungen)

1. **Einmaliger Auftrag reicht:** „weiter“, „mach das“, „go“ gelten für das klar eingegrenzte technische Paket bis zum **nächsten echten Betreiber-Gate**. Kein erneutes „weiter“ für jeden Test, Logeintrag, PR oder Review. „go“ für eine konkrete Produktionsfreigabefrage gilt nur für diesen genau beschriebenen Release.
2. **Ein großer sinnvoller Vertical Slice**, Mobile First; nicht mehrere Mikro-PRs oder parallele widersprüchliche Änderungen. Vorher Ist-Code, Alt-PASS, betroffene Daten-/Auth-/UI-/DB-Verträge, Scope und Abnahmekriterien lesen.
3. **Single Source of Truth:** GitHub repo martinirrgeher-cloud/appbasis; Issue #716 als zentrale operative Liste; aktuelle Main-/PR-/CI-SHAs stets live prüfen, nicht aus alten Chat-Antworten übernehmen.
4. **Vor CI intern prüfen:** Code, angrenzende Parser/Validatoren, Session-/Gruppen-/Rechtechecks, Persistenz, CAS/Netzfehler, nachgelagerte Workflow-Schritte. Bei FAIL nicht nur ersten Fehler beheben, sondern Folgefehler derselben Kette suchen.
5. **Gezielte Testabdeckung:** TypeScript, Unit/UI, isolierter vollständiger Worker-Build, echte PostgreSQL-E2E, vollständige Required CI. Tests nicht deaktivieren, um ein PASS vorzutäuschen.
6. **Ein finales unabhängiges Codex-Review pro relevanter Code-/Security-/Workflowänderung** auf exakt dem zu mergenden PR-HEAD, keine offenen wesentlichen Findings/Review-Threads. Docs-only benötigen keinen Codex-Zyklus.
7. **Delegierte technische Merges sind möglich**, aber nur nach **vollständigem CI-PASS, genauem HEAD/Review, Side-Effect-Negativprüfung**, ohne Produktions-/Provider-Schreibwirkung; danach Main-SHA und Push-CI kontrollieren. Fehlende Pflichtprüfung bedeutet **kein Merge**.
8. **Strikte Test→Prod-Trennung:** Test-URL, Preview-Neon-DB, Rollen/Benutzer, Secrets, Auth-Herkunft, Logs und Hyperdrives getrennt. Nie unkontrolliert main nach Workers deployen, nie Stage-only-Guards nach Prod übernehmen und keine echten Personendaten nach Test klonen.
9. **Release-Prozess:** geprüfter Branch/PR → Offline-CI/Review → sicherer Main-Merge und Push-CI → geschützter Stage-Deploy → gezielte Betreiber-PASS → neuer geschützter **Prod-Preflight** mit tatsächlich aktueller Cloudflare-Version → **separates Prod-GO** → kontrolliertes Single-Version-Upload und 100%-Switch → Provider-/HTTP-/Browser-Abnahme. Bei jeder Version exakte Main-SHA und gültige Input-/Bestätigungstexte neu lesen.
10. **Nicht delegierte Freigaben bleiben separat:** Produktiv-Worker-Uploads und Trafficwechsel, Provider- und echte Datenbank-/Secrets-/User-/Rollen-/Rechte-/Ingress-/Retention-/Lösch-/Restore-Änderungen, private Medien, neue Kosten und fachliche Betreiberentscheidungen. Bei Drift/FAIL **STOP** statt unsichere Abkürzung.
11. **Rollback nicht reflexartig auslösen:** zuerst Provider-Iststand, zuletzt aktive Version, Upload-/Trafficphase und Wiederanlaufquelle prüfen. Rollback/Resume benötigt eigenen geprüft freigegebenen Workflow und Betreiber-GO; keine produktive Alt-DB-Wiederherstellung als Code-Rollback.
12. **Einfacher Hand-off:** maximal **ein** nötiger manueller GitHub-Schritt mit direktem Link, Branch, mode, confirmation und **frisch verifizierter vollständiger SHA**. Nutzer meldet danach PASS/FAIL; ChatGPT prüft den realen Workflow selbst.
13. **Keine wiederholten Abnahmen:** bereits geprüfte UI-/Login-/Backup-Funktionen nicht ohne konkret betroffene Änderung neu abfragen. Nur neue oder tatsächlich regressionsgefährdete Pfade testen.
14. **Wirtschaftlich mit ChatGPT Plus:** Codex/Work nur wo nötig, starke Modelle risikobezogen, vorhandene Actions nutzen, keine unnötigen 5-Minuten-/Stunden-Automationen, keine zusätzlichen Credits oder Upgrades. Ein von Nutzer beanstandeter stündlicher T23-Monitor wurde deaktiviert; kein Anspruch auf ereignisgesteuerte kontinuierliche autonome Hintergrundarbeit ohne tatsächlichen Trigger.
15. **Berichtspflicht:** pro Paket kompakt **PASS/FAIL/BLOCKED**, genaue Quelle/PR/Run/SHA, echte fachliche Abnahmen, Restrisiko, nächster Gate-Schritt. Daten sparsam dokumentieren: keine Tokens, Kennwörter, Kontaktdaten oder Kinderdatensätze.

Verbindliche Dokumente: [AGENTS.md](../AGENTS.md), [Plus-Delivery](ULC-LINZ-PLUS-DELIVERY.md), [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).

## 9. Empfohlene Paketreihenfolge ab diesem Audit (keine neue Freigabe)

1. **Dieses Audit als kanonischen Überblick veröffentlichen; #716 und CURRENT-GATE an die aktuelle Quelle anbinden**. Vorhandene historische Belege behalten, nicht 80.000+ Zeichen Issue-Historie blind umschreiben.
2. **T24-Codevergleich abgeschlossen:** [PR #798](https://github.com/martinirrgeher-cloud/appbasis/pull/798) mit geprüften Stage-/Prod-Quell- und CI-Verträgen auf `main` integriert; Main-CI und gegebenenfalls Folgebefunde separat live lesen. **Kein Worker-Deploy** durch den Merge.
3. **Gezielte Teststammdaten-/Metadatenrunde:** **keine** neue Kindertraining-Kalenderregel (bereits vorhanden); stattdessen nur nach benötigtem U14-Testszenario eine isolierte **synthetische U14-Gruppe** in Stage planen. Prod-Funktionär-Anzeigename NULL ist im UI abgefangen, daher kosmetisch statt vordringlich. Die zwei Prod-only-Admin-Trigger gesondert bewerten; vor jedem mutierenden SQL separate konkrete Betreiberfreigabe.
4. **Nach dem Audit den nächsten echten fachlichen Nutzwert wählen**: Empfehlung zuerst sichere Trainer-/Admin-Stellvertretungsanmeldung nur nach behobenem atomarem Sicherheitsgate, alternativ messbare Ladezeiten und konkrete mobile Fehler; keinen alten Backlog als aktuelle Wahrheit übernehmen.
5. **Künftige Releases von T23 aus ableiten**. Das alte T23-Release-Skript erwartet T19 LIVE und ist nicht der T24/T25-Deploy-Workflow. Keine direkte Wiederholung des T23-Produktiv-Deploys.

## 10. Evidenz / Prüfpfade und verbleibende Nachweisgrenzen

| Gegenstand | Beleg |
| --- | --- |
| T22 Stage-Deploy + Fach-PASS | [GitHub Run #47627874112](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47627874112); [Issue #716, T22-Abnahme](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7454426352) |
| T23 read-only Preflight | [Run #47635538488](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47635538488) |
| T23 kontrollierter Produktiv-Deploy | [Run #47637137680](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637137680) |
| T23 finale 4/4 Fachabnahme | [Issue #716, Abschluss](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7455728708) |
| Nachvollziehbarer T23-Quellumfang / Rollback | [T23-Release-Dokument](ULC-LINZ-T23-BUNDLED-PRODUCTION-RELEASE.md); [Quelltool](../tooling/ulc-linz-t23-production-release.mjs) |
| T24 Byte-Parität – **technisch gemergt** | [PR #798](https://github.com/martinirrgeher-cloud/appbasis/pull/798), Stage-Offline-CI [#47637813071](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637813071) PASS, Prod-Offline-CI [#47637813021](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637813021) PASS, PR-CI [#47637813083](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47637813083) PASS, Codex PASS, Merge `fc8346ba34cde22ec6210d6a496a3ea5652506d0` |
| Preview-DB-Schema-/Rechteangleichung | [Issue #787](https://github.com/martinirrgeher-cloud/appbasis/issues/787), zuletzt präzisierende Kommentare Dezember 2026; neue Live-Zählung/ACL-Abgleich dieses Audits |
| Trainingsplanung-Auto-Save / alte Nachwuchsfunktionen | [Issues #591](https://github.com/martinirrgeher-cloud/appbasis/issues/591), [#572](https://github.com/martinirrgeher-cloud/appbasis/issues/572) |
| Limited-Pilot T10/T11/T12/T07 | [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), [T11-Runbook](ULC-LINZ-T11-LIVE-RELEASE.md), [T10-Privacy-Entscheid](../apps/ulc-linz/privacy/T10-PRIVACY-RELEASE-EVIDENCE-20261128.md) |
| Datensicherung | [Backup #47019691635](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47019691635) 03.12.; [#47266257510](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47266257510) 04.12.; [#47517495795](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47517495795) 05.12.; [Offline-Restore #47204717275](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47204717275) 03.12. |

**Prüflimit ausdrücklich:** Eine vollständige Überprüfung aller realen Cloudflare-Sessions, individuellen Rechte, Netzfehler, alten Medienobjekte, datenschutzrechtlichen Verträge und jedes jemals vorhandenen Revisionsdatensatzes wurde nicht durchgeführt. Der Begriff „vollständiger Stand“ bezeichnet hier die **vollständig dokumentierte und klassifizierte bekannte Inventur mit offenen Nachweisgrenzen**, keine pauschale Fehlerfreiheit aller Funktionen. Für aktuelle flüchtige Fakten stets PR/CI/Providerzustand erneut lesen.

---

**Aktueller Gate-Stand:** Der Betreiber hat nach dem Dokumentations-Zwischenschritt ausdrücklich die sichere Fortsetzung beauftragt. **T24 Quellparitäts-CI wurde geprüft und technisch gemergt**, ohne Worker-/DB-Deployment. Der Org-ID-korrigierte Staging-Kalenderabgleich und die Funktions-/Metadatenbewertung sind abgeschlossen; verbleibende Stage-U14-Teststammdaten, neue Produktiv-Releases und produktive DB-Metadaten bleiben getrennt freigabepflichtig.