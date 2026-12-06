# ULC Linz T22 – Trainingsblöcke: Gruppe und Kategorie direkt sichtbar

Stand: 06.12.2026 · Tracking: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716)

## Bestandsprüfung

Die aktuellen Trainingsblöcke unterstützen bereits **Kategorien**, den Gruppenfilter einschließlich **„Generell gültig“**, aktive/archivierte Blöcke, Suchfeld, Rücksetzen, mehrfache Gruppenzuordnung und Versionen. Das Zurückschreiben in eine bestehende Quellvorlage ist nicht der Standardweg; die Planung bietet explizit nur „Als neue Vorlage speichern“.

Die Lücke ist **UX**, nicht fehlende Backend-Funktion: Die Gruppe ist hinter „Weitere Filter“ verborgen, obwohl sie bei jeder Trainingsplanung benötigt wird. Die Kategorie steht dagegen bereits im Hauptbereich. Ein weiterer Rechte-/DB-/Katalogumbau wäre unnötig.

## T22 Änderung, nur Testversion

- Trainingsblöcke: Suchfeld oben, **Gruppe und Kategorie immer nebeneinander sichtbar** auf üblichen Smartphones; auf sehr schmalen Bildschirmen untereinander. Auf größeren Geräten bilden Suche, Gruppe und Kategorie eine Zeile.
- Die Einträge **„Alle Gruppen“**, **„Generell gültig“** sowie die tatsächlich verfügbaren Trainingsgruppen bleiben unverändert.
- Hinter dem ausklappbaren **„Statusfilter“** bleibt ausschließlich Aktiv / Alle / Archiv; der Indikator zählt nur den dort eingestellten Status. Filter-Reset, Ergebnismenge und Datenlogik bleiben unberührt.
- Die bestehenden, fachlich abgenommenen T20-Plan-/Doku- und T21-Rechteanzeige-Erweiterungen werden im gleichen Stage-Build erhalten.

## Integrität

Im historischen T19-Worker ist der Blob `apps/ulc-linz/worker/training-blocks-ui.ts` exakt `b34e21553ed032bf1acb896829d64bd77bbf0f14`. Nur im isolierten Stage-Verzeichnis werden **5** einmalige überprüfte HTML/CSS/Anzeige-Patches angewendet. Der gesamte Ziel-Blob muss exakt `627b9676e7728005b00dd86b20ba6a0cbcbc813a` ergeben. Fehlende/mehrfache Anker und abweichende Hashes stoppen den Build.

Die produktive `main`-Datei bleibt byte-identisch. Kein neues API, SQL, User-/Rechtemodell, Trainingstermin, Secret oder produktives Deployment. Der geschützte Stage-Workflow rekonstruiert T19 mit vier alten Stage-Schutzdateien und den drei UI-Überlagerungen T20/T21/T22; Typechecks/Tests, Preview DB-/Role-Readback und der Produktionsversionsvergleich sind verpflichtend.

## Abnahme auf dem Handy

Auf der [Test-App](https://appbasis-ulc-linz.martin-irrgeher.workers.dev/) die Seite „Blöcke“ öffnen: Suchfeld sichtbar, **Gruppe ohne Aufklappen erreichbar**, „Generell gültig“ auswählbar, Kategorie gleichzeitig filterbar. Statusfilter ausklappen und Archiv/Alle prüfen; Filter zurücksetzen. Kein Inhalt muss verändert oder gespeichert werden. Anschließend zur Sicherheit Trainingsplanung→Dokumentation (T20) und Rechteanzeige (T21) aufrufen.

**Release:** Nach geschützter PR-CI, Codex-Review, Merge und erfolgreicher Main-CI ist genau ein Stage-Workflow-Lauf `mode=deploy` mit `confirmation=DEPLOY-ULC-T22-STAGE` und dem dann aktuellen SHA erforderlich. Eine Produktivübernahme von T20+T21+T22 bleibt ein **separates gebündeltes Release**, nur nach exaktem live-readback und Freigabe.
