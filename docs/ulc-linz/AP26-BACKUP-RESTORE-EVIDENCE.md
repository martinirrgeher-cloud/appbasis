# AP26.3.2 – Backup und Restore als getrennte Evidenz

Source-Kandidat, keine Ausführung und keine Freigabe. AppBasis-Standard in
AGENTS.md vorgeschlagen, verbindlich erst nach geprüftem Policy-Merge.

| Check-ID | Nachweis | Geltungsbereich / Grenze |
| --- | --- | --- |
| backup:production-origin-new-upload | Bestehender T41-Check für echten neuen K2-Upload, exakte Production-Origin-Probe, pg_dump, Verschlüsselung, EU-R2/30-Tage-Policy und Provider-Metadaten | Lauf max. 48 h; kein bloßer Preflight, kein alter Objekt-Recheck. Job-ID, Run-ID, Source-SHA und Prüfzeit; weder aktuelles R2-Readback noch Restore. |
| restore:k2-authenticated-isolated-pg18 | Geschützter bestehender Offline-Restore: tatsächlich authentifiziertes Archiv, isoliertes PostgreSQL 18, acht Owner-/Struktur-/Fence-Prüfungen und Operations-Audit-Tabelle | Nur unterstützte Struktur, keine Behauptung vollständiger aktueller Schema-, Datenbestands-, ursprünglicher ACL-, Medien- oder Erasure-Parität. Keine Promotion. |

Backup: der existierende Production-only-Operator wählt im Preflight einen
gültigen tatsächlichen Upload und prüft denselben Run/Job (kein Ersatz durch
neuere beliebige PASS-Runs) vor Upload und Traffic-Switch nach den bestehenden
Live-Fences erneut. Alte oder nicht zuordenbare Job-Evidenz = STOP. Bestehende
48h-Grenze bleibt, kein zusätzliches Backup wird gestartet.

Restore: der bereits vorhandene geschützte manuelle Workflow emittiert nach
erfolgreichem netzlosen Restore und allen bestehenden SQL-Checks genau einen
strukturierten, whitelisted JSON-Logmarker ULC_K2_RESTORE_PROOF_V1. Enthalten
sind Run-ID/Attempt, Restore-Runner-SHA, Archiv-Source-SHA, Ciphertext- und
Backup-Key-Digest, Zeit/Dauer, tatsächliche Tabellenzahl und Digest der drei
ausgeführten SQL-Verträge. Der rohe Objekt-Key, Zugangsdaten, Datenzeilen,
Dumps und Rohlogs werden nicht emittiert/persistiert. Kein neues GitHub-Artefakt
oder Workflow. Die bestehenden Cleanup- und Isolationsgrenzen bleiben.

## Noch nicht zulassungsfähiger Restore-Nachweis

Ein selbst erstelltes JSON, ein grüner Job oder ein historischer Tabellenwert
allein darf kein Release-GO liefern. Vor einer verbindlichen Restore-Admission
muss der Logmarker aus einem tatsächlich ausgeführten, geschützten und exakt
geprüften Restore-Lauf authentisch dem Run/Job/Workflow-Tree sowie dem
verifizierten Archiv zugeordnet werden. Die bestehende quartalsweise/bei
wesentlichen Schemaänderungen erforderliche Wiederherstellungsprüfung bleibt.
Die tatsächliche Ziel-Schema-/ACL-/Löschkompatibilität und AP24/V28-Owner-
Nachweise sind separat nachzuweisen. Das Recovery-Gate der Produktion ist
noch nicht mit einem solchen echten strukturierten Restore-Beleg verdrahtet;
keine implizite Freigabe oder Lockerung. Kein Restore-Lauf wurde gestartet.

Lokale Source-Tests: T41 9, Provider-Admission 6, K2 Offline-Workflow 12 PASS;
Restore-YAML und Bash-Syntax geprüft. Vollständige neue CI sowie unabhängiger
Review und expliziter Betreiberentscheid bleiben offen.


## AP26.3.3 – verbindliche Restore-Admission (Source-Kandidat)

Der zuvor offene Gate-Anschluss wird im bestehenden Production-only-Operator
realisiert. Das Gate liest ausschliesslich GitHub-Metadaten/Logs des neuesten
geschützten main-Workflow-Dispatch (erster Versuch) und verlangt genau einen
erfolgreichen Job mit allen geordneten Pflichtschritten und genau einen
emittierten ULC_K2_RESTORE_PROOF_V1. Der Marker muss exakt Run-ID, Runner-SHA,
Belegtyp, tatsächlichen Zeitbereich des Restore-Schritts, Archiv-Hashes,
Isolation und ausdrückliche Nachweisgrenzen belegen. Ein grüner Job allein
oder ein historisches selbst erstelltes JSON genügt nicht.

