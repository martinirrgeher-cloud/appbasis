# AP26.3 – Kanonische Freigabe: erste Quellpfadprüfung

Prüfgrundlage: Main fe4ba6c9dba0934ad387f336cdde403464a014b6; Draft 442f01518d8e7bb219e7cdef29ceab0733775941.
Ausschließlich statische Source-Prüfung, keine Provider-/DB-Abfrage, keine
Migration oder Freigabe. Die konkreten Prüfpfade sind keine Aussage über
den tatsächlichen heutigen Produktionszustand; V28 liegt separat in AP24.

| Schutzziel | Bestehender Pfad im kanonischen Operator | Stand / verbleibender Nachweis |
| --- | --- | --- |
| Source und Review | sourceAndMainFence, readPlan/AutomaticV2Plan, admitV2Release, verifyV2PRGates | Exaktes Main/HEAD, signierte Live-Baseline, Diff, Review- und Main-CI-Nachweis; separater Betreiber-GO bleibt zwingend. |
| Datenbankrechte | preflight → dbReadOnly, READ ONLY REPEATABLE READ, V27 verifyV27ReleaseDatabase, Hyperdrive-/Origin-Readback | Durchgesetzte lesende Schema-/Rollen-/ACL-Proben. Vollständigkeit des V28-Tenant-/neuen ACL-Vertrags hier nicht attestiert. |
| Tenant-Fence | isolierte PG-Tests und V27 DB-/Runtime-Vertrag | AP24/V28 separat prüfen; keine Aussage über neue tenant-spezifische Pflichten auf Main. |
| Backup | preflight → recentBackup → verifyT41EncryptedBackupJobs | Existierender erfolgreicher, tatsächlich nachgewiesener verschlüsselter EU-R2-Produktivbackup-Lauf, höchstens 48 Stunden alt. Kein Restore-Nachweis allein durch Backup. |
| Restore | isolierte K2/M5/PG-Regressionsprüfungen, separates Restore-Verfahren; Runbook fordert gesonderte aktuelle Schema-/ACL-/Löschprüfung | Keine direkte aktuelle Restore-Gültigkeitsprüfung in den untersuchten preflight/upload/deploy-Funktionen gefunden. Vor DB-GO erforderlichen Restore-Nachweis separat verbindlich zuordnen. Kein Restore auslösen. |
| Datenschutz / Provider | M5 evaluateUlcLinzProviderCompliance; T10 readCurrentUlcT10PilotDecision und strict CLI | In der untersuchten kanonischen release/admission-Aufrufkette keine direkte M5-Inventar-Freshness-/T10-Anbindung gefunden. Aktueller Provider-Nachweis abgelaufen. GAP / STOP. |
| Upload / Traffic | upload → liveFence; deploy → liveFence → assertPermanentNewBindings vor jeweiligem Wrangler-Write | Exakter Source-/Live-Fence, kein Ersatz aktueller Provider-Rechts-/Compliance-Evidenz. |
| Receipt | record nach nachgewiesener Traffic-/LIVE-Version | Retrospektiver Tatsachennachweis; kein neues Deployment-GO. |

## Sichere nächste Umsetzung

1. Einen eigenständigen **aktuellen** Provider-Admission-Vertrag für
   den laufenden ULC-Betrieb definieren (approved provider scope, gültige
   app-/accountgebundene Belege je Provider, dataRegion/DPA/encryption/
   subprocessors und Datenfluss-Dispositionen). Die Predeployment-T10-
   Pilotentscheidung mit 69 Tabellen nicht als heutige V27/V28-Rechts-
   oder Betriebsfreigabe umdeuten. Aktuelle Bestätigung erfordert echte
   Quellbelege und die zuständige Betreiberentscheidung; URLs sind keine
   unabhängige Authentifizierung der Dokumente.
2. Dieselbe strukturelle Receipt-Validierung verwenden. Aktuelle
   Auswertung MUSS reale UTC-Zeit verwenden, niemals einen
   historisch eingespeisten Testzeitpunkt. Ergebnis pro stabilem
   Check, Gründe, Gültigkeitsgrenze; fehlend/stale/malformed = STOP.
3. Exakten immutable Git-Blob der Evidenz auf freigegebenem Main
   (bestehende exactGitText- und sourceAndMainFence-Mechanik) binden.
   Gate im regulären preflight und unmittelbar vor Upload **und**
   Traffic-Switch wiederholen, inklusive Ablauf zwischen Phasen.
   Ausnahmen und Recovery-Modi explizit prüfen, nicht still umgehen.
   Bereits ausgeführte Live-Aktionen weiter wahrheitsgetreu dokumentieren;
   Receipt-Reconciliation nicht mit neuer Providerfreigabe vermengen.
