# B10 – Trainingsplanung fachlich entflechten, echte Doppelprüfung entfernen

**Basis:** geprüfter B09-Draft #900 HEAD `b38fc6edc21ee362755cc5122b2da191508268a4`. **NO MERGE / NO DEPLOY / NO SQL / NO PROVIDER WRITE.**

## Arbeitsbefund und technische Änderung

- Die große `training-plans-ui.ts` hatte vor B10 183 673 TS-Quellzeichen; HTML, CSS und ca. 147 937 tatsächlich emittierte JS-Zeichen lagen in einer Datei.
- Der bestehende JS-Controller wird in fünf **rein quellenorganisatorische**, strikt geordnete Teile aufgeteilt: Model/Validierung, Bootstrap+Übersicht, Editor, Picker, Persistence+Listener. Das Browser-JS wird weiterhin **einmal** als ein klassisches Script ausgegeben; keine separaten geladenen JS-Module, keine neue State-Semantik.
- Zwei bisher **bytegleich implementierte** Gruppen-/Audience-Validatoren innerhalb des Plans wurden auf **eine** aktive Definition reduziert. Alle ehemaligen Aufrufer verwenden `isTrainingPlanOverviewGroup`. Diese Prüfung ist weiterhin unabhängig von der getrennten Trainingsblock- und Jugendvalidierung. Kein unbenutzter Adapter bleibt übrig.
- Der präzise emittierte B10-JS-Controller hat 147 612 Zeichen; B09 hatte 147 937. Netto **325 tatsächlich eingesparte unkomprimierte Browser-JS-Zeichen** in diesem Controller (nicht App-Gesamtgröße oder Netzlatenz). Diese Quelloptimierung allein verkürzt die Startzeit nicht nachweislich.
- Vor der Änderung erzeugter B09-Ausgabe-Fingerprint `f15df5db6dc22981`, B10-Ausgabe-Fingerprint `9437687ee8457d40` (FNV-2-Lane, keine Signatur). Die B10-Suite prüft exakt diese B10-Ausgabe, Script-Reihenfolge, vollständige Funktionspräsenz, korrekte Gruppen-Schema-Prüfung und unveränderte Save-/CAS-/Session-Anker.

## Risikogrenzen / weitere Verschlankung

- Trainingsblöcke und Übungskatalog zeigen bei der geprüften exakten Funktionskörperanalyse **keine größeren identischen Controllerimplementierungen**. Weitere Kürzungen nur nach echten Datenfluss- und Aufrufanalysen, keine unsicheren blind entfernten Hilfen.
- Schwergewichte: Trainingsplanung, Blöcke, Katalog, der alte App-Shell-/Worker-Dispatcher; deren Datei-Zeichen alleine sind kein Beweis für geladenen Payload.
- `pwa.ts` enthält vier verschiedene eingebettete PNGs sowie das Vereinslogo. Diese Assets sind heute HTTP-/PWA-relevant und nicht ungenutzt; ihre Änderung erfordert einen kontrollierten Asset-Serving-/Build-Paritätsnachweis.
- Historische `proposals/`-Overlays, signierte Release-/Migration-/Restore-Quellen und alternative Worker-Entrypoints nicht löschen. B05 bleibt fail-closed, 0 sicher freigegebene destruktive Altdateien.
- Noch sinnvoller nach B10: tatsächliches, **getrennt nach View geladenes Browser-JS** statt alles im Login-Bundle, nur mit nachgewiesenen globalen State-/Bootstrap-/Logout-/AutoSave-Verträgen; außerdem gemeinsame kleine reine DOM-/Filter-Helper nur nach konkretem Duplikatbeleg.

**Pflichtgates:** komplette CI inkl. PostgreSQL/Chromium, K03c-Doppel-Bundle und signierte Source-Parität, P01/P05 sowie unabhängiger Review exakt auf B10 HEAD. Keine Ersetzung der produktiven App, keine Änderung an Rechten, Datenbanken, Kalender oder CAS.
