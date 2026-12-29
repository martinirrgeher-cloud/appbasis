# AP26.4 – Deklarative Schema-Kompatibilität (Source-Kandidat)

AP26.1–3 sind nach Main-CI auf 62ff608edb692429a1a2032bb664c8b92d7ac729
technisch abgeschlossen (#1064). AP24 #1063 ist der erste Anwendungsfall,
bleibt aber CRITICAL STOP. CI #7605 scheiterte am verspätet hinzugefügten
Miniflare-Sondertest vor der ersten HTTP-Anfrage; 200 Tests PASS, 1 FAIL,
2 SKIP in der ULC-PG-Teilsuite. Kein HTTP-Matrix-PASS. Nicht erneut
diesen temporären Runner reparieren; die normale Testarchitektur verwenden.

## Ein Schutzziel, ein Vertrag

* Die moderne Runtime-Zulassung der drei geschützten Module prüft einen
  gemeinsamen deklarativen Vertrag: exakte öffentliche Tabellennamen
  (SHA-256 aus ASCII-Namen in C-Sortierung, LF zwischen Namen) und alle
  bestehenden tatsächlichen SQL-Objekt-/ACL-/Base-Fences. Keine
  Zulassung allein aufgrund von Anzahl oder einem übereinstimmenden
  Digest. Keine automatische Annahme unbekannter Tabellen.
* `apps/ulc-linz/schema-compatibility.json` enthält die geprüften physischen
  Additionsprofile, derzeit ausschließlich V26 und V27. Der Source-Katalog
  projiziert sie generisch aus unveränderten historischen Manifesten und
  gepinnten Migrations-/Kompatibilitätsquellen. Prüf- und Runtime-Logik
  verwenden denselben Vertrag. Der Wiederherstellungs-/Backup-Pfad
  verschärft die bestehenden V26/V27-Schutzregeln zusätzlich mit dieser
  exakten Identität. Alle historischen Prüfzweige bleiben unverändert. Registry und gemeinsamer
  Prüfcode gehören zum Restore-Provenance-Scope; frühere Restore-Nachweise
  werden bei Änderungen nicht wiederverwendet. Historische explizite
  V24/V25-Projektionen lesen keinen späteren Vertrag; die aktuelle
  Source-Projektion bindet die gewählte Registry bytegenau an den
  geprüften Checkout. Der generische Projektionskern ist auch mit
  synthetischen Testprofilen nutzbar, erteilt aber keine Freigabe.
* Der Registry-Eintrag hat eine eigene Release-Inventar-Auswahl. Eine
  neu deklarierte kompatible Phase ist kein Migration-GO und keine
  Aktivierung. Vorhandenes V27-Objekt-/ACL-Profil bleibt verpflichtend;
  neue Feature-Rechte, Tenant-Fence, Datenschutz und neue Objektform
  benötigen einen eigenen fachlichen/technischen Vertrag.
* Neue additive Migrationen nutzen künftig eine normalisierte
  Kompatibilitätsdeklaration statt neuer Versionsbranches. Die
  physische Inventaridentität ist **kein** Nachweis für Migrationen ohne
  Tabellenänderung oder für beliebige DDL; deren tatsächliche Form/ACL
  separat attestieren. Keine SQL-Parser-Abkürzung, kein `>= tableCount`.

## Standardabfolge

1. Migration, Rechte und Datenschutz im Source-Vertrag deklarieren.
2. Generische isolierte Regression: exaktes Pre-/Post-Inventar,
   tatsächliche Struktur/DML/Rechte/Tenant-Fences, unveränderte Alt-Funktion,
   neue Funktion bis zum eigenen Siegel gesperrt; vollständige Restore- und
   Erasure-Prüfung bei relevanten persistenten Daten. Negative Fälle müssen
   echte falsche Strukturen/Rechte erkennen. Resultate nach AP26.2
   (stable IDs, Candidate SHA, Scope, Evidenz, Status, Grund).
3. Zunächst kompatiblen Worker mit einer dokumentierten Pre-/Post-Phase
   freigeben; erst danach gesondertes Migrations-GO. Der zuvor signierte
   Alt-Worker darf nicht auf einem ungeprüften Nachfolgeschema laufen.
4. DDL/ACL und tatsächliche Betriebsnachweise in bestehender Admission
   bestätigen; Feature-Siegel und Freigabe getrennt. Rückfall nur auf
   verifiziert kompatiblen Build, kein Produktions-DROP zur Reparatur.
5. Formaler Review und expliziter Betreiber-GO unverändert erforderlich.

## Grenzen dieser ersten Source-Änderung

V28 ist ausdrücklich noch nicht registriert oder freigeschaltet. Die
K2-Objektform-/ACL-/Privacy- und Release-Admission für neue Profile sind
noch an den gemeinsamen Vertrag anzubinden; eine reine Inventarprojektion
darf sie nicht ersetzen. Der V28-Source-Vertrag muss dafür normalisiert
werden, der globale V27-Basisschutz und das V28-Funktionssiegel bleiben
fail-closed. Die V28-spezifische, artefaktgebundene Miniflare-CI-Ergänzung
erst im gemeinsamen AP24-Anwendungsdelta durch nachweislich gleichwertige
generische Prüfungen ersetzen. Kein neuer Workflow, kein zusätzlicher
bereitgestellter Worker, keine produktive SQL-/Provider-Aktion.

## Bestehende Regressionsprüfungen

B36 prüft die tatsächlichen Readiness-Module mit ihren unveränderten
nativen ESM-Abhängigkeiten; der Mutationsadapter löst relative
TS-Imports auf, statt versionsspezifische Modulgraphen nachzubauen.
Positive und negative Profilfälle nutzen die deklarierte
Inventaridentität; fehlende oder falsche Identität muss abgewiesen
werden. K03c prüft die vollständige Metadatenübergabe und die gemeinsame
Inventarprojektion einschließlich gezielter negativer Mutationen.
Die bisherigen SQL-, DML-, ACL- und Preview-Schutzprüfungen bleiben
erhalten. Keine neue CI-Stufe, keine abgeschwächte Freigabebedingung.

Der AP15-/Profil-Prüfvertrag liegt einmalig in
`apps/ulc-linz/test/support/schema-admission-contract.ts`. Die vorhandenen
Vitest- und nativen B36-Einstiegspunkte führen dieselben Fallgruppen
aus: historische V25-Zustände, Kreuzprodukt der deklarierten Profile
mit falscher/fehlender Identität und Basisprobe, jede fehlende oder
falsche Struktur-/ACL-Voraussetzung und Preview-Isolation. Der separate
native Import des vollständigen Release-Runners bleibt erhalten.
Keine erneute versionsspezifische Verdopplung bei Erweiterungen.

## AP26.4b – gemeinsame Transition-Evidenz (Source-Kandidat)

Der generische Source-Vertrag ist getrennt von den aktiven Freigabegates.
`buildUlcTransitionPlan` verwendet dieselbe gepinnte Inventarprojektion wie
K2 und die exakten Migrations-/Vertragsdigests des Zielprofils. Unterstützt
werden benachbarte deklarierte additive Profile ab V26; parallel laufende,
destruktive oder nicht deklarierte Migrationen sind nicht Gegenstand dieses
Slices. Der Plan bindet Source-SHA, Pre-/Post-Inventar, Migration und Vertrag.
K2 nutzt dieselbe Inventaridentität und prüft sie zusätzlich gegen die
Registry; die bestehenden V26/V27-Objekt-/ACL-/SQL-Fences und historischen
Restore-/Backup-SQL-Ausgaben bleiben unverändert. Kein ungeprüftes Folgeprofil
wird in die aktuellen K2-Objektzweige aufgenommen.

`ULC_TRANSITION_CHECKS` definiert feste semantische IDs für Pre-/Post-/Restore-
Inventar, positive und negative Objektform-, ACL-, Tenant-, Datenschutz-,
Archiv-, Kompatibilitäts- und Recovery-Prüfungen. Kein Check ist optional.
Die metadata-only Inventarabfrage und Normalisierung liefern ausschließlich
öffentliche Tabellennamen. Berichtete Ergebnisse müssen exakt zu Plan,
Source-SHA, isoliertem Rehearsal, Run/Job, Prüfphase, Proof-Digest und gültiger
Prüfzeit gehören. Die drei Inventarchecks berechnen tatsächliche
Namen-Digests und Anzahl; gleich große falsche Inventare, fehlende,
doppelte, fremde, unbekannte oder nicht bestandene Checks sperren den Bericht.
Ein Bericht `reported-complete` ist **kein authentifizierter PASS**:
die Beobachtungen müssen in AP26.4c aus tatsächlich ausgeführten, geprüften
PG-/Runtime- und Restore-Adaptern stammen, nicht aus nachträglich gesetzten
Booleschen Werten. Die Proof-Digests sind Referenzen, keine Signaturen.
Der Rehearsal-Bindungsdigest muss die isolierte Source-/Restore-DB und die
zugehörigen Build-/Runner-Identitäten in einem vertrauenswürdigen Aufrufer
binden; dieser Slice authentifiziert diese Identitäten nicht. Inventar und
Prüfergebnisse enthalten keine personenbezogenen Daten.

`assessUlcOperationalRestore` verwendet den bestehenden K2-Verifier mit
seinen Run-/Job-/Zeit-/Quellfences. Der aktuelle K2-Nachweis bleibt nur ein
begrenzter Strukturnachweis: aktuelle exakte Schemaparität, ursprüngliche
ACL-Parität, Zeilenparität und Löschabgleich fehlen. Der Bericht weist diese
Lücken ausdrücklich als BLOCKED aus. Keine Verwechslung isolierter
Regression mit aktuellen Betriebsnachweisen, kein neuer Provider-Write.

Tests in den bestehenden K2- und Restore-Admission-Testdateien prüfen den
realen gepinnten V26/V27-Source-Übergang, ein synthetisches Folgeprofil,
alle Pflicht-IDs mit negativen Mutationen, exakte Pre/Post/Restore-Inventare
und die unveränderte Begrenzung des bestehenden K2-Nachweises. Keine neue
Action oder Migration. Der AP24-Draft und seine Test-/Beleg-Historie bleiben
unverändert. AP26.4c muss die realen Adapter/geschützten Aufrufpfade und
exakt gebundene Nachweisauthentifizierung anschließen; eine bloße
reported-complete-Ausgabe darf weder AP24 noch Produktion freischalten.
Unabhängiger CRITICAL-Review, vollständige CI und separate Betreiber-Gates
bleiben zwingend.


## AP26.4c – gebündelte Nachweisfortsetzung (Draft #1063)

Ausgangspunkt: CI #7613, synchronisierter HEAD `0e426bf35936`. Die
isolierte PG18-Probe meldete 15 von 24 Pflichtchecks, der alte
Compiled-Bundle-Scope sperrte die CI korrekt. Der historische
Miniflare-Fehler in CI #7605 entstand vor der ersten HTTP-Anfrage:
die festgeschriebene v5-Alpha-API erwartet konvertierte V4-Optionen.
Die lokale Testinstanz verwendet den von genau dieser Version
exportierten Konverter, die echte JS-Datei ohne Importersatz,
synthetische Bindings, localhost PostgreSQL und gesperrten HTTP-Outbound.

Die bestehende CI gewinnt das historische JS aus dem bereits
digestgeprüften unveränderlichen Archiv und baut ausschließlich den
aktuellen Draft-HEAD offline neu; der frühere Kandidat wird **nicht**
ausgeführt. Beide JS-Digests und das Build-Canary müssen stimmen.
Der gezielte Compiled-Test läuft nach dem regulären K2-Nachweis im
gleichen bestehenden PG-Job, damit ein Runner-Fehler die vorhandenen
SQL-Nachweise nicht verdeckt. Die aktuelle Matrix bleibt bewusst eine
negative Kompatibilitätsprüfung auf 82: ein korrekter HTTP-Fehler ist
kein erfolgreicher Recovery-Build. V28-Registry, Feature-Siegel und
Produktions-Admission bleiben unverändert.

Der bestehende isolierte K2-Dump/Restore prüft zusätzlich die logische
Zeilenmultimenge aller 82 Tabellen (Anzahl und sortierte JSONB-Digests
in read-only Transaktionen, UTC, einschließlich Duplikaten). Es werden
weder Zeilen noch ihre Einzel-Digests ausgegeben. Ein absichtlich
veränderter Restore muss abweichen; Source muss gleich bleiben.
Nur diese vollständige isolierte Parität ergänzt
`restore:row-parity` im bisherigen strukturierten Bericht, gebunden
an denselben Proof-Digest; keine Aussage über produktive ACLs, reale
Archive, Sequenzzustände oder rechtliche Löschvollständigkeit.

| Offener Pflichtcheck aus #7613 | Quelle / nächste Grenze |
| --- | --- |
| pre:legacy-runtime | Exakter historischer JS auf Schema 81, echte Session und geschützter Read; CI-Ausführung ausstehend. |
| post:compatible-runtime | Aktueller exakter JS auf 82; zunächst negative Regression. Kompatibilitätsprofil muss separat bei unverändert gesperrter V28-Funktion erarbeitet werden. |
| recovery:verified-compatible-build | Kandidat auf 81 vor/nach isoliertem Rollback, alter JS auf 82 abgewiesen. Kein Rückfall auf unkompatiblen Alt-Build auf 82; neuer kompatibler Build und echte Receipt-Bindung fehlen. |
| restore:compatible-runtime | K2-Quell-HTTP auf Restore vorhanden; exakter kompatibler Build auf unverändertem 82-Restore fehlt. |
| restore:row-parity | Vollständiger isolierter Vergleich ergänzt; CI ausstehend. Produktiver Nachweis bleibt separat offen. |
| restore:acl-and-tenant-fence | Vorhandene K2-Quarantäne und Tenant-Proben wiederverwenden; Original-ACL-Parität fehlt, kein Restore-Promotion. |
| post:privacy-erasure-all-owners | Bestehende Owner-/V28-Erasure-Tests wiederverwenden; vollständige fachliche Owner-Abdeckung fehlt. |
| restore:erasure-reconciliation | Vorhandene lokale und globale Actor-Reconciliation wiederverwenden; vollständiger Owner-/Löschabgleich fehlt. |
| backup:authenticated-archive | Vorhandenen geschützten K2-Verifier wiederverwenden; frisches authentifiziertes Betriebsarchiv erfordert gesonderten Betreiber-GO. |

Kein neuer CI-Job, kein bereitgestellter Worker, keine Provider-Aktion,
kein Datenbank- oder Produktiv-Release. Der ausdrückliche
Compiled-/Recovery-STOP bleibt aktiv; kein berichteter Teil-PASS
berechtigt zu Migration, Merge oder Deployment.

### AP26.4c – lokaler Runtime-Fix nach CI #7614

CI #7614 (HEAD `c3cdb2662997`) bestätigte 16/24 isolierte
Pflichtbeobachtungen inklusive vollständiger Zeilenparität aller 82
Tabellen; historische JS-Identität und aktueller Offline-Build waren
erfolgreich. Die Miniflare-v5-Konvertierung war erfolgreich, jedoch
verweigerte das gepinnte workerd die kanonische Compatibility-Date
2026-08-21 (unterstützt bis 2026-08-11). Keine HTTP-Matrix, kein
Recovery-PASS. Das Produktionsdatum muss unverändert bleiben.

Nur der bestehende gezielte AP24-PR-Test nutzt jetzt
`MINIFLARE_WORKERD_PATH`, einen explizit unterstützten Override der
bereits gepinnten Miniflare-Version. Verwendet wird der offizielle
Linux-x64-Release [workerd v1.20260825.1](https://github.com/cloudflare/workerd/releases/tag/v1.20260825.1)
mit festem SHA-256 des komprimierten Assets
`45fb5f0e630c224884311d7321c477cbabab1951ba0d894bd8c6ea6f99ad5143`.
HTTPS, Plattformprüfung, Digest vor Dekompression, temporärer
privater Pfad, Versionsausgabe und Cleanup sind zwingend; bei Fehler
STOP. Keine Änderung der Wrangler-/Miniflare-/pnpm-Locks, der
Produktionskonfiguration oder der HTTP-/Recovery-Assertions.
Das frühere historische JS-Archiv bleibt digestgebunden; der
aktuelle Kandidat wird wie bisher exakt zum jeweiligen HEAD
offline gebaut (CI #7614 hat ihn nicht als Artefakt gespeichert).
Kein zusätzlicher Job, keine Provider-/Produktivaktion.
Die Ausführung mit der neuen lokalen Binärdatei und die vollständige
HTTP-Matrix sind erst durch die neue CI nachgewiesen; der
Compiled-/Recovery-STOP bleibt aktiv.

## AP26.4d – getrennte Softwareverifikation und Release-Admission

CI #7615 bestätigte erstmals die exakte historische/aktuelle HTTP-Matrix:
V27 positiv, V28 für beide Builds geschlossen (HTTP 500), isolierter
Rückbau auf V27 positiv. Keine kompatible V28-Recovery. Die bisherige
hartcodierte Sperre vor 16 weiteren PostgreSQL-Schritten verschleierte
dieses Ergebnis und ließ reguläre Tests ausfallen.

Der vorhandene PostgreSQL-Job trennt nun vier Statusachsen:
1. Testlaufzeit-Preflight vor den teuren Tests (ursprüngliches
   Actions-Outcome bleibt bei Fehler erhalten).
2. Alle anwendbaren regulären PostgreSQL-Tests einschließlich K2,
   mit Abschlussmarker vor der spezialisierten Compiled-Probe.
3. Artefakt-/Runtime-Infrastruktur und exakte HTTP-Matrix als eigene
   diagnostische Nachweise. Keine nochmalige Gesamtsuite. Die
   geprüfte historische ZIP wird wiederverwendet; ausschließlich bei
   HTTP 404/410 darf der bereits vorhandene Offline-Reproduktionsweg
   den historischen Build und den aktuellen Kandidaten herstellen.
   Historischer JS-Digest muss unverändert stimmen; andere Fehler
   bleiben STOP.
4. Schlussbericht `ULC_TRANSITION_CI_REPORT_V1` mit getrennten
   Statusachsen und festen Reason-IDs. Keine Release-Autorisierung
   aus einem isolierten Report. Der vorhandene erforderliche CI-Check
   bleibt bis zur geschützten Zulassung am Ende rot, jedoch nicht
   mehr vor den regulären Softwaretests. Kein zusätzlicher Job.

Der generische Matrix-Reader bindet die realen fünf Phasen an den
Transition-Plan und die exakten JS-/Manifest-Digests, ohne feste
Tabellenzahlen. Er unterscheidet Testausführung von tatsächlicher
Kompatibilität und unterscheidet den isolierten Rückbau vom
verifizierten Recovery-Build. V28-spezifische bestehende Marker
werden nur am Eingangsadapter normalisiert. Kein Doppelzählen der
separaten Matrix im K2-Nachweis: deren isolierte Umgebungen sind
unterschiedlich. Fehlende, fremde, widersprüchliche, übersprungene
oder abgebrochene Nachweise werden nicht positiv gewertet.

Die fachlichen Tests, produktives Compatibility-Datum, Build-Lock,
Feature-Siegel, Migration und aktiven Admission-Gates bleiben
unverändert. Neue Schemaprofile brauchen weiterhin unabhängige
Objekt-/ACL-/Datenschutzprüfung. Die bestehende V28-HTTP-Fixture
bleibt versionenspezifisch; eine spätere übergreifende Fixture- und
Build-Input-Cache-Vereinheitlichung ist ein eigener Folgeschritt.
Die Fallback-Reproduktion setzt die bestehende Lock-/Renderer-Parität
voraus; bei Toolchain-Divergenz STOP, keine Ersatzfreigabe.


### AP26.4c – Worker-Kompatibilität und isolierte Recovery

CI #7616: reguläre Softwareprüfungen und tatsächliche HTTP-Ausführung
erfolgreich, Kandidat und historischer Worker auf 82 Tabellen weiterhin
HTTP 500. Ursache: gemeinsame V26/V27-Schemazulassung.

Der Kandidat lässt die bestehenden geschützten Module auf exakt dem
82-Tabellen-Inventar nur bei vollständiger V27-Basis, geprüftem
V28-Katalogfingerabdruck, Mandantenschutz und minimalen SQL-Rechten zu.
Teilzustände und abweichende ACLs bleiben gesperrt. Die V28-Fachfunktion
bleibt unversiegelt; keine V28-Produktivzulassung, keine Erweiterung
der aktiven Release-Inventarversion.

Vorhandene Prüfungen werden erweitert: reale HTTP-Matrix auf 81/82
und nach isoliertem Rückbau auf 81, Fehlerszenarien für Katalog, ACL
und Tenant-Fence sowie dieselbe Kompatibilitätsprobe auf dem isoliert
wiederhergestellten V28-Schema. Historischer Worker bleibt auf V28
gesperrt. Lokaler Zulassungsmatrix-Test PASS; tatsächliche Ausführung
in PostgreSQL/workerd durch die bestehende CI noch ausstehend.
Die Wiederherstellung mit exakt kompiliertem Worker auf wiederhergestelltem
V28 und die geschützte operative Recovery-/Receipt-/ACL-Parität sind
dadurch noch nicht freigegeben. Keine Änderung der CI-Workflows oder
Produktivkonfiguration; alle Admission-Sperren bleiben aktiv.


### AP26.4c – kompilierte Recovery / B36

CI #7617 bestätigte erstmals die tatsächliche 82-Tabellen-Kompatibilität
des Kandidaten (Session, geschützter Lesezugriff und Anmeldung HTTP 200),
sowie 82/82 Zeilenparität und die Kompatibilitätsprobe nach K2-Restore.
Der historische Build bleibt auf 82 gesperrt. Der B36-Quellguard
verlangte dagegen starr die alte neunstellige Argumentliste.

B36 prüft weiterhin den historischen Pflichtpräfix, alle gemeinsamen
projizierten Metadaten ohne Auslassung/Duplikat in beiden Aufrufen,
Stage-/Production-Trennung und die bestehenden negativen Mutationen.
Neue additive Projektionen werden automatisch in die Verdrahtungsprüfung
und Mutationen aufgenommen; die bestehende native Verhaltensmatrix und
die realen Rollenprüfungen bleiben maßgeblich.

Die vorhandene kompilierte HTTP-Matrix erhält eine sechste Phase:
Dump des exakten isolierten V28-Kandidaten mit dessen Testdaten,
Rückbauprüfung auf V27, dann Wiederanlage ausschließlich der
P4-Testdatenbank mit neuer OID und Restore des archivierten V28-Standes
inklusive Eigentümer/ACLs. Reuse des vorhandenen PG18-Containers,
Identitätsprüfung per Cluster-/DB-ID, 82-Tabellen-Zeilenparität,
drei reale geschützte Readiness-Prüfungen und unveränderte JS-Datei.
HTTP-Prüfung mit vorhandener Sitzung aus dem Archiv, frischer Anmeldung,
Mandantenschutz, unversiegelter Delegationssperre und Sign-out.
Der gemeinsame Report erkennt den sechsten isolierten Nachweis anhand
Matrixphase, Archivdigest, unterschiedlicher DB-OIDs und Zeilenparität;
historische fünfphasige Diagnosen bleiben lesbar, jedoch ohne
Restore-PASS. Kein verifizierter operativer Recovery-Build, keine
Provider-Receipt oder Freigabe aus diesem Test. CI-Workflow unverändert.


### AP26.4c – gemeinsame Read-only-Testprüfung

CI #7618: B36 und die sechste tatsächliche HTTP-Matrixphase PASS.
Neuanlage der Testdatenbank mit unterschiedlicher OID, Zeilenparität
82/82, bestehende Sitzung, geschützter Lesezugriff und frische Anmeldung
auf wiederhergestelltem V28 HTTP 200; unversiegelte Rechte gesperrt.
Der isolierte Recovery-Beleg ist positiv, der verifizierte operative
Recovery-Build und die geschützte Zulassung fehlen weiter.
Quality Gate: drei falsche Negative durch das Wort GRANT in
privilege-Argumenten der read-only SELECT-Metadatenabfrage.

Gemeinsame testseitige Prüfung erzwingt genau zwei Aufrufe: die
unveränderte REPEATABLE READ, READ ONLY-Transaktionskonfiguration
und eine einzelne SELECT-Metadatenabfrage. SQL-Literale, Bezeichner
und Kommentare werden getrennt von Befehlswörtern behandelt.
Schreibsyntax, zusätzliche Befehle, schreibende CTEs, Zeilensperren
und bekannte zustandsändernde Funktionen werden abgelehnt. Kein
allgemeiner PostgreSQL-Parser und keine Autorisierungsgrenze;
die reale READ ONLY-Transaktion bleibt maßgeblich.
Bestehende fachliche SQL-Assertions bleiben erhalten, zwei verwandte
Lesezugriffsprüfungen vereinheitlicht und der tatsächliche B36-SQL-Pfad
verwendet denselben Testhelfer. Keine Änderung der Worker-, Datenbank-,
CI- oder Release-Konfiguration. Sechs gezielte native Tests und
zusätzlicher echter Erasure-SQL-Pfad lokal PASS; vollständige CI offen.


### AP26.4c – gebündelter Nachweisabschluss

CI #7620 auf 83d41866e1d7: Quality Gate PASS (1.735 bestandene
ULC-Tests), reguläre PG-Software, Infrastruktur, kompilierte
V27/V28/Restore-Matrix und 82-Tabellen-Zeilenparität PASS;
der finale operative Admission-STOP ist weiterhin notwendig.

Die gemeinsame Auswertung liest die vorhandenen, eindeutigen
K2- und HTTP-/Report-Marker aus demselben exakten GitHub-Run/Job.
Zeitfenster, Source-/Plan-Bindung, positive HTTP-Ergebnisse und
Archiv-/Datenbankwechsel sind zwingend. Für neue Reports zusätzlich
Matrix- und Manifest-Digest. Die beiden isolierten Umgebungen
werden getrennt geprüft; im gemeinsamen Ergebnis gibt es höchstens
einen positiven Beleg pro semantischem Check. Die drei belegten
Runtime-IDs können bereits aus #7620 übernommen werden
(pre:legacy-runtime, post:compatible-runtime, restore:compatible-runtime).
Keine neue Ausführung und keine nachträgliche Authentifizierung
oder Release-Erlaubnis durch einen lokalen Report.

Restpunkte und Grenzen:
- restore:acl-and-tenant-fence: dieselbe bestehende kompilierte
  Fixture vergleicht Eigentümer und normalisierte Objekt-, Spalten-,
  Schema-, Funktions- und Default-ACLs vor/nach tatsächlichem
  Restore im selben isolierten Cluster. Wiederholte echte
  ACL-/Tenant-Trigger-Negativkontrollen; erst erfolgreicher neuer
  Test liefert den vierten isolierten HTTP-Beleg. Kein Beleg
  produktiver Original-ACLs.
- post:privacy-erasure-all-owners / restore:erasure-reconciliation:
  bestehender acht-Owner-Inspector auf derselben synthetischen
  Quelle und deren Restore, Link-/Fremdmandant-Negativprüfung,
  Vergleich des gesamten Diagnoseergebnisses; vorhandene V28-K2
  lokale/globale Actor-Reconciliation bleibt erhalten. Frei­text,
  Rechtsgrundlage der Audit-Aufbewahrung, Provider-Medien und
  vollständige Owner-Löschbestätigung fehlen weiterhin. Kein
  positiver Pflichtcheck aus bloßer Diagnoseparität.
- recovery:verified-compatible-build: kompatibles exaktes JS ist
  isoliert bewiesen; signierter, operativ verifizierter Recovery-Build
  und Provider-/Receipt-Bindung erfordern gesonderte Betreiberfreigabe.
- backup:authenticated-archive: vorhandene isolierte Archive nicht
  als geschütztes authentifiziertes Betriebsarchiv ausgeben.
  Bestehenden K2-Verifier erst mit geschütztem Betreiber-GO verwenden.

Kein CI-Workflow-Umbau, Runtime-Siegel, Merge, Deployment oder
Produktivmigration. Der historische Worker bleibt auf V28 inkompatibel;
ein Legacy-Rollback nach V28 ist nicht freigegeben.


### AP26.4c – Operational Admission / getrennte Freigabestufen

Stand 28.12.2026: #7622 (HEAD fe5c410aa74c) liefert 20/24
isolierte berichtete Nachweise. Vier bleiben echte operative Pflichtbelege.
K2 Backup #64 (52094303416, 27.12.) und Offline-Restore #18
(51410412558, 23.12., 81 Tabellen) sowie LIVE-Receipt #50
(51955441114, 26.12., V27) sind historische Betriebsbelege, keine
V28-Archiv-/Lösch- oder neue Live-Identität. Kein fiktiver PASS.

| Stufe | Pflichtumfang |
|---|---|
| Source | Exakter Draft-HEAD, bestehende Software-/PG-/HTTP-Nachweise, unabhängiger Review. Operative Nachweise sind separat sichtbar; der bestehende Source-/Release-Fence bleibt unverändert. |
| Vor Migration | Live-V27-Identität und Providerbindung erneut prüfen; frischer exakt gebundener verschlüsselter V27-Checkpoint + K2-Restore; getesteter und gesondert offline signierter Recovery-Build. V27-Altworker fällt auf 82 aus: zwingend separat freigegebene, LIVE-verifizierte kompatible Worker-first-Brücke auf 81 vor Migration; kein Migration-first und kein Legacy-Rollback auf 82. |
| Nach Migration, vor fachlicher Freigabe | Exaktes geprüftes 82-Tabellen-Schema (nicht bloße Anzahl), authentifiziertes V28-K2-Archiv und isolierter Restore; geschützter acht-Owner-Lösch-/Restore-Abgleich; aktuelle Provider-/LIVE-Receipt-Bindung und separate Freigabe. Keine Restore-Promotion. |

Die rein lesende Auswertung `assessV28OperationalAdmission` verwendet
`assessV28RunEvidence`, die bestehende Artefaktmessung und
`verifyK2RestoreAdmission`; 81- und 82-Archivnachweis sind nicht
austauschbar. Der kanonische K2-Verifier liefert nur begrenzte strukturelle
Evidenz, nicht Live-ACL-, exakte Schema-, Zeilen- oder Löschparität.
Ein maximal 90 Tage alter Restore ist kein frischer Migrationscheckpoint.
Die beiden Lösch-Checks bleiben gesperrt: geschützte acht-Owner-Prüfung,
eindeutiger Marker/Global-Actor-Abgleich, manuelle Freitextprüfung,
Audit-Aufbewahrungsentscheidung, externer Medien-Abwesenheitsbeleg und
geprüftes Löschjournal. Bei Wiederherstellung Archividentität und
Journal-Stichtag binden, alle danach erfolgten Löschungen vor jeder
Promotion abgleichen und alle acht Owner erneut prüfen. Keine PII
in Actions-Artefakten oder Nachweisprotokollen.

Recovery: Die PR-CI bewahrt die bereits im bestehenden HTTP-Test verwendeten
synthetischen JS-/Map-/README-Bytes und das Manifest für sieben Tage auf;
kein Wiederholungsbuild, keine DB-Sicherung, kein neuer Job.
Ein geschützter unabhängiger Operator muss exakten Actions-Run/Job und
Logs authentifizieren, das exakt zugehörige Artefakt prüfen und den
Schlüssel-Fingerprint aus separat geprüfter Konfiguration beziehen.
`ulc-offline-recovery-build-v1` ist **kein LIVE-Receipt**.
Der kanonische JSON-Inhalt (UTF-8, Feldreihenfolge wie im Verifier)
bindet Source, Plan, Run/Job, Proof-, JS-, Manifest- und All-Files-Digests
sowie signierte/ablaufende Zeitpunkte (max. 30 Tage).
Ed25519-Signatur (Base64) und SPKI-SHA256-Schlüsselpin sind erforderlich;
kein privater Schlüssel, keine Signatur und kein Vertrauensanker im Draft.
Bei Drift an Datei, Manifest, Source, Plan, Run/Job, Key oder Frist STOP.
Die tatsächliche Signatur und geschützte Vertrauenskonfiguration sind
noch gesondert zu genehmigen. Der Offline-Verifier stellt niemals
Providerbindung, Migration, Release oder Legacy-Rollback frei.

Nur Source-Implementierung, kein geschützter Workflow ausgelöst;
kein produktiver Pin, keine Änderung der bisherigen Freigabegates.
