# TP-01 – einmalige Production-only-V2-Quellzulassung (NO DEPLOY)

**Source-Basis:** `cb373a786d58e20cdc9f69dfb3acfcb1c6e9b006` (13.12.2026), letzter belegter erfolgreicher
Production-only-Run [#49126433675](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/49126433675),
Source `8b93b54a28a746dec07ba7b408f9a4355da3d146`. Der alte `current.json`-B14.1-Pin ist
**keine** neue Produktionsbaseline. Das nächste Release darf den wirklichen
LIVE-Receipt ausschließlich dynamisch über GitHub/Cloudflare lesen.

## Warum der aktuelle Release FAIL wäre

Seit dem letzten signierten Stand liegen zwölf Squash-PRs (B32, TP-01,
B32.2, TP-02, B32.3, TP-03, B32.4A, B33, B34, TP-04,
B35, B32.4B). Der kumulierte
Diff enthält **geschützte Löschungen und Production-V2-Policy-Änderungen**
und muss CRITICAL bleiben. Die normale Maintenance-Grenze von sieben
Commits und A/M nur für sichere ULC-Tests/Dokumentation darf **nicht**
aufgeweicht werden.

## Einmalige, unveränderliche Zulassung

Dieser PR ergänzt einen schmalen, auf GitHub-Git-SHAs und den
unabhängigen PR-HEADs signierten Nachweis für exakt diese zwölf
Vorgänger. Der *dreizehnte* Commit muss exakt dieser separat geprüfte
Policy-only-PR sein; alle anderen Commitketten bleiben abgewiesen.
Reale GitHub-Ancestry mit einem einzelnen Eltern-Commit pro Squash,
PR-Identität, finaler reviewed HEAD, unabhängiger Codex-Review,
grüne PR-CI **und** grüne Main-CI werden für **jeden** Vorgänger
durch den vorhandenen Runner abgerufen. Ein fehlender oder veränderter
Beleg stoppt vor Cloudflare-/Neon-Zugriff.

| PR | Geprüfter Merge-Commit |
| --- | --- |
| #944 | `dc00b2ca3f6f625728e280bb00565a05d0d0c199` |
| #943 | `18d389c0ca42c1968046c19cfc6ea0a591aa6e5e` |
| #945 | `83cd959da4db70640630aabaae1b77b876b3f999` |
| #946 | `7eee65bd7b120ddbf5c7ccd76d63a2e14acbba72` |
| #947 | `e00a7ded9194a6d885cf3f9044c8fa8909db7a27` |
| #948 | `002674e5a7f6577ea03a69152e239b370f03a7dd` |
| #949 | `c7101f6d9b6ed15332c70b93be5a1787c04fa62a` |
| #950 | `25f5d5c33bf4602b6ea1835ddf076348491ae49b` |
| #952 | `79e9d3eb704ea9b4526d209fdeaf2236333517d6` |
| #951 | `58b50282331411cf51162b39d08889ee622efad3` |
| #954 | `1edb6641e7fae8dc9dfc8a7c4bd874a7146f43a9` |
| #953 | `cb373a786d58e20cdc9f69dfb3acfcb1c6e9b006` |

**Letzter PR nur:** `tooling/ulc-linz-release-v2-admission.mjs`,
`tooling/ulc-linz-release-v2-admission.test.mjs`,
`tooling/ulc-linz-production-only-release.mjs`,
`tooling/ulc-linz-v2-reviewed-retirement-bridge.mjs` und diese
Dokumentation. Keine weiteren Source-, Workflow- oder Runtime-Änderungen.

Der kumulierte Diff darf in keiner Weise als FAST/STANDARD
umklassifiziert werden: ausdrücklich **CRITICAL**. Die neue Bridge
ist nach einmaliger Verwendung keine allgemeine Zulassung für spätere
Lösch- oder Sicherheitsänderungen.

## Unveränderte Provider- und Betriebsgrenzen

Der bestehende `ulc-linz-production-only-release.yml` bleibt.
Preflight vor Provider-Writes prüft weiterhin den echten letzten
bot-signierten, erfolgreich geschützten LIVE-Receipt, aktuelle Main-
CI, Auth-HMAC, vier getrennte Stage/Production-Hyperdrives, Neon DB70,
Rechte, produktive HTTP-Grenzen, ein erfolgreiches verschlüsseltes
EU-R2-Backup innerhalb 48 h. Danach nur separates Produktions-GO,
Upload ohne Traffic, neue Bindings-Prüfung, nochmalige Source-/Live-
Sperre, 120%-Switch, Smokes und signierter neuer Receipt.

Die Anwendungskorrektur **TP-01** ist im Main, aber in Production
noch nicht nachgewiesen. Die Stage-Version wird nicht automatisch
mitgezogen. Kein SQL, keine Migrationen, keine ACL/Secrets/Backups-
Mutation. Der bestehende Origin-Audit-Befund zur absichtlich
getrennten Test-Origin wird von diesem PR **nicht** stillschweigend
überschrieben oder deaktiviert.

**GO-Grenzen:** SOURCE MERGE nur nach sämtlichen PR-Tests und
unabhängigem final-HEAD-Review mit eigenem Betreiber-GO.
**Keine** Workflow-Dispatch-/Produktivfreigabe durch diesen PR;
dazu später ausdrücklich `TP-01 PRODUCTION GO` und alle
separaten Environment-Checks. Ein neuer Main-Commit vor der Bridge
macht den exakten Nachweis absichtlich ungültig.

**B35/B32.4B Update:** B35 hat zuvor gespeicherte B14–B25-
Einmalausnahmen entfernt; TP-01 setzt diese ausdrücklich NICHT wieder ein.
B32.4B hat zwei alte M6-Workflow-Einstiege entfernt. Beide neuen Squashes
wurden als zusätzliche signierte, unabhängig reviewte Vorgänger-Pins
übernommen; beide benötigen ihre eigene erfolgreiche Main-Push-CI,
sonst stoppt die Release-Admission.
