# ULC Linz – verbindlicher Release- und Rollback-Betrieb

**Aktualisiert 15.12.2026 (AP8, Source-only).** Diese Anleitung ersetzt den früher hier beschriebenen gekoppelten Stage→Production-Workflow `ulc-linz-worker-release.yml`. Dessen historischer Freigabeweg wurde in B30 stillgelegt. Ältere T-/K-/B-Runbooks und signierte Nachweise bleiben historische Belege, aber sind **keine aktuellen Startanleitungen**.

## Zwei getrennte dauerhafte Operatoren

| Ziel | GitHub Actions | Wirkung |
| --- | --- | --- |
| Test / Stage | [ULC Linz – Testversion aktualisieren](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-stage-worker-update.yml) | B31: **RELEASE** des geprüften aktuellen Main-Workerstands in Stage oder **ROLLBACK** auf die unmittelbar vorherige signierte, nachweislich kompatible Stage-Version. Keine Production-Änderung. |
| Produktiv | [ULC – Produktivupdate (Production only, geschützt)](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml) | Release-V2: geprüfter aktueller Main-Worker in Production, getrennt von Stage. **Kein implizites Stage-Deployment.** |

Kein Release durch Merge, Push oder diese Dokumentation. Jeder Provider-Write erfordert sein eigenes ausdrückliches Betreiber-GO und die tatsächliche geschützte GitHub-Environment-Freigabe. **Keine Deployments ohne Freigabe.** Nach fehlgeschlagenem Upload oder Trafficwechsel nicht wiederholen: Cloudflare-Liveversion und GitHub-Receipt zuerst lesend abgleichen.

## Produktionsrelease – aktueller Ablauf

1. Fachliche Änderung einschließlich vollständiger relevanter Tests als geprüften PR, unabhängiger Review auf **exaktem letzten PR-HEAD**, grüner PR-CI; technisch kontrollierter Squash-Merge nach `main` und erneute Main-Push-CI.
2. Die bestehende V2-Admission liest den **tatsächlich letzten signierten Produktions-Receipt**, die aktuelle Worker-Version und den gesamten Diff seit diesem SHA. Sie prüft PR-/Review-/CI-Nachweise und Risikostufe. **Kein alter `current.json`-Pin und keine historische Runbook-Version als aktuelle Live-Quelle verwenden.**
3. Erst danach Production-only-Workflow **auf `main`** einmalig starten: `confirmation=ULC-PRODUCTION-ONLY-APPROVED`, geschützte Umgebung `m4-dr`, separater Betreiberentscheid. Vor Cloudflare-Writes: Live-Origin/-Bindings, Auth, Preview-Isolation, mindestens ein frisches signiertes K2-Backup (48 h), Datenbank-/Rollen-/Schema-Lesebereitschaft.
4. Eine neue Worker-Version ohne Traffic hochladen, vor Umschaltung erneut prüfen, dann exakt geprüfte Version zu 100 % auf Production schalten; Readback/HTTP-Smokes und erfolgreichen GitHub-Deployment-Receipt dokumentieren. Praktische Funktionsabnahme separat.
5. Stage bei Bedarf **anschließend** mit eigenem B31-Stage-RELEASE und separater Freigabe spiegeln. Keine produktiven Personen-/Trainingsdaten, Secrets oder Backups in Stage kopieren.

**Keine SQL-Migration, Rechte-/ACL-Änderung, Secret-Rotation, Hyperdrive-/Neon-/R2-Konfigurationsänderung, Datenlöschung oder Restore-Promotion über diesen Worker-only-Release.** Diese Vorgänge benötigen eigene Sicherheits- und Betreiberfreigaben.

## Kumulierte Wartung und geschützte Source-Admission

B32 und die späteren Wartungspakete (B42, TEST-01–07, F1/F2) haben historische Operatoren und Prüfpfade konsolidiert. Die frühere B32-Sperre bezog sich auf den damaligen Quellstand und ist kein aktueller pauschaler Blocker. Der F2-Produktivabschluss ist in [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7749233103) dokumentiert.

