# ANW-05A – einmaliger Produktions-Source-Nachweis (13.12.2026)

**Geltungsbereich:** ausschließlich der aktuell gemergte, unabhängig geprüfte lineare Main-Abschnitt seit ANW-04-LIVE und der neue Review-/Policy-PR. Kein Worker-Deployment, kein Release-Dispatch, kein Datenbank-/Secrets-/ACL-/Backup-Write durch diesen PR.

## Letzter signierter Live-Zustand

ANW-04 Source SHA `0576c410dacbbbe73c37178f07c9fc39ac8e245b`, geschützter Production-only Run [49105646882](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49105646882), erster Lauf PASS, signierter Live-Receipt 8511996922. Die bestehende geschützte Runtime muss bei einem späteren Production GO die aktuellen Live-Daten **selbst erneut lesend prüfen**.

## Genau zugelassener Quellverlauf

1. **B28 #931:** Squash `cadafa0e775a61b0d5af829dac96f075e452fe09`, Final-PR-HEAD `c571d4f0f078c560393f5fc431754ca8b1cd25a3`; genau zehn dokumentierte Dateistatus (vier T54-Stage-Workflow-Entfernungen, vier Incident-Test/Operator-Entfernungen, Dokumentation und Regressionstest).
2. **ANW-05A #933:** Squash `7670200757aea7c4f13c52b4d54df215f82e5283`, Final-PR-HEAD `fb6e5d3ac15f0a64cf88ccce81cb4e0dadf75a86`; exakt vier Dateien: Kids GET, Kids Mapping, zwei Testdateien. Ein vollständiger Org-Snapshot statt vier pro Kids-Session-GET, keine Änderungen an Save/CAS, U12/U14, Berechtigungsumfang oder Schema.
3. **B29 #932:** Squash `3ce052c782c868e53b8aa445dbd71dbd2e06b3b4`, Final-PR-HEAD `c1058712a6cafb647f7261ab0dbc824feb5b5b98`; genau zwölf dokumentierte Dateistatus. Unabhängig geprüft, dazu erfolgreicher K03c-Dual-Bundle-Dry-Run [49108122376](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49108122376) auf dem finalen B29-PR-HEAD.

Jeder Übergang muss ein einziger linearer Squash mit eindeutig zugeordnetem merged PR, unabhängiger Review-Bestätigung auf dem letzten PR-HEAD, erster erfolgreicher PR-CI und erfolgreichem Main-Push-CI sein. Das ist zusätzlich zu den bisherigen V2-Anforderungen nötig.

## Einmalige Ausnahme, keine generelle Cleanup-Freigabe

Der **nachfolgende ausschließlich source-only Policy-PR** wird auf seine **vier exakten Dateistatus und seine exakte PR-Nummer** gebunden. Ohne diesen Policy-PR kann die bestehende V2-Zulassung den aktuellen Quellverlauf nicht akzeptieren; der bisherige Release-Workflow muss dann vor Provider-Zugriff STOP melden. Keine Änderung der gewöhnlichen Maintenance-Regeln: generische Zwischencommits dürfen weiterhin keine Workflows, Release-Policies, Berechtigungen, Schema- oder Runtime-Dateien verändern. Der Gesamtrisikostatus bleibt CRITICAL und wird nicht herabgestuft.

## Freigabe und Abnahme

Source-Policy, CI/Identity PostgreSQL E2E, unabhängiger Review und alle Live-Preflight-Fences vor einer gesonderten Production-GO-Freigabe prüfen. Bei weiterem neuen Commit nach B29 **nicht** einfach deployen, sondern Source-Kette erneut prüfbar anpassen. Fachliche Abnahme nach erfolgreicher Veröffentlichung: mindestens 20 vergleichbare Trainingstagswechsel; Browser-Performance `api.get.kids-session` und `interaction.kids-day-visible` p50/p95 getrennt vom Kalender; ANW-04-Verhalten beim Speichern prüfen.
