// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { reportFile, SHARDS } from './scripts/mutation-shards.mjs';

const name = process.env.MUTATION_SHARD ?? '';
const shard = Object.hasOwn(SHARDS, name) ? SHARDS[name] : undefined;
if (!shard) throw new Error(`Set MUTATION_SHARD to one of: ${Object.keys(SHARDS).join(', ')}`);

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: shard.browser ? 'vitest.mutation.config.ts' : 'vite.config.ts', related: false },
  mutate: shard.files,
  coverageAnalysis: 'perTest',
  // Each browser runner drives its own Chromium with software WebGL, so two fill a CI runner.
  concurrency: shard.browser ? 2 : 4,
  timeoutMS: 30_000,
  dryRunTimeoutMinutes: 15,
  ignorePatterns: ['coverage', 'dist', 'docs', 'e2e', 'playwright-report', 'reports', 'test-results', '.vitest'],
  reporters: ['clear-text', 'json'],
  clearTextReporter: { allowColor: false, logTests: false, reportTests: false },
  jsonReporter: { fileName: reportFile(name) },
  // No limit for a single part: scripts/mutation-gate.mjs judges the sum of all parts.
  thresholds: { high: 90, low: 80, break: null },
};
