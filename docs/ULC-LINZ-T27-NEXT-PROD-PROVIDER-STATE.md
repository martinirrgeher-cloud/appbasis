# T27 – sicherer Versions- und Traffic-Prüfvertrag für den nächsten Produktivrelease

**Stand 06.12.2026 · Technische Vorbereitung, keine Deploymentfreigabe.**

## Gültiger Ausgangspunkt

Die geschützte [T26-Cloudflare-Abfrage #47643030739](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/47643030739) hat auf dem damals aktuellen GitHub-Main `15e63fbbcdc88616ee77d3bd3f8f91aa8a1166c4` den **echten produktiven Cloudflare-Worker `appbasis-ulc-linz-production` mit exakt einer signierten T23-Version bei 100 % Traffic** bestätigt (Release-Quell-SHA `0c2325b534c5ebbd5e7581c6bb027baa1c73819d`). Ebenso PASS: berechnete Auth-/Origin-HMACs, abgetrennte Hyperdrive-Bindings der aktiven Version, exakte Worker-/Routenidentität und öffentliches Datenschutz-GET. Der Lauf war **ausschließlich lesend**. T25-U14 wurde bereits vom Betreiber in der Testversion bestätigt.

**Der alte T23-Release-Workflow ist nicht für neue Releases geeignet:** Er verlangt vor dem Upload die inzwischen überholte T19-Version bei 100 %.

## Was T27 als eigenständige Sicherheitsfunktion liefert

Die reine JS-Funktion `verifyUlcT27NextProductionState` in [tooling/ulc-linz-t27-next-production-state.mjs](../tooling/ulc-linz-t27-next-production-state.mjs) baut auf dem bewährten T23-Provider-Vertrag auf und validiert gegen **T23 als zwingenden tatsächlichen Vorgänger**, niemals gegen den historischen T19-Live-Zustand.

| Prüfphase | Nachgewiesene Baseline | Neuer Kandidat | Zulässiger 100%-Traffic |
| --- | --- | --- | --- |
| `preflight` | exakt eine signierte T23-Version | noch keine Version mit neuer Release-SHA | **T23** |
| `uploaded` | T23 vorhanden und gezeichnet | exakt eine neue signierte Version | weiterhin **T23** |
| `deployed` | T23 als Rückfallversion vorhanden | exakt geprüfter Kandidat | **neuer Kandidat** |
| `rollback-ready` | T23 bleibt verfügbar | Kandidat bleibt vorhanden | **neuer Kandidat** |
| `rolled-back` | T23 ist Rückfallziel | Kandidat bleibt bekannt | zurück zu **T23** |

Jede Prüfung fordert die **vollständige exakte Basisversion-ID**, bei `uploaded` und später außerdem die **exakte Kandidatenversion-ID**, unveränderte HMAC-Provenienz, Unterscheidung zwischen Quelle T23 und nächster Release-SHA, gültige UUIDs, den Produktions-Worker samt unveränderten Routen und Subdomain, ein einziges aktives Deployment mit **100 % einer Version** und keine doppelt oder mit veraltetem Geheimnis signierte Release-Identität. Ein aktiver Split, eine fremde Version, veränderte Ingress-Konfiguration, fehlende Historie oder eine falsche Phase führt zu **STOP**.

Die `preflight`-Phase führt zusätzlich den bestehenden, vorher real abgenommenen `verifyUlcT23ProviderState(phase="deployed")` mit T23-Release-SHA aus. Sie prüft damit auch die frühere T18/T19-Versionenlinie, ohne T19 als derzeit aktiven Worker zu verlangen.

**T27 selbst führt weder SQL noch Cloudflare-/Neon-Providerzugriffe, Uploads oder Deployments aus.** Der Vertrag sagt mit `bindingsRequireSeparateLiveReadback=true` ausdrücklich, dass der konkrete **Bindungsvergleich der nächsten Kandidatenversion gegen die aktive T23-Version separat** nachgewiesen werden muss. `deploymentApproved=false` bedeutet, dass auch ein T27-PASS **keine Betreiberfreigabe** ersetzt.

## Offline- und Negativprüfungen

[tooling/ulc-linz-t27-next-production-state.test.mjs](../tooling/ulc-linz-t27-next-production-state.test.mjs) läuft in der normalen Quality-CI und prüft sowohl die erlaubten Phasen als auch gezielte FAIL-Pfade: 50:50- oder andere Traffic-Splits; unerwarteter T19- oder Staging-Worker; fehlende T23-Signatur oder historischer Nachweis; neue Version ohne Freigabe schon vor Upload; falsche, doppelte oder mit veralteten HMACs signierte Versionen; fehlende IDs; geänderte Produktivrouten, Origin-/Auth-Fingerprints oder Release-SHA; falsches Rollbackziel. Es handelt sich um **simulierte Cloudflare-Antworten**, nicht um einen erneuten Live-Provider-Lauf.

## Was für ein tatsächlich neues Feature und seinen Release noch fehlt

**T27 ist ein wiederverwendbarer Providerzustandsprüfer, keine vollständige Auslieferungspipeline.** Für eine neue App-Funktion müssen in demselben fachlich abgegrenzten Lieferpaket zusätzlich erfüllt sein:

1. Exaktes Feature und zugelassener Quelländerungsumfang, auf Basis der byte-geprüften T23-Quelle, keine automatische Übernahme von beliebigem Main-Worker-Code oder Preview-Guards in Produktion.
2. Dieselbe Funktion in isolierter Stage-Quelle plus nur vier geprüfte Stage-only-Schutzpatches; TypeScript-/UI-/PG-E2E und Codex-Code-Review am exakten PR-Head.
3. Eigener geschützter Stage-Release: aktuelle Stage-Version/Bindings/Umgebung read-only vorprüfen, **nur nach gesondertem Stage-Deploy-GO** veröffentlichen, dann gezielter mobile PASS für die neue Funktion.
4. Neuer kontrollierter **Prod-Upload-/Deploy-/Resume-/Rollback-Workflow**: neue geprüfte Release-SHA und freigegebene Stage-Evidenz, frisches T23-Provider-Preflight, exakt einmaliger Upload ohne Trafficwechsel, Vergleich beider Hyperdrive-Bindungen vor/nach Upload, neuer T27-Phasenprüfer, erneuter Main-SHA-/Providerstand unmittelbar vor Trafficwechsel und **separates Betreiber-Produktiv-GO**. Rollback nur explizit nach eigener Freigabe, ohne produktive DB-Rücksetzung.
5. Echter 100%-Provider-/HTTP-/Benutzerabgleich nach Veröffentlichung, PASS/FAIL inklusive Release-SHA/Run/Prüfgrenzen in [Issue #716](https://github.com/martinirrgeher-cloud/appbasis/issues/716) dokumentieren.

**Keine Freigabe zum Starten des alten T23-Workflows oder eines generischen Worker-Deploys.** T27 legt lediglich den vorher fehlenden sicheren **T23-als-Vorgänger-Zustandsvertrag** für den nächsten funktionalen Release fest.
