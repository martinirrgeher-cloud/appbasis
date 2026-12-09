# ULC Linz – gemeinsamer T52/T54-Produktivcutover (Vorbereitung, kein GO)

## Entscheidender Iststand: 09.12.2026 (Neon read-only)

| Vertragsfeld | Testversion | Produktion |
| --- | --- | --- |
| Neon-Projekt | `cool-unit-46141580` | `bold-dew-01343606` |
| Branch | `br-delicate-surf-b1eu6ikn` | `br-muddy-heart-b1vtydvc` |
| DB / App-Rolle | `appbasis_ulc_linz_preview` / `appbasis_ulc_linz_preview_application` | `neondb` / `ulc_linz_application` |
| public Tabellen | 70 | 70 |
| Planrevisionseinträge (nur Zahl) | 52 | 55 |
| Trainingspläne: `set_details` jsonb + gültiger Check | 1 + 1 | **0 + 0** |
| Optionen: effektives `DELETE` / `TRUNCATE` | true / false | **false / false** |
| signierter Workerstand | **T54 Stage Recovery #48402559676 PASS** | T51 LIVE, [Release #48086219264](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/48086219264), Worker `004603d4-ffaa-4a4f-a9df-39a0224451dd` |

Die Optionenbestände sind in beiden Datenbanken nicht identisch. **Keine Datenkopie von Stage nach Produktion und keine Bereinigung vermeintlich fremder Datensätze.** Alle Änderungen sind ausschließlich auf den produktiven Organisations- und Sicherheitsvertrag begrenzt.

## Wieso kein direktes „Update veröffentlichen“?

Der dauerhafte Workflow `ulc-linz-worker-release.yml` verwendet derzeit die T51-Candidate-Adapter-Revision. Er kennt weder die vollständig signierte T54-Stage-Recovery-Evidence noch einen T52-v3-Produktivschema-Cutover. Sein Stage-/Prod-Workflow darf nicht unkontrolliert ausgeführt werden: Er könnte auf einen älteren Kandidaten zurückfallen oder wegen der aktuellen Stage-Rechte scheitern.

Der historisch produktive T51-Worker besitzt eine Startprüfung, die **fehlendes DELETE-Recht** auf der Auswahllistentabelle verlangt. Wenn der Produktionsrolle vor dem Workerwechsel `DELETE` erteilt wird, können **alle geschützten APIs sofort HTTP 500** liefern – genau die bereits erlebte T54-Stage-Störung. Das ist kein akzeptabler Produktionsablauf.

## Sichere Cutover-Reihenfolge

1. **Schema-Expand**, ausschließlich nach explizitem Produktions-Datenbank-GO und gültigem herkunftsgeprüftem verschlüsseltem K2-Backup. Die vorbereitete T52-Datei `apps/ulc-linz/proposals/t52-training-plan-individual-sets.sql` fügt nur die optionale Spalte `set_details jsonb`, einen validierten Check und einen Spaltenkommentar hinzu. Keine vorhandene Trainingseinheit und keine alten Revisionsfelder umschreiben. Schema-v3-Berechtigungen für die Prod-App-Rolle gesondert prüfbar sicherstellen; keinen SQL-Schritt blind wiederholen.
2. **Kompatibilitäts-Worker** aus dem signierten T51-Quellbaum. Er übernimmt **keine neuen T54-Bedienelemente**, verweigert weiter `TRUNCATE`, aber akzeptiert temporär beide erlaubten Zustände von `DELETE`. Vollständige Auth-/ACL-/Privatsphäre-Smoketests, Version und unveränderte Hyperdrives, Secrets und DNS prüfen. Erst danach darf es einen GRANT geben. Eine fehlgeschlagene Bridge führt zu STOP, **keiner** Rollenänderung.
3. **Eng begrenztes `GRANT DELETE`** ausschließlich für `ulc_linz_application` auf `public.ulc_linz_exercise_option`, mit explizitem Produktions-Rechte-GO, nochmals DB/Worker/Backup-Version prüfen. Die vorbereitete SQL-Datei `apps/ulc-linz/proposals/t54/migrations/option-delete-privilege.sql` ist **nur ein Vorschlag**, kein zulässiger automatischer Retry. `TRUNCATE` bleibt verboten. Kein GRANT für andere Tabellen, Nutzer, Schemas oder Rollen.
4. **Finaler T54-Produktiv-Worker** aus dem unabhängig rekonstruierten und signierten T54-Quellbaum. Der endgültige Production-Guard verlangt `DELETE=true` und `TRUNCATE=false` sowie DB v3; sämtliche übrigen T52-/T54- und Auth-/Trainingsdoku-/Planungsprüfungen bleiben aktiv. Prod-Version zuerst ohne Traffic hochladen, Bindings vergleichen, dann auf 100 % schalten; signierten, exakten Version-/API-/Postflight-Erfolgsnachweis schreiben.
5. **Fachabnahme und dokumentierter Abschluss**: Auswahllisten anlegen/umbenennen/deaktivieren/reaktivieren, ungenutzten Eintrag löschen, Einheit bestehender Planungsparameter ändern, individuelle Trainingssätze (unterschiedliche Gewichte/Wiederholungen), Trainingsblöcke/Planung, Katalog-Excel-Import/Export, Login und bisherige produktive Trainingsdaten. Betreiber-Fachabnahme nicht durch Source-CI ersetzen.

