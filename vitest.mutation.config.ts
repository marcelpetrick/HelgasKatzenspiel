// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * The tests as `npm run mutation` runs them: the usual Node tests, with longer time limits.
 *
 * Vitest reports a test that runs into its limit as failed, and Stryker takes a failed test for a change
 * that was noticed. With limits far above Stryker's own (`timeoutMS` in stryker.config.mjs), Stryker is the
 * one that stops a change which only makes the game slow, and reports it as a timeout.
 */
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const LIMIT = 120_000;

export default mergeConfig(
  viteConfig({ command: 'serve', mode: 'test' }),
  defineConfig({
    test: {
      testTimeout: LIMIT,
      hookTimeout: LIMIT,
      // On GitHub Vitest adds a reporter that shows every noticed change as an error of the run, unless one is named.
      reporters: ['default'],
      // They test the scripts of this repository, not the game in src/.
      exclude: ['tests/scripts/**'],
    },
  }),
);
