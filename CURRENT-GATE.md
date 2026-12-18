# AppBasis – Current Gate

## AKTUELL: ULC Linz – AP11 Restbereinigung (18.12.2026)

- **Operative Aufgaben, Abnahmen und offene Restrisiken:** [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716), insbesondere die jüngsten Status- und Abschlusskommentare. Main-SHA, CI, Review und reale Release-Identität vor Freigaben live prüfen.
- **AP11.1:** aktive Steuerungsdokumentation verschlanken.
- **AP11.2:** obsolete Tests, Skripte, Workflows und Verträge erst nach Verbraucher- und CI-Referenzprüfung konsolidieren; keine pauschalen Löschungen. Andere Apps und gültige Schutzgates erhalten.
- **AP11.3:** Vorher-Nachher-Vergleich mit gleicher Zählmethodik; CI-/Releasezeiten aus regulären Läufen verwenden.
- [AP9 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7850520260); V24-Backup/isolierter Restore und manuelle Session-Prüfung PASS, externes Monitoring gestrichen.
- [AP10 abgeschlossen](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7852002560) im reduzierten Umfang: AP10.6 source-only, AP10.7 gestrichen, keine technische Branch-Schutz-Durchsetzung und kein produktiver Rollback-PASS; quantitative Beschleunigung noch nicht nachgewiesen.
- TEST-01–07 sind bereits als Source-Wartung über [#990](https://github.com/martinirrgeher-cloud/appbasis/pull/990) und [#991](https://github.com/martinirrgeher-cloud/appbasis/pull/991) übernommen. Historische Fixtures bleiben von aktuellen Schutzprüfungen getrennt. Testumgebung nachrangig; kein automatischer Stage-Abgleich.

## Verbindliche Arbeits- und Sicherheitsregeln

- [AGENTS.md](AGENTS.md) und die [Ressourcenbremse in #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7849723064) beachten: gebündelte Änderungen, vorhandene Nachweise wiederverwenden, kein Codex-Auftrag oder automatischer Codex-Review ohne separates Betreiber-GO.
- Einziger regulärer Worker-Releasepfad: [kanonisches Release-Runbook](tooling/ULC-LINZ-RELEASE.md), getrennte Production-only- und Stage-Operatoren, explizites Betreiber-GO, aktueller signierter Receipt und fail-closed Admission.
- Alte Migrationen und historische Operatoren nicht erneut ausführen. Stage-Parität gesondert nachweisen; keine Echtdaten-Spiegelung.
- Keine Provider-, Datenbank-, Rechte-, Secrets-, Lösch- oder Release-Aktion ohne gesonderte Freigabe. Keine neuen Workflows ohne zwingenden Bedarf und Freigabe.
- [Rollback-Betriebsstandard](https://github.com/martinirrgeher-cloud/appbasis/issues/716#issuecomment-7851957758): exakte Worker-/Schema-Kompatibilität vor Umschaltung prüfen; bei fehlendem Nachweis STOP und Forward-Fix. Kein Alt-DB-Restore.

## Historie

Die [vollständige bisherige Gate-Dokumentation (unveränderlicher Git-Stand)](https://github.com/martinirrgeher-cloud/appbasis/blob/3ac1c37079ee3faaa254c2591d38a4c62b8de07d/CURRENT-GATE.md) bleibt mit allen historischen Entscheidungen, Nachweisen, Abschnittsankern und ursprünglichen Dateiverweisen erhalten. Sie ist keine aktuelle Startanleitung. Maßgeblich für neue Arbeiten sind oben genannte Regeln und aktuelle Einträge in #716.
