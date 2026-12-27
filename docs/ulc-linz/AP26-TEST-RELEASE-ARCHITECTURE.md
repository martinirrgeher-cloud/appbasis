# AP26 – Test- und Freigabearchitektur

## Ziel und Grenzen

Ergebnisse statt historischer Einzelereignisse bewerten. AP26.1 ist der erste
Pilot (T10). Keine Änderung an Produktivdaten, Providerbelegen, Berechtigungen,
Migrationen, Backup/Restore oder Deployment. AP24/V28 bleibt getrennt.

## Drei getrennte Ebenen

| Ebene | Erwartung | Ergebnis |
| --- | --- | --- |
| Technische Regression (CI) | Invarianten, feste Testdaten, Positiv-/Negativfälle und Grenzwerte | PASS/FAIL |
| Aktuelle Betriebs-/Compliance-Evidenz | Nachweis wirklich gültig, app-/accountgebunden, aktuell | VERIFIED/BLOCKED mit Gründen |
| Release-Admission | Alle verpflichtenden aktuellen Gates, exakter Kandidat und explizite Freigabe | GO/NO-GO |

Historischer Erfolg bleibt ein historischer Befund; er ist kein aktueller
Nachweis. Abgelaufene Belege dürfen weder per Testzeit zurückdatiert noch mit
neuen Datumsangaben ohne echte Nachprüfung verlängert werden.

## AP26.1 – T10

- T10-Quellprüfung und historische Fixture-Regression nutzen dieselbe
  Auswertungslogik, aber nur die aktuelle Auswertung kann Review-Bereitschaft
  melden. Historische Auswertung erteilt niemals Freigabe.
- Eindeutige Gate-Gruppen: softwareContract, providerEvidence,
  operatorDeclaration. Je Gruppe Status, Anzahl, offene Check-IDs, stabile
  Reason-Codes. Identische Zeitbasis je Auswertung. Bestehende Check-IDs bleiben.
- Der reale Read-only-CLI-Aufruf mit --require-repository-ready bleibt
  zeitabhängig und sperrt bei abgelaufenen/fehlenden/ungültigen Nachweisen;
  technische Tests verlangen keine aktuell gültige Fremdevidenz.
- Fixture-Regression: unmittelbar vor und genau am Ablaufzeitpunkt;
  sieben Provider-Checks sperren, Software-/Deklarationsstatus bleibt unverändert.
  Weitere bestehende Scope-, Datenfluss-, Hash- und Deny-Prüfungen bleiben.
- Befund AP24 PR #1063, CI #7586: PostgreSQL 18 und TypeScript erfolgreich,
  Quality wegen zeitgebundener T10-Assertion fehlgeschlagen. Die sieben
  Provider-Checks hatten Review-Ende 2026-12-27T00:00:00.000Z.
  Dieser dokumentierte Befund ist kein zukünftiger Sollwert des Tests.

## AP26.2 – Prüfinventar und Konsolidierung (offen)

Je Prüfung einmalig erfassen: stabile ID, Schutzziel, Risikoklasse,
Geltungsbereich/Phase, verantwortliche Stelle, Ausführungspfad, Abhängigkeiten,
Ergebnisartefakt (Commit-SHA, Run-ID, UTC-Zeit, Status, Grund, ggf. Ablauf).
Als Ergebniszustände PASS, FAIL, BLOCKED, NOT_APPLICABLE, STALE unterscheiden.
NOT_APPLICABLE nur mit expliziter Begründung; Pflichtprüfungen mit fehlenden,
veralteten oder nicht eindeutig einem Kandidaten zugeordneten Ergebnissen
dürfen keine Freigabe erzeugen.

Die bestehende CI-Jobstruktur zunächst beibehalten. Doppelte Checks erst nach
Zuordnung und Äquivalenznachweis streichen; negative Sicherheitsprüfungen
insbesondere nicht durch bloße vorhandene Dateien oder vergangene PASS ersetzen.
Kritische Gates für Tenant-Isolation, DB-Rechte, Migration, Datenschutz,
Backup und isolierten Restore erhalten. Die Zuordnung von T10-Live-Evidenz
zum verbindlichen Release-Admission-Pfad ist separat zu auditieren;
AP26.1 behauptet nicht, dass die bestehende zentrale Admission T10 bereits
erzwingt. Keine zusätzlichen Workflows oder Worker anlegen.

## AP26.1 Nachtrag – CI #7587

T10 vollständig PASS (Quality step 37), PostgreSQL PASS, Typecheck PASS;
Quality insgesamt FAIL in M5 provider inventory (drei Assertions mit derselben
abgelaufenen Fremdevidenz). T10 und die M5-Inventarprüfung verwenden nun dieselbe
reine Receipt-Validierung. Die rein strukturelle Antwort lautet bewusst
well-formed/malformed, nicht verified/GO. Die aktuelle T10-Evidenzprüfung
verwendet unverändert einen echten Zeitpunkt und bleibt BLOCKED bei Ablauf.
Die Identitäts-, Provider-, Account- und Datenflussprüfungen bleiben erhalten.
Siehe [Prüfinventar](AP26-CI-CHECK-INVENTORY.md) für AP26.2.

## AP26.1 Korrektur – CI #7588

Die bisherige Datei tooling/ulc-linz-m5-provider-evidence.mjs ist ein eigenständiges
M5-Modul mit produktiven Auswertungs- und Factory-UI-Konsumenten. Ihre
versehentliche Überschreibung im Draft führte zu 19 Importfehlern in
Verify repository and toolchain. Originalblob exakt wiederhergestellt,
Receipt-Validator in einen zuvor nicht existierenden Pfad
ulc-linz-m5-provider-receipt-validation.mjs verschoben. Kein Entfernen alter
Exports oder Tests. Typecheck und isoliertes PostgreSQL waren PASS; weitere
Quality-Steps in #7588 nicht ausgeführt. Vor Freigabe vollständige CI und
kumulierten Main-Diff prüfen, nicht nur den letzten Commit.
