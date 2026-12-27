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
