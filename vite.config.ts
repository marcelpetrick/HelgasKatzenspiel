// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { playwright } from '@vitest/browser-playwright';
import { configDefaults, defineConfig } from 'vitest/config';

const unitTests = {
  include: ['tests/**/*.test.ts'],
  exclude: [...configDefaults.exclude, 'tests/browser/**'],
  environment: 'node' as const,
  // Building the garden or starting a script takes about a second, but more than Vitest's five on a busy computer.
  testTimeout: 30_000,
  hookTimeout: 60_000,
};
const coreThresholds = { statements: 95, branches: 99, functions: 95, lines: 99 };

export default defineConfig(({ mode }) => {
  const wholeGame = mode === 'whole-game-coverage';
  return {
    base: './',
    // Our own ports, not Vite's defaults (5173/4173), so other Vite projects on this machine never
    // get mixed up with this game. strictPort: fail loudly instead of quietly moving to another port.
    server: {
      port: 5273,
      strictPort: true,
      // Reports written by the pipeline must not make the dev server reload the game.
      watch: { ignored: ['**/coverage/**', '**/test-results/**', '**/playwright-report/**', '**/docs/**'] },
    },
    preview: { port: 4273, strictPort: true },
    build: {
      target: 'es2022',
      // Babylon is imported by deep path; a bundle far above this means the package root slipped in.
      chunkSizeWarningLimit: 1800,
    },
    test: {
      ...(wholeGame ? {} : unitTests),
      projects: wholeGame
        ? [
            { test: { name: 'unit', ...unitTests } },
            {
              // Bundled anew for every run: a bundle from before a new import would make Vite reload a running test.
              optimizeDeps: { entries: ['src/main.ts', 'tests/browser/**/*.test.ts'], force: true },
              test: {
                name: 'browser',
                fileParallelism: false,
                exclude: configDefaults.exclude,
                include: ['tests/browser/**/*.test.ts'],
                testTimeout: 45_000,
                // Vitest's own second is too short on a busy computer.
                expect: { poll: { timeout: 15_000 } },
                browser: {
                  enabled: true,
                  headless: true,
                  provider: playwright({
                    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
                  }),
                  instances: [{ browser: 'chromium' }],
                },
              },
            },
          ]
        : undefined,
      coverage: {
        provider: 'v8',
        reporter: ['text-summary', 'text', 'html', 'lcov', 'json-summary'],
        reportsDirectory: wholeGame ? 'coverage/whole-game' : 'coverage',
        include: [wholeGame ? 'src/**/*.ts' : 'src/core/**/*.ts'],
        thresholds: wholeGame ? { 'src/core/**/*.ts': coreThresholds } : coreThresholds,
      },
    },
  };
});
