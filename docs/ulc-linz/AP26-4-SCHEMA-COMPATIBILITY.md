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