**Nicht als allgemeine Deploy-Freigabe deuten.** Diese Abfolge ist ein Design, nicht der Nachweis eines bereits existierenden vollständig geprüften Release-Workflows. Vor irgendeinem Write muss eine neue, vollständige und unabhängig reviewte **Ausführungspipeline** die obigen Gates erzwingen, mit Herkunfts-/SHA-/Bindungs-/Backupprüfung vor jeder Mutation. Erreicht der Operator nicht die exakte erwartete Phase, STOP.

## Fehlerpfade / Rollback

- **Vor dem Schema-Expand**: keine Mutationen, die vorhandene T51-Produktion bleibt unberührt.
- **Nach Schema-Expand, vor Bridge**: T51 kann die zusätzliche optionale Spalte weiterhin ignorieren; kein Schema-Downmigration/kein DROP.
- **Bridge fehlgeschlagen**: kein `GRANT DELETE`; ursprüngliche T51-Bindings/Traffic nur nach echtem Readback kontrolliert wiederherstellen, kein blindes Re-Run.
- **Nach `GRANT DELETE`, aber VOR erster T54-Final-Aktivierung**: **NIEMALS auf den alten T51-Worker zurückrollen**, solange `DELETE=true` ist. Die geprüfte Bridge kann in dieser kurzen Phase nur nach gesondertem GO und Version-/Traffic-/Auth-Readback verwendet werden. Ein etwaiges `REVOKE DELETE` bleibt gesondert freigabepflichtig.
- **Sobald der finale T54-Worker einmal aktiv war:** **KEIN Rückwechsel auf die T51-basierte Bridge**. Bereits angelegte individuelle `set_details`-Sätze würden vom T51-Revisions-Reader nicht geladen und könnten beim Bearbeiten/Duplizieren verloren gehen. Auch eine momentane DB-Zählung von 0 ist wegen konkurrierender Schreibzugriffe kein ausreichender Nachweis. Stattdessen geschützten Vorwärtsfix auf Basis des vollständigen T54/v3-Lese-/Schreibvertrags entwickeln, bei Bedarf Schreiboperationen gezielt sperren und separat freigeben. Altwerte/-revisionen nie überschreiben oder herabmigrieren.
- **Kein signierter Provider-Receipt**: keinen „PASS“ behaupten, Providerzustand und Workflow-Log nur lesend untersuchen; keine Wiederholung von One-shot-Workflows.
- **Die permanente Standard-Update-Pipeline** nach diesem Sondercutover so auf neue signierte Stage-/Prod-Ledger umstellen, dass zukünftige rein workerseitige Änderungen denselben Workflow `ULC Linz – Update veröffentlichen` ohne neue Eingabewerte nutzen. **Migrationen bleiben getrennte, gesondert genehmigungspflichtige Änderungen.**

## Prüfmechanik

`tooling/ulc-linz-t54-production-cutover.mjs` implementiert **rein providerfrei**:
- produktive Zustandsklassifizierung mit strikt getrennten Phasen `legacy → bridge → final`;
- `APPROVE_PRODUCTION_SCHEMA_EXPAND → APPROVE_PRODUCTION_BRIDGE_WORKER → APPROVE_PRODUCTION_OPTION_DELETE → APPROVE_FINAL_T54_PRODUCTION_WORKER → PRODUCTION_T54_COMPLETE`;
- den signierten T51-Bridge- und T54-Final-Quellkandidaten mit unabhängigem Source-Digest, Stage-Bytes unverändert;
- negative Tests für DELETE vor Bridge, TRUNCATE, falschen DB-/Rollen-/Schema-Stand, fehlenden Backup- oder Stage-Signaturnachweis.

Der exakte historische T51-Produktiv-Nachweis: Workflow `#48086219264` auf SHA `6b39facc2a8ae5f49d7d634144510c78fef4a0c9` hat beide Stage-/Prod-Jobs erfolgreich abgeschlossen; Prod-Version `004603d4-ffaa-4a4f-a9df-39a0224451dd` wurde laut Job-Log am 08.12. um 14:54:56 UTC auf 100 % veröffentlicht. Vor einer tatsächlichen Produktionsänderung ist **die aktuell noch live gebundene Version** zusätzlich direkt mit Cloudflare und GitHub-Evidence zu prüfen; der historische Lauf allein beweist keinen aktuellen Trafficzustand. Die Stage-T54-Fachabnahme ersetzt keine Produktiv-Releasefreigabe.

**Status dieses PR: QUELLCODE/VORBEREITUNG, keine Produktions-SQL-, Rollen-, Secret-, Worker- oder Provideränderung.** Zentrale Statusliste: [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716).