4. Negativtests: fehlend, abgelaufen (exakte Grenze), falsches Konto,
   Fremdprovider, fehlender Datenfluss, verändertes Source-SHA,
   Drift zwischen Phasen; keine Änderung an produktiven Providern.
   Bestehenden Source-Policy-Trigger und Required Checks vollständig
   für die neuen Abhängigkeiten aktualisieren.
5. Analog Backup vs. tatsächlichen Restore separat behandeln; kein
   pauschaler Ersatz von Live-Evidenz durch CI. AP24-spezifische
   V28-Fences/Owner-Nachweise anhand jenes Kandidaten abgleichen.

**CRITICAL STOP:** Vor Zusammenführung oder Release-Freigabe sind die
nachfolgende Source-Implementierung, vollständige CI und unabhängige
Review-Abnahme zwingend. Keine Ausnahme, kein Zusatzworker, keine
Produktivmigration.


## AP26.3.1 – Source-Kandidat (nach Audit)

- Eigener Provider-Admission-Vertrag für laufende ULC-Worker-Releases,
  keine Verwendung der historischen T10-69-Tabellen-/Rechtsentscheidung.
  Exakte zwei Provider und sechs Datenflusswege (Reihenfolge irrelevant),
  vier Evidenzdomänen mit beiden unterschiedlichen Provider-Bindungsreferenzen,
  jede Flow-Evidenz mit genau ihrem Provider-Geltungsbereich.
  Verifizierte Live-Flow-Deklarationen erfordern eigene Belege; offene
  Live-Deklarationen werden ausdrücklich nicht als Live-PASS interpretiert.
- Jeder Beleg wird durch den gemeinsamen Validator bei realer UTC-Auswertung
  geprüft. Falscher Scope, fehlend, abgelaufen, mehrdeutige oder fremde
  Account-Referenz, ungültige Datenfluss-Disposition ⇒ STOP. Bindungsreferenzen
  müssen den aktuell im Inventar aufgeführten unterschiedlichen Provider-
  Belegen entsprechen; keine alten Kommentar-IDs fest im Code.
- Existierender Production-only-Operator liest die JSON-Datei als immutable
  Git-Blob auf GITHUB_SHA, verifiziert tatsächliches HEAD und wiederholt
  Gate in preflight (früh), unmittelbar vor Wrangler-Upload und unmittelbar
  vor Traffic-Switch nach bestehendem Live-Fence. Auch der bestehende
  Recovery-Traffic-Pfad hat keine Ausnahme. Tatsächliche Receipt-Erstellung
  für schon ausgeführte Live-Aktionen bleibt wahrheitsgetreu separat.
- Bestehende CI, Source-Policy und Offline-Admission führen neue Testdatei
  mit aus; die Source-Policy-Pfadfilter und der Klassifikator enthalten auch
  die transitive Receipt-Validierung und das JSON-Inventar. Kein neuer Workflow.
- Resultat kein unabhängiger Vertrags-/Rechtsnachweis und kein Release-GO:
  die zuständige Stelle muss die privaten Beleginhalte tatsächlich prüfen.
  Technische CI kann mit abgelaufenen Nachweisen PASS sein; die reale
  Freigabe muss BLOCKED bleiben.

Lokale Prüfung: sechs neue Tests PASS; der unveränderte Quellbestand ergibt
am 27.12.2026 sieben blockierte Anbietergruppen (EVIDENCE_EXPIRED). Kein
Providerzugriff, kein wirklicher Operator-Aufruf. Die vorherige CI #7589
war vollständig PASS. Die neue Gesamt-CI/Source-Policy bleibt abzuwarten.

Weiterhin offen: verbindlicher aktueller Restore-Nachweis für DB-GO bzw.
risikorelevante Release-Änderungen sowie AP24/V28-spezifische Tenant- und
DB-/Owner-Nachweise. Bestehende Backup-/Restore-Sicherheit bleibt unverändert.


## AP26.3.2 – Backup-Recheck und Restore-Proof-Quelle

Siehe [Backup-/Restore-Evidenz](AP26-BACKUP-RESTORE-EVIDENCE.md). Neuer
Backup-Recheck bindet denselben echten Preflight-Upload-Run/Job/Source-SHA
und prüft vor beiden Provider-Writes erneut die fachliche Gültigkeit
(bestehende 48h-Grenze). Bestehender Offline-Restore emittiert nach allen
isolierten Prüfungen einen strukturierten, datensparsamen Logmarker.
Noch kein realer neuer Restore-Nachweis und keine verbindliche
Restore-Admission; die bestehende separate Betreiberpflicht bleibt erhalten.
CI #7590 vor dieser Änderung vollständig PASS.
