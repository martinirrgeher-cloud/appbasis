# T25 – synthetische U14-Testgruppe für die getrennte ULC-Staging-App

> **AKTUELLER AUSFÜHRUNGSSTAND 06.12.2026 – T25 STAGING-SQL PASS.**
>
> Betreiber hat die genau begrenzte Anlage ausdrücklich freigegeben. [PR #801](https://github.com/martinirrgeher-cloud/appbasis/pull/801) nach [vollständiger PR-CI #47640277256](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47640277256) PASS und Codex-Review ohne Findings sicher als `a74ada06b9de3033cae8fedd4dd707b3dd2b02a5` gemergt. Exakt die dort versionierte SQL-Datei mit Git-Blob `42a76050e0bb41e86678bca32cc3b1e411c5e8d6` wurde **einmalig** unter der Preview-App-Rolle in `appbasis_ulc_linz_preview` ausgeführt. Echter Neon-Readback nach Apply: **fünf Stage-Gruppen** statt vier, darunter genau eine aktive **Test U14** (`6db78c15-cbee-503c-a7f4-bc4f585c96b1`), zwei Nachwuchsmodul-Mappings statt einem und genau **neun aktive U14-Kategorien**. Vier bestehende Preview-Kalenderregeln unverändert. Athleten- und Trainer-Mitgliedschaften zur neuen Gruppe: **je 0**. Produktive `neondb` per separatem Readback **4 Gruppen / 3 Module / 9 U14-Kategorien / 1 Kalenderregel**, unverändert im geprüften Umfang. **Kein Worker-Deploy, kein echter Personendatentransfer**.
>
> Ausführungsbeleg und genaue Checkpoints: [Issue #716 – T25 PASS](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7456206711). **Noch ausständig** ist ausschließlich eine authentifizierte mobile Test-App-Sichtprobe der neuen U14-Oberfläche; eine leere U14-Gruppe kann keinen Trainer-/Athleten-Anwesenheits-E2E belegen.
>
> **Wichtig:** Die nachfolgenden Abschnitte dokumentieren den ursprünglichen **historischen Vorbereitungs-/Freigabeplan vor dem Apply**. Ihr „NO APPLY“-/„GO ausständig“-Text ist zeitlich überholt. Die SQL-Datei ohne erneuten fachlichen Auftrag **nicht** erneut ausführen.

---

## Historischer Vorbereitungs- und Freigabeplan (vor dem bestätigten SQL-Apply)

**Stand 06.12.2026 · Zentrale operative Aufgabenliste: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).** Diese Datei ist ein **vorbereiteter, noch nicht ausgeführter Datenänderungsplan**. Ein erfolgreicher PR oder CI-PASS bedeutet **keine** Zustimmung zur Ausführung in Neon. Die eigentliche Datenänderung benötigt eine separate, ausdrücklich auf die isolierte Preview-Datenbank begrenzte Betreiberfreigabe. Produktion bleibt bei jedem Schritt unangetastet.

## 1. Nachgewiesener Iststand (read-only, getrennte App-Rollen)

| Merkmal | STAGING | PRODUKTION |
| --- | --- | --- |
| Neon-Projekt | cool-unit-46141580 / appbasis-ulc-linz-preview | bold-dew-01343606 / appbasis-ulc-linz-production |
| Default-Branch | br-delicate-surf-b1eu6ikn / main | br-muddy-heart-b1vtydvc / production |
| DB / SQL-Anwendungsrolle | appbasis_ulc_linz_preview / appbasis_ulc_linz_preview_application | neondb / ulc_linz_application |
| Organisation | **ulc-linz-preview** | ulc-linz |
| Bestehende Trainingsgruppen | 4: Kindertraining, Test U12 Montag, Gruppe Irrgeher, Preview Selbstanmeldung | 4: Kindertraining, U12, U14, Gruppe Irrgeher |
| Nachwuchs-Modulzuordnung (ulc_linz_training_module_group) | U12 vorhanden, **U14 fehlt** | Kindertraining, U12, U14 vorhanden |
| Gruppenspezifische U14-Kategorien | **0** | **9** |
| Kindertraining-Kalenderregel | Dienstag, vier Wochen, bereits vorhanden | Dienstag, vier Wochen, bereits vorhanden |

**Wichtig:** Die frühere 0-Regeln-Aussage für Staging beruhte auf einem falschen Organisationsfilter (ulc-linz statt ulc-linz-preview). **Vier Stage-Kalenderregeln sind bereits vorhanden; keine neue Kindertraining-Regel erzeugen.** Beide Datenbanken haben 69 Basistabellen und die nötigen effektiven App-Tabellenrechte. Die Produktionsrolle Funktionär hat keinen eigenen DB-Anzeigenamen, aber die produktive UI zeigt den Rollennamen aus sourceRole bereits korrekt an. **Kein kosmetischer Prod-Write nötig.**

## 2. Umfang der optionalen Datenänderung (nur isolierte Preview-DB)

Nach gesondertem GO wird **ausschließlich** [tooling/ulc-linz-t25-u14-preview-fixture.sql](../tooling/ulc-linz-t25-u14-preview-fixture.sql) **einmal** als einzelner, atomarer PostgreSQL-DO-Block auf der Preview-DB unter dem **Preview-Anwendungsbenutzer** ausgeführt. Er ist wiederholbar, verweigert widersprüchliche bestehende Daten und rollt bei Fehler vollständig zurück:

1. Erstellt genau eine aktive, künstliche Gruppe **Test U14** mit stabiler GUID 6db78c15-cbee-503c-a7f4-bc4f585c96b1, Kurzname U14, Anwesenheitsmodus trainer_roll_call, Beschreibung *Synthetische U14-Testgruppe ohne Echtdaten*.
2. Verknüpft diese Gruppe ausschließlich mit dem Nachwuchsmodul **u14** der **Preview-Organisation** in ulc_linz_training_module_group.
3. Erstellt neun **nicht personenbezogene** U14-Kategorien mit denselben allgemeinen Begriffen wie in der bestehenden, read-only geprüften Produktiv-Konfiguration: Ausdauer, Hürden, Sprung, Sonstiges, Sprint / Schnelligkeit, Kraft, Technik, Wurf / Stoß, Aufwärmen. Keine Übernahme von Mitgliedern, Athleten, Elternkontakten, Historie oder Sessions.
4. Überprüft nach allen INSERTs exakte Gruppe, Mapping und sämtliche neun Kategorien noch im selben Block. Bei abweichendem Namen, konkurrierendem Modul, unerwarteten Kategorien oder DB-/Rollen-Drift: **STOP und gesamtes Statement rollt zurück**.

**Explizite Nichtziele:** Kein Test-/Prod-Worker-Upload, keine produktive SQL-Operation, keine DB-Schemamigration, kein Benutzer-/Rollen-/Rechte-/Auth-Write, keine Trainer-/Athletenanlage oder -Zuordnung, keine Kalenderdaten- oder Trainingssessionänderung, kein Media- oder Backup-/Restore-Eingriff. Diese U14-Gruppe ist am Anfang **leer**: Für vollständige Anwesenheits-E2E mit Athleten und Trainern braucht es **später separat autorisierte synthetische Testkonten/Zuordnungen**, keinen Clone realer Personendaten.

## 3. Read-only-Preflight vor einem etwaigen Stage-GO

Der technisch verfügbare Neon-Anschluss kann die Datenbank unter der getrennten Anwendungrolle lesen. Vor einer tatsächlichen Ausführung noch einmal **unmittelbar** im Zielkontext prüfen (Ergebnisse ohne personenbezogene Daten):

~~~sql
SELECT
  current_database() AS database_name,
  current_user AS principal_name,
  (SELECT count(*) FROM public.appbasis_training_group
    WHERE organization_id = 'ulc-linz-preview') AS stage_groups,
  (SELECT count(*) FROM public.appbasis_training_group
    WHERE organization_id = 'ulc-linz-preview' AND name = 'Test U14') AS u14_groups,
  (SELECT count(*) FROM public.ulc_linz_training_module_group
    WHERE organization_id = 'ulc-linz-preview' AND module_id = 'u14') AS u14_mappings,
  (SELECT count(*) FROM public.ulc_linz_youth_group_category
    WHERE organization_id = 'ulc-linz-preview' AND training_area = 'u14') AS u14_categories;
~~~

**Vor Ausführung erwartete Werte:** DB appbasis_ulc_linz_preview, Principal appbasis_ulc_linz_preview_application, Gruppen=4, Test-U14=0, Modulzuordnung=0, U14-Kategorien=0. Nach einem späteren erfolgreichen GO: 5 / 1 / 1 / 9. Falls der Iststand anders ist, **keinen Blindversuch**: aktuellen Zustand neu bewerten. Der SQL-DO-Block selbst hat zusätzliche org-/rollen-/konfliktspezifische Schranken.

## 4. Qualitäts-/Freigabekette

1. SQL + Source-Invarianten unter tooling/ulc-linz-t25-u14-preview-fixture.test.mjs, vollständige normale PR-CI und Codex-Review des exakten PR-HEAD; diese Tests **führen keine SQL-Änderung aus** und behaupten keine reale U14-Browser-Fachabnahme.
2. Erst nach allen Pflicht-PASS und Negativprüfung auf Deploy-Nebenwirkungen ggf. rein technischen Merge nach der bestehenden Betreiberdelegation; niemals ohne separate ausdrückliche **Staging-Neon-Write-Freigabe** tatsächlich ausführen.
3. Konkrete Freigabeformulierung des Betreibers für das spätere einmalige SQL-Apply: **„T25-STAGING-DATEN-GO: U14-Testgruppe, U14-Modulzuordnung und neun nicht personenbezogene U14-Kategorien nur in appbasis_ulc_linz_preview anlegen.“** Ein allgemeines „weiter“ oder ein CI-PASS genügt dafür **nicht**.
4. Danach nur die beschriebene atomare SQL-Datei mit den genannten Rollen-/Org-Gates im ausschließlich isolierten Preview-Neon-Projekt ausführen, anschließend erneut read-only verifizieren und im GitHub-Issue #716 sachlich PASS/FAIL dokumentieren.
5. Mobile Stage-Browserabnahme: Kennzeichnung **TESTVERSION**, neue **Test U14**-Gruppe und ihre neun Kategorien sowie u14-Modulaufruf sichtbar, bereits bestehende Kindertraining-/U12-/IRG-Gruppen unverändert. **Keine U14-Anwesenheit mit echten Personen testen.**

## 5. Priorisierung zur weiteren Entwicklung

Diese Testkonfiguration ist sinnvoll **vor einem U14-spezifischen Feature-Update**. Falls stattdessen zuerst eine neue T23-basierte allgemeine Release-Kette oder ein gruppenunabhängiger UI-Fix entwickelt werden soll, ist kein vorsorglicher Stage-Datenwrite nötig. Für neue Produktionen ist der alte T23-Workflow **nicht wiederverwendbar**, weil er T19 als aktuell aktive Liveversion fordert. T24 schützt nur die bislang rekonstruierte Quellparität, nicht alle künftigen Produktionseinspielungen.

**Status:** PREPARED / NO DATABASE APPLY / NO WORKER DEPLOY – fachliche Betreiber-Freigabe für die konkrete Stage-Datenänderung ausständig.