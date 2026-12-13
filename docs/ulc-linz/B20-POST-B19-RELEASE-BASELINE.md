# B20 – kontrollierter B19-Checkpoint, ohne neue Release-Workflows

**Gültige Basis:** 13.12.2026; Main nach B19 `a06382b4652123adfd276ce9b081cbcc342231b2`.

## Warum

Die letzte tatsächlich signierte produktive Worker-Quelle ist B14.2
(`e323f86a276e83315c9121f21a00b2e4b5635b47`). Seitdem sind B16,
B17, B18 und B19 als geprüfte Wartungs-Squashes ohne Worker-Deployment
nach Main übernommen worden. B19 allein hat 28 alte Workflows,
7 überholte Tests und 5.663 Netto-Codezeilen entfernt.

Der bisherige B18-Quellvertrag akzeptiert genau drei Wartungs-Squashes
und eine echte App-Änderung. Nach B19 ist er nicht mehr erfüllbar.

## Einmaliger Ersatz, keine neue dauerhafte Prozessstufe

Der vorhandene Production-only V2-Runner akzeptiert einmalig einen
**signierten B14.2 Live-Receipt plus sechs Squash-Commits**:

1. B16 (#915), B17 (#918), B18 (#919), jeweils mit exaktem PR,
   Dateidiff, unabhängigem Review und erfolgreicher Main-/PR-CI.
2. B19 (#920), Main-SHA `a06382b4652123adfd276ce9b081cbcc342231b2`,
   PR-Head `664b560f3e33f15dbd44bf9812246e9ba41a6499`;
   dieser kryptografisch fixierte Commit bindet die komplette
   bereits nach Main gemergte 47-Datei-Bereinigung.
3. **Genau ein** separat geprüfter B20-Policy-Squash (**PR #921**, nicht dynamisch oder frei wählbar): Nur die fünf
   vorhandenen V2-Quell-/Testdateien und dieses Dokument dürfen sich
   ändern. Keine neuen oder gelöschten Workflows, SQL-Migrationen,
   App-Laufzeitlogik, Backups oder Cloudflare-Konfiguration.
4. **Genau ein echter, unabhängig geprüfter, sicherer App-Worker-Squash.**
   Keine nur kosmetische Scheinsource, kein test-only Release.
   Security-, Auth-, Router-, Permission-, Backup-, Restore-, SQL-
   und Secrets-Dateien sind weiterhin ausgenommen.

Jeder der fünf historischen Wartungs-Squashes muss seine eigene
PR-/Main-CI und einen unabhängigen HEAD-Review nachweisen. Der gesamte
Quellunterschied zur letzten echten Produktion wird weiterhin als
**CRITICAL** behandelt. Der finale Worker-Squash muss ausdrücklich
eine sichere App-Worker-Änderung enthalten.

**Unverändert verpflichtend:** die letzte echte Cloudflare-Version,
signierter GitHub-Deployment-Receipt, unabhängige Main-CI, Backup
jünger als 48 Stunden, Hyperdrive-/Auth-/Origin-Isolation,
separater geschützter `m4-dr`-Dispatch und ein tatsächliches
Production-GO. Dieses Paket stellt keine fiktive neue Live-Baseline her.

Nach einem künftig **wirklich** erfolgreichen und signierten
Produktivrelease ist die echte Live-Quelle wieder aktuell; die
normale V2-Ein-Squash-Regel gilt erneut. Dann können die einmaligen
B14.2/B18/B20-Abstammungsbrücken samt Tests endgültig entfallen,
ohne die Belege in der unveränderlichen GitHub-Historie zu löschen.

## Separater offener Origin-Befund

Der kanonische Produktiv-Worker
`appbasis-ulc-linz-production.martin-irrgeher.workers.dev` ist gesund.
Der historische `appbasis-ulc-linz.martin-irrgeher.workers.dev`
antwortet aber weiterhin mit HTTP 200: `SECOND_PUBLIC_ENTRY`.
Der read-only Audit bleibt deshalb FAIL, bis dieser zweite
Cloudflare-Einstieg nach gesonderter Betreiberfreigabe tatsächlich
deaktiviert oder kontrolliert umgeleitet wurde. Der Audit wird nicht
ausgeschaltet, um ein grünes Ergebnis zu erzwingen.

**B20 ist Source-only und bleibt bis zur ausdrücklichen Merge-Freigabe
ein PR. Kein Produktivdeployment, keine Provider-, Secrets- oder DB-Änderung.**
