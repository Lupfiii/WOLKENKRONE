# Entwicklungsaufträge

## Erledigt (v2, 27.11.2026)

| Auftrag | Ergebnis |
|---|---|
| Bestandsanalyse, Masterplan v2, Assets beschaffen | MASTERPLAN.md, ASSET_MANIFEST.md, tools/assets |
| Engine v2 (Zustandsmaschine, Minispiele, Joker, Timer, Undo-fähig) | packages/core + 12 Unit-Tests |
| Firebase (Auth, Regeln, Host-Runtime, Präsenz, Reconnect) | packages/net, database.rules.json + 8 Regeltests |
| TV, Regie, Controller, Designsystem | apps/*, packages/ui |
| 3D, Partikel, Audio | packages/graphics, packages/audio |
| E2E mit 6 Geräten | tests/e2e |
| CI/CD und Dokumentation | .github/workflows/pages.yml, README, docs/ |

## Offen (Reihenfolge)

1. **Firebase-Konsole einrichten** (Projektinhaber): `docs/FIREBASE_SETUP.md`.
2. **GitHub-Zugriff für Claude/Push** klären bzw. Branch mergen; Pages-Quelle „GitHub Actions“.
3. **Generalprobe** auf Zielhardware (`docs/TEST_PLAN.md`, Abschnitt Generalprobe) und Feinschliff.
4. **Rechte am ZatAmazer Voxel Treasure Pack bestätigen** (`ASSET_MANIFEST.md` §6).
5. Musik-Stems/Sprecher lizenzieren und einbinden (`packages/audio/music.ts`).
6. Show-Editor für Inseln/Fragen in der UI.

## Definition of Done

Akzeptanzkriterien erfüllt, Lint/Typen/Unit/Regeln/E2E grün oder Blocker dokumentiert, keine stillen Regeländerungen, Bedienung dokumentiert, Änderungen in kleinen Commits nachvollziehbar.
