# ULC Linz T11: kontrollierter Live-Pilot-Release (Klasse B/C)

Der frühere M6-Refresh-Workflow verlangt einen gesperrten Worker und scheiterte am tatsächlich erreichbaren Pilotbetrieb (Run #47406818129). Dieses neue Paket verändert den bestehenden Pilotzugang ausdrücklich nicht.

## Geprüfter Quellumfang

Der Build startet exakt von der dokumentierten Live-Codebasis `763f1f8e96a78e48f9d4e5a82280587e6f722d7a` und übernimmt die tatsächlich veröffentlichte UI vom Commit `8f1dbb13c71d106a9cc336cc4dbc2f81093354d9`. Darüber werden **ausschließlich 12 einzeln gepinnte Dokumentationsquellen und -Manifestdateien** aus dem PR-763-Main-Commit `3b1b4a16088d60d185e9f89ca226b66c070cbb48` sowie **8 geprüfte Regressionstests** gelegt. Alle Dateinamen und Git-Blob-SHAs sind im unveränderlichen Plan `releases/ulc-linz/bc-live/t11-documentation-20261204.json` belegt. Sonstige Commits oder Rechteänderungen werden nicht pauschal veröffentlicht.

## Durchführung

1. Nach PR-CI-PASS den neuen Workflow `ULC Linz T11 – Existing Live Pilot Scoped Release (B-C)` auf `main` mit `mode=preflight`, `confirmation=CHECK-ULC-T11-LIVE` und `expected_head_sha` des gemergten Main-Commits starten. Das ist vollständig **read-only für Cloudflare**; kein Upload oder Deploy.
2. Exakter Live-Version-Check gegen `releases/ulc-linz/current-live.json` (`6e2c503d-a368-4f0c-8a76-b66098326964`), aktivierte bestehende `workers.dev`-Pilot-URL, Preview-URL AUS, keine Zusatz-Domains/-Routes, 100 % auf einer Version, Auth-/Origin-HMAC und unveränderte getrennte Hyperdrives. Unbekannter Iststand ist STOP.
3. Erst nach dokumentiertem Preflight-PASS und ausdrücklicher neuer Betreiberfreigabe ein separater Run mit `mode=deploy`, `confirmation=DEPLOY-ULC-T11-LIVE`, derselbe aktuelle Main-SHA. Der Upload wechselt keinen Traffic. Vor der Umschaltung werden Cloudflare-Version, Bindings und Main erneut geprüft, danach wird ausschließlich die kontrollierte neue Version zu 100 % aktiviert.
4. T11 Live-Fachabnahme: ohne Trainingsplan eine Dokumentation mit Übungen, Ist-Werten und Notiz anlegen, erneut laden; Gruppen Irrgeher und Kindertraining passend filterbar; unzugeordnete Gruppe und widerrufener Trainerzugang gesperrt; bestehende Trainingsplan-Doku sowie Login/Logout unverändert.

Die **Neon-v3-Migration** wurde bereits am 04.12.2026 auf Produktion ausgeführt und lesend überprüft: Migrations-ID `14e703a4-019d-4c27-91cb-b527a62c4f7d`. Dieser Workflow führt ausdrücklich keine SQL-Migration aus.

**Keine automatische Wiederholung/kein blindes Rollback.** Bei einem Abbruch nach Upload oder Deploy zuerst tatsächliche aktive Version und 100-%-Traffic lesend verifizieren. Rollback nur als separates geprüftes und freigegebenes Umschalten auf exakt die zuvor aktive Worker-Version; Datenbank bleibt vorwärtskompatibel auf v3. Keine Secrets-Rotation, zusätzliche öffentliche Route, private Medienfreigabe oder Alt-Backup-Restore.
