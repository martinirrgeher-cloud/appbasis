# ULC T52/T54 – geschützte Produktions-Vorprüfung (nur lesen)

**Umfang:** T54 wurde in der Testversion bereits fachlich abgenommen. Dieses einmalige Vorprüf-Gate soll den tatsächlich live laufenden T51-Produktiv-Worker, die unveränderte T52-v2-DB und das signierte T54-Stage-Release **direkt bei Cloudflare, Neon und GitHub** bestätigen. **Es erteilt keine Produktions-, Datenbank-, Rechte- oder Worker-GO-Freigabe.**

## Bedienung

GitHub Actions → **ULC Linz T54 – Produktiv-Vorprüfung (NUR LESEN)** → **Run workflow**, Branch **main**, keine weiteren Eingaben. Das Sicherheits-Environment `m4-dr` wird nur für die bereits geschützten **lesenden** Providerzugänge verwendet. Falls GitHub dafür eine Environment-Freigabe verlangt, ist das die Freigabe *zur lesenden Prüfung*, **nicht** zum produktiven Wechsel.

Die gemeinsame globale `m6-ulc-production-runtime-config`-Concurrency verhindert Überschneidungen mit den bekannten produktiven Releaseprozessen. Die Action läuft ausschließlich manuell, auf genau einem Main-SHA und beim ersten Laufversuch. **Kein Push-/PR-Autostart, keine Workflow-Inputs, keine neue Secret-Anlage, keine ausgeführte Sicherung.**

## Ausführbare Stop-Gates

- Aktueller GitHub-Main-HEAD entspricht dem Start-SHA; Main-Push-CI erfolgreich und vollständige Source-Provenance vorhanden.
- Letztes signiertes, botgeschütztes gemeinsames Release ist **T51**, der Live-Produktiv-Worker stimmt **exakt** mit dem GitHub-Deployment-Receipt überein. Historischer Beleg [T51 #48086219264](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48086219264), Prod UUID `004603d4-ffaa-4a4f-a9df-39a0224451dd`; tatsächliche Version wird **nicht blind als statisch gültig angenommen**, sondern live mit der letzten signierten GitHub-Evidence verglichen.
- T54 Stage ist **die wirklich aktive 100%-Version**, die im signierten [Stage Guard Recovery #48402559676](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48402559676) hinterlegt wurde. Das dokumentierte Stage-Run- und GitHub-Deployment-Receipt muss kryptografisch nachprüfbar zum vollständig rekonstruierten T54-Kandidaten passen.
- Originale, separate Stage- und Produktions-Worker, Subdomain/Routenidentität, Secret-Typen, getrennte Hyperdrives, ein zwingendes exakt signiertes Stage-`APPBASIS_BUILD_SHA` und einen – falls tatsächlich vorhanden – gültigen behaltenen Production-`APPBASIS_BUILD_SHA`, originaler Production-Better-Auth-HMAC und exakter Neon-Produktions-Origin müssen stimmen. **Achtung:** Production-T49/T51 hat bei `keep_vars=true` möglicherweise einen älteren `APPBASIS_BUILD_SHA`-Wert erhalten. Der maßgebliche Produktionsnachweis ist daher die **exakt live gebundene Worker-Version gegen das bot-signierte GitHub-Deployment-Receipt**, nicht die Gleichsetzung des behaltenen Plaintext-Build-SHA mit dem letzten Release-Commit. Stage-T54 muss hingegen mit dem signierten Stage-Receipt-SHA exakt übereinstimmen. Keine Secrets werden ausgegeben.
- K2: ein **bereits vorhandener**, erfolgreich abgeschlossener, höchstens 48 Stunden alter **verschlüsselter R2-EU-Backup-Upload mit echtem Quellnachweis** muss GitHub-run- und jobseitig durch den vorhandenen T41-Evidenzprüfer bestätigt sein. Kein neues Backup/Restore bei dieser Prüfung.
- Prod-App-Rolle `ulc_linz_application` liest in einer reinen PostgreSQL **READ ONLY**-Transaktion die reale Bestandslage: 70 Tabellen, Planrevisionen, T52 `set_details`/Constraint **fehlt noch**; eine bereits vorhandene, aber falsch typisierte/unvollständige Spalte oder ein ungültiges Constraint wird ausdrücklich als STOP erkannt (Existenz getrennt von Soll-Definition geprüft), `ulc_linz_exercise_option` SELECT/INSERT/UPDATE=true, **DELETE=false, TRUNCATE=false**. Kein fremder Organisationseintrag wird verändert oder als Fehler fehlinterpretiert.
- Live-GET für `/api/health`: HTTP 200; geschützte API-Endpunkte `exercise-catalog/options`, `training-plans`, `training-documentation` in **beiden** Workern anonym HTTP **401/403**, niemals 500 oder 200.
- Zum Schluss Main-SHA und beide 100%-Versionen erneut prüfen. Schon bei einem einzigen Abweichungsfall **STOP/FAIL**, keine partielle Migration, kein Worker-Rollback, kein automatischer Rerun.

## Nach PASS

Ergebnis ist **nur** `PASS_READ_ONLY_NO_RELEASE_AUTHORIZED`. Das anschließende Produktionsverfahren darf nicht durch den bisherigen `ULC Linz – Update veröffentlichen`-Workflow ersetzt werden. Vor Produktivsetzung ist ein **eigener separat freigegebener**, vollständig durch Source-CI, PostgreSQL-Test und unabhängiges Review geprüfter Migrations-/Worker-Operatorpfad erforderlich: T52 Schema-Expand, T51-kompatible Bridge, enges T54 DELETE-GRANT, finaler signierter T54 Worker mit erhaltenen T52-Sätzen. **T54→T51-Rollback ist wegen möglichem Datenverlust ausgeschlossen.**

Technisches Source-Paket: `tooling/ulc-linz-t54-production-readiness.mjs`, `tooling/ulc-linz-t54-production-readiness.test.mjs` und `.github/workflows/ulc-linz-t54-production-readiness.yml`. Zentrales Issue [#716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), Cutover-Sicherheitsvertrag `docs/ULC-LINZ-T54-PRODUCTION-CUTOVER.md`.

**Sicherheit:** Das Source-Merge alleine verändert keine Produktivdatenbank, Produktionsrechte, Cloudflare-Worker, Backups, Secrets oder Routen. Auch der Preflight selbst kann solche Änderungen nicht ausführen.
