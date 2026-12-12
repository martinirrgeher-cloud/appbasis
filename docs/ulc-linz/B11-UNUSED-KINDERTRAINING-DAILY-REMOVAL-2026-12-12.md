# B11 – Tatsächlich ungenutzten Kindertraining-Tagescontroller entfernen

**Basis:** geprüfter kumulativer B01–B10-Draft #902, HEAD `00aceb612b065a0ea03b0bd4b1be67cd5493a722`. Keine Übernahme in `main`, keine Stage-/Produktivfreigabe, keine Datenbank-, Provider-, ACL- oder Secrets-Änderung.

## Nachweis vor Änderung
- Einbauter Browser-Quelltext und alle erreichbaren aktiven Controller-Fragmente wurden auf Namen und Referenzen untersucht. Die zehn Funktionen `resetKindertrainingSelection`, `loadKindertraining`, `renderKindertrainingSnapshot`, `renderKindertrainingParticipants`, `markKindertrainingDirty`, `handleKindertrainingStatusClick`, `setAllKindertrainingStatuses`, `updateKindertrainingSummary`, `saveKindertraining`, `setKindertrainingLoading` werden jeweils nur definiert, aber weder von anderen Funktionen noch von DOM-Handlern oder der Module-Bootstrap-Kette aufgerufen.
- Die alte tagesbezogene Detail-UI ist nicht der noch **aktive** Irrgeher-/Kindertraining-Wochencontroller. Letzterer wird über `ULC_IRG_WEEKLY_CONTROLLER_SCRIPT`, `bootstrapKindertraining`, `loadKindertrainingWeek`, `saveKindertrainingWeek` und den gruppengeprüften Backend-Vertrag genutzt.
- Die gemeinsamen aktiven Funktionen `isKindertrainingSnapshot` und `renderKindertrainingGroups` **nicht entfernen**: sie werden durch den Wochencontroller aufgerufen.
- `updateU12CategoryCatalog` schien bei einer lokalen Dateisuche ebenfalls unbenutzt, ist aber im Jugendkategorien-Controller real referenziert. **Bleibt unverändert.** Ebenso wird `newTrainingPlanBlockDraft` hier nicht angetastet, weil die Planungscontroller samt B10-Ausgabe-Fingerprint außerhalb dieser B11-Löschgrenze bleiben.

## Tatsächliche Bereinigung
- Exakt zehn nicht aufgerufene Funktionsdeklarationen aus der weiterhin aktiven `worker/ui.ts` entfernt, kein stillgelegter Parallelcode behalten.
- **11.850 unkomprimierte JS-Quellzeichen** netto aus dem emittierten App-Skript entfernt (nur zehn Deklarationen plus ihre Leerzeilen). Dies ist eine messbare Payload-Verkleinerung vor Komprimierung, kein nachgewiesener Latenzgewinn.
- HTML, CSS, Worker-Routen, Datenmodell, CAS-/Autosave-/Revision-/Berechtigungslogik, Gruppen- und Kalenderpfad bleiben bytegleich. Die noch aktive Wochenfunktion und deren Verknüpfungen bleiben ausdrücklich erhalten.
- B11-Test prüft die tatsächliche Abwesenheit sämtlicher zehn Browserfunktionen, das weiterhin genau einmal eingebundene aktive Wochenskript, die positiven Modul-/API-/Autosave-Anker, Browser-JS-Syntax und die externe U12-Kategorie-Referenz.

## Gate
Vollständige PR-CI mit TypeScript, Vitest/Node, PostgreSQL, Chromium, K03c-Doppel-Bundle, Signed-Parität, P01/P05 sowie unabhängiger Review exakt auf neuem B11-HEAD. Alle B01–B11-Änderungen bleiben gemeinsam in **einem Draft #902**; parallelen B10-Draft #901 nicht zusätzlich mergen. Erst nach vollständigem Nachweis eine separate Source-Merge-Entscheidung, **kein Deployment**.
