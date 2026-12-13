# B32 – historische Preview-Operatoren gezielt stilllegen (Source-only)

**Baseline:** `8b93b54a28a746dec07ba7b408f9a4355da3d146` (13.12.2026), B31 Stage Release, signierter K04-Rollback und B31-Wiederherstellung technisch PASS; signierte v3/70-Preview-Prüfung. Das Paket ist **kein Release** und schreibt nichts an Cloudflare, Neon, PostgreSQL, Secrets oder Backups.

## Bereinigung

Die folgenden acht manuellen, funktionsspezifischen Einmal-Operatoren sind durch den aktuellen Stage-only-Operator bzw. die spätere Preview-Generation überholt; ihre historischen GitHub-Runs bleiben lesbar:

- `.github/workflows/ulc-linz-e6g-c3b-preview-adoption.yml`
- `.github/workflows/ulc-linz-e6g-c3c-preview-cutover.yml`
- `.github/workflows/ulc-linz-e6h-preview-parity.yml`
- `.github/workflows/ulc-linz-e7a5-preview.yml`
- `.github/workflows/ulc-linz-e7a6-preview.yml`
- `.github/workflows/ulc-linz-youth-v14-preview.yml`
- `.github/workflows/ulc-linz-youth-v15-preview.yml`
- `.github/workflows/ulc-linz-youth-v16-preview.yml`

Drei ausschließlich auf diese Workflow-Dateien bezogene Tests werden entfernt; fünf gemischte Tests behalten die echten Schema-/Migration-/Drift- und Fail-Closed-Prüfungen, während nur ihre entfallenen YAML-Vertragsassertions gestrichen werden. Zwei obsolete Einträge verschwinden aus `verify:adoption-contracts`. Der bestehende zentrale Retirement-Test verhindert das Wiederauftauchen aller acht Einstiegspunkte und kontrolliert den Erhalt der kritischen Operatoren.

**Bewusst erhalten:** B31 Stage-only Release/Rollback, Production-only Release, K2 Backup und Restore, geschützte Datenschutz-/Löschpfade, die D4-Preview-Bootstrap-/Push-Recovery-Wege, E6H-Preview-Runtime-Refresh und E7B9-Preview-Gesamtrecovery. Alle historisch relevanten Migrations-SQL-, Readiness-, Postgres- und Runtime-Tools bleiben unverändert. Spätere Löschung dieser Pfade nur nach separatem Aufruf- und Wiederherstellungsnachweis; insbesondere eine alte Workflow-Datei nicht mit einer notwendigen SQL-Migration verwechseln.

## Abnahme vor Source-Merge

- Kein aktiver GitHub-Workflow oder Root-/Workspace-Skript ruft die gelöschten Entry-Point-Dateien auf.
- `pnpm run verify:repo` inkl. Adoption-, Preview-Migrations- und Retirement-Verträgen; Quality Gate, Identity PostgreSQL E2E, Release-V2-Risiko, Review.
- Keine Stage-/Production-Deploys, Migrationen oder Provider-Writes; Source-Merge nur nach eigenständigem GO.
- Nettozeilen und entfallene Workflow-Dateien im finalen PR aus GitHub-Diff bestimmen, nicht aus dieser Vorabplanung schätzen.

## Weitere B32-Prüffälle (ausdrücklich **nicht** entfernt)

Alte manuelle T23-, K05-, Logout-/Class-A-Produktionspfade, K04/K05-Source-Policies und P05-PR-Checks: Die letzte signierte Produktion und aktuelle Quellkette müssen gegen ihre verbleibenden CI-/Recovery-Verträge abgeglichen werden, bevor deren Entry-Points stillgelegt werden. D4- und E4E-Einstiegspunkte können zusätzliche Rebuild-/Recovery-Funktionen besitzen. Keine pauschale Löschung aufgrund ihres Datums.