Für jeden weiteren Release gilt weiterhin: den tatsächlichen letzten signierten Receipt und Provider-Livezustand lesen, den vollständigen heutigen Main→Live-Diff inklusive Löschungen, PR-Reviews, GitHub-Workflow-Nachweisen und Risikogates gegen die aktuelle V2-Admission prüfen. Bei nicht zugelassenem Diff STOP; keine pauschale Ausnahme, keine Testabschaltung, kein erfundener Live-Pin. Ein früheres F2-GO autorisiert keinen späteren Release.

Den tatsächlichen Main-Branch-Schutz live prüfen; die unabhängigen Source-/CI-/Review-Prüfungen des Release-Runners bleiben erforderlich. Stage ist separat freizugeben und zu verifizieren.

## Historische Belege und Datenschutz

- [B31 Stage-Release/Rollback](../docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md), [B15 Release-V2](../docs/ulc-linz/B15-RELEASE-V2.md), [B32 Retirement](../docs/ulc-linz/B32-LEGACY-PREVIEW-OPERATOR-RETIREMENT.md) und [B33 Vertragsabgleich](../docs/ulc-linz/B33-CONTRACT-CONSOLIDATION.md).
- `releases/ulc-linz/current-live.json` und `releases/ulc-linz/production-only/current.json` enthalten **historische Release-Referenzen**, keine belastbare aktuelle Provider-Live-Aussage.
- Datenschutzinformation: öffentlich unter `/datenschutz` und über die Anmeldeseite verlinkt; **kein automatischer E-Mail-Rundversand**. Für Eltern/Betroffene ohne App-Zugang bleibt eine geeignete gesonderte Information nach DSGVO zu prüfen und nachzuweisen. Historische T02-Entwurfs- und T10-GO-Nachweise bleiben aus Integritätsgründen unverändert; siehe [T11-Statusentscheidung](../docs/ULC-LINZ-T11-LIVE-RELEASE.md).
- GitHub-Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) ist die zentrale technische Übergabe.

**Dieses Runbook bewirkt keine Produktionsfreigabe.** Eine Dokumentationsänderung verändert weder Cloudflare, Neon, PostgreSQL, Backup, Secrets, Rollen noch Runtime.

## Standardpfad: Migration zuerst, Worker danach (additive Spalten v1)

- Bestehender geschützter Production-only-Operator; keine neue Action und keine SQL-Ausführung im Worker-Release. Vorab separat genehmigte, versionierte ULC-Migration mit Backup und dokumentierter Live-Nachprüfung.
- Für **neue nullable Spalten ohne Default** auf gewöhnlichen eigenen ULC-Tabellen: exakt eine neue Migration im nächsten Owner-Schema (ab v24), unveränderte bisherige Migrationen und andere Owner, genau ein unabhängig geprüfter Squash. Im selben PR eine neue Datei `apps/ulc-linz/release-admissions/vNN.json` mit `version: 1`, `kind: "ulc-additive-column-v1"`, `fromSchemaVersion`, `toSchemaVersion`, `migrationPath` und SHA-256 der exakten SQL-Datei als `migrationSha256`. DDL: `ALTER TABLE public.ulc_linz_... ADD COLUMN ... <type>;` (ein bis zwanzig Spalten, einfache Typen; kein IF NOT EXISTS, Default, Schreib-/Rollen-/Rechte-/Security-SQL).
- Die Admission leitet die betroffenen Spalten selbst aus der strengen SQL-Grammatik ab, vergleicht den vollständigen Owner-Manifest-Append, den gesamten Reviewed-/Squash-Tree und tatsächlichen Git-Diff; unabhängige PR-/Risk-/Main-CI und Review bleiben Pflicht. Auth, geschützte Runtime, Workflows, Release-Policy, bestehende Migrationen, Löschungen und fremde Owner bleiben gesperrt.
- Der unveränderte Production-only-GO schützt die Aktivierung. Vor Upload werden mit dem **bestehenden nicht-owning Produktions-App-Login** die alten ACL-/Origin-/Backup-Gates und die exakte vorhandene V23-Distanzstruktur sowie die neuen Spalten (Typ, Nullable, ohne Default/Identity/Generated, minimale erforderliche Spaltenrechte) in einer READ-ONLY-Transaktion geprüft. Der geprüfte Migrationsplan bleibt an die private Release-Preflight-State gebunden. Kein frei definierbarer SQL-Probe-Text aus Manifesten.
- V1 ist bewusst kein pauschaler Freibrief für neue Tabellen, Indizes, Constraints/Trigger, Rechte, Änderungen bestehender Objekte oder komplexe SQL. Diese benötigen weiterhin eine eng geprüfte kritische Zulassung. Das bereits separat migrierte, unabhängig geprüfte komplexe VideoLab V23 ist der einmalige exakt auf den signierten AP5/AP7-Live-Receipt, PR #1002 und die diese Policy einführende Review-Kette beschränkte Übergang. Nach dem nächsten signierten Receipt ist der Bootstrap nicht mehr anwendbar.

