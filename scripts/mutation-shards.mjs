// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * The parts of the mutation run. Each part is one job in mutation.yml, so the names must match there.
 * Every file in src/ belongs to exactly one part; mutation-gate.mjs fails when that is not so.
 */
export const SHARDS = {
  'core-game': { files: ['src/core/game.ts'] },
  // Names, colours and texts are created when a file loads, so nearly every change there needs all tests.
  // These files are spread over several parts.
  'core-rules': { files: ['src/core/kitchen.ts', 'src/core/save.ts', 'src/core/school.ts', 'src/core/world.ts'] },
  'core-things': { files: ['src/core/cats.ts', 'src/core/look.ts', 'src/core/shop.ts'] },
  app: { files: ['src/app.ts', 'src/audio.ts', 'src/main.ts', 'src/ui/hud.ts', 'src/ui/save.ts'] },
  'ui-menus': {
    files: ['src/ui/catsMenu.ts', 'src/ui/cookMenu.ts', 'src/ui/dom.ts', 'src/ui/figureMenu.ts', 'src/ui/schoolMenu.ts', 'src/ui/shop.ts'],
  },
  'ui-texts': { files: ['src/ui/text.ts'] },
  'render-garden': { files: ['src/render/effects.ts', 'src/render/landscape.ts', 'src/render/props.ts', 'src/render/shapes.ts', 'src/render/world.ts'] },
  'render-buildings': {
    files: ['src/render/house.ts', 'src/render/interior.ts', 'src/render/schoolBuilding.ts', 'src/render/shopBuilding.ts', 'src/render/shopInterior.ts'],
  },
  'render-figures': { files: ['src/render/catView.ts', 'src/render/girlView.ts'] },
};

/** Where Stryker writes the raw results of one part. */
export const reportFile = (shard) => `reports/mutation/${shard}.json`;
