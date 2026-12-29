# Wiederverwendbare Recovery-Attestierung (AP26.4c / AP24-V28)

Der bestehende manuelle Workflow bleibt auf geschütztes Main und die
Umgebung `m4-dr` begrenzt. Keine neuen Build-, CI- oder Deployment-Workflows.
Die historische Einzelartefakt-Prüfung und deren Signatur bleiben unverändert.

## Verwendung nach geprüftem Source-Merge

Im vorhandenen Workflow **ULC – AP26.4c existing recovery verification
attestation (NO DEPLOY)** Branch main auswählen. Eingaben aus dem aktuellen
GitHub-Stand übernehmen:

- `expected_head_sha`: exakt geprüfter Main-Commit
- `pr_number`: Nummer des offenen Kandidaten-PR
- `candidate_sha`: exakt geprüfter Kandidaten-HEAD
- `ci_run_id`: erfolgreicher CI-Run-ID (nicht die sichtbare Laufnummer)
- `artifact_id`: ID des vorhandenen Recovery-Artefakts
- `confirmation`: `ULC-RECOVERY-ATTEST`

Der Workflow prüft die GitHub-API-Daten, das vorhandene saubere Review,
den erfolgreichen exakten CI-Lauf/Versuch, die ZIP-Prüfsumme, alle Dateien,
Manifest, PostgreSQL-/HTTP-Recovery-Nachweise und die exakte signierte Aussage.
Er führt weder Kandidatencode noch Migrationen aus. Die Signatur bestätigt
isolierte Recovery-Kompatibilität, keine produktive Freigabe und keine
ursprüngliche Build-Provenienz. Der Einzelbetreiber bestätigt m4-dr einmal.

Die Implementierung ist für weitere Kandidaten mit bestehendem AP24/V28-
Nachweisformat wiederverwendbar. Andere Schemaübergänge benötigen einen
entsprechenden Nachweisvertrag, aber keine neue Artefakt-ID im Workflow.
Der alte AP24-Admission-Verbraucher bleibt bis zum separaten geprüften
Übergang unverändert; die Signatur allein aktiviert ihn nicht.
Bei späterer Verwendung muss der erwartete Binding-Datensatz aus unabhängig
authentifizierten CI-Daten stammen, niemals aus der zu prüfenden Signatur.

Lokale Prüfungen ohne Build oder Netzwerk:
```sh
python3 tooling/ulc-linz-production-only-recovery-attestation.test.py
python3 tooling/ulc-linz-production-only-recovery-attestation-reusable.test.py
```