Ausführbare Schema-Generator-/Owner-Vertragsdateien sind nur als exakter Versionsinkrement/SQL-Pfad-Append zulässig. Keine generelle Freigabe von Tooling-Tests, geschützten Release-Tests oder Änderungen an bestehenden exakten VideoLab-/T29-K2-Tabellen.

Historische P02/P04/K2-Rehearsals verwenden den eingefrorenen V23-Owner-Präfix erst nach exaktem Abgleich des aktuellen Manifests mit dem separat gepflegten Privacy-Inventar. Der operative historische P04-Preview-Plan bleibt unverändert streng auf seinem echten Manifest. K2 prüft zusätzlich nach den historischen Negativfällen alle späteren aktuell registrierten SQL-Dateien im isolierten CI-PostgreSQL. Das aktuelle Privacy-Inventar bleibt versions- und vollständig ownergebunden.

## AP5.1 V24: einmalige kritische Migration-first-Zulassung

- Nur signierter V23-Produktiv-Receipt 8614605535, exakt gesquashter PR #1004 und dieser separat unabhängig geprüfte Policy-Squash; vollständige Diff-/Tree-/PR-/Main-CI-Prüfung. Kein genereller CREATE TABLE/ACL-Freibrief, keine SQL-Ausführung im Worker-Operator.
- Vor V24 separat freigeben: frisches verschlüsseltes Post-V23-Backup mit geprüftem Restore-Nachweis, exakte SQL-Datei `0023_ulc_linz_permission_profile_catalog.sql` (Blob 32b468e9deaa27f2365569a149e85ae9bc309dd7), Verantwortlichenentscheidung zu Actor-/Freitext-/Versionsaufbewahrung. Transaktionale Migration auf exakt neondb; vorher 75 Tabellen und V23-Distanzbeweis, nachher 76 Tabellen, exakte Seedvorlagen/Constraints/PK/ACL und unveränderte bestehenden Rechte sowie V23. Keine DDL-Freigabe durch diesen PR.
- Vor Worker-Upload: unveränderte bestehende Origin-, Auth-, ACL-, Backup- und Review-Gates plus exakte V24-Tabellenstruktur, V23-Distanzbeweis, neondb_owner, Runtime SELECT/INSERT ohne Änderungs-/Lösch-/Grant-Rechte, Backup SELECT, keine weiteren ACLs/RLS/Spalten-ACLs. Der neue Worker muss zur tatsächlich installierten Owner-Migration passen. Normale künftige Worker-Releases gegen dieses V24-Schema verwenden dieselbe strenge 76-Tabellenprüfung; die allgemeine Spalten-Lane bleibt auf gewöhnliche nullable Spalten beschränkt.
- Nach Upload/Traffic-Switch zusätzlich unauthentifizierten Rollenvorlagen-Endpunkt und Browser-Session-Reset verifizieren; V24-DB-GO und Production-GO separat. Keine automatische Löschung, Restore-Promotion oder rechtliche V24-Freigabe.

### AP5.1 K2 Offline-Restore-Recovery

