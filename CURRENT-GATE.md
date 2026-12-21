# AppBasis – Current Gate

## AKTUELL: ULC Linz – AP18 (21.12.2026)

- **Operative Aufgaben, Abnahmen und offene Restrisiken:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Main-SHA, CI, Review und reale Release-Identität vor Freigaben live prüfen.
- [AP15 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7910794498): V26, 78 Tabellen, Fachabnahme und isolierter Offline-Restore PASS.
- AP18: historische PRs und Issues konsolidiert; [Branch-Inventur abgeschlossen, Löschung zurückgestellt](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7915722660). Keine Branch-Löschung.
- [Gruppenbezogene Kalenderrechte](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7911075253) offen; #513 erhalten. Sicherheitskritische Umsetzung und Abnahme separat.
- [Erhaltene Sicherheitsreste](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7914775284) und [historische Featurekandidaten](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7914804017) bleiben maßgeblich; #969 separat prüfen.
- [AP9 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7850520260) im reduzierten Umfang: V24-Backup/isolierter Restore und manuelle Session-Prüfung PASS, externes Monitoring gestrichen.
- [AP10 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7852002560) im reduzierten Umfang: AP10.6 source-only, AP10.7 gestrichen, keine technische Branch-Schutz-Durchsetzung und kein produktiver Rollback-PASS; quantitative Beschleunigung noch nicht nachgewiesen.
- TEST-01–07 über #990/#991 übernommen. Historische Fixtures und gültige Schutzprüfungen erhalten. Stage nachrangig; kein automatischer Stage-Abgleich.

## Verbindliche Arbeits- und Sicherheitsregeln

- [AGENTS.md](AGENTS.md) und die [Ressourcenbremse in #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7849723064) beachten: gebündelte Änderungen, vorhandene Nachweise wiederverwenden, kein Codex-Auftrag oder automatischer Codex-Review ohne separates Betreiber-GO.
- Einziger regulärer Worker-Releasepfad: [kanonisches Release-Runbook](tooling/ULC-LINZ-RELEASE.md), getrennte Production-only- und Stage-Operatoren, explizites Betreiber-GO, aktueller signierter Receipt und fail-closed Admission.
- Alte Migrationen und historische Operatoren nicht erneut ausführen. Stage-Parität gesondert nachweisen; keine Echtdaten-Spiegelung.
- Keine Provider-, Datenbank-, Rechte-, Secrets-, Lösch- oder Release-Aktion ohne gesonderte Freigabe. Keine neuen Workflows ohne zwingenden Bedarf und Freigabe.
- [Rollback-Betriebsstandard](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7851957758): exakte Worker-/Schema-Kompatibilität vor Umschaltung prüfen; bei fehlendem Nachweis STOP und Forward-Fix. Kein Alt-DB-Restore.

## Historie

Die [vollständige bisherige Gate-Dokumentation (unveränderlicher Git-Stand)](https://github.com/martinirrgeher-cloud/appbasis/blob/3ac1c37079ee3faaa254c2591d38a4c62b8de07d/CURRENT-GATE.md) bleibt mit allen historischen Entscheidungen, Nachweisen, Abschnittsankern und ursprünglichen Dateiverweisen erhalten. Sie ist keine aktuelle Startanleitung. Maßgeblich für neue Arbeiten sind oben genannte Regeln und aktuelle Einträge in #716.
