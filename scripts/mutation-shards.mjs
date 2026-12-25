// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * The parts of the mutation run. Each part is one job in mutation.yml, so the names must match there.
 * Every file in src/ belongs to exactly one part; mutation-gate.mjs fails when that is not so.
 *
 * Game rules are tested in Node only, everything else also needs the browser tests.
 */
export const SHARDS = {
  'core-game': { browser: false, files: ['src/core/game.ts'] },
  'core-rules': {
    browser: false,
    files: ['src/core/cats.ts', 'src/core/kitchen.ts', 'src/core/look.ts', 'src/core/save.ts', 'src/core/school.ts', 'src/core/shop.ts', 'src/core/world.ts'],
  },
  app: { browser: true, files: ['src/app.ts', 'src/audio.ts', 'src/main.ts'] },
  'ui-menus': {
    browser: true,
    files: ['src/ui/catsMenu.ts', 'src/ui/cookMenu.ts', 'src/ui/dom.ts', 'src/ui/figureMenu.ts', 'src/ui/schoolMenu.ts', 'src/ui/shop.ts'],
  },
  'ui-hud': { browser: true, files: ['src/ui/hud.ts', 'src/ui/save.ts'] },
  // On its own: the texts are created when the file loads, so nearly every change here needs all tests.
  'ui-texts': { browser: true, files: ['src/ui/text.ts'] },
  'render-landscape': { browser: true, files: ['src/render/landscape.ts', 'src/render/props.ts', 'src/render/shapes.ts'] },
  'render-interiors': { browser: true, files: ['src/render/house.ts', 'src/render/interior.ts', 'src/render/shopBuilding.ts'] },
  'render-shop': {
    browser: true,
    files: ['src/render/effects.ts', 'src/render/schoolBuilding.ts', 'src/render/shopInterior.ts', 'src/render/world.ts'],
  },
  'render-figures': { browser: true, files: ['src/render/catView.ts', 'src/render/girlView.ts'] },
};

/** Where Stryker writes the raw results of one part. */
export const reportFile = (shard) => `reports/mutation/${shard}.json`;