K2 archive und `pg_restore` verwenden absichtlich `--no-acl`. Die PostgreSQL-Standardrechte geben wiederhergestellten Funktionen PUBLIC EXECUTE. Die strenge Strukturprüfung verlangt jedoch die veröffentlichten VideoLab-Funktionssperren. Nur im netzlosen, kurzlebigen Offline-Container werden die sieben fest gepinnten PUBLIC-EXECUTE-Sperren vor der unveränderten Strukturprüfung rekonstruiert. Keine Rollenübernahme, keine Rechteerweiterung, keine Live-/Neon-/R2-Schreiboperation, keine Behauptung ursprünglicher ACL-Parität. Der aktuelle V23-Produktiv-ACL-Nachweis (7/7 gesperrt) ist separat zu dokumentieren. Eine negative Prüfung bleibt STOP. Vor DB-GO tatsächlichen erneuten Restore auf dem exakten Backup nachweisen. Die einmalige AP5.1-Zulassung prüft für diesen zusätzlichen Recovery-Squash auch den exakten bereits geprüften #1007-Policy-Squash, dessen CI/Review/Tree, und den eng begrenzten Recovery-Diff.

### AP5.1 Datenschutzentscheidung und Wartung

Betreiber-Fachfreigabe `AP5.1 DATENSCHUTZ GO` vom 17.12.2026: siehe [AP51-ROLLENVORLAGEN-DATENSCHUTZ-20261217.md](../apps/ulc-linz/privacy/AP51-ROLLENVORLAGEN-DATENSCHUTZ-20261217.md). Keine erweiterte technische Lösch-/DB-/Providerfreigabe. Der private, owner-only Wartungspfad ist standardmäßig read-only und bindet eine spätere separate Apply-Freigabe an den exakten Vorschau-Digest, die Vereinsgrenze und aktuelle Revision. Keine App-Rechteänderung, kein neuer Workflow, keine automatische Ausführung. Auch die separat geprüfte Datenschutz-Source-Kette ist auf die exakten AP5.1-, Policy- und Recovery-Squashes beschränkt.

### AP5.1 V24 Worker-Übergangs-Recovery (17.12.2026)

Fehlversuch 50136613090: signierter V23-Worker verweigert bei 76 Tabellen bereits Runtime-Initialisierung (HTTP 500 statt 401/403; exakt alte `isUlcCurrentSchemaAccepted`-/T54-Zählgrenze). Der vorherige V24-DB-GO war erfolgreich; der alte Worker ist deshalb beeinträchtigt. Kein Upload/Traffic-/Receipt-Schritt wurde erreicht. Kein automatischer DB-Rollback, kein DROP, kein blindes Wiederholen. Einmalig ausschließlich fünfter exakt überprüfter AP5.1-Squash nach #1009; vorher signierten V23-Receipt, exakte V24-DB-/ACL-Probe, frisches Backup, ursprünglichen fehlgeschlagenen read-only Preflight und übersprungene Upload/Traffic/Receipt-Schritte beweisen. Nur beim **alten** Worker und den bereits festgelegten fünf geschützten URLs zusätzlich exakt dessen JSON-`INTERNAL_ERROR` HTTP 500 als blockierten Zugriff akzeptieren (nicht als Gesundheitsnachweis). Kein 2xx, Redirect, beliebiger 500, HTML oder 502/503. Health/Browserquelle, Auth-Secret, Origin-/Binding-/Stage-Fences, separate GO und unveränderte Upload-/Traffic-Fences weiterhin Pflicht. **Neuer Worker:** unverändert zwei vollständige LIVE-Nachweise mit 401/403, neuer Canonical-Canary, Rollenprofil- und VideoLab-API, Browser-Marker. Keine Signierung bei FAIL. Die Ausnahme kann nach dem nächsten signierten Receipt nicht wiederverwendet werden. Frühere V23-Version nicht blind gegen V24 zurückschalten. Künftige tabellenvermehrende Migrationen zuerst mit echter Alt-Worker-Kompatibilitätsprüfung und ggf. Worker-first-Brücke planen.
