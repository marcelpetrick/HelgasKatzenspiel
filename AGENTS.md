<!-- SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it> -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# AGENTS.md — Hinweise für KI-Agenten

## Wer und was

- Helgas Katzenspiel ist ein Browserspiel für ein Kind, gebaut zusammen mit ihrem Papa.
- **Mit den Nutzern wird Deutsch gesprochen**, einfach und kindgerecht. Code, Kommentare und
  Commit-Messages sind Englisch.
- Die Spieloberfläche ist Deutsch (niedlich, kindgerecht). Alle Sätze, Hinweise und Schilder stehen in
  `src/ui/text.ts`; nur die Namen der Dinge (Katalog, Rezepte, Frisuren, Katzenfarben, Räume) stehen als
  Daten neben ihren Regeln in `src/core`.
- Jede neue Aktion bekommt ein Geräusch (`src/audio.ts`) und, wenn nötig, einen Hinweis im HUD.
- Die Anforderungen stehen in [`visions.md`](docs/visions.md). Neue Wünsche dort eintragen, bevor sie
  umgesetzt werden.
- Freundlich, niedlich, bunt: keine Waffen, kein Blut, kein Kampf, kein Krieg. Erstmal nur Katzen
  (keine Hamster, keine Hunde).
- Optische Vorlage ist Allium Assault (`~/repos/AlliumAssault`): gleicher Babylon.js-Aufbau
  (Deep-Imports, ACES-Tonemapping, Glow, Nebel, Glas-Panels, Schrift Fredoka).

## Befehle

```sh
npm install          # Abhängigkeiten (exakt gepinnte Versionen)
npm run dev          # Dev-Server, http://localhost:5273 (eigener Port, strictPort)
./localPipeline.sh   # komplette Prüfung: Lint, Format, Typen, Tests+Coverage, Build, E2E
npm test             # nur Unit-Tests (Vitest)
npm run e2e          # nur Browser-Tests (Playwright)
npm run format       # Formatierung automatisch reparieren
MUTATION_SHARD=core-rules npm run mutation  # ein Teil der Mutationstests, lokal nur mit unshare (siehe README)
node scripts/screenshot.mjs [url]  # README-Screenshots neu aufnehmen
scripts/docker-check.sh            # Docker-Image bauen und prüfen
node scripts/perf.mjs --scenario late  # Tempo und Speicher messen (--help, Zahlen in der README)
```

## Aufbau

- `src/core/` — Spielregeln ohne Babylon und DOM, alle unit-getestet:
  - `world.ts` Weltaufbau: drei Orte (Garten, Haus, Laden), Gebäude, Türen, Schränke, Regale,
  - `game.ts` Mädchen, Katzen, Münzen, Füttern, Tragen, Babys,
  - `shop.ts` Katalog und Kleiderschrank, `look.ts` Aussehen des Mädchens,
  - `cats.ts` Katzenfarben und -namen, `school.ts` Rechenaufgaben und Noten, `kitchen.ts` Rezepte,
    `save.ts` Speichern (Version 2; Version 1 wird noch gelesen).
- `src/render/` — Babylon-Szene: Landschaft mit Wald und Strand, Haus und Hausinneres, Laden und
  Ladeninneres (`shopInterior.ts`), Schule, Mädchen, Katzen, Näpfe und Spielzeug (`props.ts`), Effekte.
- `src/ui/` — DOM-Overlay (HUD, Startbildschirm, Menüs für Laden, Katzen, Figur, Schule, Kochen), Texte,
  CSS, `localStorage`.
- `src/audio.ts` — niedliche Geräusche, synthetisch mit Web Audio.
- `src/app.ts` — Tastatur, Spielschleife, verbindet alles.
- `tests/` — Vitest-Tests:
  - in Node: `tests/core/` Spielregeln, `tests/render/` Babylon-Szene mit der `NullEngine`, `tests/ui/`,
    `tests/app.test.ts` und `tests/main.test.ts` mit happy-dom, `tests/audio.test.ts`,
  - `tests/browser/` das ganze Spiel im headless Chromium,
  - `tests/scripts/` die Skripte der Workflows, `tests/support/` Hilfen und Ersatz für den Browser.
- `e2e/` — Playwright-Tests im echten Browser (Hook: `window.__katzen`); `save.spec.ts` läuft lokal auch
  in Firefox.
- Entscheidung (2026-09-29): Die GitHub-Runner sind knapp und haben keine GPU. Deshalb laufen dort nur
  die Chromium-Tests. Nur lokal (`./localPipeline.sh`) laufen die Firefox-Tests (Firefox bekommt auf
  dem Runner kein WebGL) und der Zwei-Tab-Test (zwei Spiele gleichzeitig dauern dort Minuten). Solche
  schweren Tests mit `process.env.CI` abschalten, nicht die Runner aufrüsten.

Damit das Spiel schnell bleibt: Pflanzen stehen fest und liegen in Blöcken (`bundlePlants` in `landscape.ts`); was sich
bewegt oder wächst, gehört nicht hinein. Katzen einer Farbe teilen sich Formen und Materialien (`cast` in `catView.ts`),
also nie das Material einer einzelnen Katze ändern. Im Konstruktor von `World` darf nichts gezeichnet werden.

Babylon immer per Deep-Import einbinden (`@babylonjs/core/…`), nie über das Paket-Root. Fehlende
Seiteneffekte (z. B. `Meshes/instancedMesh`, `Lights/Shadows/shadowGeneratorSceneComponent`)
explizit importieren.

## Arbeitsweise

- Direkt auf `main`, atomare Commits, Conventional Commits.
- Jeder Commit hebt die Version in `package.json` an: Patch für Kleines, Minor für neue Features.
- Vor jedem Commit: `./localPipeline.sh` muss grün sein (GitHub Actions führt dasselbe aus).
- Zeilen- und Zweigabdeckung ≥ 99 %, für `src/core` allein und für ganz `src/` (`npm run coverage:check`,
  auf GitHub Pflicht); neue Regeln gehören nach `src/core` und bekommen Tests.
- Mutationstests ≥ 80 % für ganz `src/` (`mutation.yml`, bei jedem Push auf `main`). Neue Dateien in `src/`
  in `scripts/mutation-shards.mjs` eintragen. Es zählen nur die Tests, die in Node laufen; neue Szenen, Menüs
  und Tasten brauchen also auch dort einen Test, der die genauen Werte prüft.
- Neue Dateien bekommen den SPDX-Header (GPL-3.0-or-later, Marcel Petrick).
- Pushen nach `main` ist erlaubt, wenn die Pipeline grün ist. Releases entstehen über Tags `vX.Y.Z`
  (Workflow `release.yml`), aber erst, wenn der Mutation-Lauf für genau diesen Commit grün ist; sonst
  bricht der Workflow mit einer Meldung ab. Erst nach einem erfolgreichen Release landet
  das Docker-Image auf ghcr (ebenfalls `release.yml`; `docker.yml` baut und prüft nur).
- Das Spiel nur dann in Firefox öffnen, wenn der Nutzer es ausdrücklich sagt — nie von selbst zwischendurch.
