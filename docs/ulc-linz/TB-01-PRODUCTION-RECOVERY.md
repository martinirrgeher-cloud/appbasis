# TB-01A/B – exakte V2-Produktionsquellbasis nach bereits signierter ANW-05A-Veröffentlichung

**SOURCE ONLY: kein Deployment, kein Provider-, SQL-, Rechte-, Secrets- oder Backup-Schreibzugriff.**

## Befund am 13. Dezember 2026

Der erste TB-01-Produktivlauf [49119325094](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49119325094) stoppte im lesenden V2-Quellnachweis mit `ULC RELEASE V2 STOP: maintenance cannot change workflows, protected tests, policy or runtime`. Build, Worker-Upload, Trafficwechsel und Signierung dieses fehlgeschlagenen Laufs wurden **nicht** ausgeführt.

Der V2-Runner hatte die vorherige signierte Cloudflare-/GitHub-Live-Baseline bereits unabhängig gelesen und bestätigt, bevor er die Quellfolge ablehnte. Die letzte signierte Produktionsquelle ist ANW-05A-Policy #935, Commit `117c12bf6016ee0fa68e8ef24031de9b0c245ed6`, geschützter Production-only-Lauf [49113041766](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49113041766). Dieser Lauf ist **nicht** durch die ältere ANW-04-SHA `0576c410…` zu ersetzen. Die Live-Quellidentität ist vor jedem künftigen Release erneut zu verifizieren.

## Einmalige, unveränderliche Source-Abstammung

Seit genau dieser signierten Quelle liegen folgende bereits geprüfte und separat gemergte Squashes in `main`:

1. **B30 #936:** `2973eea8b43107b4b6dbbc0cc442aaac9068b740` – exakte zwölf historische Stage-/Release-Operator- und Testpfade.
2. **TB-01A/B #934:** `477f298f672a1533987a56cfda16979ffa2b7213` – exakt fünf Runtime-/Test-/K03c-Paritätspfade.
3. **TB-01 Policy #938:** `2df40100f026838df44b9fd4b371778102f21d3d` – exakt vier kontrollierte Policy-, Test- und Dokumentationspfade.
4. **Nur die separat geprüfte, eng begrenzte Quellenkorrektur dieses PRs.**

Die Zulassung akzeptiert nur diesen linearen Verlauf ab dem tatsächlich signierten ANW-05A-Stand. Sie verifiziert jeden exakten PR, den final reviewten PR-HEAD, sämtliche Änderungen, die grüne PR-/Main-CI und die für B30/TB-01 nötigen besonderen Sicherheits-/K03c-Build-Nachweise **erneut live**. Die ursprüngliche strengere Zulassung für alte Baselines bleibt unverändert erhalten. Jeder zusätzliche oder vertauschte Commit, abweichende Datei oder fehlende Nachweis muss STOP auslösen.

## Vor einer neuen gesonderten Production-Freigabe

Pflicht bleiben: unverändertes GitHub-Deployment-Receipt, echter Cloudflare-100%-Worker, korrekte Worker-Origins, Stage/Prod-DB-Isolation und Hyperdrives, Auth-HMAC, aktuelles Neon-Schema, bestehendes frisches K2-EU-Backup, unabhängige Main-CI, geschützte Umgebung `m4-dr`, erster Workflow-Lauf sowie **neue ausdrückliche Production-GO**. Gesamtrisiko ist CRITICAL, keine Herabstufung.

Kein alter Workflow-Rerun und kein manueller Cloudflare-/SQL-Eingriff. Testversion wird nicht zusammen mit Produktion verändert.
