# AppBasis – Current Gate

## AKTUELL: ULC Linz – AP20.2 Source-Kandidat (25.12.2026)

- **Operative Aufgaben, Abnahmen und offene Restrisiken:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716). Main-SHA, CI, Review und reale Release-Identität vor Freigaben live prüfen.
- [AP15 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7910794498): V26, 78 Tabellen, Fachabnahme und isolierter Offline-Restore PASS.
- AP18: historische PRs und Issues konsolidiert; [Branch-Inventur abgeschlossen, Löschung zurückgestellt](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7915722660). Keine Branch-Löschung.
- [AP18 einschließlich gruppenbezogener Kalenderrechte abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-8046582687): Fachabnahme PASS, #513 geschlossen ohne Merge, Branch erhalten.
- AP19.2 (#1047) pausiert; keine Vermischung mit AP20.
- [AP20.1 Abschluss PASS](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-8062063938): #1048 unabhängig exakt geprüft, gemergt als `1f3e6b7dc2aedfe64a9e456cb2d4ed49764ba5d4`; Main CI und positiver/negativer Recorder-Live-Test #1049 PASS. [AP20.2 Source-Kandidat](docs/ulc-linz/AP20-2-RISK-BASED-REVIEW.md) erweitert den reviewfreien Scope risikobasiert. Erst unabhängig auf exaktem finalen HEAD prüfen, vollständige CI, separate Merge-GO, Main-CI und v3-Recorder-Erstanwendung; keine Selbstfreigabe, kein Deployment.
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
