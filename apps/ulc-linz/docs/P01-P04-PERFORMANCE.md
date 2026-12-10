# ULC Linz – Performance P01–P04: Messvertrag und Umsetzung

Stand: 10.12.2026. **P01 Source-only Draft, nicht deployed.** Baseline des aktuellen `main`: `04d7feb85f733d4ce1c486d145d11afe0ba7d9db`. Fachliche Funktionen T52/T54 bereits produktiv PASS.

## Sicherheitsgrenzen

- Die Messung im Browser ist eine **in-memory** Aggregation mit **festen Funktionsgruppen**. Keine Roh-URLs, Abfrageparameter, Personen-IDs, Sessioncookies, Authentifizierungsdaten, Namen, E-Mails oder Antwortinhalte.
- Kein automatischer Versand und keine lokale dauerhafte Speicherung. Auslesen nur im angemeldeten App-Bereich unter **Mehr → Ladezeiten anzeigen**; Kopieren nur nach aktivem Benutzerklick. Alternativ Browser-Konsole: `window.ulcPerformanceReport()`.
- Die Werte sind **Browser-End-to-End-Zeiten** für `requestJson` (Netzwerk + Parsing), `startup.modules` (alle bisher initialisierten Module) sowie `nav.*` (reiner Navigations-/DOM-Wechsel). **`nav.*` ist NICHT die Daten-laden-bis-sichtbar-Dauer**. Keine SQL-Dauer und keine Web-Vitals.
- Pro Gruppe: Gesamtaufrufe und Fehlerzählung, Mittelwert, p50/p95 über maximal 96 letzte Werte. Durch Abmelden/Neuladen gehen bisherige Messungen verloren (bewusst kein persistenter Datenschutz-Fußabdruck).
- Auch bei neuen Optimierungen: Auth-/Rollen-/Revoke-, Mandanten-/Gruppen-, CAS-/Revisions-, Write-/Audit- und Datenschutz-Grenzen unverändert lassen. GET-Cache niemals ungeprüft über Nutzer- oder Gruppengrenzen teilen. Keine Wiederholung unsicherer POSTs.

## Betreiber-/Testprotokoll für eine kontrollierte Preview-Abnahme (separate GO erforderlich)

1. P01-Branch auf isolierter **Preview** durch geschützten Release-Prozess ausrollen; exakte Version/CI/DB-Rolle vorher nachweisen. **Kein Production-Deploy** durch Tests.
2. Android und Desktop getrennt prüfen: 4G/WLAN unter realistischem Netz, frischer Start und wiederholte Modulwechsel. Ein kalter Start wird im Bericht je Tab nur einmal erfasst; vor Abmelden die anonymisierte Zusammenfassung notieren.
3. Pro Modul mindestens zehn Navigationen durchführen: **Start → Anwesenheit**, **Start → Übungen**, **Start → Blöcke**, **Start → Planung**, **Planung → Doku**; zusätzlich Woche/Gruppe wechseln. Messung nur auf Testdaten, keine privaten Inhalte exportieren.
4. Über **Mehr → Ladezeiten anzeigen** den Bericht prüfen. Bei Bedienung am Telefon über „Werte kopieren“ ausschließlich die Aggregation teilen. `nav` und `api.get` nicht vermischen.
5. Für echten Data-to-Visible-Benchmark ergänzende Chromium-Performance-Profile und Netzwerkwasserfall auf Preview sammeln: initiale Anzeige, erstes sichtbares Trainingsdatum, Anzahl GET, LCP/INP, TTFB, p50/p95. Keine HAR-Exporte mit Cookie-, Token-, Header- oder Personendaten.
6. Nicht nur synthetische Millisekundenwerte für PASS akzeptieren: UI und produktionsnahe PostgreSQL-Regressionen, fehlender Rollenanspruch, Logout/401, CAS-409, Datenfilter/Organisationstrennung, Dirty-Draft- und Offline-Fälle müssen PASS sein.

## Geplante Reihenfolge / Gate je Schritt

| Schritt | Scope | Messung / Abnahme | Voraussetzung |
| --- | --- | --- | --- |
| **P01** | In-memory-Messung, Browser-Reaktionszeiten und dokumentierte Baseline | Mobile Diagnose, p50/p95, CI, privacy/read-only | Source-only Draft/Review; Preview erst nach GO |
| **P02** | Navigation beschleunigen: Bootstraps und statische Assets, Redundanz reduzieren | Anfragen/Start, Zeit zum ersten nutzbaren Menü, Cache-Stale-Guard | P01 qualifiziert |
| **P03** | Pro-Request-Backend-Overhead durch Schema-/Readiness-Prüfungen gezielt verringern | Server- und SQL-Timing, Rechte-/Revoke-Race-Negativtests | P02 gesichert; keine Auth-Cache-Abkürzungen |
| **P04** | Wochen-/Gruppenansichten, vollständige Neu-Render und Mehrfach-GET reduzieren | Requests/Trainingstag, p50/p95 Datenanzeige, sichere Cache-Invalidation | P03 gesichert |

**Wichtig:** Bestehende N17-Kalender-Batch-/Kategorie-Parallelladung wiederverwenden. Ziel ist eine nachgewiesene Geschwindigkeitsverbesserung bei intakter Funktionalität, nicht ein umfassendes Framework-Rewrite. Jede Phase separat in GitHub/CI, keine eigenmächtigen Merges oder Deploys.
