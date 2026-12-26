# AP24: Fachmodule und individuelle Athletenrechte – Source-Kandidat

Status: DRAFT / CRITICAL. Die V28-Schemaerweiterung ist ein Vorschlag, nicht ausgeführt.
Keine Releasezulassung aus diesem Dokument ableiten.

- Modulrecht (none/view/edit) und Datenbereich (eigen, bestimmte Gruppen, Verein, gemeinsame Inhalte oder persönlich gemäß zentraler Modulpolicy) werden für zugelassene Adapter in einer Transaktion mit der kanonischen Capability und aktuellen Rollenrevision gespeichert. Unzugelassene Adapter bleiben pending. Keine implizite Vereinsfreigabe.
- Athletenstammdaten: explizit abgegrenzte Datensätze, Kontaktdaten und vorhandene Athleten bearbeiten; Neuanlage, Gruppen-/Rollenverwaltung, Lebenszyklus, Massenimport/-export bleiben administrativ.
- Trainingsplanung/-dokumentation: direkte IDs, Quell- und Zielathlet, Revisionsdaten und Datenbankzugriffe an den aktuellen Scope binden. Plan-Picker liest gemeinsame Übungsdaten unabhängig von einer separaten Katalogfreigabe; Speichern eines Planblocks als gemeinsame Vorlage nicht implizit gestattet.
- U12/U14/Kids/Irrgeher: Teilnehmerlisten, Session und Statistik beschränkt; eigener Bereich nur lesend; Gruppen-/Vereinsbearbeitung setzt vollständigen berechtigten Teilnehmersatz voraus. Traineranwesenheit und Trainerstatistik nicht Bestandteil der Delegation; keine Änderung der bisherigen Selbstanmeldung/Proxy-/Kalenderadministration.
- Übungskatalog/Trainingsbausteine: bereits vorbereitete gemeinsame Adapter; private Daten und administrative Sonderoperationen nicht automatisch freigeben. Countdown bleibt persönlich. VideoLab behält den bestehenden gesondert abgesicherten V27-Zugriff.
- Keine Migration, kein Merge/Deployment, kein unabhängiger Review. Vor Release: vollständiger CI-Nachweis, explizite Critical-Releasezulassung, echte PostgreSQL-Integrationsprüfung (insbesondere Fremdmandant, Rollenwechsel, Entzug, konkurrierende Rechteänderung und atomare Schreibpfade), Fachabnahme der einzelnen Module erforderlich.
