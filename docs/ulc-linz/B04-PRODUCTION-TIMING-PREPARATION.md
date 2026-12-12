# B04 – Produktiv-Worker-Phasenmessung, vorbereitet (12.12.2026)

**Status: SOURCE-ONLY / DRAFT PR. Kein Merge, kein Release, kein Provider-Write.**

## Warum
Die vorhandene Browser-Metrik `api.get.*` enthält Netzwerk, Worker-Zeit und JSON-Parsing. Die vorhandenen `ulc_init/handler/finalize/total`-Werte werden nur von Stage geliefert. B04 bereitet dieselbe grobe Phasentrennung für wenige produktive, geschützte **erfolgreiche GETs** vor. **Keine SQL-Zeitmessung**; `handler` umfasst Auth, Anwendung und ggf. mehrere DB-Abfragen.

## Vertragsgrenzen
- Compile-time Opt-in ausschließlich in `worker/canonical-protected.ts`. Die generische und historische Produktionsentrypoints bleiben default-off.
- Zusätzlich exakte Produktions-Origin in Request **und** Binding; Preview-/App-ID-/Kalendervariablen müssen fehlen. Stage verwendet wie bisher P03.
- Exakt fünf GET-Pfade: `countdown`, `kids/session`, `kindertraining/calendar`, `exercise-catalog`, `training-plans`. **Keine** Auth-, Admin-, Health-, Write- oder Subrouten.
- Antwort muss **200 + JSON** sein, ohne `Set-Cookie` oder vorhandenen `Server-Timing`-Header. Denied/failed requests liefern **keine** Produktionsphasendaten.
- Vier vorgegebene, begrenzte numerische Headerwerte in Millisekunden. Keine IDs, Pfade, Querystrings, SQL-Texte, Nutzerdaten, Cookies, Tokens, Antwortinhalte, neue Logs, Netzwerk-Sender oder Browser-Persistenz.
- Die alte lokale Browser-Aggregation (maximal 96 Stichproben je Label für p50/p95, Reset bei Sessionende) liest den gleichen Header wie Stage. Keine Migration, Neon-Erweiterung, neue Berechtigungen, Secrets oder Cloudflare-Variablen.

## Freigabereihenfolge und Schutz vor K05-Kollision
**Nicht vor Abschluss des separat freigegebenen K05-Production-First-Release nach main mergen.** K05 bindet vier feste Source-Blob-SHAs und den engen Release-Diff; B04-Source-Merge kann K05s Fail-Closed-Preflight blockieren. Dieser B04-Draft bleibt isoliert; nach K05-Fach-PASS neu auf den tatsächlichen Live-Code rebasen und eigene CI, unabhängige Code-/Security-Review und Main-CI nachweisen. Ein späterer Production-Worker-Release benötigt sein **eigenes ausdrückliches Operator-GO** und unveränderte Ziel-DB-/Auth-/Hyperdrive-/Routen-Gates. Keine vorhandenen K04/K05-Workflows blind wiederverwenden.

## Spätere Messung nach explizitem Produktions-GO
20 reproduzierbare Bedienvorgänge (kalte/warme getrennt) am kanonischen Produktionshost, insbesondere Kids-Tagwechsel und Übungskatalog. Je Request `api.get.*`, `server.init.*`, `server.handler.*`, `server.finalize.*`, `server.total.*` und `interaction.kids-day-visible` vergleichen; Zahl der Aufrufe, Fehler, p50 und p95 erfassen. Mit `calls=1` sind p50/p95 **nicht** aussagekräftig. `api.get.* - server.total.*` kann allenfalls die verbleibende Browser-/Transportdauer approximieren und ist kein exakter Netzwerkbeweis. `server.handler` ist **kein** Neon-SQL-Wert.

## Regression
- B04 Negativtests (Stage, andere Origins/Apps, 401/403/429/5xx, Cookies, GET-Whitelist, POST/CAS, Header, Anonymisierung).
- Vollständige TypeScript-, Vitest-, Chromium- und PostgreSQL-E2E-Gates auf finalem PR-HEAD; unabhängige Security-/Regression-Review. Fehlende Gates = STOP.
- Fachlich: U12/U14/Kids, Kalender, Trainingstage, Login/Logout, Autosave, Revision/CAS, Katalog, Planung und Doku bleiben unverändert.

**Keine Live-Messung, kein SQL-Attributionsnachweis, kein CI-PASS vor Prüfung.**
