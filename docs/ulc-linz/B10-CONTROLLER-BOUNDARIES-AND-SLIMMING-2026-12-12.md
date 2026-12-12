# B10 – Trainingsplanung-Controller in vier Quellbereiche entflechten

**Source-only Draft, 12.12.2026. Kein Merge, Deployment, SQL/Neon oder Provider-Write.** Basispunkt: B09 HEAD `b38fc6edc21ee362755cc5122b2da191508268a4`.

## Umgesetzt
- Der 147.937 Zeichen lange tatsächliche JS-Controller aus `training-plans-ui.ts` liegt in vier logisch geordneten Quellfragmenten: Core/Validierung, Woche/Ansicht, Editor/Blöcke, Save/Autosave/Session.
- `training-plans-ui.ts` enthält weiterhin HTML und CSS und re-exportiert denselben Controller. Ein einziger Aggregator konkateniert alle vier Teile **ohne Separator**, in exakt unveränderter Reihenfolge und im selben globalen Browser-Scope.
- Die reproduzierbare alte B09-Laufzeit-Baseline des ausgewerteten Browser-Skripts lautet **147.937 Zeichen** und **FNV-2-Lane `f15df5db6dc22981`**; die neue B10-Paritätssuite prüft exakt diese Bytes sowie die vorhandenen Editor-/Autosave-/Revision-/Planverteilen-/Recovery-/UI-Listener.
- Die ursprüngliche große Datei hatte **183.673 Quellzeichen**; die vier JS-Fragmente enthalten ca. 34k–40k Zeichen. Die damit gewonnene Quellübersicht ist **keine Reduktion der ausgelieferten Browser-/Worker-Bytes** und kein echter Runtime-Dedup. Kein Code wurde deaktiviert/gelöscht.

## Weitere, priorisierte reale Verschlankung (gesondert nach Code-/Browser-/DB-Nachweisen)
1. **U12/U14/Kids**: Die drei ca. 95k Browser-Controller trotz zentraler TS-Vorlage wirklich in eine explizit zustandsisolierte Controller-Factory überführen; B09 dedupliziert bereits sechs stateless Funktionen (netto -9.009 unkomprimierte JS-Zeichen der drei Controller). Nur mit Interleaving- und CAS-/Kalender-/Logout-/Scope-Tests.
2. **JS-Startpayload**: Trainingsplanung, Übungen, Blöcke und Doku per belastbarer Modul-/Lexical-Scope-Grenze erst beim Öffnen nachladen. B06 verzögert CSS schon; das JS ist bisher weiterhin ein gemeinsamer String. Das erfordert echte Browser-/Login-/Offline-/PWA-Tests und Chunk-/Asset-Fingerprints.
3. **Worker-Router** `worker/index.ts` (ca. 193k Source) in getrennte fachliche HTTP-Dispatcher modularisieren; nur byte-/API-/RLS- und historische Signatur-Parität, keine API-Änderung.
4. **Weitere UI-Quellgrenzen** `exercise-catalog-ui.ts` ca. 146k, `training-blocks-ui.ts` ca. 140k, `ui.ts` ca. 228k; Auslagerung verbessert Wartung, spart für sich allein aber keine Laufzeitbytes.
5. **PWA-Bilder** `worker/pwa.ts` ca. 109k, davon etwa 106k Base64-PNG: nur bei verifiziert identischen Response-Bytes und sauberem Cloudflare-Assets-Build aus der Worker-Codequelle auslagern; keine Änderung am Logo/SW-Caching ohne Test.
6. **Altlasten**: Drei über 8k große bytegleiche T52-Overlay-Kopien sind historisches Quellmaterial (zusammen ca. 82k doppelte Repository-Bytes), aber nicht Beleg für aktives Bundle-Bloat. B05-Löschgate bleibt 0; keine Privacy-/Restore-/Backup-/T41-/T54-/Releasequellen blind entfernen.

## Gates
Vollständige PR-CI (TypeScript, Vitest, Chromium, PostgreSQL), P01/P05/K03c-Risiko-/Paritäts-/Doppel-Wrangler-Build und unabhängiger Review exakt auf B10 HEAD. Ein einziger späterer konsolidierter Source-only Merge nach gesondertem GO; Stage/Production extra.