- Konservative Operationalisierung der bestehenden quartalsweisen Restore-
  Prüfung: maximal 90 Tage seit erfolgreichem Restore, nicht seit Backup oder
  erneutem Lesen. Neue/aktuelle fehlgeschlagene oder laufende Restore-Ausführung
  sperrt; kein stiller Rückgriff auf älteren PASS.
- Restore-/Backup-Source müssen bewiesene Vorfahren des freigegebenen Main
  sein. Die geprüften Restore-Workflow-/Validator-/Katalog-Dateien müssen
  byteidentisch mit dem genehmigten Kandidaten sein. Registrierte Owner-
  Migrationsquellen, relevante SQL-/Kompatibilitäts- und Manifestdateien
  dürfen gegenüber dem Archiv-Quellstand nicht abweichen. Die aktuell
  read-only ermittelte öffentliche Tabellenzahl muss mit dem Restore-
  Ergebnis übereinstimmen. Das ist unterstützte Struktur-/Scope-Kompatibilität,
  **kein Beweis** vollständiger aktueller DB-Schema-, ACL-, Reihen-,
  Medien- oder Löschparität.
- Preflight bindet Run/Job/Proof-Digest; vor Upload/Traffic erneut denselben
  aktuellen Nachweis prüfen, inklusive tatsächlicher Tabellenzahl über
  existierenden App-DB-Login in einer READ ONLY Transaktion. Kein Restore
  oder DB-Write wird durch Release gestartet. Receipt-Reconciliation bleibt
  ein Tatsachennachweis, keine neue Freigabe.
- Logabruf: bestehende Actions:read-Berechtigung, authentifizierter GitHub-
  Redirect, keine Weitergabe des Tokens an Storage, HTTPS-Allowlist,
  2 MiB Grenze, kein Log-/URL-Persistieren. Tatsächlicher Redirect-Host und
  echter Marker müssen beim nächsten gesondert zugelassenen Restore
  verifiziert werden; unbekannter Host stoppt sicher. API-Referenz:
  https://docs.github.com/en/rest/actions/workflow-jobs?apiVersion=2022-11-28#download-job-logs-for-a-workflow-run
- Vorliegende frühere CI #7591 vollständig PASS. Fünf neue Restore-Gate-
  Regressionstests und sechs vorhandene Provider-Gate-Tests lokal PASS.
  Kein realer Restore-Run mit neuem Marker vorhanden, solange der Quell-
  kandidat ungemergt ist; daher keine operative Freigabe möglich. Keine
  zusätzliche Workflow-Datei, kein neuer Worker. Neue Gesamt-CI/Source-
  Policy, unabhängiger Review und Betreiber-GO bleiben erforderlich.

Dieses Gate gilt dem bestehenden Worker-only-Operator; es autorisiert
keine DDL und erzwingt nicht von selbst eine externe manuelle DB-Migration.
AP24/V28 mit seinen gesonderten Owner-/Erasure-/Tenant-Fences und dem
aktuellen Backup/Restore vor DB-GO bleibt getrennt CRITICAL STOP.


## AP26.3.3 Korrektur – CI #7592 / Source-Policy #265

Isoliertes PostgreSQL, Risiko- und Origin-Audit PASS. Zwei bestehende
Schutztests (B12 und TP-01) identifizierten einen zweiten Git-Diff-Aufruf
im neuen Restore-Source-Fence. Die Sicherheitsanforderung bleibt unverändert:
alle Release- und Restore-Änderungsinventare verwenden dieselbe kanonische
readChangedPaths-Funktion mit A/M/D und --no-renames. Der Restore-Filter
erhält Löschungen und Umbenennungen aus relevanten Migrationseingaben,
blockiert uneindeutige Pfade und lässt nicht-schema-relevante normale
Änderungen zu. Restore-Prüfquellen werden zudem als identische reguläre
100644 Git-Blobs inklusive Modus geprüft, nicht nur anhand der Objekt-SHA.
Keine alte Schutzassertion abgeschwächt oder entfernt. Kein echter
Wiederherstellungslauf und keine produktive Mutation.
