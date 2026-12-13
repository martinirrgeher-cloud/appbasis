# TB-01A/B – Source-only Vorbereitung der Produktionszulassung

Stand: 13.12.2026. **KEIN Deployment, keine Datenbank-, Provider-, Rechte-, Secrets- oder Backupänderung.**

## Anlass

Die letzte signierte Produktion wurde mit ANW-04 aus dem Commit `0576c410dacbbbe73c37178f07c9fc39ac8e245b` veröffentlicht. Der bereits gemergte TB-01A/B-Quellstand ist unveränderlich durch `477f298f672a1533987a56cfda16979ffa2b7213` identifiziert. Ob Main-CI, PR-CI und Review bei einer späteren Freigabe gültig sind, ist **jedes Mal erneut live** gegen die exakten GitHub-Commits, Checks und Runs nachzuweisen; ein dokumentierter früherer Status ist keine Freigabe. Die V2-Produktionszulassung erkennt bislang ausschließlich die unmittelbar nachfolgenden B28/ANW-05A/B29/Policy-Änderungen an, nicht die anschließend bereits gemergten Source-only-B30- und TB-01A/B-Pakete.

Wir **verwenden den bestehenden Production-only-V2-Runner** und schaffen keinen neuen Workflow. Es wird nur eine eng begrenzte, zusätzlich belegte Quellabstammung geprüft.

## Vorgeschriebene unveränderliche Quellkette

1. B28 #931: `cadafa0e775a61b0d5af829dac96f075e452fe09`.
2. ANW-05A #933: `7670200757aea7c4f13c52b4d54df215f82e5283`.
3. B29 #932: `3ce052c782c868e53b8aa445dbd71dbd2e06b3b4`.
4. ANW-05A Policy #935: `117c12bf6016ee0fa68e8ef24031de9b0c245ed6`.
5. B30 #936: `2973eea8b43107b4b6dbbc0cc442aaac9068b740`.
6. TB-01A/B #934: `477f298f672a1533987a56cfda16979ffa2b7213`.
7. **Nur** der vorliegende separat reviewte Source-Policy-Squash – ohne Runtime-/Provider-Schreibzugriff.

Jeder Zwischenschritt braucht strikte lineare Abstammung, exakte GitHub-PR-Identität, unveränderte End-HEAD-Reviews, erfolgreichen PR- und Main-CI-Nachweis. B29 behält den eigenständigen K03c-Dual-Bundle-Nachweis; B30 die bestehende Permanent-Release-Source-Security-CI; TB-01A/B seinen eigenen K03c-Nachweis. Historische Signaturen bleiben unverändert.

## Freigabe

Die Gesamtänderung bleibt **CRITICAL**, keine Freigabe durch grüne Offline-Tests allein. Das tatsächliche Production-V2-Preflight muss weiterhin das neueste signierte Live-Receipt, Cloudflare-Version, korrekte Worker-Origins, unveränderte Auth/Hyperdrives, Isolierung Stage/Prod, Rechte/Neon70, frisches bestehendes K2-Backup und exakte Main-CI unabhängig und live **lesend** prüfen. Jede Abweichung führt zu STOP vor Provider-Schreibzugriff. Erst nach unabhängigem PR-Review, Source-Merge, Main-CI und **gesondertem TB-01A/B PRODUCTION GO** darf ein neuer geschützter Production-only Workflow-Dispatch erfolgen.

Nicht wieder alte B30-entfernte Stage-/kombinierte Workflows starten. Stage-Release separat.
