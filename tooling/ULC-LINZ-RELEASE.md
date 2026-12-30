# ULC Linz – verbindlicher Release- und Rollback-Betrieb

**Aktualisiert 15.12.2026 (AP8, Source-only).** Diese Anleitung ersetzt den früher hier beschriebenen gekoppelten Stage→Production-Workflow `ulc-linz-worker-release.yml`. Dessen historischer Freigabeweg wurde in B30 stillgelegt. Ältere T-/K-/B-Runbooks und signierte Nachweise bleiben historische Belege, aber sind **keine aktuellen Startanleitungen**.

## Zwei getrennte dauerhafte Operatoren

| Ziel | GitHub Actions | Wirkung |
| --- | --- | --- |
| Test / Stage | [ULC Linz – Testversion aktualisieren](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-stage-worker-update.yml) | B31: **RELEASE** des geprüften aktuellen Main-Workerstands in Stage oder **ROLLBACK** auf die unmittelbar vorherige signierte, nachweislich kompatible Stage-Version. Keine Production-Änderung. |
| Produktiv | [ULC – Produktivupdate (Production only, geschützt)](https://github.com/martinirrgeher-cloud/appbasis/actions/workflows/ulc-linz-production-only-release.yml) | Release-V2: geprüfter aktueller Main-Worker in Production, getrennt von Stage. **Kein implizites Stage-Deployment.** |

Kein Release durch Merge, Push oder diese Dokumentation. Jeder Provider-Write erfordert sein eigenes ausdrückliches Betreiber-GO und die tatsächliche geschützte GitHub-Environment-Freigabe. **Keine Deployments ohne Freigabe.** Nach fehlgeschlagenem Upload oder Trafficwechsel nicht wiederholen: Cloudflare-Liveversion und GitHub-Receipt zuerst lesend abgleichen.

## Produktionsrelease – aktueller Ablauf

1. Fachliche Änderung einschließlich vollständiger relevanter Tests als geprüften PR, erforderlicher unabhängiger Review auf **exaktem letzten PR-HEAD** (CRITICAL; AP20 nur nach nachgewiesener Policy-Aktivierung für FAST/STANDARD mit exakt gebundenem Scope-Beleg), grüner PR-CI; technisch kontrollierter Squash-Merge nach `main` und erneute Main-Push-CI.
2. Die bestehende V2-Admission liest den **tatsächlich letzten signierten Produktions-Receipt**, die aktuelle Worker-Version und den gesamten Diff seit diesem SHA. Sie prüft PR-/Review-/CI-Nachweise und Risikostufe. **Kein alter `current.json`-Pin und keine historische Runbook-Version als aktuelle Live-Quelle verwenden.**
3. Erst danach Production-only-Workflow **auf `main`** einmalig starten: `confirmation=ULC-PRODUCTION-ONLY-APPROVED`, geschützte Umgebung `m4-dr`, separater Betreiberentscheid. Vor Cloudflare-Writes: Live-Origin/-Bindings, Auth, Preview-Isolation, mindestens ein frisches signiertes K2-Backup (48 h), Datenbank-/Rollen-/Schema-Lesebereitschaft.
4. Eine neue Worker-Version ohne Traffic hochladen, vor Umschaltung erneut prüfen, dann exakt geprüfte Version zu 100 % auf Production schalten; Readback/HTTP-Smokes und erfolgreichen GitHub-Deployment-Receipt dokumentieren. Praktische Funktionsabnahme separat.
5. Stage bei Bedarf **anschließend** mit eigenem B31-Stage-RELEASE und separater Freigabe spiegeln. Keine produktiven Personen-/Trainingsdaten, Secrets oder Backups in Stage kopieren.

**Keine SQL-Migration, Rechte-/ACL-Änderung, Secret-Rotation, Hyperdrive-/Neon-/R2-Konfigurationsänderung, Datenlöschung oder Restore-Promotion über diesen Worker-only-Release.** Diese Vorgänge benötigen eigene Sicherheits- und Betreiberfreigaben.

## Kumulierte Wartung und geschützte Source-Admission

B32 und die späteren Wartungspakete (B42, TEST-01–07, F1/F2) haben historische Operatoren und Prüfpfade konsolidiert. Die frühere B32-Sperre bezog sich auf den damaligen Quellstand und ist kein aktueller pauschaler Blocker. Der F2-Produktivabschluss ist in [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7749233103) dokumentiert.

Für jeden weiteren Release gilt weiterhin: den tatsächlichen letzten signierten Receipt und Provider-Livezustand lesen, den vollständigen heutigen Main→Live-Diff inklusive Löschungen, PR-Reviews, GitHub-Workflow-Nachweisen und Risikogates gegen die aktuelle V2-Admission prüfen. Bei nicht zugelassenem Diff STOP; keine pauschale Ausnahme, keine Testabschaltung, kein erfundener Live-Pin. Ein früheres F2-GO autorisiert keinen späteren Release.

Den tatsächlichen Main-Branch-Schutz live prüfen; die unabhängigen Source-/CI-/Review-Prüfungen des Release-Runners bleiben erforderlich. Stage ist separat freizugeben und zu verifizieren.

### AP12 – einmalige kumulierte Recovery nach Run 50498061619

Der fehlgeschlagene Lauf bleibt gesperrt. Der signierte Receipt `8644775682` aus Run `50150942525` belegt den Worker `686cde6fc670fd22f627dbdb11dd51bccfbff2e7`. Der Abgleich #1011 (`6b778225fac98965d0186da29846462e1bf488b2`) bildet nur den Startpunkt für die folgenden acht Squashes und genau einen Recovery-Squash. Die allgemeine Wartungsgrenze bleibt unverändert.

- Je PR gelten dessen eigener Diff und die damaligen CI-, Risiko- und gegebenenfalls Policy-Läufe. Der Runner prüft die vollständigen Git-Bäume und die Risikomanifeste von #1011, #1005 und #1013 bis #1019. Die SQL-Datei von #1016 gehört ausschließlich zum gepinnten Testbestand. Für #1019 bleibt die geschützte UI auf den geprüften Tree beschränkt.
- Nur #1017 und #1018 dürfen in dieser Kette die beiden schweren PR-Jobs als übersprungen ausweisen. Bei #1017 scheiterte der Review auf einem überholten Commit am Kontingent. Ausschließlich der genaue Markdown-Diff mit den beiden ursprünglichen Bot-Belegen und ohne Reviews oder Inline-Kommentare fällt unter die Dokumentationsregel. Das ist kein Review-PASS. Für #1018 ist der erfolgreiche Review belegt.
- Der abschließende PR von `codex/ap12-release-recovery` darf nur die sechs vorgesehenen Tooling-, Test- und Runbook-Dateien ändern. Der Review des exakten PR-HEAD, sämtliche PR-Gates einschließlich Source-Policy, Tree-Gleichheit, Squash direkt nach #1019 und erfolgreiche Main-CI bleiben Pflicht.
- Der gesamte Diff ab dem ausgelieferten Worker bleibt **CRITICAL**. Nur nach separater Freigabe gilt im Production-only-Workflow auf `main` die Bestätigung `ULC-PRODUCTION-ONLY-APPROVED:<vollständige neue Main-SHA>` mit der frisch verifizierten SHA des Recovery-Squash. Jede Abweichung stoppt die Zulassung. Die geschützte Umgebung, Backup-, Live-, DB-, Origin- und Traffic-Prüfungen bleiben verbindlich.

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

### AP5.1 Nachweis ohne neuen Upload / ohne Trafficwechsel (17.12.2026)

Run 50142685368 hat die geprüfte Version ae5dbeac-c586-45fa-be6e-2222f77125f0 bereits zu 100 % geschaltet, anschließend HTTP 500 beim ersten LIVE-Smoke erhalten, keinen Receipt geschrieben. Betreiber-Fachabnahme 10/10 PASS. Der ausschließlich manuelle, geschützte Receipt-only-Workflow prüft den originalen signierten V23-Baseline-Receipt, alle fünf unabhängigen AP5.1-Quell-Squashes, die exakte neue reine Tooling-Policy, Originalrun und SHA256-gepinnten Actions-Journal (inkl. erfolgreichem Upload, fehlgeschlagenem Traffic-/Smoke-Schritt und übersprungener Signierung), aktuelle Deployment-ID, alte/neue unveränderte Bindings, Stage-Version, Origins, Auth-HMAC, V24-DB/ACL, Originalbackup und frisches Backup. Zwei vollständige, strikte LIVE-Prüfungen mit 401/403 und aktuellem Canary/Browsersource sind zwingend. Keine Ausnahme für HTTP 500 bei Receipt-only. Ausschließlich GitHub-Deployment-Receipt für **tatsächlich veröffentlichten** SHA 686cde6fc670fd22f627dbdb11dd51bccfbff2e7 schreiben, getrennten Reconciliation-Source-SHA speichern. Kein Worker-Upload, kein Deploy, keine DB-, Rollen-, Secret- oder Stage-Mutation. Keine gefälschte Erfolgsmeldung für den gescheiterten Originalrun. Spätere Releases müssen den tatsächlich publizierten SHA als Live-Baseline beibehalten; nur die separat vollständig geprüfte, eng gepinnte Tooling-Policy darf als Quell-Admission-Anker dienen. Vollständiger kumulativer Diff bleibt geprüft. Teilweise angelegter Receipt ist STOP; nicht blind erneut signieren.

### Verbindliche Migrationsreihenfolge und Rollout-Smoke

**AP10-Migrations-GO-Gate:** Bei genau einem neuen ULC-Lifecycle-Migrationsappend mit unveränderten bisherigen SQL-Dateien und Produktions-Overlay muss der bestehende PostgreSQL-CI-Job auf dem exakten freigegebenen Source-SHA zusätzlich den Schritt `AP10 verify migration readiness against last signed Worker (isolated PostgreSQL)` tatsächlich mit einem ausgeführten Candidate-Test bestanden haben. Der Nachweis `AP10 isolated readiness and authenticated protected HTTP` bindet den letzten bot-signierten Live-Source, Receipt-ID, Candidate-SHA, exakte SQL- und Schemaquellen-Digests und den Digest des erfolgreichen Testberichts. Ein grüner Job mit `no schema-source changes`, ein übersprungener Test, der historische Negativtest oder ein alter Receipt sind kein Migrationsnachweis. Vor dem Database-GO muss der Betreiber diese Werte mit dem aktuellen signierten Live-Receipt, dem exakten zu migrierenden Source-SHA und der tatsächlich vorgesehenen SQL-Datei abgleichen. Fehlt der Nachweis oder ist der alte Worker inkompatibel: STOP, zuerst eine separat freigegebene Kompatibilitätsbrücke oder einen gesondert geprüften Migrationsplan. Andere Owner, mehrere neue Migrationen und veränderte Alt-SQL benötigen einen separaten exakten Rehearsal-Nachweis. Diese Prüfung deckt drei echte Produktions-Readiness-Module sowie die exakten archivierten alten/neuen Canonical-Worker mit realer lokaler Authentifizierung auf isoliertem PostgreSQL ab. Sie prüft anonyme Zugriffsverbote, erzwungenen Passwortwechsel, berechtigte Modulzugriffe, persistierte synthetische Trainingspläne vor/nach der Migration und beim kompatiblen Rollback sowie verweigerte Funktionärsschreibrechte und Gruppenzugriffe. Der historische V23-Worker auf V24 muss auch einen Anmeldeversuch fail-closed ablehnen; das ist ausdrücklich kein erfolgreicher Login. Sie vergleicht vorhandene Rollen, Rollenmitgliedschaften, Default-ACLs, Schema-/Tabellen-/Spalten-/Routine-ACLs, RLS/Policies und Trigger-Metadaten vor/nach der Migration und wiederholt danach die Alt-Readiness. Der historische V24-Test enthält eine synthetische nullable Spalte als Positivkontrolle und absichtliche ACL-Drift als Negativkontrolle. Die Fixture bildet die am 18.12.2026 lesend erfassten effektiven V24-Tabellenrechte der Anwendungsrolle in expliziten Gruppen nach; kein pauschales GRANT und kein Owner-Login im Worker. Sie ist kein vollständiger Produktions-ACL-/Hyperdrive-Readback, kein Live-Rollback und keine Freigabe neuer Objektberechtigungen. Neu angelegte Objekte erfordern einen eigenen überprüften Rechte-Nachweis; unbekannte Baseline-Tabellen stoppen die Fixture, bis deren Rechte geprüft sind. Die folgenden vollständigen Kompatibilitätsanforderungen bleiben verbindlich; kein automatischer DB-GO oder Provider-Write. Die manuelle Migrationsfreigabe außerhalb des Repositorys wird nicht technisch erzwungen. Für eine technische Erzwingung wäre ein gesondert freizugebender dedizierter Datenbankoperator mit gesperrtem regulärem DDL-Zugriff, unabhängiger SHA-/SQL-/Receipt-gebundener Freigabe, frischem Backup, Vor-/Nachprüfungen und getrenntem Break-glass-Pfad erforderlich. Kein solcher privilegierter Ausführungspfad wird hier eingerichtet.


Tabellenvermehrende oder andere inkompatible Migrationen **nie** allein auf Basis einer erfolgreichen Candidate-DB-Probe migrieren. Vor jedem DB GO alte signierte Source auf bisherigem Schema **und** auf exakter isolierter Zielstruktur einschließlich tatsächlicher Readiness-Prädikate, ACLs, Trigger und geschützter Routen testen; neue Source auf Zielstruktur testen. Kompatibilitätsnachweis separat dokumentieren (pure `assertMigrationFirstCompatibility` validiert die Nachweisfelder, ersetzt keine realen Tests und führt keine DDL aus). Bei FAIL zuerst separat geprüfte Worker-first-Kompatibilitätsbrücke, die altes und neues Schema strikt akzeptiert, live testen und signieren. Erst danach DB GO. Kein Aufweichen der Tabellenzahl, ACL- oder Auth-Prüfungen. Vorab Rückfallkompatibilität nachweisen, sonst kein blindes Rollback. Bei neuer Traffic-Umschaltung darf ausschließlich der bekannte generische fail-closed JSON HTTP 500 innerhalb der bestehenden begrenzten 16 Durchläufe den Stabilitätszähler auf null zurücksetzen; nie als PASS werten. Unbekannte Antworten, 2xx auf geschützten URLs, falsche Canary oder Binding-Drift bleiben STOP. Zwei aufeinanderfolgende vollständige strikte Nachweise zwingend. Bei weiterhin FAIL nach Trafficwechsel erst read-only Reconciliation; kein erneuter Upload.

## AP9 – Regelbetrieb und Störung (Source-Vertrag)

- Täglichen Origin-/Stage-Isolationsaudit und K2-Upload-Evidenz prüfen. Warnung bei >26 h, kritisch wenn kein origin-gepinnter neuer Upload innerhalb 48 h nachweisbar ist. Erfolgreicher Preflight oder erneute Verifikation eines alten Objekts setzt das Alter nicht zurück. GitHub-Run-Evidenz ist kein aktueller R2-Objekt-Readback und kein garantierter RPO. Kontinuierliche Uptime und Alarmzustellung bleiben separat nachzuweisen. Den bestehenden Tagesplan vorerst nicht verdichten; Kosten und Benachrichtigungseinstellungen gesondert beurteilen.
- Bei App-Ausfall zuerst kanonischen Host, Login-/Health, aktuelle 100-%-Version und Providerstatus lesend kontrollieren; bei DB-Ausfall beide Hyperdrive-Ziele und Neon prüfen, keine Rollen-/Secrets-Änderung auslösen. Bei Backup-Fehler letztes wirklich gespeichertes Archiv und Ursache ermitteln, nicht blind rerunnen oder überschreiben.
- Der erfolgreiche echte isolierte Offline-Restore vom 14.12.2026 (Run 49394744144) bleibt gültige Evidenz mit seinen dokumentierten Grenzen. Offline-Restore nutzt ausschließlich das bestehende geschützte Verfahren, keine Neon-Writes, keine Veröffentlichung. Aktuelles Schema, Dauer, Daten-/ACL-/Löschabgleich gesondert nachweisen; kein automatischer Restore oder Promotion. RPO 24 h und RTO 4 h sind Zielwerte, keine SLA. Quartalsweise und nach wesentlichen Schemaänderungen Restore-Nachweis prüfen.
- Der historische T23-Rollback-Workflow ist **kein aktueller allgemeiner Produktiv-Rollback**. Nicht starten. Vor einem notwendigen Rollback exakten letzten signierten Receipt, aktuelle Liveversion, kompatibles geprüftes Vorgängerartefakt, aktuelle Schema-/Rollen-/Auth-Kompatibilität und unveränderte Stage/Bindings nachweisen. Separates Betreiber-GO erforderlich; wenn kein nachgewiesener sicherer Pfad existiert STOP, kontrollierten Forward-Fix vorbereiten. Niemals Datenbank-Backups als Worker-Rollback einspielen.
- Bei Sicherheitsvorfall Incident und Nachweise ohne personenbezogene Inhalte oder Geheimnisse erfassen, zuständigen Betreiber informieren und gezielte Maßnahmen separat freigeben. Branch-Schutz/Environment-Schutz und Zustellung der Betriebsalarme müssen mit Betreiberrechten verifiziert werden. Keine automatische Lösch-, Rechte-, Secrets- oder Retention-Änderung. Vorhandenes Lösch-/Restore-Promotion-STOP und Information von Betroffenen ohne App-Zugang bleiben gültig.


## AP14 – einmalige Worker-first-Zulassung (V24)

- Exakt der signierte AP17-Produktiv-Receipt `8708433480` (Run `50656280260`, Source `5bb76c007605af96de4ee36a51198511144e1465`) und die zwei direkten Squashes #1027 (`5ac857ba9d3884b3a67e2cbb12995f5626348aa5`) sowie der separat geprüfte Policy-PR `ap14/worker-release-policy` sind zulässig. Keine andere App-Änderung, keine generische Erleichterung der CRITICAL-Klassifizierung. Der Runner prüft beide exakten PR-Head-Reviews, PR-/Main-CI, komplette Git-Bäume und Inventare, unveränderte AP14-App-Tree und die bisherige AP13-Owner-/Readiness-Prüfung.
- Nur nach gesondertem Produktions-GO: `ULC-PRODUCTION-ONLY-APPROVED:<vollständige aktuelle Main-SHA>` im geschützten Production-only-Workflow. Alle Backup-, Auth-, Origin-, Live- und Traffic-Gates bleiben unverändert. Kein SQL, keine Rechteaktivierung; canonical V24 bleibt unverändert. V25-Kandidat unter `apps/ulc-linz/proposals/ap14/` bleibt ausdrücklich nicht aktiviert.
- V25 separat vorbereiten: kanonische Owner-/Inventar-Zulassung, echte isolierte Alt-/Neu-Worker-Kompatibilitätsprüfung und produktive Readiness/Backup-Evidenz, anschließend eigenes DB-GO. Kein blindes Rollback nach der Rechteaktivierung.

### AP15 Worker-first release (V25 → V26)

The exact signed predecessor is the AP14 Worker receipt 8711345243. Only the V25 source squash #1029, AP15 source squash #1030, and a single independently reviewed policy-only squash on `ap15/worker-release-policy` are admitted. Each predecessor requires exact-head review, PR gates, Main CI and complete reviewed-tree equality. The final policy also requires those gates and SHA-specific operator confirmation. The reviewed AP15 application tree cannot drift. Risk remains CRITICAL.

Worker deployment requires read-only verification of the existing V25 76-table database, both Irrgeher capabilities, and absence of both AP15 tables. No migration or ACL changes are executed by this Worker release. V26 requires a separate migration admission, ACL and privacy validation, isolated migration and restore proof, and separate operator approval. K2 V26 restore support must be completed before database activation.

#### AP15 V26 database activation – separate from Worker release

Worker-first is already in production on V25 (source `06f9fb925fdeb4672247888287c79a6b071463ba`, run 50760867740, receipt 8721472156, Worker `a3efe11d-a003-4878-a76a-3a9d9916979b`). No database writes were made. The V26 proposal remains outside the canonical V24 reconstruction manifest and automatic migration executor. Pin the AP15 compatibility contract and exact SQL, ACL and privacy-overlay digests. This change only extends K2 metadata admission for the exact 78-table restore, still permitting the historical layouts; it is not DB GO, a production ACL proof, a privacy reconciliation or restore-promotion authority.

Before V26: require independently reviewed exact-head source and green CI, current signed Worker/receipt and V25 role/permission/schema binding, fresh encrypted K2 backup of the 76-table predecessor and verified isolated restore, exact approved owner/runtime/backup roles, no AP15 objects, and a disposable PostgreSQL rehearsal of the exact DDL, runtime/backup ACL, data-integrity and 78-table K2 structure. No staging/production credential crossover. The backup minimum check rejects partial/drifted AP15 pairs and other 77/78+ table targets; the stronger restore probe verifies the complete historical owner/fence/profile/distance contract as well as both new tables. Restore ACLs are deliberately omitted and must not be inferred from its successful result.

Separate DB GO only after those gates: atomic exact migration and separately reviewed least-privilege ACLs (no public privileges, grant options, existing object ACL changes or new roles), bound to the verified production endpoint. Stop on any drift/error; no retries without actual state verification. Read back 78 tables, exact structure, runtime/backup privileges and predecessor invariants before functional acceptance. After activation run a new encrypted backup and isolated restore for 78 tables; no restore promotion or Worker rollback without explicit schema-compatibility and privacy approval.

### AP18 Kalender – einmalige kritische V26-Admission

Nur der exakt bereits geprüfte Kalenderstand (PR #1036, Zwischen-HEAD
`10d27a74400e48483ef314236849a85c0b3fe855`, vollständiger Kalender-App-Tree
`a5fe755fef51100137ee950cdb1ab5a57b9e9486`) darf mit der separat freigegebenen
Admission im selben PR kombiniert werden. Die Policy bindet den tatsächlichen
letzten signierten AP15-Receipt 8721472156 / Run 50760867740 / Source
`06f9fb925fdeb4672247888287c79a6b071463ba` und die vier exakten Main-Squashes
#1032–#1035. Bei abweichendem Live-Receipt oder zusätzlichem Main-Commit STOP.
#1032 behält den echten unabhängigen Bot-Review. #1033–#1035 haben keinen
solchen Review; ausschließlich die gepinnte Einführung und vollständige
Entfernung der zwei temporären Workflows sowie der exakte Current-Gate-Diff
werden als historische, im finalen Review gesondert zu prüfende Netto-Null
Workflow-Änderung zugelassen. Kein genereller Review-Verzicht, keine
nachträgliche PASS-Markierung. Retained PR refs, vollständige Trees, Modi,
Inventare, PR-Gates und Main-CI bleiben Pflicht, inklusive fehlender
Review-/Kommentar-Einträge auf genau diesen drei historischen PRs.

Der kombinierte finale #1036 benötigt einen authentischen unabhängigen
Codex-Bot-Report ohne Findings auf exaktem finalem HEAD, CI/Risk/K03c und
Source-Policy-PASS; vollständige PR-/Squash-Tree-Gleichheit und Main-CI.
Nur die genau festgelegten Policy-Dateien dürfen sich gegenüber dem
geprüften Kalenderstand ändern. Risk bleibt CRITICAL. Die V26-Prüfung
verlangt exakt 78 bestehende Tabellen mit Owner-Inventar, historischen
V24/V25-Fences und Profilen, beiden AP15-Tabellen mit exakter Struktur,
Runtime-/Backup-ACLs, Irrgeher-Capabilities und aktivem Kalender-Guard.
Kein SQL-Apply, Rollen-/Secret-Wechsel, Stage-Deploy oder Provider-Write
durch Source-Admission. Live-Receipt, origin, geschützte Umgebung und
Backup-Gates bleiben unverändert. Production-only-Workflow ausschließlich
auf frisch verifiziertem `main` mit
`ULC-PRODUCTION-ONLY-APPROVED:<vollständige Main-SHA>` nach separatem GO.
Nach erfolgreichem Release praktische Trainer-/Administrator-Abnahme;
keine automatische Branch-Löschung oder Archivierung.

### AP18 – einmalige Wiederaufnahme eines nachweislich hochgeladenen Workers

Der ursprüngliche AP18-Lauf hat den read-only Preflight (V26), Build und
Upload bestanden, ist jedoch vor dem Traffic-Switch bei einem erneuten
Versions-GET gestoppt. **Kein Rerun, kein erneuter Upload, kein manueller
Trafficwechsel.** Der gesondert geprüfte Recovery-Policy-Squash muss direkt
auf dem tatsächlichen AP18-Source-Squash liegen und ausschließlich die exakt
definierten Policy-Pfade verändern. Original-PR-Gates, echte Codex-Reviews
beider PRs, Main-CI, Recovery-Source-Policy-Main-CI, vollständige Trees und
signierter AP15-Receipt bleiben zwingend.

Nur einmalig auf geprüftem Main mit separat erteiltem
`ULC-AP18-RECOVERY-APPROVED:<vollständige Recovery-Policy-Main-SHA>` im
bestehenden Production-only-Workflow / Environment `m4-dr`. Kein Build oder
Upload; der Runner prüft den gescheiterten Originalrun, das unveränderliche
Actions-Artefakt (Archiv-Digest und vollständiges uploaded-only Journal),
aktuell aktive Vorgänger-/Stage-Version, bestehende exakte Version samt
Bindings und Original-Build-SHA, frisches K2-Backup, V26 und Origin-Fences.
Bei irgendeiner Abweichung oder erneutem HTTP 404 STOP. Nur die geprüfte
bereits vorhandene Version darf danach zu 100 % umgeschaltet werden; zwei
strikte LIVE-Nachweise und separater Receipt folgen. Der Receipt bindet den
tatsächlich aktiven AP18-Source-SHA, nicht den Recovery-Policy-SHA. Der
gesonderte Policy-SHA wird als überprüfter Admission-Anker dokumentiert,
niemals als deployed Worker ausgegeben. Kein Write außerhalb dieses
Traffic-Switchs und des zugehörigen GitHub-Receipts. Keine Schema-, Rechte-,
Secrets-, Stage- oder Provider-Konfigurationsänderung.

Auch bei anschließenden regulären Releases bleibt V26 zwingend: Der
verifizierte tatsächliche Live-Source-SHA des signierten Receipts (nicht
dessen Policy-Anker) muss durch eindeutige Git-Ancestry mit dem originalen
AP18-Source-Squash verbunden sein. Jeder danach signierte App-Release
behält die exakte 78-Tabellen-/ACL-/Owner-/Kalenderprüfung bei. Eine
unbekannte oder mehrdeutige Ancestry stoppt den Operator. Keine implizite
Freigabe einer weiteren Schema-Version oder additiven Migration.

### V27 athlete access and role change — source preparation, NOT admitted

The machine-readable candidate is
[athlete-module-access/compatibility.json](../apps/ulc-linz/proposals/athlete-module-access/compatibility.json).
V26 remains the accepted production runtime; V27 (81 tables) is a separate
CRITICAL, worker-first/additive-overlay activation. The K2 source now includes
the exact V27 restore fingerprint. `tooling/ulc-linz-v27-release-readiness.mjs`
provides source verification and a read-only target/ACL preflight; it has no
deployment, credential or migration authority and never returns release
authorization. See the candidate README for the required exact-source review,
role separation, predecessor backup, independent Worker and database GO and
post-activation restore evidence. A distinct retention authority must be
verified or the activation stops. Do not select a historical AP15/AP18 mode
to deploy V27; a separately reviewed exact-SHA policy is still required.

### V27 protected retention database separation (candidate only)

The protected lifecycle harness resolves two existing, independently approved Hyperdrives on the exact production database: application login/session cleanup and the dedicated protected retention login. It does not create or reconcile either binding and refuses fallback or a shared database role. Provisioning the non-owner retention login, configuring its protected URL secret, and applying per-owner grants require separate operator approval. Review the source-only plan in `tooling/ulc-linz-v27-protected-acl.mjs`: runtime SELECT/INSERT, backup SELECT, protected retention SELECT/UPDATE/DELETE on the two expirable V27 histories and SELECT only on the reservation. Existing owner grants are separate; the plan never executes SQL. The public Worker must not receive the retention secret or binding. Run the exact read-only V27 pre/post ACL and structure checks before any release admission. No production role, secret, migration or provider change is authorized by this source candidate.

### V27 athlete permissions – exact Worker-first admission (PR #1038)

The only first release candidate is the direct squash of PR #1038
(`athletenrechte-source`) over the reviewed AP18 recovery policy
`daacf4d06594dc6c8a1f81fff210a73b2152daac`. The real live baseline is
the signed AP18 receipt 8770927282, not the policy commit. The previously
reviewed V27 tree stays intact outside the exact release-policy inventory.
New independent review of the **final PR head**, complete PR CI including
source policy, risk, K03c, and push/main CI are mandatory. No ordinary
release fallback. The SHA-specific Production Worker GO remains mandatory.

Before Worker release, independently provision and approve the dedicated
protected retention login, existing-table grants and separate Hyperdrive
using the source-reviewed ACL plan; no public Worker retention binding is
added. The release preflight only reads the provider and database,
including separate login identity, exact V26 78-table owner/structure,
historical AP18/calendar/VideoLab/profile checks, role and effective ACL,
and existing K2 backup. It rejects early/partial V27 schema, missing
or excessive retention grants, wrong origin and role collision. A
successful Worker release records the signed V27 Worker source with schema
V26. Existing workflows must not automatically apply V27.

The migration is a distinct operator stage. Verify the signed Worker
receipt, immutable migration and ACL hashes, exact V26 state, encrypted
backup and successful isolated restore, and a separate
`ULC-V27-MIGRATION-APPROVED:<exact Worker source SHA>`. The source-only
migration planner does not execute SQL or authorize a database/provider
mutation. Apply the reviewed SQL and grant plan atomically only via a
separately approved migration procedure. Verify exact V27 81-table
structure, owner, roles and ACL, backup/restore and functional acceptance
before normal releases resume. No automatic rollback or V26 fallback once
V27 has been activated; subsequent signed Worker receipts carry the V27
source lineage and require the exact V27 database state.


V27 review correction: the canonical Worker and K2/Release now share
`apps/ulc-linz/worker/v27-schema-contract.ts`. V26 needs an absent V27
overlay; V27 needs the same exact catalog fingerprint, owner and runtime
ACL in every protected runtime query. Arbitrary 81 tables, partial schema,
disabled reservation trigger and extra/missing grants are rejected.
The existing real-role PostgreSQL E2E constructs the canonical production
runtime on V26 and V27, plus negative paths. This test is intentionally
part of the existing required CI, not an additional workflow. For future
schema overlays, verify the Worker-first runtime on the predecessor and
target in this same real-role test before independently reviewing admission.


## AP20 – Review-Risiko getrennt von Release-Risiko

Der auf Main erst nach unabhängiger Abnahme und explizitem Merge-GO wirksame AP20-Vertrag erlaubt zusätzliche **noncritical** direkte und kumulierte Quelländerungen mit einzigem authentifizierten, strikt vor Merge unverändert erstelltem Owner-Scope-Kommentar, erfolgreichem append-only GitHub-Status-/Workflow-/Job-Nachweis ohne weitere Owner-Ereignisse, exaktem Base/HEAD/Blob-Inventar, unabhängiger Git-Tree- und PR-/Main-CI-Verifikation sowie mechanischer Vollblob-Strukturprüfung (benannte Text-/Spacing-Scopes, gemischte UI bleibt kritisch) und konservativer Patch-Prüfung. Kein unabhängiges Review für diese FAST-/STANDARD-Segmente. Der Runner muss dieselben Policy-, Recorder- und Workflow-Dateien bereits im vorhergehenden Main-Tree nachweisen; kein rückwirkender Einsatz und keine Selbstbefreiung bei Policy-Einführung. Mischpakete mit Sicherheits-/Auth-/SQL-/Policy-Änderungen bleiben unabhängig zu prüfen. Review- und Release-Risiko sind getrennt: eine kumulierte, unabhängig geprüfte AP20-Quellwartung + noncritical App-Änderung bleibt als Ganzes beim bestehenden CRITICAL-Releaseprozess mit exaktem SHA-GO. Reine Policy-Wartung ist kein auslieferbarer Worker-Release. Alle früheren geprüften Ketten, unabhängigen Review-Nachweise, CI, Live-/Auth-/Origin-/DB-/Backup-/Restore-/Traffic-/Receipt-Gates unverändert; siehe [AP20-Vertrag](../docs/ulc-linz/AP20-REVIEW-POLICY-CANDIDATE.md).

**Alternativer unabhängiger Nachweis:** Für den generischen post-V27 App-/Quellwartungspfad kann der Betreiber einen tatsächlich unabhängig erstellten Codex-Chat-Review auf exakt PR/Base/HEAD persönlich im GitHub-Kommentar bestätigen und über dessen ID/Hash im exakten Squash-Commit versiegeln. Ab AP20-Aktivierung wird zusätzlich das eindeutige Owner-Ereignis im vorhandenen Recorder belegt. Enger Initial-Bootstrap ausschließlich #1048; kein Review-Verzicht für die Policy selbst. Details und verbleibende Herkunfts-Vertrauensgrenze im [AP20-Vertrag](../docs/ulc-linz/AP20-REVIEW-POLICY-CANDIDATE.md). Sonder-/Migrations-/Recovery-Pfade und alle sonstigen Release-Gates unverändert.


### AP20.2 (Source-Kandidat, noch keine Aktivierung)

Review-Risiko und Release-Risiko getrennt; [risikobasierter v3-Nachweisvertrag](../docs/ulc-linz/AP20-2-RISK-BASED-REVIEW.md). Bestehende Release-Klassifizierung, SHA-GO, CI, signierte Receipts und alle DB-/Provider-/Schutzgates bleiben unverändert. Kein reiner Policy-Release; unabhängige Abnahme, separater Merge und v3-Live-Erstanwendung vor Nutzung.

### Generische, unabhängig geprüfte UI-Komposition (Source-Kandidat)

Keine Sonderfreigabe für ein bestimmtes Feature oder eine PR-Nummer. Änderungen an der zentralen `worker/ui.ts` bleiben im AP20.2-Reviewvertrag geschützt. Nach tatsächlicher unabhängiger Review des exakten PR-HEAD, vollständiger PR-/Main-CI und SHA-gebundener Operatorfreigabe kann Release V2 reguläre UI-Komposition zulassen: passende benannte Imports aus nicht geschützten UI-Modulen, korrespondierende einzelne HTML-/CSS-/Script-Template-Einbindungen und zusätzliche statische Dialog-Schaltflächen im bestehenden Überlaufmenü. Die vollständigen übrigen Shell-Zeilen und bestehenden Einbindungen bleiben unverändert. Der Runner prüft beide unveränderlichen Git-Blobs, reguläre Dateimodi und Gleichheit des vollständigen Review-/Squash-Tree-Inventars. Ein AP20-Waiver ersetzt keinen unabhängigen Nachweis hierfür.

Einzelne Squashes und begrenzte post-V27-Ketten werden unterstützt; inklusive einer unabhängig geprüften Quellwartung nach bereits gemergter UI-Komposition. Jede Teilstrecke muss ihre eigenen Nachweise erfüllen. Ohne Quellwartung bleibt die reguläre STANDARD-Risikoklassifizierung erhalten; mit Quellwartung bleibt die Gesamtkette CRITICAL. Andere geschützte Dateien, Rechte, Authentifizierung, Datenbank, Secrets, Provider, Workflows und Löschungen werden nicht zugelassen. Keine Änderung der Review-Policy, kein reiner Tooling-Release und keine Aktivierung ohne unabhängige Abnahme, separaten Merge und explizites Produktions-GO.

### AP24 / V28 – einmaliger Abschluss für den Einzelbetreiber

* Source: Finalisierungs-PR auf dem bereits geprüften AP24-Main-Stand; bestehende CI (inklusive exaktem neuen kompiliertem Worker auf V27, V28 und isoliertem Restore), Source Policy, Risikoprüfung und für die kritischen Änderungen unabhängiger Review. Erst danach separater Source-Merge. Kein neuer Workflow.
* Operative Zulassung bleibt bis zur gesondert geprüften Anpassung des bestehenden Production-only-Controllers STOP. Vor dem späteren produktiven Worker-Start: vorhandenen K2-Workflow für ein verschlüsseltes V27-Release-Backup auf dem finalen Main-SHA und den vorhandenen netzisolierten Restore verwenden. Bestehende Production-only-Freigabe mit SHA-spezifischem GO, Worker zuerst bei weiterhin 81 Tabellen. Keine DDL und kein Stage-Deployment durch diesen Ablauf.
* Erst nach signiertem Live-Worker-Nachweis und eigener Migrationsfreigabe: unveränderte V28-DDL und exakter V28-ACL-Plan, danach Lesekontrolle (82 Tabellen, Fingerabdruck, Runtime- und Retention-Rechte), fachliche Abnahme der Modulrechte sowie erneutes K2-Backup und Offline-Restore. Bei Abweichung STOP; keine automatische Rückstufung oder Wiederherstellung.
* Die archivierte GitHub-Attestierung bleibt für ihren ursprünglichen Worker gültig. Sie signiert nicht die neuen Bytes. Der neue Worker nutzt die bestehende kompilierte CI-Verifikation und den kanonischen signierten Live-Release-Nachweis. Keine weitere separate Attestierungsrunde; der isolierte Restore bescheinigt weder ursprüngliche ACL-Parität noch vollständige Acht-Owner-Löschung.

### AP24 V28 Worker-first / cumulative review recovery (Source candidate)

This section and its modules are a **source-only preparation**. The generic
V28 admission fence remains unchanged. Neither the review-scope command nor
any isolated, checkpoint, or report validator grants Worker, migration, or
restore-promotion permission.

1. For a corrective PR on the current Main, invoke the read-only
   `node tooling/ulc-linz-production-only-review-recovery-scope.mjs <PR_NUMBER>`
   with a complete clean checkout of its exact HEAD, `GITHUB_REPOSITORY`
   bound to the repository, and an authorized read-only `GH_TOKEN`.
   It validates the latest canonical signed deployment receipt, every prior
   linear squash, its retained reviewed tree, all applicable PR checks (including historical canonical path applicability and unique PR lifetime on a reused HEAD) and the
   corresponding Main CI, and all bounded review inventories. It reports
   the exact cumulative base, candidate HEAD/tree and obligations. Historical
   negative or unknown Recorder states remain negative or unknown. Every
   historical top-level finding and non-clean Recorder state is accounted for.
2. The independent reviewer must review the full cumulative range and
   substantiate every obligation on the corrected candidate. The original
   report contains one `ulc-cumulative-review-recovery:v1` marker with exact
   base/head/tree/scope digest, PASS, no open findings and explicit individual
   dispositions. Its authenticity must be validated by the existing
   independently reviewed owner-confirmed external review contract (including
   immutable squash pin and protected Recorder evidence), not by the marker
   itself. The scope validator only checks exact identity and completeness.
3. The existing required CI includes the exact dedicated
   `ap24-v28-release-controller` branch in the isolated compiled HTTP matrix.
   A changed Worker must earn new positive V28 delegation grant/revoke,
   tenant denial, negative predecessor and noncanonical-owner checks, and
   restored revision/ACL/tenant parity. The isolated JS file digest and
   canonical JS-manifest digest are distinct; the protected release build
   must match the latter. No historical signature is transferred.
4. Before any Worker-first upload, the existing explicit K2
   `release_checkpoint=true` backup on exact reviewed Main and the isolated
   restore of that exact run-scoped immutable key must be verified within
   48 hours. A daily backup, unrelated checkpoint, 82-table restore, stale
   or foreign run is rejected. Original ACL and source row parity are not
   inferred from the real K2 restore.
5. The existing protected production-only runner contains a dedicated
   Worker-first lane, restricted to the exact controller PR/merge, signed
   V27 predecessor, complete cumulative external review and owner SHA-specific
   Production GO. It checks V27 structure/ACL, absence of both V28 markers,
   the exact checkpoint and tested JS manifest before upload and traffic.
   The authenticated Cloudflare version/modules readback must confirm the
   actual executable bytes before traffic and again before receipt signing.
   Missing provider read permission or mismatched bytes stops the lane;
   a partially uploaded version is never treated as live. The signed
   Worker-first receipt explicitly leaves the database on V27 and blocks
   generic subsequent releases. A later separately reviewed V28 migration
   controller requires its own current signed Worker receipt and checkpoint/
   restore; no historical Worker fallback or restore promotion.

Current source candidate does not implement or authorize migration.
No new provider secret, workflow dispatch, deployment, or SQL execution
is authorized by these source changes.

**AP24 Worker-first preflight predecessor-source correction.** The V27
compatibility manifest and original verifier remain immutable and reject current
V28 workflow bytes in the generic V27 lane. The authenticated V28 Worker-first
lane instead verifies the original manifest digest, all 21 historical pins
(including the exact archived V27 lifecycle workflow), and the separate fixed
digest of the reviewed current V28 lifecycle workflow. It then executes the
same V27 read-only schema, integrity, effective role, retention and column/ACL
checks in preflight and again at upload, traffic and receipt boundaries. The
ordinary CI executes this actual predecessor-source entrypoint, including
mutation and SQL/ACL negative cases. Controller-only changes trigger the existing
canonical bundle workflow as well. No runtime, DDL, ACL, provider permission,
or migration change is authorized by this correction.

**AP24 Worker-first GitHub REST budget.** Four full authenticated source-plan
reconstructions remain mandatory: preflight, immediately before upload and
traffic, and before the signed receipt. The non-mutating build reuses the
private same-run preflight plan; immediate upload readback reuses the freshly
verified upload plan. The main/worktree, live baseline, provider, database and
checkpoint fences at the write boundaries remain intact. The complete plan
must match the preflight plan. Before preflight completes and immediately
before upload and traffic, the authenticated GitHub core rate-limit response
must cover the remaining bounded history walks and reserve for other calls,
including receipt publication. Insufficient or unavailable quota stops before
the next provider write. This reserve is sized for the actual history length;
it is not a guarantee against unrelated clients consuming shared quota or
secondary rate limits. No retry, token substitution, historical evidence
weakening or automatic migration is introduced.

### AP24 V28 – separater, einmaliger Migrationscontroller (Source candidate)

Der Worker ist bereits mit Receipt 8953015900 (Run 52704783537,
Source e403e5352fb7ab70b34062951ec50ee724271d4e, Version
199e680e-77af-413f-b969-c9f9a50a2150) auf V27 live. Der neue
Controller ist ausschließlich eine Schema-Aktivierung: ein unabhängig
CRITICAL-geprüfter Squash auf exakt diesem Worker-Stand, vollständige
PR-/Main-CI und Source Policy, Owner-Kommentar/Recorder/Squash-Pin,
frisches verschlüsseltes V27-Release-Checkpoint-Backup und Offline-Restore
auf dem neuen Controller-Main. Keine Änderung des Worker-Bundles,
keine neuen Workflows, keine neue Secret- oder Rollenprovisionierung.

Erst nach separatem persönlichem DB-GO über den bestehenden geschützten
Production-only-Workflow mit
`ULC-V28-MIGRATION-APPROVED:<exact-controller-main-SHA>`: Live-Receipt,
tatsächliche Worker-Bytes, Stage-Isolation, Produktionsursprung,
Runtime-/Retention-Rollen, V27-Integrität/ACL und Backup-/Restore-Bindung
erneut prüfen. Die bestehende Migration 0027 und der unveränderte
least-privilege V28-ACL-Plan werden in *einer* PostgreSQL-Transaktion
unter der gebundenen Owner-Verbindung ausgeführt. Vor COMMIT: exakt 82
Tabellen, gepinnter Katalog, Tenant-FK, effektive und direkte ACLs,
keine bestehenden ACL-/Owner-Änderungen und keine Delegationsdatensätze.
Bei Fehler Rollback bzw. bei nicht bestätigtem Verbindungs-/Commit-Ergebnis
UNKNOWN; kein automatischer Retry. Nach COMMIT wird der Runtime-Readback,
die unveränderte Provider-Version und der geschützte HTTP-Smoke geprüft.
Ein Ausfall nach COMMIT ist kein Rollback: die Logmarke
`V28 MIGRATION COMMITTED` ist maßgeblich; ohne Receipt nur lesende
Statusklärung. Die getrennte bot-signierte Migrationsevidenz ersetzt
**nicht** den Worker-Receipt und gewährt keine Worker-Schreibberechtigung.

Nach erfolgreichem Receipt: fachliche Abnahme der individuellen
Athletenrechte und aktuelles V28-K2-Backup samt Offline-Restore auf
82 Tabellen. Keine Legacy-Rückschaltung oder Restore-Promotion. Die
vollständige Erasure-Verifikation bleibt offen; die generische
Next-Worker-Release-Zulassung bleibt absichtlich gesperrt, bis deren
eigener V28-Nachweisvertrag die separate Migrationsevidenz akzeptiert.

### AP24.1 – reguläres V28-Worker-Update (Source-Kandidat)

Der separate signierte V28-Schema-Receipt und der signierte tatsächliche
Live-Worker bleiben unabhängig. Beim ersten Update ist der Schema-Controller
der Quellanker; danach der jeweils zuletzt signierte V28-Worker. Nur ein
identischer, linearer neuer Squash (oder höchstens drei lückenlos und einzeln nachgewiesene Squashes seit dem signierten Quellanker) mit exaktem PR-/Main-CI, Quellpolicy,
kanonischem JS-Nachweis, realem isoliertem Rechte-Test und dem nach AP20.2 erforderlichen Reviewnachweis wird zugelassen. Historische
AP24-Segmente werden nicht erneut kumulativ gelesen. Pro PR sind die Workflow-Inventare nach HEAD und Branch sowie historischer PR-Laufzeit gebunden; ein identischer HEAD eines geschlossenen Vorgänger-PR darf keinen fremden CI-Nachweis liefern. Auch ein reiner Controller-Fix nach einem noch nicht ausgelieferten Worker-Squash braucht alle eigenen Review-, Main-/PR-CI- und kanonischen Nachweise; ohne kumulierte Worker-Änderung keine Freigabe. Der Betreiber bestätigt
bei Änderungen am Worker, an ausführbaren Modul-/Core-Abhängigkeiten oder bei CRITICAL-Risiko die isolierte Fachabnahme **vor** Merge und Deployment durch die eigene Zeile
`ULC V28 FACHABNAHME PASS: <vollständiger geprüfter PR-HEAD>` im einzigen authentifizierten Owner-Review-Kommentar.

Vor jedem späteren Produktivschreibschritt: aktueller SHA-spezifischer GO,
exakte 82 Tabellen, unveränderte V27/V28-Fingerabdrücke und ACLs,
passendes frisches K2-Backup plus isolierter Restore auf demselben Main,
exakte kanonische JS-Hashes und Provider-Readback. Kein Schema- oder
ACL-Update, keine Migration, keine Stage-Promotion, kein Legacy-Rollback.
Reguläres V28-Update: höchstens vier Squashes, gemeinsame Grenze für Abstammung und REST-Budget. Je Segment maximal eine Review-Lane (externer Review oder AP20), konservative Obergrenze 37 REST-Aufrufe; der vollständige AP20-Statusbestand wird pro frischem Plan einmal gelesen und am Ende erneut geprüft. Planobergrenze 224, verbleibende Reserven 752 (Preflight), 498 (Upload), 256 (Deploy); erster Plan plus Preflight-Reserve 976 von regulär 1.000 Core-Aufrufen. Die aktuelle Quote wird live geprüft; paralleler Verbrauch kann weiterhin zum sicheren STOP führen. Der V28-Datenbankpfad prüft den vollständigen 82-Tabellen-K2-Vertrag, nicht die historische V27-Integrität.
Der historische, unveränderte Owner-Review #1080 trägt einen abweichenden abschließenden Review-Titel. Ausschließlich dieser SHA-/Kommentar-/Hash-gebundene Bericht wird unter Erhalt aller übrigen Review- und Recorder-Prüfungen anerkannt. Neue Owner-Berichte verlangen weiterhin die kanonische eigenständige REVIEW PASS-Zeile. Die Recovery-CI muss die echten bereits gemergten Segmente #1079/#1080/#1081 mit derselben Source-Planfunktion ausschließlich lesend vor dem Merge nachvollziehen; keine Provider-/DB-Schreibrechte oder Release-GO. Der neue Pfad wird erst nach regulärer unabhängiger Source-Abnahme wirksam.
